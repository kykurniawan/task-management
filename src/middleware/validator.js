const Joi = require('joi');
const TASK_STATES = require('../domain/task-states');

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'];

const createTaskSchema = Joi.object({
  title: Joi.string()
    .min(1)
    .max(120)
    .required()
    .messages({
      'string.empty': 'Title cannot be empty',
      'string.min': 'Title must be at least 1 character long',
      'string.max': 'Title cannot exceed 120 characters',
      'any.required': 'Title is required'
    }),
  priority: Joi.string()
    .valid(...PRIORITIES)
    .optional()
    .default('MEDIUM')
    .messages({
      'any.only': `Priority must be one of: ${PRIORITIES.join(', ')}`
    })
});

const assignTaskSchema = Joi.object({
  assignee_id: Joi.string()
    .required()
    .messages({
      'any.required': 'assignee_id is required'
    })
});

const transitionTaskSchema = Joi.object({
  to_state: Joi.string()
    .valid(...Object.values(TASK_STATES))
    .required()
    .messages({
      'any.only': `to_state must be one of: ${Object.values(TASK_STATES).join(', ')}`,
      'any.required': 'to_state is required'
    })
});

const listTasksSchema = Joi.object({
  state: Joi.string()
    .valid(...Object.values(TASK_STATES))
    .optional()
    .messages({
      'any.only': `State must be one of: ${Object.values(TASK_STATES).join(', ')}`
    }),
  assignee_id: Joi.string()
    .optional(),
  limit: Joi.number()
    .integer()
    .min(1)
    .max(100)
    .optional()
    .default(20)
    .messages({
      'number.base': 'Limit must be a number',
      'number.integer': 'Limit must be an integer',
      'number.min': 'Limit must be at least 1',
      'number.max': 'Limit cannot exceed 100'
    }),
  cursor: Joi.string()
    .optional()
});

const validate = (schema, source = 'body') => {
  return (req, res, next) => {
    const dataToValidate = req[source];
    const { error, value } = schema.validate(dataToValidate, {
      abortEarly: false,
      stripUnknown: true
    });
    if (error) {
      const fieldErrors = {};
      error.details.forEach(detail => {
        const field = detail.path.join('.');
        if (!fieldErrors[field]) {
          fieldErrors[field] = [];
        }
        fieldErrors[field].push(detail.message);
      });
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: {
            fields: fieldErrors
          }
        }
      });
    }
    req[source] = value;
    next();
  };
}

const validateTaskCreation = validate(createTaskSchema, 'body');
const validateTaskAssignment = validate(assignTaskSchema, 'body');
const validateStateTransition = validate(transitionTaskSchema, 'body');
const validateTaskList = validate(listTasksSchema, 'query');

module.exports = {
  validateTaskCreation,
  validateTaskAssignment,
  validateStateTransition,
  validateTaskList,
  schemas: {
    createTaskSchema,
    assignTaskSchema,
    transitionTaskSchema,
    listTasksSchema
  }
};
