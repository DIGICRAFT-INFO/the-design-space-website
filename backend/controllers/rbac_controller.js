const User = require('../models/User');
const { createNotification } = require('../services/in_app_notification_service');
const { is_super_admin } = require('../middleware/permissions');

// Who may change whom. Returns an error message, or null when allowed.
//  - nobody changes their own access (stops self-promotion)
//  - a super admin (owner / original manager) can only be changed by a super admin
//  - only an owner can give the owner role
//  - only a super admin can change an existing user's role
//  - a delegated admin can only hand out pages they have themselves
const check_can_manage = (actor, target, { role, page_access } = {}) => {
  if (target && String(target._id) === String(actor._id)) {
    return 'You cannot change your own access. Ask another admin.';
  }
  if (target && is_super_admin(target) && !is_super_admin(actor)) {
    return 'This is a super admin account. Only a super admin can change it.';
  }
  if (role === 'owner' && actor.role !== 'owner') {
    return 'Only an owner can give the owner role.';
  }
  if (target && role !== undefined && role !== target.role && !is_super_admin(actor)) {
    return 'Only a super admin can change a role.';
  }
  if (Array.isArray(page_access) && !is_super_admin(actor)) {
    const mine = actor.page_access || [];
    const extra = page_access.filter((p) => !mine.includes(p));
    if (extra.length) return 'You can only give pages you have yourself. Not allowed: ' + extra.join(', ');
  }
  return null;
};
const deny = (res, msg) => res.status(403).json({ detail: msg });

// ── All pages available for access control ────────────────────────────────────
const ALL_PAGES = [
  // CRM Dashboard
  'dashboard',
  'clients',
  'services',
  'projects',
  'proposals',
  'quotations',
  'invoices',
  'portfolio',
  'payments',
  'pending_users',
  'enquiries',
  'history',
  'notifications',
  // Website CMS
  'web_cms_overview',
  'web_cms_home',
  'web_cms_about',
  'web_cms_services',
  'web_cms_products',
  'web_cms_portfolio',
  'web_cms_blog',
  'web_cms_careers',
  'web_cms_leads',
  'web_cms_seo',
  'web_cms_media',
  'web_cms_legal',
  'web_cms_settings',
  // Administration
  'settings',
  'access_control',
];

exports.get_all_pages = (req, res) => {
  res.json({ pages: ALL_PAGES });
};

// ── List all managed users (superadmin/owner only) ────────────────────────────
exports.list_managed_users = async (req, res) => {
  try {
    const users = await User.find({
      _id: { $ne: req.user._id }, // exclude self
    })
      .sort({ created_at: -1 })
      .select('-password');
    const actor_is_super = is_super_admin(req.user);
    res.json(users.map((u) => ({ ...u.toJSON(), is_protected: is_super_admin(u) && !actor_is_super })));
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};

// ── Create user directly (superadmin creates with instant access) ─────────────
exports.create_managed_user = async (req, res) => {
  try {
    const { email, full_name, password, role, page_access } = req.body;

    if (!email || !full_name || !password) {
      return res.status(400).json({ detail: 'email, full_name and password are required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ detail: 'Password must be at least 8 characters.' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json({ detail: 'User with this email already exists.' });
    }
    const blocked = check_can_manage(req.user, null, { role, page_access });
    if (blocked) return deny(res, blocked);

    const user = await User.create({
      email,
      full_name,
      password,
      role: role || 'designer',
      is_active: true, // instantly active — superadmin created
      page_access: Array.isArray(page_access) ? page_access.filter((p) => ALL_PAGES.includes(p)) : [],
      page_access_set: true,
      access_granted_by: req.user._id,
      access_granted_at: new Date(),
    });

    // In-app notification
    await createNotification({
      event_type: 'user_created',
      title: 'New User Added',
      message: `${req.user.full_name} created access for "${user.full_name}" (${user.email})`,
      reference_id: user._id,
      reference_type: 'user',
    });

    const userObj = user.toJSON();
    res.status(201).json(userObj);
  } catch (err) {
    res.status(400).json({ detail: err.message });
  }
};

// ── Get single managed user ───────────────────────────────────────────────────
exports.get_managed_user = async (req, res) => {
  try {
    const user = await User.findById(req.params.userId).select('-password');
    if (!user) return res.status(404).json({ detail: 'User not found.' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};

// ── Update user (name, email, role, page_access) ──────────────────────────────
exports.update_managed_user = async (req, res) => {
  try {
    const { full_name, email, role, page_access, new_password } = req.body;
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ detail: 'User not found.' });
    const blocked = check_can_manage(req.user, user, { role, page_access });
    if (blocked) return deny(res, blocked);

    if (full_name !== undefined) user.full_name = full_name;
    if (role !== undefined) user.role = role;
    if (page_access !== undefined) {
      user.page_access = Array.isArray(page_access) ? page_access.filter((p) => ALL_PAGES.includes(p)) : [];
      user.page_access_set = true;
    }

    if (email !== undefined && email !== user.email) {
      const existing = await User.findOne({ email });
      if (existing) return res.status(400).json({ detail: 'Email already in use.' });
      user.email = email;
    }

    if (new_password) {
      if (new_password.length < 8) {
        return res.status(400).json({ detail: 'Password must be at least 8 characters.' });
      }
      user.password = new_password; // pre-save hook will hash it
    }

    await user.save();
    const userObj = user.toJSON();
    res.json(userObj);
  } catch (err) {
    res.status(400).json({ detail: err.message });
  }
};

// ── Grant access (activate + set page_access) ─────────────────────────────────
exports.grant_access = async (req, res) => {
  try {
    const { page_access, role } = req.body;
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ detail: 'User not found.' });
    const blocked = check_can_manage(req.user, user, { role, page_access });
    if (blocked) return deny(res, blocked);

    user.is_active = true;
    if (Array.isArray(page_access)) {
      user.page_access = page_access.filter((p) => ALL_PAGES.includes(p));
      user.page_access_set = true;
    }
    if (role) user.role = role;
    user.access_granted_by = req.user._id;
    user.access_granted_at = new Date();
    await user.save();

    await createNotification({
      event_type: 'access_granted',
      title: 'Access Granted',
      message: `${req.user.full_name} granted access to "${user.full_name}"`,
      reference_id: user._id,
      reference_type: 'user',
    });

    res.json({ detail: `Access granted to ${user.full_name}.`, user: user.toJSON() });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};

// ── Revoke access (deactivate + clear page_access) ────────────────────────────
// This is INSTANT — next API call by that user will get 401
exports.revoke_access = async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ detail: 'User not found.' });
    const blocked = check_can_manage(req.user, user);
    if (blocked) return deny(res, blocked);

    user.is_active = false;
    user.page_access = [];
    user.page_access_set = true;
    await user.save();

    await createNotification({
      event_type: 'access_revoked',
      title: 'Access Revoked',
      message: `${req.user.full_name} revoked access for "${user.full_name}" (${user.email})`,
      reference_id: user._id,
      reference_type: 'user',
    });

    res.json({ detail: `Access revoked for ${user.full_name}. They cannot login anymore.` });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};

// ── Delete user permanently ───────────────────────────────────────────────────
exports.delete_managed_user = async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ detail: 'User not found.' });

    const blocked = check_can_manage(req.user, user);
    if (blocked) return deny(res, blocked);

    await User.findByIdAndDelete(req.params.userId);
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};

// ── Update page_access only ───────────────────────────────────────────────────
exports.update_page_access = async (req, res) => {
  try {
    const { page_access } = req.body;
    if (!Array.isArray(page_access)) {
      return res.status(400).json({ detail: 'page_access must be an array.' });
    }

    const target = await User.findById(req.params.userId);
    if (!target) return res.status(404).json({ detail: 'User not found.' });
    const blocked = check_can_manage(req.user, target, { page_access });
    if (blocked) return deny(res, blocked);
    const user = await User.findByIdAndUpdate(
      req.params.userId,
      { page_access: page_access.filter((p) => ALL_PAGES.includes(p)), page_access_set: true, access_granted_by: req.user._id, access_granted_at: new Date() },
      { new: true }
    ).select('-password');

    if (!user) return res.status(404).json({ detail: 'User not found.' });

    await createNotification({
      event_type: 'access_updated',
      title: 'Page Access Updated',
      message: `${req.user.full_name} updated page access for "${user.full_name}"`,
      reference_id: user._id,
      reference_type: 'user',
    });

    res.json(user);
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};

// ── Me endpoint: return page_access with user ─────────────────────────────────
exports.get_my_access = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    if (!user) return res.status(404).json({ detail: 'Not found.' });
    res.json({
      id: user._id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      is_active: user.is_active,
      page_access: user.page_access || [],
      page_access_set: !!user.page_access_set,
    });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};
