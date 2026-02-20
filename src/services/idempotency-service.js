const idempotencyRepository = require('../repositories/idempotency-repository');

class IdempotencyConflictError extends Error {
  constructor(message) {
    super(message);
    this.name = 'IdempotencyConflictError';
    this.statusCode = 409;
  }
}

const deepEqual = (obj1, obj2) => {
  if (obj1 === obj2) return true;
  if (obj1 == null || obj2 == null) return obj1 === obj2;
  if (typeof obj1 !== typeof obj2) return false;

  if (Array.isArray(obj1) && Array.isArray(obj2)) {
    if (obj1.length !== obj2.length) return false;
    for (let i = 0; i < obj1.length; i++) {
      if (!deepEqual(obj1[i], obj2[i])) return false;
    }
    return true;
  }

  if (typeof obj1 === 'object' && typeof obj2 === 'object') {
    const keys1 = Object.keys(obj1);
    const keys2 = Object.keys(obj2);
    if (keys1.length !== keys2.length) return false;
    for (const key of keys1) {
      if (!keys2.includes(key)) return false;
      if (!deepEqual(obj1[key], obj2[key])) return false;
    }
    return true;
  }

  return obj1 === obj2;
};

const checkIdempotency = async (key, operation, params) => {
  if (!key) return null;

  const existingRecord = await idempotencyRepository.findByKey(key);
  if (!existingRecord) return null;

  if (existingRecord.operation !== operation) {
    throw new IdempotencyConflictError(
      `Idempotency key "${key}" was previously used for operation "${existingRecord.operation}" but is now being used for "${operation}"`
    );
  }

  if (!deepEqual(existingRecord.params, params)) {
    throw new IdempotencyConflictError(
      `Idempotency key "${key}" was previously used with different parameters`
    );
  }

  return existingRecord.result;
};

const storeIdempotency = async (tx, key, operation, params, result) => {
  if (!key) return null;

  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + 24);

  return await idempotencyRepository.store(tx, key, operation, params, result, expiresAt);
};

module.exports = {
  checkIdempotency,
  storeIdempotency,
  IdempotencyConflictError,
};
