const { pgTable, uuid, varchar, integer, timestamp, index } = require('drizzle-orm/pg-core');

const tasks = pgTable('tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: varchar('tenant_id', { length: 255 }).notNull(),
  workspaceId: varchar('workspace_id', { length: 255 }).notNull(),
  title: varchar('title', { length: 120 }).notNull(),
  priority: varchar('priority', { length: 20 }).notNull().default('MEDIUM'),
  state: varchar('state', { length: 20 }).notNull(),
  assigneeId: varchar('assignee_id', { length: 255 }),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  idempotencyKey: varchar('idempotency_key', { length: 255 }).unique(),
}, (table) => [
  index('idx_tasks_state').on(table.state),
  index('idx_tasks_assignee').on(table.assigneeId),
  index('idx_tasks_idempotency').on(table.idempotencyKey),
  index('idx_tasks_workspace').on(table.workspaceId),
]);

module.exports = { tasks };
