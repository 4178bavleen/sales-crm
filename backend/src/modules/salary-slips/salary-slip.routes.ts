import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requireAnyPermission, requirePermission } from '../permission/permission.middleware.js'
import {
  createSalarySlipController,
  deleteSalarySlipController,
  duplicateSalarySlipController,
  getAttendanceSummaryController,
  getSalarySlipByIdController,
  getSalarySlipOptionsController,
  getSalarySlipStatsController,
  listSalarySlipsController,
  updateSalarySlipController,
  updateSalarySlipStatusController,
} from './salary-slip.controller.js'
import { ensureSalarySlipPermissions } from './salary-slip.service.js'

void ensureSalarySlipPermissions()

const router = Router()
router.use(authenticateToken)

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
router.get('/stats', requirePermission('salary_slips.view'), getSalarySlipStatsController)

router.get('/', requirePermission('salary_slips.view'), listSalarySlipsController)
router.post('/', requirePermission('salary_slips.create'), createSalarySlipController)
router.get('/:id', requirePermission('salary_slips.view'), getSalarySlipByIdController)
router.patch('/:id', requirePermission('salary_slips.edit'), updateSalarySlipController)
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
