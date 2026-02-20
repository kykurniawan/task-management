const { eq, and, gt, or } = require('drizzle-orm');
const { tasks } = require('../models/task');
const { db } = require('../config/database');

const encodeCursor = (task) =>
  Buffer.from(JSON.stringify({ createdAt: task.createdAt, id: task.id })).toString('base64');

const decodeCursor = (cursor) => {
  try {
    return JSON.parse(Buffer.from(cursor, 'base64').toString('utf8'));
  } catch {
    return null;
  }
};

const create = async (tx, taskData) => {
  const [task] = await tx
    .insert(tasks)
    .values({
      tenantId: taskData.tenantId,
      workspaceId: taskData.workspaceId,
      title: taskData.title,
      priority: taskData.priority || 'MEDIUM',
      state: taskData.state,
      assigneeId: taskData.assigneeId || null,
      version: 1,
      idempotencyKey: taskData.idempotencyKey || null,
    })
    .returning();

  return task;
};

const findById = async (id) => {
  const [task] = await db
    .select()
    .from(tasks)
    .where(eq(tasks.id, id))
    .limit(1);

  return task || null;
};

const update = async (tx, id, updates) => {
  const [task] = await tx
    .update(tasks)
    .set({ ...updates, updatedAt: new Date() })
    .where(eq(tasks.id, id))
    .returning();

  return task;
};

const updateWithVersion = async (tx, id, currentVersion, updates) => {
  const [task] = await tx
    .update(tasks)
    .set({ ...updates, version: currentVersion + 1, updatedAt: new Date() })
    .where(and(eq(tasks.id, id), eq(tasks.version, currentVersion)))
    .returning();

  return task || null;
};

const findAll = async (workspaceId, filters = {}, pagination = {}) => {
  const { state, assigneeId } = filters;
  const { limit = 20, cursor = null } = pagination;

  const conditions = [eq(tasks.workspaceId, workspaceId)];

  if (state) conditions.push(eq(tasks.state, state));
  if (assigneeId) conditions.push(eq(tasks.assigneeId, assigneeId));

  if (cursor) {
    const decoded = decodeCursor(cursor);
    if (decoded) {
      conditions.push(
        or(
          gt(tasks.createdAt, new Date(decoded.createdAt)),
          and(
            eq(tasks.createdAt, new Date(decoded.createdAt)),
            gt(tasks.id, decoded.id)
          )
        )
      );
    }
  }

  const taskList = await db
    .select()
    .from(tasks)
    .where(and(...conditions))
    .limit(limit + 1)
    .orderBy(tasks.createdAt, tasks.id);

  const hasMore = taskList.length > limit;
  const items = hasMore ? taskList.slice(0, limit) : taskList;
  const nextCursor = hasMore ? encodeCursor(items[items.length - 1]) : null;

  return { tasks: items, nextCursor };
};

const findByIdempotencyKey = async (key) => {
  const [task] = await db
    .select()
    .from(tasks)
    .where(eq(tasks.idempotencyKey, key))
    .limit(1);

  return task || null;
};

module.exports = {
  create,
  findById,
  update,
  updateWithVersion,
  findAll,
  findByIdempotencyKey,
};
