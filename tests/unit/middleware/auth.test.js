const { authMiddleware } = require('../../../src/middleware/auth');
const ROLES = require('../../../src/domain/roles');

describe('Authentication Middleware', () => {
  let req, res, next;

  beforeEach(() => {
    req = { headers: {} };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };
    next = jest.fn();
  });

  describe('Successful authentication', () => {
    it('should authenticate with X-Tenant-Id and X-Role headers', async () => {
      req.headers['x-tenant-id'] = 'tenant-abc';
      req.headers['x-role'] = 'agent';

      authMiddleware(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.user).toEqual({ id: null, tenantId: 'tenant-abc', role: 'agent' });
      expect(res.status).not.toHaveBeenCalled();
    });

    it('should include X-User-Id in user object when provided', async () => {
      req.headers['x-tenant-id'] = 'tenant-abc';
      req.headers['x-role'] = 'manager';
      req.headers['x-user-id'] = 'user-xyz';

      authMiddleware(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.user).toEqual({ id: 'user-xyz', tenantId: 'tenant-abc', role: 'manager' });
    });

    it('should work with agent role', () => {
      req.headers['x-tenant-id'] = 'tenant-1';
      req.headers['x-role'] = ROLES.AGENT;

      authMiddleware(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.user.role).toBe('agent');
    });

    it('should work with manager role', () => {
      req.headers['x-tenant-id'] = 'tenant-1';
      req.headers['x-role'] = ROLES.MANAGER;

      authMiddleware(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.user.role).toBe('manager');
    });
  });

  describe('Authentication failures', () => {
    it('should return 401 when X-Tenant-Id header is missing', () => {
      req.headers['x-role'] = 'agent';

      authMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          code: 'AUTHENTICATION_REQUIRED',
          message: 'X-Tenant-Id header is required'
        }
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 when X-Role header is missing', () => {
      req.headers['x-tenant-id'] = 'tenant-abc';

      authMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        error: expect.objectContaining({
          code: 'INVALID_ROLE'
        })
      }));
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 when X-Role is an invalid value', () => {
      req.headers['x-tenant-id'] = 'tenant-abc';
      req.headers['x-role'] = 'admin';

      authMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        error: expect.objectContaining({
          code: 'INVALID_ROLE'
        })
      }));
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 when no headers are provided', () => {
      authMiddleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });
  });
});
