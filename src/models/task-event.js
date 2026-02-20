const { pgTable, uuid, varchar, jsonb, timestamp, index } = require('drizzle-orm/pg-core');

const taskEvents = pgTable('task_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventType: varchar('event_type', { length: 50 }).notNull(),
  taskId: uuid('task_id').notNull(),
  userId: varchar('user_id', { length: 255 }),
  payload: jsonb('payload').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (table) => [
  index('idx_task_events_task_id').on(table.taskId, table.createdAt),
]);

module.exports = { taskEvents };
