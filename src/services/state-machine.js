const TASK_STATES = require('../domain/task-states');

const TRANSITIONS = {
  [TASK_STATES.NEW]: [TASK_STATES.IN_PROGRESS, TASK_STATES.CANCELLED],
  [TASK_STATES.IN_PROGRESS]: [TASK_STATES.DONE, TASK_STATES.CANCELLED],
  [TASK_STATES.DONE]: [],
  [TASK_STATES.CANCELLED]: []
};

const isValidTransition = (currentState, targetState) =>
  TRANSITIONS[currentState]?.includes(targetState) ?? false;

const getValidTransitions = (currentState) =>
  TRANSITIONS[currentState] ?? [];

module.exports = {
  TRANSITIONS,
  isValidTransition,
  getValidTransitions
};
