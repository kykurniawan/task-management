const {
  PERMISSIONS,
  canPerformOperation,
  hasRole,
  isManager,
  isAgent
} = require('../../../src/domain/permissions');

const ROLES = require('../../../src/domain/roles');
const TASK_STATES = require('../../../src/domain/task-states');

describe('Permissions Module', () => {
  describe('canPerformOperation', () => {
    describe('Manager role permissions', () => {
      const managerUser = { id: 'manager-1', role: ROLES.MANAGER };

      test('should allow manager to create tasks', () => {
        expect(canPerformOperation(managerUser, 'createTask')).toBe(true);
      });

      test('should allow manager to assign tasks', () => {
        expect(canPerformOperation(managerUser, 'assignTask')).toBe(true);
      });

      test('should allow manager to cancel a NEW task', () => {
        const task = { id: 'task-1', assigneeId: null, state: TASK_STATES.NEW };
        expect(canPerformOperation(managerUser, 'transitionTask', task, TASK_STATES.CANCELLED)).toBe(true);
      });

      test('should allow manager to cancel an IN_PROGRESS task', () => {
        const task = { id: 'task-1', assigneeId: 'agent-1', state: TASK_STATES.IN_PROGRESS };
        expect(canPerformOperation(managerUser, 'transitionTask', task, TASK_STATES.CANCELLED)).toBe(true);
      });

      test('should not allow manager to move NEW to IN_PROGRESS', () => {
        const task = { id: 'task-1', assigneeId: null, state: TASK_STATES.NEW };
        expect(canPerformOperation(managerUser, 'transitionTask', task, TASK_STATES.IN_PROGRESS)).toBe(false);
      });

      test('should not allow manager to move IN_PROGRESS to DONE', () => {
        const task = { id: 'task-1', assigneeId: 'agent-1', state: TASK_STATES.IN_PROGRESS };
        expect(canPerformOperation(managerUser, 'transitionTask', task, TASK_STATES.DONE)).toBe(false);
      });

      test('should allow manager to view tasks', () => {
        expect(canPerformOperation(managerUser, 'viewTask')).toBe(true);
      });

      test('should allow manager to list tasks', () => {
        expect(canPerformOperation(managerUser, 'listTasks')).toBe(true);
      });
    });

    describe('Agent role permissions', () => {
      const agentUser = { id: 'agent-1', role: ROLES.AGENT };

      test('should allow agent to create tasks', () => {
        expect(canPerformOperation(agentUser, 'createTask')).toBe(true);
      });

      test('should not allow agent to assign tasks', () => {
        expect(canPerformOperation(agentUser, 'assignTask')).toBe(false);
      });

      test('should allow agent to move NEW to IN_PROGRESS when assigned to them', () => {
        const ownTask = { id: 'task-1', assigneeId: 'agent-1', state: TASK_STATES.NEW };
        expect(canPerformOperation(agentUser, 'transitionTask', ownTask, TASK_STATES.IN_PROGRESS)).toBe(true);
      });

      test('should allow agent to move IN_PROGRESS to DONE when assigned to them', () => {
        const ownTask = { id: 'task-1', assigneeId: 'agent-1', state: TASK_STATES.IN_PROGRESS };
        expect(canPerformOperation(agentUser, 'transitionTask', ownTask, TASK_STATES.DONE)).toBe(true);
      });

      test('should not allow agent to transition task assigned to another user', () => {
        const otherTask = { id: 'task-1', assigneeId: 'other-agent' };
        expect(canPerformOperation(agentUser, 'transitionTask', otherTask, TASK_STATES.IN_PROGRESS)).toBe(false);
      });

      test('should not allow agent to transition unassigned task', () => {
        const unassignedTask = { id: 'task-1', assigneeId: null };
        expect(canPerformOperation(agentUser, 'transitionTask', unassignedTask, TASK_STATES.IN_PROGRESS)).toBe(false);
      });

      test('should not allow agent to cancel a task', () => {
        const ownTask = { id: 'task-1', assigneeId: 'agent-1' };
        expect(canPerformOperation(agentUser, 'transitionTask', ownTask, TASK_STATES.CANCELLED)).toBe(false);
      });

      test('should allow agent to view tasks', () => {
        expect(canPerformOperation(agentUser, 'viewTask')).toBe(true);
      });

      test('should allow agent to list tasks', () => {
        expect(canPerformOperation(agentUser, 'listTasks')).toBe(true);
      });
    });

    describe('Edge cases and validation', () => {
      test('should return false for user without role', () => {
        const userWithoutRole = { id: 'user-1' };
        expect(canPerformOperation(userWithoutRole, 'createTask')).toBe(false);
      });

      test('should return false for null user', () => {
        expect(canPerformOperation(null, 'createTask')).toBe(false);
      });

      test('should return false for undefined user', () => {
        expect(canPerformOperation(undefined, 'createTask')).toBe(false);
      });

      test('should return false for invalid role', () => {
        const invalidUser = { id: 'user-1', role: 'invalid_role' };
        expect(canPerformOperation(invalidUser, 'createTask')).toBe(false);
      });

      test('should return false for unknown operation', () => {
        const managerUser = { id: 'manager-1', role: ROLES.MANAGER };
        expect(canPerformOperation(managerUser, 'unknownOperation')).toBe(false);
      });

      test('should return false for task-specific operation without task', () => {
        const agentUser = { id: 'agent-1', role: ROLES.AGENT };
        expect(canPerformOperation(agentUser, 'transitionTask')).toBe(false);
      });
    });
  });

  describe('hasRole', () => {
    test('should return true when user has the specified role', () => {
      const user = { id: 'user-1', role: ROLES.MANAGER };
      expect(hasRole(user, ROLES.MANAGER)).toBe(true);
    });

    test('should return false when user has a different role', () => {
      const user = { id: 'user-1', role: ROLES.AGENT };
      expect(hasRole(user, ROLES.MANAGER)).toBe(false);
    });

    test('should return false for null user', () => {
      expect(hasRole(null, ROLES.MANAGER)).toBe(false);
    });

    test('should return false for user without role', () => {
      const user = { id: 'user-1' };
      expect(hasRole(user, ROLES.MANAGER)).toBe(false);
    });
  });

  describe('isManager', () => {
    test('should return true for manager user', () => {
      const managerUser = { id: 'manager-1', role: ROLES.MANAGER };
      expect(isManager(managerUser)).toBe(true);
    });

    test('should return false for agent user', () => {
      const agentUser = { id: 'agent-1', role: ROLES.AGENT };
      expect(isManager(agentUser)).toBe(false);
    });

    test('should return false for null user', () => {
      expect(isManager(null)).toBe(false);
    });
  });

  describe('isAgent', () => {
    test('should return true for agent user', () => {
      const agentUser = { id: 'agent-1', role: ROLES.AGENT };
      expect(isAgent(agentUser)).toBe(true);
    });

    test('should return false for manager user', () => {
      const managerUser = { id: 'manager-1', role: ROLES.MANAGER };
      expect(isAgent(managerUser)).toBe(false);
    });

    test('should return false for null user', () => {
      expect(isAgent(null)).toBe(false);
    });
  });

  describe('PERMISSIONS matrix', () => {
    test('should have entries for all roles', () => {
      expect(PERMISSIONS).toHaveProperty(ROLES.AGENT);
      expect(PERMISSIONS).toHaveProperty(ROLES.MANAGER);
    });

    test('should define all required operations for each role', () => {
      const requiredOperations = ['createTask', 'assignTask', 'transitionTask', 'viewTask', 'listTasks'];

      Object.values(ROLES).forEach(role => {
        requiredOperations.forEach(operation => {
          expect(PERMISSIONS[role]).toHaveProperty(operation);
        });
      });
    });

    test('should have agent assignTask permission set to false', () => {
      expect(PERMISSIONS[ROLES.AGENT].assignTask).toBe(false);
    });

    test('should have manager assignTask permission set to true', () => {
      expect(PERMISSIONS[ROLES.MANAGER].assignTask).toBe(true);
    });

    test('should have transitionTask as function for agent role', () => {
      expect(typeof PERMISSIONS[ROLES.AGENT].transitionTask).toBe('function');
    });

    test('should have transitionTask as function for manager role', () => {
      expect(typeof PERMISSIONS[ROLES.MANAGER].transitionTask).toBe('function');
    });
  });
});
