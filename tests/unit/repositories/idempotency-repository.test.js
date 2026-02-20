const idempotencyRepository = require('../../../src/repositories/idempotency-repository');
const { db } = require('../../../src/config/database');
const { idempotencyKeys } = require('../../../src/models/idempotency-key');

jest.mock('../../../src/config/database', () => ({
  db: {
    select: jest.fn(),
    insert: jest.fn(),
    delete: jest.fn(),
  },
}));

describe('Idempotency Repository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('store', () => {
    test('should store idempotency key with all required fields', async () => {
      const mockTx = {
        insert: jest.fn().mockReturnThis(),
      };

      const key = 'idempotency-key-123';
      const operation = 'create_task';
      const params = { description: 'Test task' };
      const result = { id: 'task-123', description: 'Test task' };
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const expectedRecord = {
        key,
        operation,
        params,
        result,
        createdAt: new Date(),
        expiresAt,
      };

      mockTx.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([expectedRecord]),
        }),
      });

      const record = await idempotencyRepository.store(
        mockTx,
        key,
        operation,
        params,
        result,
        expiresAt
      );

      expect(mockTx.insert).toHaveBeenCalledWith(idempotencyKeys);
      expect(record).toEqual(expectedRecord);
      expect(record.key).toBe(key);
      expect(record.operation).toBe(operation);
      expect(record.params).toEqual(params);
      expect(record.result).toEqual(result);
    });

    test('should store idempotency key with complex params and result', async () => {
      const mockTx = {
        insert: jest.fn().mockReturnThis(),
      };

      const key = 'complex-key-456';
      const operation = 'create_task';
      const params = {
        description: 'Complex task',
        metadata: { priority: 'high', tags: ['urgent', 'important'] },
      };
      const result = {
        id: 'task-456',
        description: 'Complex task',
        state: 'pending',
        metadata: params.metadata,
      };
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const expectedRecord = {
        key,
        operation,
        params,
        result,
        createdAt: new Date(),
        expiresAt,
      };

      mockTx.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([expectedRecord]),
        }),
      });

      const record = await idempotencyRepository.store(
        mockTx,
        key,
        operation,
        params,
        result,
        expiresAt
      );

      expect(record.params).toEqual(params);
      expect(record.result).toEqual(result);
    });
  });

  describe('findByKey', () => {
    test('should return record when found by key', async () => {
      const mockRecord = {
        key: 'idempotency-key-123',
        operation: 'create_task',
        params: { description: 'Test task' },
        result: { id: 'task-123', description: 'Test task' },
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };

      db.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([mockRecord]),
          }),
        }),
      });

      const result = await idempotencyRepository.findByKey('idempotency-key-123');

      expect(result).toEqual(mockRecord);
      expect(result.key).toBe('idempotency-key-123');
      expect(result.operation).toBe('create_task');
    });

    test('should return null when key not found', async () => {
      db.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await idempotencyRepository.findByKey('non-existent-key');

      expect(result).toBeNull();
    });

    test('should return record with complex data structures', async () => {
      const mockRecord = {
        key: 'complex-key-789',
        operation: 'create_task',
        params: {
          description: 'Complex task',
          metadata: { priority: 'high', tags: ['urgent'] },
        },
        result: {
          id: 'task-789',
          description: 'Complex task',
          state: 'pending',
        },
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };

      db.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([mockRecord]),
          }),
        }),
      });

      const result = await idempotencyRepository.findByKey('complex-key-789');

      expect(result).toEqual(mockRecord);
      expect(result.params.metadata).toEqual({ priority: 'high', tags: ['urgent'] });
    });
  });

  describe('cleanup', () => {
    test('should remove expired keys and return count', async () => {
      const mockResult = { rowCount: 5 };

      db.delete.mockReturnValue({
        where: jest.fn().mockResolvedValue(mockResult),
      });

      const count = await idempotencyRepository.cleanup();

      expect(db.delete).toHaveBeenCalledWith(idempotencyKeys);
      expect(count).toBe(5);
    });

    test('should return 0 when no expired keys found', async () => {
      const mockResult = { rowCount: 0 };

      db.delete.mockReturnValue({
        where: jest.fn().mockResolvedValue(mockResult),
      });

      const count = await idempotencyRepository.cleanup();

      expect(count).toBe(0);
    });

    test('should handle undefined rowCount', async () => {
      const mockResult = {};

      db.delete.mockReturnValue({
        where: jest.fn().mockResolvedValue(mockResult),
      });

      const count = await idempotencyRepository.cleanup();

      expect(count).toBe(0);
    });

    test('should use current timestamp for comparison', async () => {
      const mockResult = { rowCount: 3 };
      const whereMock = jest.fn().mockResolvedValue(mockResult);

      db.delete.mockReturnValue({
        where: whereMock,
      });

      await idempotencyRepository.cleanup();

      expect(whereMock).toHaveBeenCalled();
      expect(db.delete).toHaveBeenCalledWith(idempotencyKeys);
    });
  });
});
