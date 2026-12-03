const jwt = require('jsonwebtoken');
const User = require('../models/User');
require('dotenv').config();
exports.is_authenticated = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) return res.status(401).json({ detail: 'Not authorized.' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findOne({ _id: decoded.id });
    if (!req.user || !req.user.is_active) {
       return res.status(401).json({ detail: 'User inactive or not found.' });
    }
    next();
  } catch (err) {
    res.status(401).json({ detail: 'Invalid or expired token.' });
  }
};


exports.is_owner = (req, res, next) => {
  if (req.user && req.user.is_owner) next();
  else res.status(403).json({ detail: 'You do not have permission to perform this action.' });
};



// -- Page-access aware guards --
// Access Control (page_access) is the source of truth for non-owner users that
// an admin has configured: they may use an API area exactly when its page key
// is ticked, whatever their role. Legacy accounts (never configured) keep the
// original role-based behaviour. Owners always pass.
const WEB_CMS_ALL_KEYS = [
  'web_cms_overview', 'web_cms_home', 'web_cms_about', 'web_cms_services',
  'web_cms_products', 'web_cms_portfolio', 'web_cms_blog', 'web_cms_careers',
  'web_cms_leads', 'web_cms_seo', 'web_cms_media', 'web_cms_legal', 'web_cms_settings',
];
function web_cms_keys(rest) {
  const seg = (rest.split('/')[1] || '');
  switch (seg) {
    case 'overview': return ['web_cms_overview'];
    case 'home': return ['web_cms_home'];
    case 'about': return ['web_cms_about'];
    case 'services': return ['web_cms_services'];
    case 'products': return ['web_cms_products'];
    case 'portfolio-categories': return ['web_cms_portfolio'];
    case 'blog': return ['web_cms_blog'];
    case 'jobs':
    case 'applications': return ['web_cms_careers'];
    case 'leads':
    case 'service-inquiries': return ['web_cms_leads'];
    case 'seo': return ['web_cms_seo'];
    case 'media': return ['web_cms_media'];
    case 'settings': return ['web_cms_settings', 'web_cms_legal'];
    case 'upload': return WEB_CMS_ALL_KEYS; // shared image/video uploader
    default: return null;
  }
}
// Which page key(s) cover this request? null = not page-controlled (use role).
function required_page_keys(req) {
  const url = (req.originalUrl || '').split('?')[0].toLowerCase();
  const m = url.match(/^\/api\/v1\/([^/]+)(\/.*)?$/);
  if (!m) return null;
  const base = m[1];
  const rest = m[2] || '/';
  switch (base) {
    case 'clients': return rest.startsWith('/projects') ? ['projects'] : ['clients'];
    case 'services': return ['services'];
    case 'proposals': return ['proposals'];
    case 'quotations': return ['quotations'];
    case 'line-items': return ['quotations', 'proposals', 'invoices'];
    case 'invoices': return ['invoices'];
    case 'payments': return ['payments'];
    case 'portfolio': return ['portfolio'];
    case 'enquiries': return ['enquiries'];
    case 'notifications':
      if (rest.includes('invoice') || rest.includes('reminder')) return ['invoices'];
      if (rest.includes('quotation')) return ['quotations'];
      if (rest.includes('proposal')) return ['proposals'];
      return null;
    case 'auth': return rest.startsWith('/manager') ? ['pending_users'] : null;
    case 'settings': return ['settings'];
    // Access Control API: only users who were given the "Access Control" page
    // (or legacy owner/manager). /rbac/my-access/ only needs a login.
    case 'rbac': return rest.startsWith('/my-access') ? null : ['access_control'];
    case 'web-cms': return web_cms_keys(rest);
    default: return null;
  }
}
// Super admin = owner, or the original (never configured) manager account.
// Delegated admins (configured through Access Control) can never change a super admin.
function is_super_admin(user) {
  if (!user) return false;
  if (user.role === 'owner') return true;
  return user.role === 'manager' && !user.page_access_set && (user.page_access || []).length === 0;
}
exports.is_super_admin = is_super_admin;
function is_page_restricted(user) {
  return user.role !== 'owner' && (!!user.page_access_set || (user.page_access || []).length > 0);
}
function page_allowed(req, role_ok) {
  const user = req.user;
  if (!user) return false;
  if (user.role === 'owner') return true;
  if (is_page_restricted(user)) {
    const keys = required_page_keys(req);
    if (keys) return keys.some((k) => (user.page_access || []).includes(k));
  }
  return !!role_ok;
}
exports.is_manager_or_above = (req, res, next) => {
  if (page_allowed(req, req.user && req.user.is_manager_or_above)) next();
  else res.status(403).json({ detail: 'You do not have permission.' });
};

exports.is_finance_or_above = (req, res, next) => {
  if (page_allowed(req, req.user && req.user.is_finance_or_above)) next();
  else res.status(403).json({ detail: 'You do not have permission.' });
};