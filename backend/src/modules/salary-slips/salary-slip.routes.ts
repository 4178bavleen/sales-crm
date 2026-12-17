import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requireAnyPermission, requirePermission } from '../permission/permission.middleware.js'
import {
  createSalarySlipController,
  deleteSalarySlipController,
  duplicateSalarySlipController,
  generateMonthlyPayrollController,
  getAttendanceSummaryController,
  getEmployeePayrollTrackerController,
  getMyPayrollTrackerController,
  getMySalarySlipByIdController,
  getSalarySlipByIdController,
  getSalarySlipOptionsController,
  getSalarySlipStatsController,
  listMySalarySlipsController,
  listSalarySlipsController,
  syncSalarySlipLopController,
  updateSalarySlipController,
  updateSalarySlipStatusController,
  createMySalarySlipRequestController,
  listMySalarySlipRequestsController,
  cancelMySalarySlipRequestController,
  listSalarySlipRequestsController,
  reviewSalarySlipRequestController,
} from './salary-slip.controller.js'
import { ensureSalarySlipPermissions } from './salary-slip.service.js'

void ensureSalarySlipPermissions()

const router = Router()
router.use(authenticateToken)

// Employee Self-Service Payroll Tracker & Slips
router.get(
  '/my/tracker',
  requireAnyPermission('salary_slips.view_own', 'salary_slips.view'),
  getMyPayrollTrackerController,
)
router.get(
  '/my/requests',
  requireAnyPermission('salary_slips.view_own', 'salary_slips.view'),
  listMySalarySlipRequestsController,
)
router.post(
  '/my/requests',
  requireAnyPermission('salary_slips.view_own', 'salary_slips.view'),
  createMySalarySlipRequestController,
)
router.post(
  '/my/requests/:id/cancel',
  requireAnyPermission('salary_slips.view_own', 'salary_slips.view'),
  cancelMySalarySlipRequestController,
)
router.get(
  '/my',
  requireAnyPermission('salary_slips.view_own', 'salary_slips.view'),
  listMySalarySlipsController,
)
router.get(
  '/my/:id',
  requireAnyPermission('salary_slips.view_own', 'salary_slips.view'),
  getMySalarySlipByIdController,
)

router.get(
  '/options',
  requireAnyPermission('salary_slips.view', 'salary_slips.create', 'salary_slips.edit'),
  getSalarySlipOptionsController,
)
router.get(
  '/attendance-summary',
  requireAnyPermission('salary_slips.view', 'salary_slips.create', 'salary_slips.edit'),
  getAttendanceSummaryController,
)
router.get(
  '/employee-tracker',
  requireAnyPermission('salary_slips.view', 'salary_slips.create', 'salary_slips.edit'),
  getEmployeePayrollTrackerController,
)
router.get('/stats', requirePermission('salary_slips.view'), getSalarySlipStatsController)
router.post(
  '/generate-monthly',
  requirePermission('salary_slips.create'),
  generateMonthlyPayrollController,
)

router.get('/requests', requirePermission('salary_slips.view'), listSalarySlipRequestsController)
router.patch(
  '/requests/:id/review',
  requireAnyPermission('salary_slips.edit', 'salary_slips.issue'),
  reviewSalarySlipRequestController,
)

router.get('/', requirePermission('salary_slips.view'), listSalarySlipsController)
router.post('/', requirePermission('salary_slips.create'), createSalarySlipController)
router.get('/:id', requirePermission('salary_slips.view'), getSalarySlipByIdController)
router.patch('/:id', requirePermission('salary_slips.edit'), updateSalarySlipController)
router.post(
  '/:id/sync-lop',
  requirePermission('salary_slips.edit'),
  syncSalarySlipLopController,
)
router.patch(
  '/:id/status',
  requireAnyPermission('salary_slips.edit', 'salary_slips.issue'),
  updateSalarySlipStatusController,
)
router.post(
  '/:id/duplicate',
  requirePermission('salary_slips.create'),
  duplicateSalarySlipController,
)
router.delete('/:id', requirePermission('salary_slips.delete'), deleteSalarySlipController)

export default router
