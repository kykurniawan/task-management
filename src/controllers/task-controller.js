const taskService = require('../services/task-service');

const createTask = async (req, res, next) => {
  try {
    const { workspaceId } = req.params;
    const { title, priority } = req.body;
    const idempotencyKey = req.headers['idempotency-key'] || null;
    const result = await taskService.createTask(req.user, workspaceId, title, priority, idempotencyKey);
    const statusCode = result.isExisting ? 200 : 201;
    res.status(statusCode).json(result.task);
  } catch (error) {
    next(error);
  }
};

const assignTask = async (req, res, next) => {
  try {
    const { workspaceId, taskId } = req.params;
    const { assignee_id: assigneeId } = req.body;
    const expectedVersion = req.headers['if-match-version']
      ? parseInt(req.headers['if-match-version'], 10)
      : null;
    const task = await taskService.assignTask(req.user, workspaceId, taskId, assigneeId, expectedVersion);
    res.status(200).json(task);
  } catch (error) {
    next(error);
  }
};

const transitionTask = async (req, res, next) => {
  try {
    const { workspaceId, taskId } = req.params;
    const { to_state: targetState } = req.body;
    const expectedVersion = req.headers['if-match-version']
      ? parseInt(req.headers['if-match-version'], 10)
      : null;
    const task = await taskService.transitionTask(req.user, workspaceId, taskId, targetState, expectedVersion);
    res.status(200).json(task);
  } catch (error) {
    next(error);
  }
};

const getTask = async (req, res, next) => {
  try {
    const { workspaceId, taskId } = req.params;
    const result = await taskService.getTask(workspaceId, taskId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

const listTasks = async (req, res, next) => {
  try {
    const { workspaceId } = req.params;
    const filters = {
      state: req.query.state,
      assigneeId: req.query.assignee_id,
    };
    const pagination = {
      limit: req.query.limit ? parseInt(req.query.limit, 10) : 20,
      cursor: req.query.cursor || null,
    };
    if (isNaN(pagination.limit) || pagination.limit < 1) {
      pagination.limit = 20;
    }
    const result = await taskService.listTasks(workspaceId, filters, pagination);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

const listEvents = async (req, res, next) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit, 10) : 50;
    const result = await taskService.listEvents(limit);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createTask,
  assignTask,
  transitionTask,
  getTask,
  listTasks,
  listEvents,
};
