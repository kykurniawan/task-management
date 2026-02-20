const { pgTable, uuid, varchar, index } = require('drizzle-orm/pg-core');

const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  role: varchar('role', { length: 20 }).notNull(),
}, (table) => [
  index('idx_users_role').on(table.role),
]);

module.exports = { users };