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
import {
  createWishTemplateController,
  deleteWishTemplateController,
  listWishTemplateEmployeesController,
  listWishTemplatesController,
  updateWishTemplateController,
  uploadWishEmployeePhotoController,
  uploadWishTemplateImage,
} from './wish-template.controller.js'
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
  '/wish-templates/employees',
  requireAnyPermission('calendar.view', 'calendar.manage'),
  listWishTemplateEmployeesController,
)
router.get(
  '/wish-templates',
  requireAnyPermission('calendar.view', 'calendar.manage'),
  listWishTemplatesController,
)
router.post(
  '/wish-templates/employees/:userId/photo',
  requirePermission('calendar.manage'),
  uploadWishTemplateImage,
  uploadWishEmployeePhotoController,
)
router.post(
  '/wish-templates',
  requirePermission('calendar.manage'),
  uploadWishTemplateImage,
  createWishTemplateController,
)
router.patch(
  '/wish-templates/:id',
  requirePermission('calendar.manage'),
  uploadWishTemplateImage,
  updateWishTemplateController,
)
router.delete(
  '/wish-templates/:id',
  requirePermission('calendar.manage'),
  deleteWishTemplateController,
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
