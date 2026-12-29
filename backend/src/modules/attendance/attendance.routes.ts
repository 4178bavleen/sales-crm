import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requireAnyPermission } from '../permission/permission.middleware.js'
import {
  listAttendanceController,
  getMonthlyAttendanceController,
  getAttendanceOptionsController,
  getAttendanceByIdController,
  getSelfTodayController,
  getLiveAttendanceTrackingController,
  selfCheckInController,
  selfBreakStartController,
  selfBreakEndController,
  selfCheckOutController,
  saveBulkAttendanceController,
  createAttendanceController,
  updateAttendanceController,
  deleteAttendanceController,
} from './attendance.controller.js'
import { ensureAttendancePermissions } from './attendance.service.js'

void ensureAttendancePermissions()

const router = Router()
router.use(authenticateToken)

const ATTENDANCE_READ_PERMISSIONS = [
  'attendance.view',
  'attendance.viewAll',
  'attendance.manage',
  'attendance.create',
  'attendance.edit',
  'attendance.delete',
]

const ATTENDANCE_TEAM_TRACK_PERMISSIONS = [
  'attendance.viewAll',
  'attendance.manage',
  'attendance.create',
  'attendance.edit',
  'attendance.delete',
]

router.get(
  '/options',
  requireAnyPermission(...ATTENDANCE_READ_PERMISSIONS),
  getAttendanceOptionsController,
)
router.get(
  '/monthly',
  requireAnyPermission(...ATTENDANCE_READ_PERMISSIONS),
  getMonthlyAttendanceController,
)
router.get(
  '/tracking',
  requireAnyPermission(...ATTENDANCE_TEAM_TRACK_PERMISSIONS),
  getLiveAttendanceTrackingController,
)
router.get('/self/today', getSelfTodayController)
router.post('/self/check-in', selfCheckInController)
router.post('/self/break/start', selfBreakStartController)
router.post('/self/break/end', selfBreakEndController)
router.post('/self/check-out', selfCheckOutController)
router.post(
  '/bulk',
  requireAnyPermission('attendance.manage', 'attendance.create', 'attendance.edit', 'attendance.delete'),
  saveBulkAttendanceController,
)
router.get(
  '/:id',
  requireAnyPermission(...ATTENDANCE_READ_PERMISSIONS),
  getAttendanceByIdController,
)
router.get(
  '/',
  requireAnyPermission(...ATTENDANCE_READ_PERMISSIONS),
  listAttendanceController,
)
router.post('/', requireAnyPermission('attendance.manage', 'attendance.create'), createAttendanceController)
router.patch('/:id', requireAnyPermission('attendance.manage', 'attendance.edit'), updateAttendanceController)
router.delete('/:id', requireAnyPermission('attendance.manage', 'attendance.delete'), deleteAttendanceController)

export default router
