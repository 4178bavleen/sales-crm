import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requireAnyPermission } from '../permission/permission.middleware.js'
import {
  listAttendanceController,
  getMonthlyAttendanceController,
  getAttendanceOptionsController,
  getAttendanceByIdController,
  selfCheckInController,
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
router.post(
  '/self/check-in',
  requireAnyPermission(...ATTENDANCE_READ_PERMISSIONS),
  selfCheckInController,
)
router.post(
  '/self/check-out',
  requireAnyPermission(...ATTENDANCE_READ_PERMISSIONS),
  selfCheckOutController,
)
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
