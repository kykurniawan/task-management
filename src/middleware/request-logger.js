const getLogLevel = (statusCode) => {
  if (statusCode >= 500) {
    return 'error';
  }
  if (statusCode >= 400) {
    return 'warn';
  }
  return 'info';
};

const logResponse = (req, res, startTime) => {
  const duration = Date.now() - startTime;
  const statusCode = res.statusCode;
  const logLevel = getLogLevel(statusCode);

  const responseLog = {
    timestamp: new Date().toISOString(),
    method: req.method,
    path: req.path,
    statusCode,
    duration: `${duration}ms`,
    userId: req.user?.id || 'anonymous'
  };

  if (logLevel === 'error') {
    console.error('Request completed with error:', responseLog);
  } else if (logLevel === 'warn') {
    console.warn('Request completed with warning:', responseLog);
  } else {
    console.info('Request completed:', responseLog);
  }
};

const requestLogger = (req, res, next) => {
  const startTime = Date.now();

  const requestLog = {
    timestamp: new Date().toISOString(),
    method: req.method,
    path: req.path,
    userId: req.user?.id || 'anonymous',
    ip: req.ip || req.connection?.remoteAddress
  };

  console.info('Incoming request:', requestLog);

  const originalJson = res.json.bind(res);
  const originalSend = res.send.bind(res);

  res.json = function (body) {
    logResponse(req, res, startTime);
    return originalJson(body);
  };

  res.send = function (body) {
    logResponse(req, res, startTime);
    return originalSend(body);
  };

  next();
};

module.exports = { requestLogger };