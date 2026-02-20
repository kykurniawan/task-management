jest.mock('../../../src/services/task-service', () => {
  class ValidationError extends Error {
    constructor(message, details = {}) {
      super(message);
      this.name = 'ValidationError';
      this.details = details;
    }
  }

  class NotFoundError extends Error {
    constructor(message) {
      super(message);
      this.name = 'NotFoundError';
    }
  }

  class AuthorizationError extends Error {
    constructor(message) {
      super(message);
      this.name = 'AuthorizationError';
    }
  }

  class ConflictError extends Error {
    constructor(message, details = {}) {
      super(message);
      this.name = 'ConflictError';
      this.details = details;
    }
  }

  return {
    ValidationError,
    NotFoundError,
    AuthorizationError,
    ConflictError
  };
});

jest.mock('../../../src/services/idempotency-service', () => {
  class IdempotencyConflictError extends Error {
    constructor(message) {
      super(message);
      this.name = 'IdempotencyConflictError';
    }
  }

  return {
    IdempotencyConflictError
  };
});

const {
  errorHandler,
  ValidationError,
  NotFoundError,
  AuthorizationError,
  ConflictError,
  IdempotencyConflictError
} = require('../../../src/middleware/error-handler');

describe('Error Handler Middleware', () => {
  let req, res, next;
  let consoleErrorSpy, consoleWarnSpy;

  beforeEach(() => {
    req = {
      method: 'POST',
      path: '/api/tasks',
      user: { id: 'user-123' }
    };

    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };

    next = jest.fn();

    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();

    delete process.env.NODE_ENV;
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
    consoleWarnSpy.mockRestore();
  });

  describe('ValidationError handling', () => {
    it('should return 400 status code for ValidationError', () => {
      const error = new ValidationError('Invalid input', {
        field: 'description',
        message: 'Description is required'
      });

      errorHandler(error, req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('should format ValidationError with consistent structure', () => {
      const error = new ValidationError('Invalid input', {
        field: 'description',
        message: 'Description is required'
      });

      errorHandler(error, req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          details: {
            field: 'description',
            message: 'Description is required'
          }
        }
      });
    });

    it('should log ValidationError with warn level', () => {
      const error = new ValidationError('Invalid input');

      errorHandler(error, req, res, next);

      expect(consoleWarnSpy).toHaveBeenCalled();
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    });
  });

  describe('NotFoundError handling', () => {
    it('should return 404 status code for NotFoundError', () => {
      const error = new NotFoundError('Task not found');

      errorHandler(error, req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });

    it('should format NotFoundError with consistent structure', () => {
      const error = new NotFoundError('Task not found');

      errorHandler(error, req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        error: {
          code: 'NOT_FOUND',
          message: 'Task not found',
          details: {}
        }
      });
    });

    it('should log NotFoundError with warn level', () => {
      const error = new NotFoundError('Task not found');

      errorHandler(error, req, res, next);

      expect(consoleWarnSpy).toHaveBeenCalled();
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    });
  });

  describe('AuthorizationError handling', () => {
    it('should return 403 status code for AuthorizationError', () => {
      const error = new AuthorizationError('User does not have permission');

      errorHandler(error, req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('should format AuthorizationError with consistent structure', () => {
      const error = new AuthorizationError('User does not have permission');

      errorHandler(error, req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        error: {
          code: 'AUTHORIZATION_ERROR',
          message: 'User does not have permission',
          details: {}
        }
      });
    });

    it('should log AuthorizationError with warn level', () => {
      const error = new AuthorizationError('User does not have permission');

      errorHandler(error, req, res, next);

      expect(consoleWarnSpy).toHaveBeenCalled();
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    });
  });

  describe('IdempotencyConflictError handling', () => {
    it('should return 409 status code for IdempotencyConflictError', () => {
      const error = new IdempotencyConflictError('Idempotency key conflict');

      errorHandler(error, req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
    });

    it('should format IdempotencyConflictError with consistent structure', () => {
      const error = new IdempotencyConflictError('Idempotency key conflict');

      errorHandler(error, req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        error: {
          code: 'IDEMPOTENCY_CONFLICT',
          message: 'Idempotency key conflict',
          details: {}
        }
      });
    });

    it('should log IdempotencyConflictError with warn level', () => {
      const error = new IdempotencyConflictError('Idempotency key conflict');

      errorHandler(error, req, res, next);

      expect(consoleWarnSpy).toHaveBeenCalled();
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    });
  });

  describe('Generic error handling', () => {
    it('should return 500 status code for unknown errors', () => {
      const error = new Error('Something went wrong');

      errorHandler(error, req, res, next);

      expect(res.status).toHaveBeenCalledWith(500);
    });

    it('should format generic error with consistent structure in development', () => {
      process.env.NODE_ENV = 'development';
      const error = new Error('Something went wrong');
      error.stack = 'Error: Something went wrong\n    at test.js:1:1';

      errorHandler(error, req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Something went wrong',
          details: {
            stack: error.stack
          }
        }
      });
    });

    it('should hide error details in production', () => {
      process.env.NODE_ENV = 'production';
      const error = new Error('Database connection failed');
      error.stack = 'Error: Database connection failed\n    at db.js:10:5';

      errorHandler(error, req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An internal server error occurred',
          details: {}
        }
      });
    });

    it('should log generic error with error level', () => {
      const error = new Error('Something went wrong');

      errorHandler(error, req, res, next);

      expect(consoleErrorSpy).toHaveBeenCalled();
      expect(consoleWarnSpy).not.toHaveBeenCalled();
    });
  });

  describe('Error logging', () => {
    it('should log error with timestamp, method, path, and user ID', () => {
      const error = new ValidationError('Invalid input');

      errorHandler(error, req, res, next);

      expect(consoleWarnSpy).toHaveBeenCalled();
      const logCall = consoleWarnSpy.mock.calls[0];
      expect(logCall[0]).toBe('Warning:');
      expect(logCall[1]).toMatchObject({
        method: 'POST',
        path: '/api/tasks',
        statusCode: 400,
        errorName: 'ValidationError',
        errorMessage: 'Invalid input',
        userId: 'user-123'
      });
      expect(logCall[1].timestamp).toBeDefined();
    });

    it('should log anonymous user when no user is attached', () => {
      req.user = undefined;
      const error = new ValidationError('Invalid input');

      errorHandler(error, req, res, next);

      const logCall = consoleWarnSpy.mock.calls[0];
      expect(logCall[1].userId).toBe('anonymous');
    });

    it('should include stack trace for server errors', () => {
      const error = new Error('Database error');
      error.stack = 'Error: Database error\n    at db.js:1:1';

      errorHandler(error, req, res, next);

      expect(consoleErrorSpy).toHaveBeenCalled();
      const logCall = consoleErrorSpy.mock.calls[0];
      expect(logCall[1].stack).toBe(error.stack);
    });

    it('should not include stack trace for client errors', () => {
      const error = new ValidationError('Invalid input');

      errorHandler(error, req, res, next);

      const logCall = consoleWarnSpy.mock.calls[0];
      expect(logCall[1].stack).toBeUndefined();
    });
  });

  describe('Consistent error response format (Requirement 8.5)', () => {
    it('should always include error.code, error.message, and error.details', () => {
      const errors = [
        new ValidationError('Validation failed'),
        new NotFoundError('Not found'),
        new AuthorizationError('Forbidden'),
        new IdempotencyConflictError('Conflict'),
        new Error('Server error')
      ];

      errors.forEach(error => {
        jest.clearAllMocks();
        errorHandler(error, req, res, next);

        const response = res.json.mock.calls[0][0];
        expect(response).toHaveProperty('error');
        expect(response.error).toHaveProperty('code');
        expect(response.error).toHaveProperty('message');
        expect(response.error).toHaveProperty('details');
        expect(typeof response.error.code).toBe('string');
        expect(typeof response.error.message).toBe('string');
        expect(typeof response.error.details).toBe('object');
      });
    });
  });

  describe('HTTP status code mapping (Requirement 8.4)', () => {
    it('should map ValidationError to 400', () => {
      const error = new ValidationError('Invalid');
      errorHandler(error, req, res, next);
      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('should map AuthorizationError to 403', () => {
      const error = new AuthorizationError('Forbidden');
      errorHandler(error, req, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('should map NotFoundError to 404', () => {
      const error = new NotFoundError('Not found');
      errorHandler(error, req, res, next);
      expect(res.status).toHaveBeenCalledWith(404);
    });

    it('should map IdempotencyConflictError to 409', () => {
      const error = new IdempotencyConflictError('Conflict');
      errorHandler(error, req, res, next);
      expect(res.status).toHaveBeenCalledWith(409);
    });

    it('should map unknown errors to 500', () => {
      const error = new Error('Unknown');
      errorHandler(error, req, res, next);
      expect(res.status).toHaveBeenCalledWith(500);
    });
  });
});
