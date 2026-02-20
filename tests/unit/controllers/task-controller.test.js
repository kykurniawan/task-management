jest.mock('../../../src/config/database', () => ({
  db: { transaction: jest.fn() },
  queryClient: {},
  testConnection: jest.fn(),
  closeConnection: jest.fn(),
}));

jest.mock('../../../src/services/task-service');

const taskController = require('../../../src/controllers/task-controller');
const taskService = require('../../../src/services/task-service');

describe('Task Controller', () => {
  let req, res, next;

  beforeEach(() => {
    jest.clearAllMocks();

    req = {
      user: { id: 'agent-123', tenantId: 'tenant-abc', role: 'agent' },
      params: { workspaceId: 'workspace-456' },
      query: {},
      body: {},
      headers: {}
    };

    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };

    next = jest.fn();
  });

  describe('createTask', () => {
    test('should create a new task and return 201 status', async () => {
      const mockTask = {
        id: 'task-123',
        title: 'Test task',
        state: 'NEW',
        version: 1,
      };

      req.body = { title: 'Test task', priority: 'MEDIUM' };
      req.headers['idempotency-key'] = undefined;

      taskService.createTask.mockResolvedValue({ task: mockTask, isExisting: false });

      await taskController.createTask(req, res, next);

      expect(taskService.createTask).toHaveBeenCalledWith(
        req.user,
        'workspace-456',
        'Test task',
        'MEDIUM',
        null
      );
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockTask);
    });

    test('should return 200 for idempotent request', async () => {
      const mockTask = { id: 'task-123', title: 'Test task', state: 'NEW', version: 1 };

      req.body = { title: 'Test task', priority: 'LOW' };
      req.headers['idempotency-key'] = 'my-idempotency-key';

      taskService.createTask.mockResolvedValue({ task: mockTask, isExisting: true });

      await taskController.createTask(req, res, next);

      expect(taskService.createTask).toHaveBeenCalledWith(
        req.user,
        'workspace-456',
        'Test task',
        'LOW',
        'my-idempotency-key'
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });

    test('should call next with error when service throws', async () => {
      req.body = { title: 'Test task' };
      taskService.createTask.mockRejectedValue(new Error('Service error'));

      await taskController.createTask(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(res.status).not.toHaveBeenCalled();
    });
  });

  describe('assignTask', () => {
    test('should assign task and return 200 status', async () => {
      const mockTask = { id: 'task-123', title: 'Test task', state: 'NEW', assigneeId: 'agent-456', version: 2 };

      req.params = { workspaceId: 'workspace-456', taskId: 'task-123' };
      req.body = { assignee_id: 'agent-456' };
      req.headers['if-match-version'] = '1';

      taskService.assignTask.mockResolvedValue(mockTask);

      await taskController.assignTask(req, res, next);

      expect(taskService.assignTask).toHaveBeenCalledWith(
        req.user,
        'workspace-456',
        'task-123',
        'agent-456',
        1
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockTask);
    });

    test('should pass null version when If-Match-Version header absent', async () => {
      const mockTask = { id: 'task-123', version: 2 };

      req.params = { workspaceId: 'workspace-456', taskId: 'task-123' };
      req.body = { assignee_id: 'agent-456' };

      taskService.assignTask.mockResolvedValue(mockTask);

      await taskController.assignTask(req, res, next);

      expect(taskService.assignTask).toHaveBeenCalledWith(
        req.user,
        'workspace-456',
        'task-123',
        'agent-456',
        null
      );
    });

    test('should call next with error when service throws', async () => {
      req.params = { workspaceId: 'workspace-456', taskId: 'task-123' };
      req.body = { assignee_id: 'agent-456' };

      taskService.assignTask.mockRejectedValue(new Error('Authorization error'));

      await taskController.assignTask(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  describe('transitionTask', () => {
    test('should transition task and return 200 status', async () => {
      const mockTask = { id: 'task-123', state: 'IN_PROGRESS', version: 2 };

      req.params = { workspaceId: 'workspace-456', taskId: 'task-123' };
      req.body = { to_state: 'IN_PROGRESS' };
      req.headers['if-match-version'] = '1';

      taskService.transitionTask.mockResolvedValue(mockTask);

      await taskController.transitionTask(req, res, next);

      expect(taskService.transitionTask).toHaveBeenCalledWith(
        req.user,
        'workspace-456',
        'task-123',
        'IN_PROGRESS',
        1
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockTask);
    });

    test('should call next with error when service throws', async () => {
      req.params = { workspaceId: 'workspace-456', taskId: 'task-123' };
      req.body = { to_state: 'DONE' };

      taskService.transitionTask.mockRejectedValue(new Error('Invalid transition'));

      await taskController.transitionTask(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  describe('getTask', () => {
    test('should get task with audit trail and return 200 status', async () => {
      const mockResult = {
        task: { id: 'task-123', title: 'Test task', state: 'NEW', version: 1 },
        auditTrail: [{ eventType: 'task_created', timestamp: new Date() }]
      };

      req.params = { workspaceId: 'workspace-456', taskId: 'task-123' };
      taskService.getTask.mockResolvedValue(mockResult);

      await taskController.getTask(req, res, next);

      expect(taskService.getTask).toHaveBeenCalledWith('workspace-456', 'task-123');
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockResult);
    });

    test('should call next with error when service throws', async () => {
      req.params = { workspaceId: 'workspace-456', taskId: 'task-123' };
      taskService.getTask.mockRejectedValue(new Error('Task not found'));

      await taskController.getTask(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  describe('listTasks', () => {
    test('should list tasks with default pagination', async () => {
      const mockResult = {
        tasks: [{ id: 'task-1', title: 'Task 1' }],
        nextCursor: null,
        limit: 20
      };

      taskService.listTasks.mockResolvedValue(mockResult);

      await taskController.listTasks(req, res, next);

      expect(taskService.listTasks).toHaveBeenCalledWith(
        'workspace-456',
        { state: undefined, assigneeId: undefined },
        { limit: 20, cursor: null }
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockResult);
    });

    test('should list tasks with filters and cursor', async () => {
      const mockResult = { tasks: [], nextCursor: null, limit: 10 };

      req.query = {
        state: 'NEW',
        assignee_id: 'agent-456',
        limit: '10',
        cursor: 'abc123cursor'
      };

      taskService.listTasks.mockResolvedValue(mockResult);

      await taskController.listTasks(req, res, next);

      expect(taskService.listTasks).toHaveBeenCalledWith(
        'workspace-456',
        { state: 'NEW', assigneeId: 'agent-456' },
        { limit: 10, cursor: 'abc123cursor' }
      );
    });

    test('should call next with error when service throws', async () => {
      taskService.listTasks.mockRejectedValue(new Error('Database error'));

      await taskController.listTasks(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  describe('listEvents', () => {
    test('should list events and return 200 status', async () => {
      const mockResult = {
        events: [
          { id: 'evt-1', eventType: 'task_created' },
          { id: 'evt-2', eventType: 'task_assigned' },
        ]
      };

      req.query = { limit: '50' };
      taskService.listEvents.mockResolvedValue(mockResult);

      await taskController.listEvents(req, res, next);

      expect(taskService.listEvents).toHaveBeenCalledWith(50);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockResult);
    });

    test('should use default limit of 50', async () => {
      taskService.listEvents.mockResolvedValue({ events: [] });

      await taskController.listEvents(req, res, next);

      expect(taskService.listEvents).toHaveBeenCalledWith(50);
    });

    test('should call next with error when service throws', async () => {
      taskService.listEvents.mockRejectedValue(new Error('DB error'));

      await taskController.listEvents(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });
});
