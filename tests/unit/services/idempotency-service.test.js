jest.mock('../../../src/config/database', () => ({
  db: {},
  queryClient: {},
  testConnection: jest.fn(),
  closeConnection: jest.fn(),
}));

jest.mock('../../../src/repositories/idempotency-repository');

const idempotencyService = require('../../../src/services/idempotency-service');
const idempotencyRepository = require('../../../src/repositories/idempotency-repository');

describe('Idempotency Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('checkIdempotency', () => {
    it('should return null when no key is provided', async () => {
      const result = await idempotencyService.checkIdempotency(null, 'create_task', {});
      expect(result).toBeNull();
      expect(idempotencyRepository.findByKey).not.toHaveBeenCalled();
    });

    it('should return null when key does not exist', async () => {
      idempotencyRepository.findByKey.mockResolvedValue(null);

      const result = await idempotencyService.checkIdempotency('key123', 'create_task', { description: 'Test' });
      
      expect(result).toBeNull();
      expect(idempotencyRepository.findByKey).toHaveBeenCalledWith('key123');
    });

    it('should return stored result when key exists with matching params', async () => {
      const storedResult = { id: 'task-123', description: 'Test task' };
      const params = { description: 'Test task' };
      
      idempotencyRepository.findByKey.mockResolvedValue({
        key: 'key123',
        operation: 'create_task',
        params: params,
        result: storedResult,
      });

      const result = await idempotencyService.checkIdempotency('key123', 'create_task', params);
      
      expect(result).toEqual(storedResult);
    });

    it('should throw conflict error when key exists with different operation', async () => {
      idempotencyRepository.findByKey.mockResolvedValue({
        key: 'key123',
        operation: 'assign_task',
        params: { description: 'Test' },
        result: {},
      });

      await expect(
        idempotencyService.checkIdempotency('key123', 'create_task', { description: 'Test' })
      ).rejects.toThrow(idempotencyService.IdempotencyConflictError);
    });

    it('should throw conflict error when key exists with different params', async () => {
      idempotencyRepository.findByKey.mockResolvedValue({
        key: 'key123',
        operation: 'create_task',
        params: { description: 'Original task' },
        result: {},
      });

      await expect(
        idempotencyService.checkIdempotency('key123', 'create_task', { description: 'Different task' })
      ).rejects.toThrow(idempotencyService.IdempotencyConflictError);
    });

    it('should handle nested object params correctly', async () => {
      const params = {
        description: 'Test',
        metadata: {
          priority: 'high',
          tags: ['urgent', 'important']
        }
      };

      idempotencyRepository.findByKey.mockResolvedValue({
        key: 'key123',
        operation: 'create_task',
        params: params,
        result: { id: 'task-123' },
      });

      const result = await idempotencyService.checkIdempotency('key123', 'create_task', params);
      
      expect(result).toEqual({ id: 'task-123' });
    });

    it('should detect differences in nested objects', async () => {
      idempotencyRepository.findByKey.mockResolvedValue({
        key: 'key123',
        operation: 'create_task',
        params: {
          description: 'Test',
          metadata: { priority: 'high' }
        },
        result: {},
      });

      await expect(
        idempotencyService.checkIdempotency('key123', 'create_task', {
          description: 'Test',
          metadata: { priority: 'low' }
        })
      ).rejects.toThrow(idempotencyService.IdempotencyConflictError);
    });
  });

  describe('storeIdempotency', () => {
    it('should return null when no key is provided', async () => {
      const result = await idempotencyService.storeIdempotency({}, null, 'create_task', {}, {});
      expect(result).toBeNull();
      expect(idempotencyRepository.store).not.toHaveBeenCalled();
    });

    it('should store idempotency key with 24 hour expiration', async () => {
      const tx = {};
      const key = 'key123';
      const operation = 'create_task';
      const params = { description: 'Test' };
      const result = { id: 'task-123' };

      const storedRecord = {
        key,
        operation,
        params,
        result,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };

      idempotencyRepository.store.mockResolvedValue(storedRecord);

      const returnedRecord = await idempotencyService.storeIdempotency(tx, key, operation, params, result);

      expect(idempotencyRepository.store).toHaveBeenCalledWith(
        tx,
        key,
        operation,
        params,
        result,
        expect.any(Date)
      );

      // Verify expiration is approximately 24 hours from now
      const expiresAt = idempotencyRepository.store.mock.calls[0][5];
      const expectedExpiration = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const timeDiff = Math.abs(expiresAt.getTime() - expectedExpiration.getTime());
      expect(timeDiff).toBeLessThan(1000); // Within 1 second

      expect(returnedRecord).toEqual(storedRecord);
    });

    it('should pass transaction context to repository', async () => {
      const tx = { transactionId: 'tx-123' };
      idempotencyRepository.store.mockResolvedValue({});

      await idempotencyService.storeIdempotency(tx, 'key123', 'create_task', {}, {});

      expect(idempotencyRepository.store).toHaveBeenCalledWith(
        tx,
        expect.any(String),
        expect.any(String),
        expect.any(Object),
        expect.any(Object),
        expect.any(Date)
      );
    });
  });

  describe('IdempotencyConflictError', () => {
    it('should have correct properties', () => {
      const error = new idempotencyService.IdempotencyConflictError('Test conflict');
      
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe('IdempotencyConflictError');
      expect(error.message).toBe('Test conflict');
      expect(error.statusCode).toBe(409);
    });
  });
});
