const ROLES = require('../domain/roles');

const authMiddleware = (req, res, next) => {
  const tenantId = req.headers['x-tenant-id'];
  const role = req.headers['x-role'];
  const userId = req.headers['x-user-id'];

  if (!tenantId) {
    return res.status(401).json({
      error: {
        code: 'AUTHENTICATION_REQUIRED',
        message: 'X-Tenant-Id header is required'
      }
    });
  }

  if (!role || !Object.values(ROLES).includes(role)) {
    return res.status(401).json({
      error: {
        code: 'INVALID_ROLE',
        message: `X-Role header must be one of: ${Object.values(ROLES).join(', ')}`
      }
    });
  }

  req.user = { id: userId || null, tenantId, role };
  next();
};

module.exports = { authMiddleware };