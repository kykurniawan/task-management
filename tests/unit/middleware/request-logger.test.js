const { requestLogger } = require('../../../src/middleware/request-logger');

describe('Request Logger Middleware', () => {
  let req, res, next;
  let consoleInfoSpy, consoleWarnSpy, consoleErrorSpy;

  beforeEach(() => {
    req = {
      method: 'GET',
      path: '/api/tasks',
      ip: '127.0.0.1',
      connection: { remoteAddress: '127.0.0.1' }
    };

    res = {
      statusCode: 200,
      json: jest.fn(),
      send: jest.fn()
    };

    next = jest.fn();

    consoleInfoSpy = jest.spyOn(console, 'info').mockImplementation();
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
  });

  afterEach(() => {
    consoleInfoSpy.mockRestore();
    consoleWarnSpy.mockRestore();
    consoleErrorSpy.mockRestore();
    jest.restoreAllMocks();
  });

  describe('Request logging', () => {
    it('should log incoming request with method, path, and anonymous user', () => {
      requestLogger(req, res, next);

      expect(consoleInfoSpy).toHaveBeenCalledWith(
        'Incoming request:',
        expect.objectContaining({
          method: 'GET',
          path: '/api/tasks',
          userId: 'anonymous',
          ip: '127.0.0.1'
        })
      );
      expect(next).toHaveBeenCalled();
    });

    it('should log incoming request with authenticated user ID', () => {
      req.user = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        name: 'Test User',
        role: 'member'
      };

      requestLogger(req, res, next);

      expect(consoleInfoSpy).toHaveBeenCalledWith(
        'Incoming request:',
        expect.objectContaining({
          method: 'GET',
          path: '/api/tasks',
          userId: '123e4567-e89b-12d3-a456-426614174000'
        })
      );
    });

    it('should log different HTTP methods', () => {
      const methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];

      methods.forEach(method => {
        jest.clearAllMocks();
        req.method = method;

        requestLogger(req, res, next);

        expect(consoleInfoSpy).toHaveBeenCalledWith(
          'Incoming request:',
          expect.objectContaining({
            method: method
          })
        );
      });
    });

    it('should include timestamp in request log', () => {
      requestLogger(req, res, next);

      expect(consoleInfoSpy).toHaveBeenCalledWith(
        'Incoming request:',
        expect.objectContaining({
          timestamp: expect.any(String)
        })
      );
    });
  });

  describe('Response logging', () => {
    it('should log successful response (2xx) with info level', () => {
      res.statusCode = 200;
      requestLogger(req, res, next);

      // Trigger response logging by calling res.json
      res.json({ success: true });

      expect(consoleInfoSpy).toHaveBeenCalledWith(
        'Request completed:',
        expect.objectContaining({
          method: 'GET',
          path: '/api/tasks',
          statusCode: 200,
          duration: expect.stringMatching(/^\d+ms$/),
          userId: 'anonymous'
        })
      );
    });

    it('should log client error (4xx) with warn level', () => {
      res.statusCode = 404;
      requestLogger(req, res, next);

      // Trigger response logging by calling res.json
      res.json({ error: 'Not found' });

      expect(consoleWarnSpy).toHaveBeenCalledWith(
        'Request completed with warning:',
        expect.objectContaining({
          statusCode: 404,
          duration: expect.stringMatching(/^\d+ms$/)
        })
      );
    });

    it('should log server error (5xx) with error level', () => {
      res.statusCode = 500;
      requestLogger(req, res, next);

      res.json({ error: 'Internal server error' });

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Request completed with error:',
        expect.objectContaining({
          statusCode: 500,
          duration: expect.stringMatching(/^\d+ms$/)
        })
      );
    });

    it('should log response when using res.send', () => {
      res.statusCode = 201;
      requestLogger(req, res, next);

      res.send('Created');

      expect(consoleInfoSpy).toHaveBeenCalledWith(
        'Request completed:',
        expect.objectContaining({
          statusCode: 201,
          duration: expect.stringMatching(/^\d+ms$/)
        })
      );
    });

    it('should include authenticated user ID in response log', () => {
      req.user = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        name: 'Test User',
        role: 'admin'
      };

      res.statusCode = 200;
      requestLogger(req, res, next);

      res.json({ success: true });

      expect(consoleInfoSpy).toHaveBeenCalledWith(
        'Request completed:',
        expect.objectContaining({
          userId: '123e4567-e89b-12d3-a456-426614174000'
        })
      );
    });
  });

  describe('Duration tracking', () => {
    it('should calculate and log request duration', () => {
      const startTime = 1000;
      const endTime = 1250;

      const dateNowSpy = jest.spyOn(Date, 'now');
      dateNowSpy.mockReturnValueOnce(startTime);

      requestLogger(req, res, next);

      dateNowSpy.mockReturnValueOnce(endTime);
      res.json({ success: true });

      expect(consoleInfoSpy).toHaveBeenCalledWith(
        'Request completed:',
        expect.objectContaining({
          duration: '250ms'
        })
      );

      dateNowSpy.mockRestore();
    });

    it('should handle fast requests (< 10ms)', () => {
      const startTime = 1000;
      const endTime = 1005;

      const dateNowSpy = jest.spyOn(Date, 'now');
      dateNowSpy.mockReturnValueOnce(startTime);

      requestLogger(req, res, next);

      dateNowSpy.mockReturnValueOnce(endTime);
      res.json({ success: true });

      expect(consoleInfoSpy).toHaveBeenCalledWith(
        'Request completed:',
        expect.objectContaining({
          duration: '5ms'
        })
      );

      dateNowSpy.mockRestore();
    });

    it('should handle slow requests (> 1000ms)', () => {
      const startTime = 1000;
      const endTime = 2500;

      const dateNowSpy = jest.spyOn(Date, 'now');
      dateNowSpy.mockReturnValueOnce(startTime);

      requestLogger(req, res, next);

      dateNowSpy.mockReturnValueOnce(endTime);
      res.json({ success: true });

      expect(consoleInfoSpy).toHaveBeenCalledWith(
        'Request completed:',
        expect.objectContaining({
          duration: '1500ms'
        })
      );

      dateNowSpy.mockRestore();
    });
  });

  describe('Status code handling', () => {
    const testCases = [
      { statusCode: 200, expectedLevel: 'info', description: '200 OK' },
      { statusCode: 201, expectedLevel: 'info', description: '201 Created' },
      { statusCode: 204, expectedLevel: 'info', description: '204 No Content' },
      { statusCode: 301, expectedLevel: 'info', description: '301 Moved Permanently' },
      { statusCode: 400, expectedLevel: 'warn', description: '400 Bad Request' },
      { statusCode: 401, expectedLevel: 'warn', description: '401 Unauthorized' },
      { statusCode: 403, expectedLevel: 'warn', description: '403 Forbidden' },
      { statusCode: 404, expectedLevel: 'warn', description: '404 Not Found' },
      { statusCode: 409, expectedLevel: 'warn', description: '409 Conflict' },
      { statusCode: 500, expectedLevel: 'error', description: '500 Internal Server Error' },
      { statusCode: 502, expectedLevel: 'error', description: '502 Bad Gateway' },
      { statusCode: 503, expectedLevel: 'error', description: '503 Service Unavailable' }
    ];

    testCases.forEach(({ statusCode, expectedLevel, description }) => {
      it(`should log ${description} with ${expectedLevel} level`, () => {
        res.statusCode = statusCode;
        requestLogger(req, res, next);
        res.json({ test: true });

        if (expectedLevel === 'info') {
          expect(consoleInfoSpy).toHaveBeenCalledWith(
            'Request completed:',
            expect.objectContaining({ statusCode })
          );
        } else if (expectedLevel === 'warn') {
          expect(consoleWarnSpy).toHaveBeenCalledWith(
            'Request completed with warning:',
            expect.objectContaining({ statusCode })
          );
        } else if (expectedLevel === 'error') {
          expect(consoleErrorSpy).toHaveBeenCalledWith(
            'Request completed with error:',
            expect.objectContaining({ statusCode })
          );
        }
      });
    });
  });

  describe('Middleware chain', () => {
    it('should call next() to continue middleware chain', () => {
      requestLogger(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
    });

    it('should not block request processing', () => {
      requestLogger(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(typeof res.json).toBe('function');
      expect(typeof res.send).toBe('function');
    });
  });

  describe('Edge cases', () => {
    it('should handle missing IP address', () => {
      delete req.ip;
      delete req.connection;

      requestLogger(req, res, next);

      expect(consoleInfoSpy).toHaveBeenCalledWith(
        'Incoming request:',
        expect.objectContaining({
          method: 'GET',
          path: '/api/tasks',
          userId: 'anonymous'
        })
      );
    });

    it('should handle missing path', () => {
      req.path = undefined;

      requestLogger(req, res, next);

      expect(consoleInfoSpy).toHaveBeenCalledWith(
        'Incoming request:',
        expect.objectContaining({
          path: undefined
        })
      );
    });

    it('should preserve original res.json functionality', () => {
      const originalJsonMock = jest.fn();
      res.json = originalJsonMock;

      requestLogger(req, res, next);

      const testData = { test: 'data' };
      res.json(testData);

      expect(originalJsonMock).toHaveBeenCalledWith(testData);
    });

    it('should preserve original res.send functionality', () => {
      const originalSendMock = jest.fn();
      res.send = originalSendMock;

      requestLogger(req, res, next);

      const testData = 'test data';
      res.send(testData);

      expect(originalSendMock).toHaveBeenCalledWith(testData);
    });
  });
});
