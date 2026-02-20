const ROLES = require('./roles');
const TASK_STATES = require('./task-states');

const PERMISSIONS = {
  [ROLES.MANAGER]: {
    createTask: true,
    assignTask: true,
    transitionTask: (task, user, targetState) => targetState === TASK_STATES.CANCELLED,
    viewTask: true,
    listTasks: true
  },
  [ROLES.AGENT]: {
    createTask: true,
    assignTask: false,
    transitionTask: (task, user, targetState) => {
      if (!task.assigneeId || task.assigneeId !== user.id) return false;
      return targetState === TASK_STATES.IN_PROGRESS || targetState === TASK_STATES.DONE;
    },
    viewTask: true,
    listTasks: true
  }
};

const canPerformOperation = (user, operation, task = null, targetState = null) => {
  if (!user || !user.role) {
    return false;
  }
  const rolePermissions = PERMISSIONS[user.role];
  if (!rolePermissions) {
    return false;
  }
  const permission = rolePermissions[operation];
  if (permission === undefined) {
    return false;
  }
  if (typeof permission === 'boolean') {
    return permission;
  }
  if (typeof permission === 'function') {
    if (!task) {
      return false;
    }
    return permission(task, user, targetState);
  }
  return false;
}

const hasRole = (user, role) => {
  if (!user) {
    return false;
  }
  return user.role === role;
}

const isManager = (user) => {
  return hasRole(user, ROLES.MANAGER);
}

const isAgent = (user) => {
  return hasRole(user, ROLES.AGENT);
}

module.exports = {
  PERMISSIONS,
  canPerformOperation,
  hasRole,
  isManager,
  isAgent
};
