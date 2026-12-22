const jwt = require('jsonwebtoken');
const { User } = require('../models');
const config = require('../config/env');
const { fail } = require('../services/errors');
const { COOKIE } = require('../controllers/authController');

/** Accepts the HTTP-only cookie or a Bearer header, and reloads the user each time. */
async function authenticate(req, _res, next) {
  const [scheme, bearer] = (req.headers.authorization || '').split(' ');
  const token = scheme === 'Bearer' ? bearer : req.cookies?.[COOKIE];
  if (!token) fail(401, 'Authentication required');
  let payload;
  try { payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }); }
  catch { fail(401, 'Invalid or expired token'); }
  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || !user.isActive || user.tokenVersion !== payload.ver) fail(401, 'Session is no longer valid');
  req.user = user;
  next();
}

const allow = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) fail(403, 'You do not have permission for this action');
  next();
};

module.exports = { authenticate, allow };
