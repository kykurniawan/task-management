const { eq } = require('drizzle-orm');
const { users } = require('../models/user');
const { db } = require('../config/database');

const findById = async (id) => {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, id))
    .limit(1);

  return user || null;
};

const findByRole = async (role) => {
  const userList = await db
    .select()
    .from(users)
    .where(eq(users.role, role))
    .orderBy(users.name);

  return userList;
};

module.exports = {
  findById,
  findByRole,
};