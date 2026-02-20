const { ValidationError, NotFoundError, AuthorizationError, ConflictError } = require('../services/task-service');
const { IdempotencyConflictError } = require('../services/idempotency-service');

const getStatusCode = (error) => {
  if (error instanceof ValidationError) {
    return 400;
  }
  if (error instanceof AuthorizationError) {
    return 403;
  }
  if (error instanceof NotFoundError) {
    return 404;
  }
  if (error instanceof ConflictError) {
    return 409;
  }
  if (error instanceof IdempotencyConflictError) {
    return 409;
  }
  return 500;
};

const getErrorCode = (error) => {
  if (error instanceof ValidationError) {
    return 'VALIDATION_ERROR';
  }
  if (error instanceof AuthorizationError) {
    return 'AUTHORIZATION_ERROR';
  }
  if (error instanceof NotFoundError) {
    return 'NOT_FOUND';
  }
  if (error instanceof ConflictError) {
    return 'CONFLICT';
  }
  if (error instanceof IdempotencyConflictError) {
    return 'IDEMPOTENCY_CONFLICT';
  }

  return 'INTERNAL_SERVER_ERROR';
};

const formatErrorResponse = (error, isProduction = false) => {
  const statusCode = getStatusCode(error);
  const errorCode = getErrorCode(error);

  const response = {
    error: {
      code: errorCode,
      message: error.message || 'An error occurred',
      details: {}
    }
  };

  if (error instanceof ValidationError && error.details) {
    response.error.details = error.details;
  }

  if (error instanceof ConflictError && error.details) {
    response.error.details = error.details;
  }

  if (statusCode === 500 && isProduction) {
    response.error.message = 'An internal server error occurred';
    response.error.details = {};
  } else if (statusCode === 500 && !isProduction) {
    response.error.details = {
      stack: error.stack
    };
  }

  return response;
};

const getLogLevel = (error) => {
  const statusCode = getStatusCode(error);

  if (statusCode >= 500) {
    return 'error';
  }
  if (statusCode >= 400) {
    return 'warn';
  }
  return 'info';
};

const logError = (error, req) => {
  const logLevel = getLogLevel(error);
  const statusCode = getStatusCode(error);

  const logData = {
    timestamp: new Date().toISOString(),
    method: req.method,
    path: req.path,
    statusCode,
    errorName: error.name,
    errorMessage: error.message,
    userId: req.user?.id || 'anonymous'
  };

  if (statusCode >= 500) {
    logData.stack = error.stack;
  }

  if (logLevel === 'error') {
    console.error('Error:', logData);
  } else if (logLevel === 'warn') {
    console.warn('Warning:', logData);
  } else {
    console.info('Info:', logData);
  }
};

const errorHandler = (err, req, res, next) => {
  logError(err, req);

  const isProduction = process.env.NODE_ENV === 'production';
  const errorResponse = formatErrorResponse(err, isProduction);
  const statusCode = getStatusCode(err);

  res.status(statusCode).json(errorResponse);
};

module.exports = {
  errorHandler,
  ValidationError,
  NotFoundError,
  AuthorizationError,
  ConflictError,
  IdempotencyConflictError
};