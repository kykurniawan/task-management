const {
  validateTaskCreation,
  validateTaskAssignment,
  validateStateTransition,
  validateTaskList,
} = require('../../../src/middleware/validator');

const TASK_STATES = require('../../../src/domain/task-states');

describe('Validation Middleware', () => {
  let req, res, next;

  beforeEach(() => {
    req = { body: {}, query: {}, params: {} };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };
    next = jest.fn();
  });

  describe('validateTaskCreation', () => {
    it('should pass validation with valid task data (title only)', () => {
      req.body = { title: 'Follow up customer' };

      validateTaskCreation(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
      expect(req.body.priority).toBe('MEDIUM');
    });

    it('should pass validation with title and explicit priority', () => {
      req.body = { title: 'Follow up customer', priority: 'HIGH' };

      validateTaskCreation(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.body.priority).toBe('HIGH');
    });

    it('should fail validation when title is missing', () => {
      req.body = {};

      validateTaskCreation(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            code: 'VALIDATION_ERROR',
            details: expect.objectContaining({
              fields: expect.objectContaining({ title: expect.any(Array) })
            })
          })
        })
      );
    });

    it('should fail validation when title exceeds 120 characters', () => {
      req.body = { title: 'x'.repeat(121) };

      validateTaskCreation(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('should fail validation when priority is invalid', () => {
      req.body = { title: 'Test task', priority: 'URGENT' };

      validateTaskCreation(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('should strip unknown fields', () => {
      req.body = { title: 'Test task', unknownField: 'should be removed' };

      validateTaskCreation(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.body).not.toHaveProperty('unknownField');
    });
  });

  describe('validateTaskAssignment', () => {
    it('should pass validation with valid assignee_id', () => {
      req.body = { assignee_id: 'agent-123' };

      validateTaskAssignment(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
    });

    it('should fail validation when assignee_id is missing', () => {
      req.body = {};

      validateTaskAssignment(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            code: 'VALIDATION_ERROR',
            details: expect.objectContaining({
              fields: expect.objectContaining({ assignee_id: expect.any(Array) })
            })
          })
        })
      );
    });
  });

  describe('validateStateTransition', () => {
    it('should pass validation with valid to_state', () => {
      req.body = { to_state: TASK_STATES.IN_PROGRESS };

      validateStateTransition(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
    });

    it('should pass with all valid states', () => {
      const validStates = [TASK_STATES.IN_PROGRESS, TASK_STATES.DONE, TASK_STATES.CANCELLED];

      for (const state of validStates) {
        jest.clearAllMocks();
        req.body = { to_state: state };

        validateStateTransition(req, res, next);

        expect(next).toHaveBeenCalled();
      }
    });

    it('should fail validation when to_state is missing', () => {
      req.body = {};

      validateStateTransition(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            code: 'VALIDATION_ERROR',
            details: expect.objectContaining({
              fields: expect.objectContaining({ to_state: expect.any(Array) })
            })
          })
        })
      );
    });

    it('should fail validation when to_state is invalid', () => {
      req.body = { to_state: 'invalid_state' };

      validateStateTransition(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            code: 'VALIDATION_ERROR',
            details: expect.objectContaining({
              fields: expect.objectContaining({
                to_state: expect.arrayContaining([
                  expect.stringContaining('IN_PROGRESS')
                ])
              })
            })
          })
        })
      );
    });
  });

  describe('validateTaskList', () => {
    it('should pass validation with no query parameters', () => {
      req.query = {};

      validateTaskList(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
      expect(req.query.limit).toBe(20);
    });

    it('should pass validation with valid state filter', () => {
      req.query = { state: TASK_STATES.NEW };

      validateTaskList(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
    });

    it('should pass validation with valid assignee_id filter', () => {
      req.query = { assignee_id: 'agent-123' };

      validateTaskList(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
    });

    it('should pass validation with valid pagination', () => {
      req.query = { limit: '50' };

      validateTaskList(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
      expect(req.query.limit).toBe(50);
    });

    it('should pass validation with cursor', () => {
      req.query = { cursor: 'base64encodedcursor==' };

      validateTaskList(req, res, next);

      expect(next).toHaveBeenCalled();
    });

    it('should fail validation with invalid state', () => {
      req.query = { state: 'invalid_state' };

      validateTaskList(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('should fail validation with limit exceeding maximum', () => {
      req.query = { limit: '200' };

      validateTaskList(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
    });
  });
});
