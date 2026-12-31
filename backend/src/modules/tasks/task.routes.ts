import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requirePermission } from '../permission/permission.middleware.js'
import {
  createTaskController,
  deleteTaskController,
  getTaskController,
  getFollowUpStatsController,
  getTaskOptionsController,
  getTaskProgressController,
  listTasksController,
  sendManualTaskReminderController,
  updateTaskController,
  updateTaskStatusController,
} from './task.controller.js'
import { ensureTaskPermissions } from './task.service.js'

const router = Router()

void ensureTaskPermissions()

router.use(authenticateToken)

router.post('/', requirePermission('tasks.create'), createTaskController)
router.get('/', requirePermission('tasks.view'), listTasksController)
router.get('/options', requirePermission('tasks.view'), getTaskOptionsController)
router.get('/progress', requirePermission('tasks.viewAll'), getTaskProgressController)
router.get('/follow-up-stats', requirePermission('tasks.view'), getFollowUpStatsController)
router.get('/:id', requirePermission('tasks.view'), getTaskController)
router.post(
  '/:id/remind',
  requirePermission('tasks.edit'),
  sendManualTaskReminderController,
)
router.patch('/:id', requirePermission('tasks.edit'), updateTaskController)
router.patch(
  '/:id/status',
  requirePermission('tasks.edit'),
  updateTaskStatusController,
)
router.delete('/:id', requirePermission('tasks.delete'), deleteTaskController)

export default router