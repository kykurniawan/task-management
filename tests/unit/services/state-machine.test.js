const { isValidTransition, getValidTransitions, TRANSITIONS } = require('../../../src/services/state-machine');
const TASK_STATES = require('../../../src/domain/task-states');

describe('State Machine Service', () => {
  describe('isValidTransition', () => {
    test('should allow NEW to IN_PROGRESS transition', () => {
      expect(isValidTransition(TASK_STATES.NEW, TASK_STATES.IN_PROGRESS)).toBe(true);
    });

    test('should allow NEW to CANCELLED transition', () => {
      expect(isValidTransition(TASK_STATES.NEW, TASK_STATES.CANCELLED)).toBe(true);
    });

    test('should allow IN_PROGRESS to DONE transition', () => {
      expect(isValidTransition(TASK_STATES.IN_PROGRESS, TASK_STATES.DONE)).toBe(true);
    });

    test('should allow IN_PROGRESS to CANCELLED transition', () => {
      expect(isValidTransition(TASK_STATES.IN_PROGRESS, TASK_STATES.CANCELLED)).toBe(true);
    });

    test('should not allow NEW to DONE transition', () => {
      expect(isValidTransition(TASK_STATES.NEW, TASK_STATES.DONE)).toBe(false);
    });

    test('should not allow DONE to any state transition', () => {
      expect(isValidTransition(TASK_STATES.DONE, TASK_STATES.NEW)).toBe(false);
      expect(isValidTransition(TASK_STATES.DONE, TASK_STATES.IN_PROGRESS)).toBe(false);
      expect(isValidTransition(TASK_STATES.DONE, TASK_STATES.CANCELLED)).toBe(false);
    });

    test('should not allow CANCELLED to any state transition', () => {
      expect(isValidTransition(TASK_STATES.CANCELLED, TASK_STATES.NEW)).toBe(false);
      expect(isValidTransition(TASK_STATES.CANCELLED, TASK_STATES.IN_PROGRESS)).toBe(false);
      expect(isValidTransition(TASK_STATES.CANCELLED, TASK_STATES.DONE)).toBe(false);
    });

    test('should return false for invalid current state', () => {
      expect(isValidTransition('invalid_state', TASK_STATES.NEW)).toBe(false);
    });
  });

  describe('getValidTransitions', () => {
    test('should return valid transitions for NEW state', () => {
      const transitions = getValidTransitions(TASK_STATES.NEW);
      expect(transitions).toEqual([TASK_STATES.IN_PROGRESS, TASK_STATES.CANCELLED]);
    });

    test('should return valid transitions for IN_PROGRESS state', () => {
      const transitions = getValidTransitions(TASK_STATES.IN_PROGRESS);
      expect(transitions).toEqual([TASK_STATES.DONE, TASK_STATES.CANCELLED]);
    });

    test('should return empty array for DONE state', () => {
      const transitions = getValidTransitions(TASK_STATES.DONE);
      expect(transitions).toEqual([]);
    });

    test('should return empty array for CANCELLED state', () => {
      const transitions = getValidTransitions(TASK_STATES.CANCELLED);
      expect(transitions).toEqual([]);
    });

    test('should return empty array for invalid state', () => {
      const transitions = getValidTransitions('invalid_state');
      expect(transitions).toEqual([]);
    });
  });

  describe('TRANSITIONS lookup table', () => {
    test('should have entries for all task states', () => {
      expect(TRANSITIONS).toHaveProperty(TASK_STATES.NEW);
      expect(TRANSITIONS).toHaveProperty(TASK_STATES.IN_PROGRESS);
      expect(TRANSITIONS).toHaveProperty(TASK_STATES.DONE);
      expect(TRANSITIONS).toHaveProperty(TASK_STATES.CANCELLED);
    });

    test('should enforce terminal states have no transitions', () => {
      expect(TRANSITIONS[TASK_STATES.DONE]).toHaveLength(0);
      expect(TRANSITIONS[TASK_STATES.CANCELLED]).toHaveLength(0);
    });
  });
});
