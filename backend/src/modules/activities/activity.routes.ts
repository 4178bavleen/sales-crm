import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requireAnyPermission, requirePermission } from '../permission/permission.middleware.js'
import { createActivityController, getActivityController, listActivitiesController } from './activity.controller.js'

const router = Router()
router.use(authenticateToken)
// Allow task-linked updates from users who can work with tasks; controller enforces own-task access.
router.post('/', requireAnyPermission('activities.create', 'tasks.edit', 'tasks.view'), createActivityController)
router.get('/', requireAnyPermission('activities.view', 'tasks.view'), listActivitiesController)
router.get('/:id', requireAnyPermission('activities.view', 'tasks.view'), getActivityController)

export default router
