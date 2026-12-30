import type { Response, NextFunction } from 'express'
import { ZodError } from 'zod'
import { extractClientIp } from '../../common/context/request-context.js'
import type { AuthenticatedRequest } from '../auth/auth.middleware.js'
import { getUserPermissions } from '../permission/permission.service.js'
import * as attendanceService from './attendance.service.js'
import { AttendanceServiceError, type AttendanceViewer } from './attendance.service.js'
import {
  attendanceTrackingQuerySchema,
  bulkAttendanceSchema,
  createAttendanceSchema,
  updateAttendanceSchema,
  listAttendanceSchema,
  monthlyAttendanceSchema,
  selfBreakSchema,
  selfPunchSchema,
  selfTodayQuerySchema,
  attendanceIdSchema,
} from './attendance.validation.js'

function decodeHeaderValue(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  try {
    return decodeURIComponent(trimmed)
  } catch {
    return trimmed
  }
}

function extractProxyGeo(req: AuthenticatedRequest): {
  geoAddress: string | null
} {
  const headers = req.headers
  const city =
    decodeHeaderValue(headers['x-vercel-ip-city']) ??
    decodeHeaderValue(headers['cf-ipcity'])
  const region =
    decodeHeaderValue(headers['x-vercel-ip-country-region']) ??
    decodeHeaderValue(headers['cf-region'])
  const country =
    decodeHeaderValue(headers['x-vercel-ip-country']) ??
    decodeHeaderValue(headers['cf-ipcountry'])

  const parts = [city, region, country].filter((part): part is string => Boolean(part))
  return {
    geoAddress: parts.length > 0 ? parts.join(', ').slice(0, 255) : null,
  }
}

function extractPunchMeta(req: AuthenticatedRequest): attendanceService.PunchRequestMeta {
  const ua = req.headers['user-agent']
  const { geoAddress } = extractProxyGeo(req)
  return {
    ipAddress: extractClientIp(req),
    deviceInfo: typeof ua === 'string' ? ua : null,
    geoAddress,
  }
}

async function attendanceViewer(
  req: AuthenticatedRequest,
): Promise<AttendanceViewer | undefined> {
  if (!req.user) return undefined

  const { permissions } = await getUserPermissions(req.user.id)
  return {
    id: req.user.id,
    role: req.user.role,
    permissions,
  }
}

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

  if (error instanceof AttendanceServiceError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    })
    return
  }

  next(error)
}

export async function listAttendanceController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const input = listAttendanceSchema.parse(req.query)
    const viewer = await attendanceViewer(req)
    const result = await attendanceService.listAttendance(input, viewer)

    res.status(200).json({
      success: true,
      data: {
        records: result.records,
        pagination: result.pagination,
        summary: result.summary,
      },
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getAttendanceOptionsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const options = await attendanceService.getAttendanceOptions(await attendanceViewer(req))
    res.status(200).json({
      success: true,
      data: options,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getAttendanceByIdController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = attendanceIdSchema.parse(req.params.id)
    const record = await attendanceService.getAttendanceById(id, await attendanceViewer(req))

    res.status(200).json({
      success: true,
      data: record,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getMonthlyAttendanceController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const input = monthlyAttendanceSchema.parse(req.query)
    const viewer = await attendanceViewer(req)
    const result = await attendanceService.getMonthlyAttendance(input, viewer)

    res.status(200).json({
      success: true,
      data: result,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getSelfTodayController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const viewer = await attendanceViewer(req)
    if (!viewer) {
      res.status(401).json({ success: false, message: 'Authentication required' })
      return
    }
    const query = selfTodayQuerySchema.parse(req.query)
    const data = await attendanceService.getSelfTodayAttendance(query, viewer)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getLiveAttendanceTrackingController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = attendanceTrackingQuerySchema.parse(req.query)
    const viewer = await attendanceViewer(req)
    const data = await attendanceService.getLiveAttendanceTracking(query, viewer)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function selfCheckInController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const viewer = await attendanceViewer(req)
    if (!viewer) {
      res.status(401).json({ success: false, message: 'Authentication required' })
      return
    }
    const input = selfPunchSchema.parse(req.body ?? {})
    const record = await attendanceService.selfCheckIn(input, viewer, extractPunchMeta(req))

    res.status(200).json({
      success: true,
      message: 'Checked in successfully',
      data: record,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function selfBreakStartController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const viewer = await attendanceViewer(req)
    if (!viewer) {
      res.status(401).json({ success: false, message: 'Authentication required' })
      return
    }
    const input = selfBreakSchema.parse(req.body ?? {})
    const record = await attendanceService.selfBreakStart(input, viewer, extractPunchMeta(req))

    res.status(200).json({
      success: true,
      message: 'Break started',
      data: record,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function selfBreakEndController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const viewer = await attendanceViewer(req)
    if (!viewer) {
      res.status(401).json({ success: false, message: 'Authentication required' })
      return
    }
    const input = selfBreakSchema.parse(req.body ?? {})
    const record = await attendanceService.selfBreakEnd(input, viewer, extractPunchMeta(req))

    res.status(200).json({
      success: true,
      message: 'Break ended — work resumed',
      data: record,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function selfCheckOutController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const viewer = await attendanceViewer(req)
    if (!viewer) {
      res.status(401).json({ success: false, message: 'Authentication required' })
      return
    }
    const input = selfPunchSchema.parse(req.body ?? {})
    const record = await attendanceService.selfCheckOut(input, viewer, extractPunchMeta(req))

    res.status(200).json({
      success: true,
      message: 'Checked out successfully',
      data: record,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function saveBulkAttendanceController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const input = bulkAttendanceSchema.parse(req.body)
    const viewer = await attendanceViewer(req)
    const result = await attendanceService.saveBulkAttendance(input, viewer)

    res.status(200).json({
      success: true,
      message: 'Attendance register saved successfully',
      data: result,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function createAttendanceController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const input = createAttendanceSchema.parse(req.body)
    const record = await attendanceService.createAttendance(input, req.user?.id)

    res.status(201).json({
      success: true,
      message: 'Attendance recorded successfully',
      data: record,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function updateAttendanceController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = attendanceIdSchema.parse(req.params.id)
    const input = updateAttendanceSchema.parse(req.body)
    const record = await attendanceService.updateAttendance(id, input, req.user?.id)

    res.status(200).json({
      success: true,
      message: 'Attendance updated successfully',
      data: record,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function deleteAttendanceController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = attendanceIdSchema.parse(req.params.id)
    const result = await attendanceService.deleteAttendance(id, req.user?.id)

    res.status(200).json({
      success: true,
      message: 'Attendance record deleted successfully',
      data: result,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}
