const taskRepository = require('../../../src/repositories/task-repository');
const { db } = require('../../../src/config/database');
const { tasks } = require('../../../src/models/task');
const TASK_STATES = require('../../../src/domain/task-states');

jest.mock('../../../src/config/database', () => ({
  db: {
    select: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
  },
}));

describe('Task Repository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    test('should create a new task with all required fields', async () => {
      const mockTx = { insert: jest.fn() };

      const taskData = {
        tenantId: 'tenant-abc',
        workspaceId: 'workspace-456',
        title: 'Follow up customer',
        priority: 'MEDIUM',
        state: TASK_STATES.NEW,
        idempotencyKey: 'key-123',
      };

      const expectedTask = {
        id: 'task-uuid',
        ...taskData,
        assigneeId: null,
        version: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockTx.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([expectedTask]),
        }),
      });

      const result = await taskRepository.create(mockTx, taskData);

      expect(mockTx.insert).toHaveBeenCalledWith(tasks);
      expect(result).toEqual(expectedTask);
    });

    test('should create task without idempotency key', async () => {
      const mockTx = { insert: jest.fn() };

      const taskData = {
        tenantId: 'tenant-abc',
        workspaceId: 'workspace-456',
        title: 'Test task',
        priority: 'LOW',
        state: TASK_STATES.NEW,
      };

      const expectedTask = { id: 'task-uuid', ...taskData, idempotencyKey: null, version: 1 };

      mockTx.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([expectedTask]),
        }),
      });

      const result = await taskRepository.create(mockTx, taskData);
      expect(result.idempotencyKey).toBeNull();
    });
  });

  describe('findById', () => {
    test('should return task when found', async () => {
      const mockTask = {
        id: 'task-123',
        title: 'Test task',
        state: TASK_STATES.NEW,
        version: 1,
      };

      db.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([mockTask]),
          }),
        }),
      });

      const result = await taskRepository.findById('task-123');
      expect(result).toEqual(mockTask);
    });

    test('should return null when task not found', async () => {
      db.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await taskRepository.findById('non-existent');
      expect(result).toBeNull();
    });
  });

  describe('update', () => {
    test('should update task state', async () => {
      const mockTx = { update: jest.fn() };

      const updatedTask = {
        id: 'task-123',
        title: 'Test task',
        state: TASK_STATES.IN_PROGRESS,
        version: 1,
      };

      mockTx.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([updatedTask]),
          }),
        }),
      });

      const result = await taskRepository.update(mockTx, 'task-123', { state: TASK_STATES.IN_PROGRESS });
      expect(result).toEqual(updatedTask);
    });

    test('should update task assignee', async () => {
      const mockTx = { update: jest.fn() };

      const updatedTask = { id: 'task-123', title: 'Test task', assigneeId: 'agent-456' };

      mockTx.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([updatedTask]),
          }),
        }),
      });

      const result = await taskRepository.update(mockTx, 'task-123', { assigneeId: 'agent-456' });
      expect(result.assigneeId).toBe('agent-456');
    });
  });

  describe('updateWithVersion', () => {
    test('should update task with version check and increment version', async () => {
      const mockTx = { update: jest.fn() };

      const updatedTask = { id: 'task-123', state: TASK_STATES.IN_PROGRESS, version: 2 };

      mockTx.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([updatedTask]),
          }),
        }),
      });

      const result = await taskRepository.updateWithVersion(mockTx, 'task-123', 1, { state: TASK_STATES.IN_PROGRESS });
      expect(result).toEqual(updatedTask);
    });

    test('should return null when version does not match (conflict)', async () => {
      const mockTx = { update: jest.fn() };

      mockTx.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await taskRepository.updateWithVersion(mockTx, 'task-123', 1, { state: TASK_STATES.IN_PROGRESS });
      expect(result).toBeNull();
    });
  });

  describe('findAll', () => {
    test('should return tasks with nextCursor for workspaceId', async () => {
      const mockTasks = [
        { id: 'task-1', state: TASK_STATES.NEW, createdAt: new Date() },
        { id: 'task-2', state: TASK_STATES.IN_PROGRESS, createdAt: new Date() },
      ];

      db.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue(mockTasks),
            }),
          }),
        }),
      });

      const result = await taskRepository.findAll('workspace-456', {}, { limit: 20, cursor: null });

      expect(result.tasks).toEqual(mockTasks);
      expect(result.nextCursor).toBeNull();
    });

    test('should return nextCursor when there are more results', async () => {
      const lastTask = { id: 'task-20', state: TASK_STATES.NEW, createdAt: new Date() };
      const mockTasks = Array.from({ length: 21 }, (_, i) =>
        i < 20 ? { id: `task-${i}`, createdAt: new Date() } : lastTask
      );

      db.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue(mockTasks),
            }),
          }),
        }),
      });

      const result = await taskRepository.findAll('workspace-456', {}, { limit: 20, cursor: null });

      expect(result.tasks).toHaveLength(20);
      expect(result.nextCursor).not.toBeNull();
    });

    test('should filter tasks by state', async () => {
      const mockTasks = [{ id: 'task-1', state: TASK_STATES.NEW, createdAt: new Date() }];

      db.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue(mockTasks),
            }),
          }),
        }),
      });

      const result = await taskRepository.findAll('workspace-456', { state: TASK_STATES.NEW }, { limit: 20 });
      expect(result.tasks).toEqual(mockTasks);
    });
  });

  describe('findByIdempotencyKey', () => {
    test('should return task when found by idempotency key', async () => {
      const mockTask = { id: 'task-123', title: 'Test task', idempotencyKey: 'key-123' };

      db.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([mockTask]),
          }),
        }),
      });

      const result = await taskRepository.findByIdempotencyKey('key-123');
      expect(result).toEqual(mockTask);
    });

    test('should return null when no task found with idempotency key', async () => {
      db.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await taskRepository.findByIdempotencyKey('non-existent-key');
      expect(result).toBeNull();
    });
  });
});
