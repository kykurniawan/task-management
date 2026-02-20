const { pgTable, varchar, timestamp, jsonb, index } = require('drizzle-orm/pg-core');

const idempotencyKeys = pgTable('idempotency_keys', {
  key: varchar('key', { length: 255 }).primaryKey(),
  operation: varchar('operation', { length: 50 }).notNull(),
  params: jsonb('params').notNull(),
  result: jsonb('result').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  expiresAt: timestamp('expires_at').notNull(),
}, (table) => [
  index('idx_idempotency_expires').on(table.expiresAt),
]);

module.exports = { idempotencyKeys };