import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requireAnyPermission } from '../permission/permission.middleware.js'
import {
  createDocumentRequirementController,
  createEmployeeDocumentController,
  deleteDocumentRequirementController,
  deleteEmployeeDocumentController,
  downloadEmployeeDocumentFileController,
  getEmployeeChecklistController,
  getEmployeeDocumentOptionsController,
  getEmployeeDocumentSummaryController,
  listDocumentRequirementsController,
  listEmployeeDocumentsController,
  updateDocumentRequirementController,
  updateEmployeeDocumentController,
  uploadEmployeeDocumentFile,
  verifyEmployeeDocumentController,
} from './employee-document.controller.js'
import {
  ensureDefaultDocumentRequirements,
  ensureEmployeeDocumentPermissions,
} from './employee-document.service.js'

void ensureEmployeeDocumentPermissions()
void ensureDefaultDocumentRequirements()

const router = Router()
router.use(authenticateToken)

router.get(
  '/options',
  requireAnyPermission('employee_documents.view', 'employee_documents.manage'),
  getEmployeeDocumentOptionsController,
)
router.get(
  '/requirements',
  requireAnyPermission('employee_documents.view', 'employee_documents.manage'),
  listDocumentRequirementsController,
)
router.post(
  '/requirements',
  requireAnyPermission('employee_documents.manage'),
  createDocumentRequirementController,
)
router.patch(
  '/requirements/:id',
  requireAnyPermission('employee_documents.manage'),
  updateDocumentRequirementController,
)
router.delete(
  '/requirements/:id',
  requireAnyPermission('employee_documents.manage'),
  deleteDocumentRequirementController,
)
router.get(
  '/summary',
  requireAnyPermission('employee_documents.view', 'employee_documents.manage'),
  getEmployeeDocumentSummaryController,
)
router.get(
  '/checklist',
  requireAnyPermission('employee_documents.view', 'employee_documents.manage'),
  getEmployeeChecklistController,
)
router.get(
  '/',
  requireAnyPermission('employee_documents.view', 'employee_documents.manage'),
  listEmployeeDocumentsController,
)
router.post(
  '/',
  requireAnyPermission('employee_documents.create', 'employee_documents.manage'),
  uploadEmployeeDocumentFile,
  createEmployeeDocumentController,
)
router.get(
  '/:id/file',
  requireAnyPermission('employee_documents.view', 'employee_documents.manage'),
  downloadEmployeeDocumentFileController,
)
router.patch(
  '/:id',
  requireAnyPermission(
    'employee_documents.edit',
    'employee_documents.create',
    'employee_documents.manage',
  ),
  uploadEmployeeDocumentFile,
  updateEmployeeDocumentController,
)
router.patch(
  '/:id/verify',
  requireAnyPermission('employee_documents.verify', 'employee_documents.manage'),
  verifyEmployeeDocumentController,
)
router.delete(
  '/:id',
  requireAnyPermission(
    'employee_documents.delete',
    'employee_documents.create',
    'employee_documents.manage',
  ),
  deleteEmployeeDocumentController,
)

export default router
