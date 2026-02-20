const { eq, lt } = require('drizzle-orm');
const { idempotencyKeys } = require('../models/idempotency-key');
const { db } = require('../config/database');

const store = async (tx, key, operation, params, result, expiresAt) => {
  const [record] = await tx
    .insert(idempotencyKeys)
    .values({ key, operation, params, result, expiresAt })
    .returning();
  return record;
};

const findByKey = async (key) => {
  const [record] = await db
    .select()
    .from(idempotencyKeys)
    .where(eq(idempotencyKeys.key, key))
    .limit(1);
  return record || null;
};

const cleanup = async () => {
  const result = await db
    .delete(idempotencyKeys)
    .where(lt(idempotencyKeys.expiresAt, new Date()));
  return result.rowCount || 0;
};

module.exports = { store, findByKey, cleanup };
