jest.mock('../../../src/config/database', () => ({
  db: {
    transaction: jest.fn(),
  },
  queryClient: {},
  testConnection: jest.fn(),
  closeConnection: jest.fn(),
}));

jest.mock('../../../src/repositories/task-repository');
jest.mock('../../../src/repositories/event-repository');
jest.mock('../../../src/services/idempotency-service');

const taskService = require('../../../src/services/task-service');
const taskRepository = require('../../../src/repositories/task-repository');
const eventRepository = require('../../../src/repositories/event-repository');
const idempotencyService = require('../../../src/services/idempotency-service');
const { db } = require('../../../src/config/database');
const TASK_STATES = require('../../../src/domain/task-states');

describe('Task Service', () => {
  const agentUser = { id: 'agent-123', tenantId: 'tenant-abc', role: 'agent' };
  const managerUser = { id: 'manager-123', tenantId: 'tenant-abc', role: 'manager' };
  const workspaceId = 'workspace-456';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createTask', () => {
    const title = 'Follow up customer';

    it('should create a task with NEW state', async () => {
      const expectedTask = {
        id: 'task-123',
        tenantId: 'tenant-abc',
        workspaceId,
        title,
        priority: 'MEDIUM',
        state: TASK_STATES.NEW,
        assigneeId: null,
        version: 1,
        idempotencyKey: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      db.transaction.mockImplementation(async (callback) => {
        const tx = {};
        return await callback(tx);
      });

      taskRepository.create.mockResolvedValue(expectedTask);
      eventRepository.create.mockResolvedValue({});
      idempotencyService.checkIdempotency.mockResolvedValue(null);

      const result = await taskService.createTask(agentUser, workspaceId, title);

      expect(result).toEqual({ task: expectedTask, isExisting: false });
      expect(taskRepository.create).toHaveBeenCalledWith(
        expect.any(Object),
        {
          tenantId: 'tenant-abc',
          workspaceId,
          title,
          priority: 'MEDIUM',
          state: TASK_STATES.NEW,
          idempotencyKey: null,
        }
      );
    });

    it('should use provided priority', async () => {
      const expectedTask = {
        id: 'task-123',
        title,
        priority: 'HIGH',
        state: TASK_STATES.NEW,
        version: 1,
      };

      db.transaction.mockImplementation(async (callback) => await callback({}));
      taskRepository.create.mockResolvedValue(expectedTask);
      eventRepository.create.mockResolvedValue({});

      const result = await taskService.createTask(agentUser, workspaceId, title, 'HIGH');

      expect(result.task.priority).toBe('HIGH');
      expect(taskRepository.create).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({ priority: 'HIGH' })
      );
    });

    it('should record task_created audit event', async () => {
      const expectedTask = {
        id: 'task-123',
        title,
        state: TASK_STATES.NEW,
        priority: 'MEDIUM',
      };

      db.transaction.mockImplementation(async (callback) => await callback({}));
      taskRepository.create.mockResolvedValue(expectedTask);
      eventRepository.create.mockResolvedValue({});

      await taskService.createTask(agentUser, workspaceId, title);

      expect(eventRepository.create).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          eventType: 'task_created',
          taskId: expectedTask.id,
          payload: expect.objectContaining({ title: expectedTask.title, state: expectedTask.state }),
        })
      );
    });

    it('should return existing task for idempotent request (requirement #1)', async () => {
      const idempotencyKey = 'key-abc-123';
      const existingTask = {
        id: 'existing-task-123',
        title,
        state: TASK_STATES.NEW,
        version: 1,
      };

      idempotencyService.checkIdempotency.mockResolvedValue(existingTask);

      const result = await taskService.createTask(agentUser, workspaceId, title, 'MEDIUM', idempotencyKey);

      expect(result).toEqual({ task: existingTask, isExisting: true });
      expect(taskRepository.create).not.toHaveBeenCalled();
      expect(eventRepository.create).not.toHaveBeenCalled();
    });

    it('should store idempotency key on new task creation', async () => {
      const idempotencyKey = 'key-xyz-456';
      const expectedTask = {
        id: 'task-123',
        title,
        state: TASK_STATES.NEW,
        version: 1,
      };

      db.transaction.mockImplementation(async (callback) => await callback({}));
      taskRepository.create.mockResolvedValue(expectedTask);
      eventRepository.create.mockResolvedValue({});
      idempotencyService.checkIdempotency.mockResolvedValue(null);
      idempotencyService.storeIdempotency.mockResolvedValue({});

      await taskService.createTask(agentUser, workspaceId, title, 'MEDIUM', idempotencyKey);

      expect(idempotencyService.checkIdempotency).toHaveBeenCalledWith(
        idempotencyKey,
        'create_task',
        { tenantId: 'tenant-abc', workspaceId, title }
      );
      expect(idempotencyService.storeIdempotency).toHaveBeenCalledWith(
        expect.any(Object),
        idempotencyKey,
        'create_task',
        { tenantId: 'tenant-abc', workspaceId, title },
        expectedTask
      );
    });

    it('should throw ValidationError when title is missing', async () => {
      await expect(taskService.createTask(agentUser, workspaceId, '')).rejects.toThrow(taskService.ValidationError);
      await expect(taskService.createTask(agentUser, workspaceId, null)).rejects.toThrow(taskService.ValidationError);
      await expect(taskService.createTask(agentUser, workspaceId, undefined)).rejects.toThrow(taskService.ValidationError);
    });

    it('should throw ValidationError when title exceeds 120 chars', async () => {
      const longTitle = 'x'.repeat(121);
      await expect(taskService.createTask(agentUser, workspaceId, longTitle)).rejects.toThrow(taskService.ValidationError);
    });

    it('should trim title before creating task', async () => {
      const paddedTitle = '  Follow up customer  ';
      const expectedTask = { id: 'task-123', title: 'Follow up customer', state: TASK_STATES.NEW };

      db.transaction.mockImplementation(async (callback) => await callback({}));
      taskRepository.create.mockResolvedValue(expectedTask);
      eventRepository.create.mockResolvedValue({});

      await taskService.createTask(agentUser, workspaceId, paddedTitle);

      expect(taskRepository.create).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({ title: 'Follow up customer' })
      );
    });

    it('should execute all operations within a transaction', async () => {
      db.transaction.mockImplementation(async (callback) => {
        return await callback({ transactionId: 'tx-123' });
      });
      taskRepository.create.mockResolvedValue({ id: 'task-123', title, state: TASK_STATES.NEW });
      eventRepository.create.mockResolvedValue({});

      await taskService.createTask(agentUser, workspaceId, title);

      expect(db.transaction).toHaveBeenCalledTimes(1);
    });
  });

  describe('assignTask', () => {
    const taskId = 'task-456';
    const assigneeId = 'agent-789';

    const existingTask = {
      id: taskId,
      title: 'Test task',
      state: TASK_STATES.NEW,
      tenantId: 'tenant-abc',
      workspaceId,
      assigneeId: null,
      version: 1,
    };

    it('should assign task when user has manager role', async () => {
      const updatedTask = { ...existingTask, assigneeId, version: 2 };

      db.transaction.mockImplementation(async (callback) => await callback({}));
      taskRepository.findById.mockResolvedValue(existingTask);
      taskRepository.updateWithVersion.mockResolvedValue(updatedTask);
      eventRepository.create.mockResolvedValue({});

      const result = await taskService.assignTask(managerUser, workspaceId, taskId, assigneeId, 1);

      expect(result).toEqual(updatedTask);
      expect(taskRepository.updateWithVersion).toHaveBeenCalledWith(
        expect.any(Object),
        taskId,
        1,
        { assigneeId }
      );
    });

    it('should throw AuthorizationError when agent tries to assign task', async () => {
      await expect(
        taskService.assignTask(agentUser, workspaceId, taskId, assigneeId, 1)
      ).rejects.toThrow(taskService.AuthorizationError);

      expect(taskRepository.findById).not.toHaveBeenCalled();
    });

    it('should throw ConflictError on version mismatch (optimistic locking - requirement #4)', async () => {
      const taskWithVersion2 = { ...existingTask, version: 2 };

      taskRepository.findById.mockResolvedValue(taskWithVersion2);

      await expect(
        taskService.assignTask(managerUser, workspaceId, taskId, assigneeId, 1)
      ).rejects.toThrow(taskService.ConflictError);
    });

    it('should throw ConflictError when task version conflict detected in DB', async () => {
      taskRepository.findById.mockResolvedValue(existingTask);
      db.transaction.mockImplementation(async (callback) => await callback({}));
      taskRepository.updateWithVersion.mockResolvedValue(null);

      await expect(
        taskService.assignTask(managerUser, workspaceId, taskId, assigneeId, 1)
      ).rejects.toThrow(taskService.ConflictError);
    });

    it('should throw ConflictError when trying to assign DONE task', async () => {
      const doneTask = { ...existingTask, state: TASK_STATES.DONE };
      taskRepository.findById.mockResolvedValue(doneTask);

      await expect(
        taskService.assignTask(managerUser, workspaceId, taskId, assigneeId, 1)
      ).rejects.toThrow(taskService.ConflictError);
    });

    it('should throw ConflictError when trying to assign CANCELLED task', async () => {
      const cancelledTask = { ...existingTask, state: TASK_STATES.CANCELLED };
      taskRepository.findById.mockResolvedValue(cancelledTask);

      await expect(
        taskService.assignTask(managerUser, workspaceId, taskId, assigneeId, 1)
      ).rejects.toThrow(taskService.ConflictError);
    });

    it('should throw NotFoundError when task does not exist', async () => {
      taskRepository.findById.mockResolvedValue(null);

      await expect(
        taskService.assignTask(managerUser, workspaceId, taskId, assigneeId, 1)
      ).rejects.toThrow(taskService.NotFoundError);
    });

    it('should record task_assigned audit event', async () => {
      const updatedTask = { ...existingTask, assigneeId, version: 2 };

      db.transaction.mockImplementation(async (callback) => await callback({}));
      taskRepository.findById.mockResolvedValue(existingTask);
      taskRepository.updateWithVersion.mockResolvedValue(updatedTask);
      eventRepository.create.mockResolvedValue({});

      await taskService.assignTask(managerUser, workspaceId, taskId, assigneeId, 1);

      expect(eventRepository.create).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          eventType: 'task_assigned',
          taskId,
          userId: managerUser.id,
          payload: expect.objectContaining({ assigneeId, previousAssigneeId: null }),
        })
      );
    });

    it('should skip version check when expectedVersion is null', async () => {
      const updatedTask = { ...existingTask, assigneeId, version: 2 };

      db.transaction.mockImplementation(async (callback) => await callback({}));
      taskRepository.findById.mockResolvedValue(existingTask);
      taskRepository.updateWithVersion.mockResolvedValue(updatedTask);
      eventRepository.create.mockResolvedValue({});

      const result = await taskService.assignTask(managerUser, workspaceId, taskId, assigneeId, null);
      expect(result).toEqual(updatedTask);
    });
  });

  describe('transitionTask', () => {
    const taskId = 'task-456';

    const newTask = {
      id: taskId,
      title: 'Test task',
      state: TASK_STATES.NEW,
      tenantId: 'tenant-abc',
      workspaceId,
      assigneeId: 'agent-123',
      version: 1,
    };

    it('should allow agent to transition their own assigned task NEW to IN_PROGRESS', async () => {
      const updatedTask = { ...newTask, state: TASK_STATES.IN_PROGRESS, version: 2 };

      db.transaction.mockImplementation(async (callback) => await callback({}));
      taskRepository.findById.mockResolvedValue(newTask);
      taskRepository.updateWithVersion.mockResolvedValue(updatedTask);
      eventRepository.create.mockResolvedValue({});

      const result = await taskService.transitionTask(agentUser, workspaceId, taskId, TASK_STATES.IN_PROGRESS, 1);

      expect(result).toEqual(updatedTask);
    });

    it('should allow manager to cancel a task', async () => {
      const updatedTask = { ...newTask, state: TASK_STATES.CANCELLED, version: 2 };

      db.transaction.mockImplementation(async (callback) => await callback({}));
      taskRepository.findById.mockResolvedValue(newTask);
      taskRepository.updateWithVersion.mockResolvedValue(updatedTask);
      eventRepository.create.mockResolvedValue({});

      const result = await taskService.transitionTask(managerUser, workspaceId, taskId, TASK_STATES.CANCELLED, 1);

      expect(result.state).toBe(TASK_STATES.CANCELLED);
    });

    it('should throw ConflictError for invalid transition - requirement #2 (invalid transition returns 409)', async () => {
      const doneTask = { ...newTask, state: TASK_STATES.DONE };
      taskRepository.findById.mockResolvedValue(doneTask);

      await expect(
        taskService.transitionTask(managerUser, workspaceId, taskId, TASK_STATES.NEW, 1)
      ).rejects.toThrow(taskService.ConflictError);
    });

    it('should throw AuthorizationError when agent tries to complete unassigned task - requirement #3', async () => {
      const unassignedTask = { ...newTask, assigneeId: null };
      taskRepository.findById.mockResolvedValue(unassignedTask);

      await expect(
        taskService.transitionTask(agentUser, workspaceId, taskId, TASK_STATES.IN_PROGRESS, 1)
      ).rejects.toThrow(taskService.AuthorizationError);
    });

    it('should throw AuthorizationError when agent tries to complete task assigned to another', async () => {
      const otherTask = { ...newTask, assigneeId: 'other-agent-999' };
      taskRepository.findById.mockResolvedValue(otherTask);

      await expect(
        taskService.transitionTask(agentUser, workspaceId, taskId, TASK_STATES.IN_PROGRESS, 1)
      ).rejects.toThrow(taskService.AuthorizationError);
    });

    it('should throw AuthorizationError when manager tries to move to IN_PROGRESS', async () => {
      taskRepository.findById.mockResolvedValue(newTask);

      await expect(
        taskService.transitionTask(managerUser, workspaceId, taskId, TASK_STATES.IN_PROGRESS, 1)
      ).rejects.toThrow(taskService.AuthorizationError);
    });

    it('should throw ConflictError on version mismatch - requirement #4 (optimistic locking)', async () => {
      const taskWithVersion3 = { ...newTask, version: 3 };
      taskRepository.findById.mockResolvedValue(taskWithVersion3);

      await expect(
        taskService.transitionTask(agentUser, workspaceId, taskId, TASK_STATES.IN_PROGRESS, 1)
      ).rejects.toThrow(taskService.ConflictError);
    });

    it('should record task_state_changed audit event - requirement #5', async () => {
      const updatedTask = { ...newTask, state: TASK_STATES.IN_PROGRESS, version: 2 };

      db.transaction.mockImplementation(async (callback) => await callback({}));
      taskRepository.findById.mockResolvedValue(newTask);
      taskRepository.updateWithVersion.mockResolvedValue(updatedTask);
      eventRepository.create.mockResolvedValue({});

      await taskService.transitionTask(agentUser, workspaceId, taskId, TASK_STATES.IN_PROGRESS, 1);

      expect(eventRepository.create).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          eventType: 'task_state_changed',
          taskId,
          userId: agentUser.id,
          payload: expect.objectContaining({ previousState: TASK_STATES.NEW, newState: TASK_STATES.IN_PROGRESS }),
        })
      );
    });

    it('should throw NotFoundError when task does not exist', async () => {
      taskRepository.findById.mockResolvedValue(null);

      await expect(
        taskService.transitionTask(agentUser, workspaceId, taskId, TASK_STATES.IN_PROGRESS, 1)
      ).rejects.toThrow(taskService.NotFoundError);
    });

    it('should include valid transitions in ConflictError details', async () => {
      const doneTask = { ...newTask, state: TASK_STATES.DONE };
      taskRepository.findById.mockResolvedValue(doneTask);

      try {
        await taskService.transitionTask(managerUser, workspaceId, taskId, TASK_STATES.NEW, 1);
        fail('Should have thrown ConflictError');
      } catch (error) {
        expect(error).toBeInstanceOf(taskService.ConflictError);
        expect(error.details.validTransitions).toEqual([]);
        expect(error.details.currentState).toBe(TASK_STATES.DONE);
      }
    });

    it('should execute all operations within a transaction', async () => {
      const updatedTask = { ...newTask, state: TASK_STATES.IN_PROGRESS, version: 2 };

      db.transaction.mockImplementation(async (callback) => await callback({ transactionId: 'tx-123' }));
      taskRepository.findById.mockResolvedValue(newTask);
      taskRepository.updateWithVersion.mockResolvedValue(updatedTask);
      eventRepository.create.mockResolvedValue({});

      await taskService.transitionTask(agentUser, workspaceId, taskId, TASK_STATES.IN_PROGRESS, 1);

      expect(db.transaction).toHaveBeenCalledTimes(1);
    });
  });

  describe('getTask', () => {
    const taskId = 'task-123';
    const existingTask = {
      id: taskId,
      title: 'Test task',
      state: TASK_STATES.NEW,
      tenantId: 'tenant-abc',
      workspaceId,
      assigneeId: null,
      version: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const auditTrail = [
      {
        id: 'audit-1',
        eventType: 'task_created',
        aggregateId: taskId,
        userId: 'agent-123',
        timestamp: new Date(),
        payload: { title: 'Test task', state: TASK_STATES.NEW },
      },
    ];

    it('should return task with audit trail', async () => {
      taskRepository.findById.mockResolvedValue(existingTask);
      eventRepository.findByTaskId.mockResolvedValue(auditTrail);

      const result = await taskService.getTask(workspaceId, taskId);

      expect(result).toEqual({ task: existingTask, auditTrail });
      expect(eventRepository.findByTaskId).toHaveBeenCalledWith(taskId, 20);
    });

    it('should throw NotFoundError when task does not exist', async () => {
      taskRepository.findById.mockResolvedValue(null);

      await expect(taskService.getTask(workspaceId, taskId)).rejects.toThrow(taskService.NotFoundError);
      expect(eventRepository.findByTaskId).not.toHaveBeenCalled();
    });

    it('should throw ValidationError when taskId is missing', async () => {
      await expect(taskService.getTask(workspaceId, null)).rejects.toThrow(taskService.ValidationError);
      await expect(taskService.getTask(workspaceId, '')).rejects.toThrow(taskService.ValidationError);
    });
  });

  describe('listTasks', () => {
    const mockTasks = [
      { id: 'task-1', title: 'Task 1', state: TASK_STATES.NEW, workspaceId, version: 1 },
      { id: 'task-2', title: 'Task 2', state: TASK_STATES.IN_PROGRESS, workspaceId, assigneeId: 'agent-456', version: 1 },
    ];

    it('should return tasks with cursor pagination', async () => {
      taskRepository.findAll.mockResolvedValue({ tasks: mockTasks, nextCursor: null });

      const result = await taskService.listTasks(workspaceId, {}, { limit: 20, cursor: null });

      expect(result).toEqual({ tasks: mockTasks, nextCursor: null, limit: 20 });
      expect(taskRepository.findAll).toHaveBeenCalledWith(workspaceId, { state: undefined, assigneeId: undefined }, { limit: 20, cursor: null });
    });

    it('should filter by state', async () => {
      taskRepository.findAll.mockResolvedValue({ tasks: [mockTasks[0]], nextCursor: null });

      const result = await taskService.listTasks(workspaceId, { state: TASK_STATES.NEW }, {});

      expect(taskRepository.findAll).toHaveBeenCalledWith(
        workspaceId,
        { state: TASK_STATES.NEW, assigneeId: undefined },
        expect.any(Object)
      );
    });

    it('should return nextCursor when there are more results', async () => {
      const nextCursor = 'base64encodedcursor==';
      taskRepository.findAll.mockResolvedValue({ tasks: mockTasks, nextCursor });

      const result = await taskService.listTasks(workspaceId, {}, { limit: 2, cursor: null });

      expect(result.nextCursor).toBe(nextCursor);
    });

    it('should throw ValidationError for invalid state', async () => {
      await expect(
        taskService.listTasks(workspaceId, { state: 'INVALID' })
      ).rejects.toThrow(taskService.ValidationError);

      expect(taskRepository.findAll).not.toHaveBeenCalled();
    });
  });

  describe('Error classes', () => {
    it('ValidationError should have correct properties', () => {
      const error = new taskService.ValidationError('Test', { field: 'test' });
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe('ValidationError');
      expect(error.statusCode).toBe(400);
    });

    it('NotFoundError should have correct properties', () => {
      const error = new taskService.NotFoundError('Not found');
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe('NotFoundError');
      expect(error.statusCode).toBe(404);
    });

    it('AuthorizationError should have correct properties', () => {
      const error = new taskService.AuthorizationError('Forbidden');
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe('AuthorizationError');
      expect(error.statusCode).toBe(403);
    });

    it('ConflictError should have correct properties', () => {
      const error = new taskService.ConflictError('Conflict', { version: 1 });
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe('ConflictError');
      expect(error.statusCode).toBe(409);
      expect(error.details).toEqual({ version: 1 });
    });
  });
});
