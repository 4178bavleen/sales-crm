import type { Response, NextFunction } from 'express'
import { ZodError } from 'zod'
import type { AuthenticatedRequest } from '../auth/auth.middleware.js'
import * as leaveService from './leave.service.js'
import { LeaveServiceError } from './leave.service.js'
import {
  applyLeaveSchema,
  listLeavesQuerySchema,
  reviewLeaveSchema,
  leaveIdSchema,
  previewLeaveQuerySchema,
  createLeavePolicySchema,
  updateLeavePolicySchema,
} from './leave.validation.js'

function handleError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    })
    return
  }

  if (error instanceof LeaveServiceError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    })
    return
  }

  next(error)
}

/**
 * GET /api/v1/leaves/my
 */
export async function getMyLeavesController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id
    const query = listLeavesQuerySchema.parse(req.query)
    const result = await leaveService.getMyLeaves(userId, query)

    res.status(200).json({
      success: true,
      data: result,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

/**
 * GET /api/v1/leaves/my/stats
 */
export async function getMyLeaveStatsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id
    const year = req.query.year ? Number(req.query.year) : undefined
    const month = req.query.month ? Number(req.query.month) : undefined
    const stats = await leaveService.getMyLeaveStats(
      userId,
      Number.isFinite(year) ? year : undefined,
      Number.isFinite(month) ? month : undefined
    )

    res.status(200).json({
      success: true,
      data: stats,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

/**
 * GET /api/v1/leaves/my/preview
 */
export async function previewMyLeaveController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id
    const query = previewLeaveQuerySchema.parse(req.query)
    const preview = await leaveService.previewLeaveImpact(userId, query)

    res.status(200).json({
      success: true,
      data: preview,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

/**
 * GET /api/v1/leaves/handover-options
 */
export async function getHandoverOptionsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id
    const employees = await leaveService.getHandoverEmployeeOptions(userId)

    res.status(200).json({
      success: true,
      data: { employees },
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

/**
 * POST /api/v1/leaves/my
 */
export async function applyLeaveController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id
    const input = applyLeaveSchema.parse(req.body)
    const docData = req.file
      ? {
          path: req.file.path,
          name: req.file.originalname,
          mimeType: req.file.mimetype,
        }
      : undefined

    const leave = await leaveService.applyLeave(userId, input, docData)

    res.status(201).json({
      success: true,
      message: 'Leave application submitted successfully',
      data: { leave },
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

/**
 * GET /api/v1/leaves/:id/document
 * View or download the attached document/prescription
 */
export async function viewLeaveDocumentController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leaveId = leaveIdSchema.parse(req.params.id)
    const doc = await leaveService.getLeaveDocument(leaveId, {
      id: req.user!.id,
      role: req.user!.role,
      permissions: req.user!.permissions,
    })

    res.setHeader('Content-Type', doc.documentType)
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.documentName)}"`)
    res.sendFile(doc.filePath)
  } catch (error) {
    handleError(error, res, next)
  }
}

/**
 * POST /api/v1/leaves/my/:id/cancel
 */
export async function cancelMyLeaveController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id
    const leaveId = leaveIdSchema.parse(req.params.id)
    const result = await leaveService.cancelMyLeave(userId, leaveId)

    res.status(200).json({
      success: true,
      message: 'Leave application cancelled successfully',
      data: { leave: result },
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

/**
 * GET /api/v1/leaves
 * Admin / Manager endpoint to list all leave requests
 */
export async function getAllLeavesController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = listLeavesQuerySchema.parse(req.query)
    const result = await leaveService.getAllLeaves(query)

    res.status(200).json({
      success: true,
      data: result,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

/**
 * PATCH /api/v1/leaves/:id/review
 * Admin / Manager endpoint to approve or reject a leave request
 */
export async function reviewLeaveController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const adminId = req.user!.id
    const leaveId = leaveIdSchema.parse(req.params.id)
    const input = reviewLeaveSchema.parse(req.body)
    const result = await leaveService.reviewLeave(adminId, leaveId, input)

    res.status(200).json({
      success: true,
      message: `Leave request has been ${result.status.toLowerCase()} successfully`,
      data: { leave: result },
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

/**
 * GET /api/v1/leaves/policies
 * Returns all configured leave policies.
 */
export async function getLeavePoliciesController(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const policies = await leaveService.getLeavePolicies()
    res.status(200).json({
      success: true,
      data: policies,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

/**
 * GET /api/v1/leaves/policies/active
 * Returns only active leave policies for dropdown selection.
 */
export async function getActiveLeavePoliciesController(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const policies = await leaveService.getActiveLeavePolicies()
    res.status(200).json({
      success: true,
      data: policies,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

/**
 * POST /api/v1/leaves/policies
 * Creates a new leave category / policy.
 */
export async function createLeavePolicyController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = createLeavePolicySchema.parse(req.body)
    const policy = await leaveService.createLeavePolicy(input)
    res.status(201).json({
      success: true,
      message: 'Leave category policy created successfully',
      data: policy,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

/**
 * PATCH /api/v1/leaves/policies/:id
 * Updates an existing leave policy.
 */
export async function updateLeavePolicyController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const policyId = leaveIdSchema.parse(req.params.id)
    const input = updateLeavePolicySchema.parse(req.body)
    const policy = await leaveService.updateLeavePolicy(policyId, input)
    res.status(200).json({
      success: true,
      message: 'Leave category policy updated successfully',
      data: policy,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

/**
 * DELETE /api/v1/leaves/policies/:id
 * Deletes or deactivates a leave policy.
 */
export async function deleteLeavePolicyController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const policyId = leaveIdSchema.parse(req.params.id)
    const result = await leaveService.deleteLeavePolicy(policyId)
    res.status(200).json({
      success: true,
      message: 'Leave category policy removed successfully',
      data: result,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}
