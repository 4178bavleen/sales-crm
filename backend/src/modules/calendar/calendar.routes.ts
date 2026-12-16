import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requireAnyPermission, requirePermission } from '../permission/permission.middleware.js'
import {
  createCalendarEventController,
  deleteCalendarEventController,
  getCalendarOverviewController,
  listCalendarEventsController,
  seedStandardHolidaysController,
  updateCalendarEventController,
} from './calendar.controller.js'
import { ensureCalendarPermissions } from './calendar.service.js'

void ensureCalendarPermissions()

const router = Router()
router.use(authenticateToken)

router.get(
  '/overview',
  requireAnyPermission('calendar.view', 'calendar.manage', 'tasks.view', 'meetings.view'),
  getCalendarOverviewController,
)
router.get(
  '/',
  requireAnyPermission('calendar.view', 'calendar.manage', 'tasks.view', 'meetings.view'),
  listCalendarEventsController,
)
router.post('/seed-defaults', requirePermission('calendar.manage'), seedStandardHolidaysController)
router.post('/', requirePermission('calendar.manage'), createCalendarEventController)
router.patch('/:id', requirePermission('calendar.manage'), updateCalendarEventController)
router.delete('/:id', requirePermission('calendar.manage'), deleteCalendarEventController)

export default router
