const express = require('express');
const taskController = require('../controllers/task-controller');
const { authMiddleware } = require('../middleware/auth');
const {
  validateTaskCreation,
  validateTaskAssignment,
  validateStateTransition,
  validateTaskList
} = require('../middleware/validator');

const router = express.Router();

router.post(
  '/workspaces/:workspaceId/tasks',
  authMiddleware,
  validateTaskCreation,
  taskController.createTask
);

router.post(
  '/workspaces/:workspaceId/tasks/:taskId/assign',
  authMiddleware,
  validateTaskAssignment,
  taskController.assignTask
);

router.post(
  '/workspaces/:workspaceId/tasks/:taskId/transition',
  authMiddleware,
  validateStateTransition,
  taskController.transitionTask
);

router.get(
  '/workspaces/:workspaceId/tasks/:taskId',
  authMiddleware,
  taskController.getTask
);

router.get(
  '/workspaces/:workspaceId/tasks',
  authMiddleware,
  validateTaskList,
  taskController.listTasks
);

router.get(
  '/events',
  authMiddleware,
  taskController.listEvents
);

module.exports = router;
