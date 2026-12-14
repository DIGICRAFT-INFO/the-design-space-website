const Invoice = require('../models/invoice');
const InvoiceItem = require('../models/invoice_item');
const Quotation = require('../models/quotation');
const mongoose = require('mongoose');

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// Project-level billing position of one quotation: what the quotation is worth, how much has
// been invoiced (cancelled invoices ignored), how much money was actually received, and what is
// still to be invoiced / still due. Used by the Generate Invoice screen and the invoice PDF.
exports.get_quotation_billing = async (quotation_id, session) => {
  if (!quotation_id) return null;
  let qq = Quotation.findById(quotation_id);
  if (session) qq = qq.session(session);
  const quotation = await qq;
  if (!quotation) return null;
  let iq = Invoice.find({ quotation: quotation_id, status: { $ne: 'cancelled' } }).sort({ created_at: 1 });
  if (session) iq = iq.session(session);
  const invoices = await iq;
  const total = r2(quotation.grand_total || 0);
  const invoiced = r2(invoices.reduce((s, i) => s + (Number(i.grand_total) || 0), 0));
  const received = r2(invoices.reduce((s, i) => s + (Number(i.amount_paid) || 0), 0));
  return {
    quotation_id: String(quotation._id),
    quotation_number: quotation.quote_number,
    quotation_total: total,
    invoiced,
    received,
    remaining_to_invoice: Math.max(0, r2(total - invoiced)),
    balance_due: Math.max(0, r2(total - received)),
    invoices: invoices.map((i) => ({
      id: String(i._id),
      invoice_number: i.invoice_number,
      invoice_type: i.invoice_type,
      milestone_label: i.milestone_label || '',
      grand_total: r2(i.grand_total || 0),
      amount_paid: r2(i.amount_paid || 0),
      status: i.status,
    })),
  };
};

// Resolve client + project name snapshots from a project id
const resolveSnapshots = async (projectId, session) => {
  if (!projectId) return { client_name_snapshot: '', project_name_snapshot: '' };
  try {
    const Project = require('../models/project');
    const q = session ? Project.findById(projectId).populate('client').session(session) : Project.findById(projectId).populate('client');
    const proj = await q;
    return {
      project_name_snapshot: proj ? (proj.name || '') : '',
      client_name_snapshot:  proj && proj.client ? (proj.client.full_name || '') : '',
    };
  } catch { return { client_name_snapshot: '', project_name_snapshot: '' }; }
};

// Generate sequential invoice number
exports.generate_invoice_number = async () => {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  
  const lastInvoice = await Invoice.findOne({ invoice_number: new RegExp(`^${prefix}`) })
    .sort({ invoice_number: -1 });

  let seq = 1;
  if (lastInvoice) {
    const parts = lastInvoice.invoice_number.split('-');
    seq = parseInt(parts[parts.length - 1], 10) + 1;
  }
  
  return `${prefix}${String(seq).padStart(3, '0')}`;
};

// Generate invoice from quotation (Transactional)
exports.generate_invoice_from_quotation = async (data) => {
  const session = await mongoose.startSession();
  session.startTransaction(); // Django @transaction.atomic
  
  try {
    const { quotation_id, invoice_type = 'full', milestone_label = '', milestone_percentage = 100, milestone_fixed_amount = 0, invoice_date, due_days = 15, notes = '', billing_address = '', site_address = '' } = data;
    
    const quotation = await Quotation.findById(quotation_id).populate('items').session(session);
    if (!quotation) throw new Error('Quotation not found');
    
    if (quotation.status !== 'approved') {
      throw new Error('Only APPROVED quotations can generate invoices.'); //
    }

    // Guard: prevent duplicate invoices for the same quotation
    // - 'full' type: only one active invoice allowed per quotation
    // - 'advance'/'final': only one active invoice of same type allowed
    // - 'milestone': multiple allowed BUT block exact duplicate label
    const dupQuery = {
      quotation: quotation_id,
      status: { $nin: ['cancelled'] },
    };
    if (invoice_type === 'full') {
      // Full invoice — block any existing active invoice for this quotation
      const existing = await Invoice.findOne(dupQuery).session(session);
      if (existing) {
        throw new Error(`An active invoice (${existing.invoice_number}) already exists for this quotation. Cancel it first or create a copy.`);
      }
    } else if (invoice_type === 'advance' || invoice_type === 'final') {
      // Advance/Final — only one of each type allowed
      dupQuery.invoice_type = invoice_type;
      const existing = await Invoice.findOne(dupQuery).session(session);
      if (existing) {
        throw new Error(`An active ${invoice_type} invoice (${existing.invoice_number}) already exists for this quotation.`);
      }
    } else if (invoice_type === 'milestone' && milestone_label && milestone_label.trim()) {
      // Milestone — block exact duplicate label only
      dupQuery.invoice_type = 'milestone';
      dupQuery.milestone_label = milestone_label.trim();
      const existing = await Invoice.findOne(dupQuery).session(session);
      if (existing) {
        throw new Error(`A milestone invoice with label "${milestone_label}" (${existing.invoice_number}) already exists. Use a different milestone label.`);
      }
    }

    const today = invoice_date ? new Date(invoice_date) : new Date();
    const due_date = new Date(today);
    due_date.setDate(today.getDate() + due_days);

    const round2 = (num) => Math.round((num + Number.EPSILON) * 100) / 100;
    const quotTotal = round2(quotation.grand_total || 0);

    // How much of the quotation this invoice bills.
    //  - full            : 100%
    //  - fixed amount    : EXACTLY that rupee amount. The old code turned it into a rounded % first
    //                      (15000 / 21000 = 71.43%) and billed 71.43% of 21000 = 15000.30.
    //  - percentage mode : that % of the quotation.
    const fixedAmt = invoice_type === 'full' ? 0 : (parseFloat(milestone_fixed_amount) || 0);
    if (fixedAmt < 0) throw new Error('Fixed amount must be greater than 0.');
    if (fixedAmt > 0 && quotTotal <= 0) throw new Error('This quotation has no total, so a fixed amount cannot be billed.');
    const ratio = invoice_type === 'full'
      ? 1
      : (fixedAmt > 0 ? fixedAmt / quotTotal : (parseFloat(milestone_percentage) || 0) / 100);
    if (!(ratio > 0)) throw new Error('Invoice percentage must be greater than 0.');
    const effectivePercentage = invoice_type === 'full' ? 100 : Math.round(ratio * 10000) / 100; // display only

    // Never bill more than the quotation is worth in total (cancelled invoices don't count).
    // Rs 1 tolerance so older invoices that carry a few paise of rounding don't block new ones.
    const billing = await exports.get_quotation_billing(quotation_id, session);
    const thisAmount = fixedAmt > 0 ? round2(fixedAmt) : round2(quotTotal * ratio);
    if (billing && round2(billing.invoiced + thisAmount) > round2(quotTotal + 1)) {
      const fmtINR = (n) => 'Rs. ' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      throw new Error(
        'Quotation ' + quotation.quote_number + ' is worth ' + fmtINR(quotTotal) + ' and ' + fmtINR(billing.invoiced) +
        ' is already invoiced, so only ' + fmtINR(billing.remaining_to_invoice) + ' is left to invoice. ' +
        'Reduce this invoice, or cancel an earlier invoice first.'
      );
    }

    // Scaled financials
    let subtotal = round2(quotation.subtotal * ratio);
    let taxable_amount = round2(quotation.taxable_amount * ratio);
    const cgst_amount = round2(quotation.cgst_amount * ratio);
    const sgst_amount = round2(quotation.sgst_amount * ratio);
    const igst_amount = round2(quotation.igst_amount * ratio);
    const total_tax = round2(cgst_amount + sgst_amount + igst_amount);
    let grand_total = round2(taxable_amount + total_tax);
    if (fixedAmt > 0) {
      // Make the invoice total the exact rupee amount that was typed; the few paise of rounding
      // drift go into the taxable value, never into tax or the total.
      const drift = round2(fixedAmt - grand_total);
      if (drift !== 0) {
        subtotal = round2(subtotal + drift);
        taxable_amount = round2(taxable_amount + drift);
      }
      grand_total = round2(fixedAmt);
    }

    const invoice_number = await exports.generate_invoice_number();

    // Resolve name snapshots from quotation's project
    const snaps = await resolveSnapshots(quotation.project, session);

    const invoice = await Invoice.create([{
      project: quotation.project,
      quotation: quotation._id,
      invoice_number,
      invoice_type,
      invoice_date: today,
      due_date,
      status: 'draft',
      milestone_label: invoice_type === 'full' ? '' : milestone_label,
      milestone_percentage: effectivePercentage,
      milestone_fixed_amount: invoice_type !== 'full' ? (parseFloat(milestone_fixed_amount) || 0) : 0,
      subtotal, taxable_amount, cgst_rate: quotation.cgst_rate || 0, sgst_rate: quotation.sgst_rate || 0, igst_rate: quotation.igst_rate || 0, cgst_amount, sgst_amount, igst_amount, total_tax, grand_total, balance_due: grand_total,
      notes,
      billing_address: billing_address || quotation.billing_address || '',
      site_address:    site_address    || quotation.site_address    || '',
      client_name_snapshot:  snaps.client_name_snapshot,
      project_name_snapshot: snaps.project_name_snapshot,
    }], { session });

    // Copy line items — keep original rate, scale only the amount
    const invoiceItems = quotation.items.map(q_item => ({
      invoice: invoice[0]._id,
      description: q_item.description,
      category:    q_item.category || '',
      quantity: q_item.quantity,
      unit: q_item.unit,
      rate: q_item.rate,                              // original rate — not scaled
      amount: round2(q_item.amount * ratio)           // amount scaled by the billed share
    }));

    // Line items must add up to the invoice subtotal (rounding drift goes on the last line)
    if (invoiceItems.length > 0) {
      const itemsSum = round2(invoiceItems.reduce((s, it) => s + it.amount, 0));
      const itemsDrift = round2(subtotal - itemsSum);
      if (itemsDrift !== 0) {
        const last = invoiceItems[invoiceItems.length - 1];
        last.amount = round2(last.amount + itemsDrift);
      }
    }
    await InvoiceItem.insertMany(invoiceItems, { session });

    await session.commitTransaction();
    session.endSession();
    
    return invoice[0];
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    throw error;
  }
};

// ── Direct invoice creation WITHOUT quotation ─────────────────────────────────
// Used when admin wants to create a manual invoice for a client/project
// without an existing quotation (e.g. ad-hoc billing, walk-in clients).
exports.create_direct_invoice = async (data) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {
      project_id,
      client_id,
      invoice_type = 'full',
      milestone_label = '',
      milestone_percentage = 100,
      invoice_date,
      due_days = 15,
      notes = '',
      items = [],
      cgst_rate = 0,
      sgst_rate = 0,
      igst_rate = 0,
      billing_address = '',
      site_address = '',
    } = data;

    if (!project_id && !client_id) {
      throw new Error('Either project_id or client_id is required for a direct invoice.');
    }

    // If only client_id, find or create a "default" project reference
    let projectId = project_id;
    if (!projectId && client_id) {
      // Find first project for this client
      const Project = require('../models/project');
      const proj = await Project.findOne({ client: client_id }).session(session);
      if (!proj) throw new Error('No project found for this client. Please create a project first.');
      projectId = proj._id;
    }

    const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

    // Calculate totals from items
    const subtotal = round2(items.reduce((s, it) => s + (parseFloat(it.quantity) || 0) * (parseFloat(it.rate) || 0), 0));
    const cgstAmt = round2(subtotal * (parseFloat(cgst_rate) || 0) / 100);
    const sgstAmt = round2(subtotal * (parseFloat(sgst_rate) || 0) / 100);
    const igstAmt = round2(subtotal * (parseFloat(igst_rate) || 0) / 100);
    const totalTax = round2(cgstAmt + sgstAmt + igstAmt);
    const grandTotal = round2(subtotal + totalTax);

    const today = invoice_date ? new Date(invoice_date) : new Date();
    const due_date = new Date(today);
    due_date.setDate(today.getDate() + (parseInt(due_days) || 15));

    const invoice_number = await exports.generate_invoice_number();

    // Resolve name snapshots from project
    const snaps = await resolveSnapshots(projectId, session);

    const [invoice] = await Invoice.create([{
      project: projectId,
      quotation: null,
      invoice_number,
      invoice_type,
      invoice_date: today,
      due_date,
      status: 'draft',
      milestone_label,
      milestone_percentage,
      subtotal,
      taxable_amount: subtotal,
      cgst_rate: parseFloat(cgst_rate) || 0,
      sgst_rate: parseFloat(sgst_rate) || 0,
      igst_rate: parseFloat(igst_rate) || 0,
      cgst_amount: cgstAmt,
      sgst_amount: sgstAmt,
      igst_amount: igstAmt,
      total_tax: totalTax,
      grand_total: grandTotal,
      balance_due: grandTotal,
      notes,
      billing_address: billing_address || '',
      site_address:    site_address    || '',
      client_name_snapshot:  snaps.client_name_snapshot,
      project_name_snapshot: snaps.project_name_snapshot,
    }], { session });

    if (items.length > 0) {
      const invoiceItems = items.map((it) => ({
        invoice: invoice._id,
        description: it.description || '',
        category: it.category || '',
        quantity: parseFloat(it.quantity) || 1,
        unit: it.unit || '',
        rate: parseFloat(it.rate) || 0,
        amount: round2((parseFloat(it.quantity) || 1) * (parseFloat(it.rate) || 0)),
      }));
      await InvoiceItem.insertMany(invoiceItems, { session });
    }

    await session.commitTransaction();
    session.endSession();
    return invoice;
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    throw error;
  }
};