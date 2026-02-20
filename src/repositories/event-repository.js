const { eq, desc } = require('drizzle-orm');
const { taskEvents } = require('../models/task-event');
const { db } = require('../config/database');

const create = async (tx, { eventType, taskId, userId, payload }) => {
  const [event] = await tx.insert(taskEvents).values({
    eventType,
    taskId,
    userId: userId || null,
    payload,
  }).returning();
  return event;
};

const findByTaskId = async (taskId, limit = 20) =>
  await db.select()
    .from(taskEvents)
    .where(eq(taskEvents.taskId, taskId))
    .orderBy(taskEvents.createdAt)
    .limit(limit);

const findAll = async (limit = 50) =>
  await db.select()
    .from(taskEvents)
    .orderBy(desc(taskEvents.createdAt))
    .limit(limit);

module.exports = { create, findByTaskId, findAll };
