const taskRepository = require('../repositories/task-repository');
const eventRepository = require('../repositories/event-repository');
const idempotencyService = require('./idempotency-service');
const stateMachine = require('./state-machine');
const { canPerformOperation } = require('../domain/permissions');
const TASK_STATES = require('../domain/task-states');
const { db } = require('../config/database');

class ValidationError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = 400;
    this.details = details;
  }
}

class NotFoundError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NotFoundError';
    this.statusCode = 404;
  }
}

class AuthorizationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AuthorizationError';
    this.statusCode = 403;
  }
}

class ConflictError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'ConflictError';
    this.statusCode = 409;
    this.details = details;
  }
}

const VALID_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'];

const createTask = async (user, workspaceId, title, priority = 'MEDIUM', idempotencyKey) => {
  if (!title || typeof title !== 'string' || title.trim().length === 0) {
    throw new ValidationError('Title is required and must be a non-empty string', {
      field: 'title',
      message: 'Title is required and must be a non-empty string',
    });
  }

  if (title.trim().length > 120) {
    throw new ValidationError('Title cannot exceed 120 characters', {
      field: 'title',
      message: 'Title cannot exceed 120 characters',
    });
  }

  if (!workspaceId || typeof workspaceId !== 'string') {
    throw new ValidationError('Workspace ID is required', {
      field: 'workspaceId',
      message: 'Workspace ID is required',
    });
  }

  const resolvedPriority = priority || 'MEDIUM';
  if (!VALID_PRIORITIES.includes(resolvedPriority)) {
    throw new ValidationError(`Priority must be one of: ${VALID_PRIORITIES.join(', ')}`, {
      field: 'priority',
    });
  }

  if (idempotencyKey) {
    const existingResult = await idempotencyService.checkIdempotency(
      idempotencyKey,
      'create_task',
      { tenantId: user.tenantId, workspaceId, title }
    );
    if (existingResult) {
      return { task: existingResult, isExisting: true };
    }
  }

  const task = await db.transaction(async (tx) => {
    const newTask = await taskRepository.create(tx, {
      tenantId: user.tenantId,
      workspaceId,
      title: title.trim(),
      priority: resolvedPriority,
      state: TASK_STATES.NEW,
      idempotencyKey: idempotencyKey || null,
    });

    await eventRepository.create(tx, {
      eventType: 'task_created',
      taskId: newTask.id,
      userId: user.id || null,
      payload: { title: newTask.title, state: newTask.state, priority: newTask.priority },
    });

    if (idempotencyKey) {
      await idempotencyService.storeIdempotency(
        tx,
        idempotencyKey,
        'create_task',
        { tenantId: user.tenantId, workspaceId, title },
        newTask
      );
    }
    return newTask;
  });

  return { task, isExisting: false };
};

const assignTask = async (user, workspaceId, taskId, assigneeId, expectedVersion) => {
  if (!taskId || typeof taskId !== 'string') {
    throw new ValidationError('Task ID is required', {
      field: 'taskId',
      message: 'Task ID is required',
    });
  }

  if (!assigneeId || typeof assigneeId !== 'string') {
    throw new ValidationError('assignee_id is required', {
      field: 'assignee_id',
      message: 'assignee_id is required',
    });
  }

  if (!canPerformOperation(user, 'assignTask')) {
    throw new AuthorizationError('Only managers can assign tasks.');
  }

  const task = await taskRepository.findById(taskId);

  if (!task) {
    throw new NotFoundError('Task not found');
  }

  if (task.workspaceId !== workspaceId || task.tenantId !== user.tenantId) {
    throw new NotFoundError('Task not found');
  }

  if (task.state === TASK_STATES.DONE || task.state === TASK_STATES.CANCELLED) {
    throw new ConflictError(
      `Cannot assign task in ${task.state} state`,
      { currentState: task.state }
    );
  }

  if (expectedVersion !== null && expectedVersion !== undefined) {
    if (task.version !== expectedVersion) {
      throw new ConflictError(
        'Version conflict: task has been modified by another request',
        { expectedVersion, currentVersion: task.version }
      );
    }
  }

  const updatedTask = await db.transaction(async (tx) => {
    const updated = await taskRepository.updateWithVersion(tx, taskId, task.version, { assigneeId });

    if (!updated) {
      throw new ConflictError(
        'Version conflict: task has been modified by another request',
        { currentVersion: task.version }
      );
    }

    await eventRepository.create(tx, {
      eventType: 'task_assigned',
      taskId,
      userId: user.id || null,
      payload: { assigneeId, previousAssigneeId: task.assigneeId },
    });

    return updated;
  });

  return updatedTask;
};

const transitionTask = async (user, workspaceId, taskId, targetState, expectedVersion) => {
  if (!taskId || typeof taskId !== 'string') {
    throw new ValidationError('Task ID is required', {
      field: 'taskId',
      message: 'Task ID is required',
    });
  }

  if (!targetState || typeof targetState !== 'string') {
    throw new ValidationError('to_state is required', {
      field: 'to_state',
      message: 'to_state is required',
    });
  }

  const task = await taskRepository.findById(taskId);

  if (!task) {
    throw new NotFoundError('Task not found');
  }

  if (task.workspaceId !== workspaceId || task.tenantId !== user.tenantId) {
    throw new NotFoundError('Task not found');
  }

  if (!stateMachine.isValidTransition(task.state, targetState)) {
    const validTransitions = stateMachine.getValidTransitions(task.state);
    throw new ConflictError(
      `Invalid state transition from '${task.state}' to '${targetState}'`,
      { currentState: task.state, targetState, validTransitions }
    );
  }

  if (!canPerformOperation(user, 'transitionTask', task, targetState)) {
    throw new AuthorizationError('You do not have permission to perform this transition.');
  }

  if (expectedVersion !== null && expectedVersion !== undefined) {
    if (task.version !== expectedVersion) {
      throw new ConflictError(
        'Version conflict: task has been modified by another request',
        { expectedVersion, currentVersion: task.version }
      );
    }
  }

  const updatedTask = await db.transaction(async (tx) => {
    const updated = await taskRepository.updateWithVersion(tx, taskId, task.version, { state: targetState });

    if (!updated) {
      throw new ConflictError(
        'Version conflict: task has been modified by another request',
        { currentVersion: task.version }
      );
    }

    await eventRepository.create(tx, {
      eventType: 'task_state_changed',
      taskId,
      userId: user.id || null,
      payload: { previousState: task.state, newState: targetState },
    });

    return updated;
  });

  return updatedTask;
};

const getTask = async (workspaceId, taskId) => {
  if (!taskId || typeof taskId !== 'string') {
    throw new ValidationError('Task ID is required', {
      field: 'taskId',
      message: 'Task ID is required',
    });
  }

  const task = await taskRepository.findById(taskId);

  if (!task) {
    throw new NotFoundError('Task not found');
  }

  if (task.workspaceId !== workspaceId) {
    throw new NotFoundError('Task not found');
  }

  const auditTrail = await eventRepository.findByTaskId(taskId, 20);

  return { task, auditTrail };
};

const listTasks = async (workspaceId, filters = {}, pagination = {}) => {
  const { state, assigneeId } = filters;
  const { limit = 20, cursor = null } = pagination;
  const validStates = Object.values(TASK_STATES);

  if (state && !validStates.includes(state)) {
    throw new ValidationError('Invalid state filter', {
      field: 'state',
      message: `State must be one of: ${validStates.join(', ')}`,
    });
  }

  const resolvedLimit = Number.isInteger(limit) && limit > 0 && limit <= 100 ? limit : 20;

  const result = await taskRepository.findAll(
    workspaceId,
    { state, assigneeId },
    { limit: resolvedLimit, cursor }
  );

  return { tasks: result.tasks, nextCursor: result.nextCursor, limit: resolvedLimit };
};

const listEvents = async (limit = 50) => {
  const resolvedLimit = Number.isInteger(limit) && limit > 0 && limit <= 200 ? limit : 50;
  const events = await eventRepository.findAll(resolvedLimit);
  return { events };
};

module.exports = {
  createTask,
  assignTask,
  transitionTask,
  getTask,
  listTasks,
  listEvents,
  ValidationError,
  NotFoundError,
  AuthorizationError,
  ConflictError,
};
