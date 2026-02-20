jest.mock('dotenv', () => ({ config: jest.fn() }));

const mockQueryClient = jest.fn();
mockQueryClient.end = jest.fn().mockResolvedValue(undefined);

jest.mock('postgres', () => jest.fn(() => mockQueryClient));
jest.mock('drizzle-orm/postgres-js', () => ({ drizzle: jest.fn(() => ({})) }));

describe('Database Configuration', () => {
  let originalEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    jest.resetModules();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Environment Variable Validation', () => {
    test('should throw error when DATABASE_URL is missing', () => {
      delete process.env.DATABASE_URL;

      expect(() => {
        require('../../../src/config/database');
      }).toThrow('DATABASE_URL environment variable is required');
    });

    test('should not throw error when DATABASE_URL is present', () => {
      process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/testdb';

      expect(() => {
        require('../../../src/config/database');
      }).not.toThrow();
    });
  });

  describe('Module Exports', () => {
    beforeEach(() => {
      process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/testdb';
    });

    test('should export db instance', () => {
      const { db } = require('../../../src/config/database');
      expect(db).toBeDefined();
      expect(typeof db).toBe('object');
    });

    test('should export queryClient', () => {
      const { queryClient } = require('../../../src/config/database');
      expect(queryClient).toBeDefined();
      expect(typeof queryClient).toBe('function');
    });

    test('should export testConnection function', () => {
      const { testConnection } = require('../../../src/config/database');
      expect(typeof testConnection).toBe('function');
    });

    test('should export closeConnection function', () => {
      const { closeConnection } = require('../../../src/config/database');
      expect(typeof closeConnection).toBe('function');
    });
  });

  describe('Connection Functions', () => {
    beforeEach(() => {
      process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/testdb';
      mockQueryClient.mockResolvedValue([{ test: 1 }]);
      mockQueryClient.end.mockResolvedValue(undefined);
    });

    test('testConnection should return true on success', async () => {
      const { testConnection } = require('../../../src/config/database');
      const result = await testConnection();
      expect(result).toBe(true);
    });

    test('testConnection should throw on failure', async () => {
      mockQueryClient.mockRejectedValueOnce(new Error('connection refused'));
      const { testConnection } = require('../../../src/config/database');
      await expect(testConnection()).rejects.toThrow('Database connection failed');
    });

    test('closeConnection should call queryClient.end', async () => {
      const { closeConnection } = require('../../../src/config/database');
      await closeConnection();
      expect(mockQueryClient.end).toHaveBeenCalled();
    });
  });
});
