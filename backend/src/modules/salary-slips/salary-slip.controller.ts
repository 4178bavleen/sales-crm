import type { Response, NextFunction } from 'express'
import { ZodError } from 'zod'
import type { AuthenticatedRequest } from '../auth/auth.middleware.js'
import {
  createSalarySlip,
  deleteSalarySlip,
  duplicateSalarySlip,
  getEmployeeAttendanceSummary,
  getSalarySlipById,
  getSalarySlipOptions,
  getSalarySlipStats,
  listSalarySlips,
  SalarySlipError,
  updateSalarySlip,
  updateSalarySlipStatus,
} from './salary-slip.service.js'
import {
  attendanceSummaryQuerySchema,
  createSalarySlipSchema,
  salarySlipFilterSchema,
  salarySlipIdSchema,
  updateSalarySlipSchema,
  updateSalarySlipStatusSchema,
} from './salary-slip.validation.js'

function handleSalarySlipError(error: unknown, res: Response, next: NextFunction) {
  if (error instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      })),
    })
    return
  }

  if (error instanceof SalarySlipError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    })
    return
  }

  next(error)
}

export async function getSalarySlipOptionsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const payMonth = req.query.payMonth ? Number(req.query.payMonth) : undefined
    const payYear = req.query.payYear ? Number(req.query.payYear) : undefined
    const data = await getSalarySlipOptions(
      Number.isFinite(payMonth) ? payMonth : undefined,
      Number.isFinite(payYear) ? payYear : undefined,
    )
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleSalarySlipError(error, res, next)
  }
}

export async function getAttendanceSummaryController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = attendanceSummaryQuerySchema.parse(req.query)
    const data = await getEmployeeAttendanceSummary(
      query.employeeId,
      query.payMonth,
      query.payYear,
    )
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleSalarySlipError(error, res, next)
  }
}

export async function getSalarySlipStatsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const payMonth = req.query.payMonth ? Number(req.query.payMonth) : undefined
    const payYear = req.query.payYear ? Number(req.query.payYear) : undefined
    const data = await getSalarySlipStats(
      Number.isFinite(payMonth) ? payMonth : undefined,
      Number.isFinite(payYear) ? payYear : undefined,
    )
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleSalarySlipError(error, res, next)
  }
}

export async function listSalarySlipsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const filters = salarySlipFilterSchema.parse(req.query)
    const result = await listSalarySlips(filters)
    res.status(200).json({ success: true, data: result })
  } catch (error) {
    handleSalarySlipError(error, res, next)
  }
}

export async function getSalarySlipByIdController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = salarySlipIdSchema.parse(req.params.id)
    const data = await getSalarySlipById(id)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleSalarySlipError(error, res, next)
  }
}

export async function createSalarySlipController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const payload = createSalarySlipSchema.parse(req.body)
    const actorId = req.user!.id
    const data = await createSalarySlip(payload, actorId)
    res.status(201).json({ success: true, data })
  } catch (error) {
    handleSalarySlipError(error, res, next)
  }
}

export async function updateSalarySlipController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = salarySlipIdSchema.parse(req.params.id)
    const payload = updateSalarySlipSchema.parse(req.body)
    const actorId = req.user!.id
    const data = await updateSalarySlip(id, payload, actorId)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleSalarySlipError(error, res, next)
  }
}

export async function updateSalarySlipStatusController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = salarySlipIdSchema.parse(req.params.id)
    const payload = updateSalarySlipStatusSchema.parse(req.body)
    const actorId = req.user!.id
    const data = await updateSalarySlipStatus(
      id,
      payload.status,
      payload.reason,
      payload.paymentReference,
      actorId,
    )
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleSalarySlipError(error, res, next)
  }
}

export async function duplicateSalarySlipController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = salarySlipIdSchema.parse(req.params.id)
    const actorId = req.user!.id
    const data = await duplicateSalarySlip(id, actorId)
    res.status(201).json({ success: true, data })
  } catch (error) {
    handleSalarySlipError(error, res, next)
  }
}

export async function deleteSalarySlipController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = salarySlipIdSchema.parse(req.params.id)
    const actorId = req.user!.id
    const data = await deleteSalarySlip(id, actorId)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleSalarySlipError(error, res, next)
  }
}
