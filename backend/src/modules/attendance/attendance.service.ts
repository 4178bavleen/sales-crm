import { Prisma } from '../../generated/prisma/client.js'
import { prisma } from '../../config/database.js'
import { AppError } from '../../common/errors/AppErrors.js'
import { logAudit } from '../audit/audit.service.js'
import { syncModulePermissions } from '../permission/permission.service.js'
import {
  ATTENDANCE_STATUSES,
  type AttendanceStatus,
  type AttendanceTrackingQueryInput,
  type AttendanceWorkMode,
  type BulkAttendanceInput,
  type CreateAttendanceInput,
  type ListAttendanceInput,
  type MonthlyAttendanceInput,
  type SelfBreakInput,
  type SelfPunchInput,
  type SelfTodayQueryInput,
  type UpdateAttendanceInput,
} from './attendance.validation.js'

export type PunchRequestMeta = {
  ipAddress?: string | null
  deviceInfo?: string | null
  geoAddress?: string | null
}

function resolvePunchGeoAndDevice(
  input: {
    latitude?: number | null
    longitude?: number | null
    address?: string | null
  },
  meta?: PunchRequestMeta,
) {
  const latDec = toGeoDecimal(input.latitude)
  const lngDec = toGeoDecimal(input.longitude)
  const hasGps = latDec !== null && lngDec !== null
  const explicitAddress = input.address?.trim() || null
  const fallbackGeo = meta?.geoAddress?.trim() || null
  const addressVal = explicitAddress
    ? explicitAddress.slice(0, 255)
    : fallbackGeo
    ? (hasGps ? fallbackGeo : `${fallbackGeo} (IP approx.)`).slice(0, 255)
    : null

  return {
    latDec,
    lngDec,
    addressVal,
    ipVal: meta?.ipAddress?.slice(0, 64) || null,
    deviceVal: meta?.deviceInfo?.slice(0, 255) || null,
  }
}

export class AttendanceServiceError extends AppError {
  constructor(message: string, statusCode = 400) {
    super(statusCode, message)
    this.name = 'AttendanceServiceError'
  }
}

export type AttendanceViewer = {
  id: number
  role: string
  permissions?: string[]
}

export type AttendanceSummary = Record<AttendanceStatus, number> & { total: number }
const attendanceLogSelect = {
  id: true,
  attendanceId: true,
  userId: true,
  eventType: true,
  eventAt: true,
  workMode: true,
  latitude: true,
  longitude: true,
  address: true,
  ipAddress: true,
  deviceInfo: true,
  notes: true,
}

const attendanceSelect = {
  id: true,
  userId: true,
  date: true,
  checkIn: true,
  checkOut: true,
  status: true,
  workingMinutes: true,
  breakMinutes: true,
  sessionState: true,
  workMode: true,
  activeSessionAt: true,
  activeBreakAt: true,
  checkInLat: true,
  checkInLng: true,
  checkInAddress: true,
  checkInIp: true,
  checkOutLat: true,
  checkOutLng: true,
  checkOutAddress: true,
  checkOutIp: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  logs: {
    orderBy: [{ eventAt: 'asc' as const }, { id: 'asc' as const }],
    select: attendanceLogSelect,
  },
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      role: { select: { name: true } },
      employeeProfile: {
        select: {
          employeeCode: true,
          avatarPath: true,
          designationTitle: true,
          shiftStart: true,
          shiftEnd: true,
          department: { select: { id: true, name: true } },
        },
      },
    },
  },
}

function toDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`)
}

function toTimeDate(date: string, time: string | null): Date | null {
  if (!time) return null
  const [hour, minute] = time.split(':').map(Number)
  const value = toDate(date)
  value.setUTCHours(hour, minute, 0, 0)
  return value
}

function formatTime(value: Date | string | null): string | null {
  if (!value) return null
  if (typeof value === 'string') return value
  const hour = String(value.getUTCHours()).padStart(2, '0')
  const minute = String(value.getUTCMinutes()).padStart(2, '0')
  return `${hour}:${minute}`
}

function minutesBetween(checkIn: string | null, checkOut: string | null): number {
  if (!checkIn || !checkOut) return 0

  const [inHour, inMinute] = checkIn.split(':').map(Number)
  const [outHour, outMinute] = checkOut.split(':').map(Number)
  const difference = outHour * 60 + outMinute - (inHour * 60 + inMinute)

  return difference > 0 ? difference : 0
}

function timeToMinutes(time: string): number | null {
  const match = time.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i)
  if (!match) return null
  let hour = Number(match[1])
  const minute = Number(match[2])
  const meridiem = match[3]?.toUpperCase()
  if (minute < 0 || minute > 59) return null
  if (meridiem) {
    if (hour < 1 || hour > 12) return null
    if (meridiem === 'PM' && hour !== 12) hour += 12
    if (meridiem === 'AM' && hour === 12) hour = 0
  } else if (hour < 0 || hour > 23) {
    return null
  }
  return hour * 60 + minute
}

const LATE_GRACE_MINUTES = 15

function resolveSelfDate(requestedDate?: string): string {
  const now = new Date()
  const serverToday = now.toISOString().slice(0, 10)
  if (!requestedDate) return serverToday

  const diffDays = Math.abs(
    (toDate(requestedDate).getTime() - toDate(serverToday).getTime()) / 86_400_000,
  )
  if (diffDays > 1) {
    throw new AttendanceServiceError('Self check-in/out is only allowed for today', 400)
  }
  return requestedDate
}

function resolveSelfTime(requestedTime?: string): string {
  if (requestedTime) return requestedTime
  const now = new Date()
  return `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`
}

function canViewAllAttendance(viewer?: AttendanceViewer): boolean {
  if (!viewer) return true
  if (viewer.role?.toUpperCase() === 'ADMIN') return true
  const permissions = viewer.permissions ?? []
  return [
    'attendance.viewAll',
    'attendance.manage',
    'attendance.create',
    'attendance.edit',
    'attendance.delete',
  ].some((code) => permissions.includes(code))
}

function canViewLiveTracking(viewer?: AttendanceViewer): boolean {
  if (!viewer) return true
  if (viewer.role?.toUpperCase() === 'ADMIN') return true
  const permissions = viewer.permissions ?? []
  return ['attendance.tracking', 'attendance.manage'].some((code) => permissions.includes(code))
}

function buildWhere(
  input: ListAttendanceInput,
  viewer?: AttendanceViewer,
): Prisma.AttendanceWhereInput {
  const where: Prisma.AttendanceWhereInput = {}

  if (input.date) {
    where.date = toDate(input.date)
  } else if (input.from || input.to) {
    const range: Prisma.DateTimeFilter = {}
    if (input.from) range.gte = toDate(input.from)
    if (input.to) range.lte = toDate(input.to)
    where.date = range
  }

  if (input.userId) where.userId = input.userId
  if (input.status) where.status = input.status
  if (input.workMode) where.workMode = input.workMode

  const search = input.search?.trim()
  const userFilter: Prisma.UserWhereInput = {}
  if (search) {
    userFilter.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
      { employeeProfile: { employeeCode: { contains: search, mode: 'insensitive' } } },
    ]
  }
  if (input.departmentId) {
    userFilter.employeeProfile = {
      ...(userFilter.employeeProfile as Prisma.EmployeeProfileWhereInput | undefined),
      departmentId: input.departmentId,
    }
  }
  if (Object.keys(userFilter).length > 0) {
    where.user = userFilter
  }

  if (viewer && !canViewAllAttendance(viewer)) {
    where.userId = viewer.id
  }

  return where
}

function emptySummary(): AttendanceSummary {
  const summary = Object.fromEntries(
    ATTENDANCE_STATUSES.map((status) => [status, 0]),
  ) as Record<AttendanceStatus, number>
  return { ...summary, total: 0 }
}

async function buildSummary(where: Prisma.AttendanceWhereInput): Promise<AttendanceSummary> {
  const grouped = await prisma.attendance.groupBy({
    by: ['status'],
    where,
    _count: { _all: true },
  })

  const summary = emptySummary()
  for (const row of grouped) {
    summary[row.status] = Number(row._count._all)
    summary.total += Number(row._count._all)
  }
  return summary
}

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

export async function ensureAttendancePermissions() {
  try {
    const definitions = [
      ['attendance.view', 'View own attendance record'],
      ['attendance.viewAll', 'View attendance records of all employees'],
      ['attendance.tracking', 'View live team attendance tracking'],
      ['attendance.monthly', 'View monthly attendance matrix'],
      ['attendance.report', 'View and export attendance reports'],
      ['attendance.create', 'Create attendance records'],
      ['attendance.edit', 'Edit attendance records'],
      ['attendance.delete', 'Delete attendance records'],
      ['attendance.manage', 'Full attendance management (view, create, edit and delete)'],
    ] as const

    const { newlyCreatedPermissions } = await syncModulePermissions(definitions)
    if (newlyCreatedPermissions.length === 0) return

    const nonAdminRoles = await prisma.role.findMany({
      where: { name: { not: 'ADMIN' } },
      select: { id: true, name: true },
    })

    for (const role of nonAdminRoles) {
      const roleNameUpper = role.name.toUpperCase()
      const isManager =
        ['SALES_MANAGER', 'HR_MANAGER', 'HR_ADMIN', 'MANAGER', 'SUPER_ADMIN'].includes(
          roleNameUpper,
        ) ||
        (roleNameUpper.includes('HR') && roleNameUpper.includes('MANAGER'))
      const rolePermissions = isManager
        ? newlyCreatedPermissions
        : newlyCreatedPermissions.filter((permission) => permission.code === 'attendance.view')

      if (rolePermissions.length > 0) {
        await prisma.rolePermission.createMany({
          data: rolePermissions.map((permission) => ({
            roleId: role.id,
            permissionId: permission.id,
          })),
          skipDuplicates: true,
        })
      }
    }
  } catch (error) {
    console.error('[AttendanceService] Failed to ensure attendance permissions:', error)
  }
}

export async function listAttendance(input: ListAttendanceInput, viewer?: AttendanceViewer) {
  const page = Math.max(1, input.page || 1)
  const limit = Math.min(500, Math.max(1, input.limit || 20))
  const skip = (page - 1) * limit
  const where = buildWhere(input, viewer)

  const [records, total, summary] = await Promise.all([
    prisma.attendance.findMany({
      where,
      select: attendanceSelect,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.attendance.count({ where }),
    buildSummary(where),
  ])

  return {
    records,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    summary,
  }
}

export async function getAttendanceOptions(viewer?: AttendanceViewer) {
  const canViewAll = canViewAllAttendance(viewer)

  const [employees, departments] = await Promise.all([
    prisma.user.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        ...(viewer && !canViewAll ? { id: viewer.id } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: { select: { name: true } },
        employeeProfile: {
          select: {
            employeeCode: true,
            shiftStart: true,
            shiftEnd: true,
            department: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: [{ name: 'asc' }],
    }),
    prisma.hrDepartment.findMany({
      select: { id: true, name: true },
      orderBy: [{ name: 'asc' }],
    }),
  ])

  return { employees, departments }
}

export async function getMonthlyAttendance(
  input: MonthlyAttendanceInput,
  viewer?: AttendanceViewer,
) {
  const [yearStr, monthStr] = input.month.split('-')
  const year = Number(yearStr)
  const month = Number(monthStr)
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const from = `${input.month}-01`
  const to = `${input.month}-${String(daysInMonth).padStart(2, '0')}`

  const canViewAll = canViewAllAttendance(viewer)
  const search = input.search?.trim()

  const employeeWhere: Prisma.UserWhereInput = {
    deletedAt: null,
    isActive: true,
    ...(viewer && !canViewAll ? { id: viewer.id } : {}),
    ...(input.userId && (!viewer || canViewAll || input.userId === viewer.id)
      ? { id: input.userId }
      : {}),
    ...(input.departmentId
      ? { employeeProfile: { departmentId: input.departmentId } }
      : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
            { employeeProfile: { employeeCode: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  }

  const employees = await prisma.user.findMany({
    where: employeeWhere,
    select: {
      id: true,
      name: true,
      email: true,
      role: { select: { name: true } },
      employeeProfile: {
        select: {
          employeeCode: true,
          shiftStart: true,
          shiftEnd: true,
          department: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: [{ name: 'asc' }],
  })

  const employeeIds = employees.map((e) => e.id)
  const records = employeeIds.length
    ? await prisma.attendance.findMany({
        where: {
          userId: { in: employeeIds },
          date: { gte: toDate(from), lte: toDate(to) },
        },
        select: attendanceSelect,
        orderBy: [{ date: 'asc' }],
      })
    : []

  return {
    month: input.month,
    daysInMonth,
    from,
    to,
    employees,
    records,
  }
}

export async function getAttendanceById(id: number, viewer?: AttendanceViewer) {
  const record = await prisma.attendance.findUnique({
    where: { id },
    select: attendanceSelect,
  })

  if (!record) {
    throw new AttendanceServiceError('Attendance record not found', 404)
  }

  if (viewer && !canViewAllAttendance(viewer) && record.userId !== viewer.id) {
    throw new AttendanceServiceError('You can only view your own attendance', 403)
  }

  return record
}

export async function createAttendance(input: CreateAttendanceInput, actorId?: number) {
  const employee = await prisma.user.findFirst({
    where: { id: input.userId, deletedAt: null },
    select: { id: true },
  })

  if (!employee) {
    throw new AttendanceServiceError('Selected employee was not found', 404)
  }

  const checkIn = input.checkIn ?? null
  const checkOut = input.checkOut ?? null

  try {
    const created = await prisma.attendance.create({
      data: {
        userId: input.userId,
        date: toDate(input.date),
        checkIn: toTimeDate(input.date, checkIn),
        checkOut: toTimeDate(input.date, checkOut),
        status: input.status,
        workingMinutes: input.workingMinutes ?? minutesBetween(checkIn, checkOut),
        notes: input.notes ?? null,
      },
      select: attendanceSelect,
    })

    await logAudit({
      actorId,
      action: 'CREATE',
      entityType: 'ATTENDANCE',
      entityId: created.id,
      after: { ...created },
    })

    return created
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AttendanceServiceError('Attendance for this employee and date already exists', 409)
    }
    throw error
  }
}

function toGeoDecimal(value: number | null | undefined): Prisma.Decimal | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null
  return new Prisma.Decimal(value.toFixed(7))
}

function calcElapsedMinutes(since: Date | null | undefined, now: Date): number {
  if (!since) return 0
  const diffMs = now.getTime() - since.getTime()
  return diffMs > 0 ? Math.round(diffMs / 60_000) : 0
}

export async function getSelfTodayAttendance(
  query: SelfTodayQueryInput,
  viewer: AttendanceViewer,
) {
  const dateStr = resolveSelfDate(query.date)
  const date = toDate(dateStr)

  const [user, record] = await Promise.all([
    prisma.user.findFirst({
      where: { id: viewer.id, deletedAt: null, isActive: true },
      select: {
        id: true,
        name: true,
        employeeProfile: {
          select: {
            employeeCode: true,
            shiftStart: true,
            shiftEnd: true,
            department: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.attendance.findUnique({
      where: { userId_date: { userId: viewer.id, date } },
      select: attendanceSelect,
    }),
  ])

  if (!user) {
    throw new AttendanceServiceError('Employee account not found', 404)
  }

  return {
    date: dateStr,
    serverNow: new Date().toISOString(),
    shiftStart: user.employeeProfile?.shiftStart ?? null,
    shiftEnd: user.employeeProfile?.shiftEnd ?? null,
    record,
  }
}

export async function selfCheckIn(
  input: SelfPunchInput,
  viewer: AttendanceViewer,
  meta?: PunchRequestMeta,
) {
  const dateStr = resolveSelfDate(input.date)
  const date = toDate(dateStr)
  const timeStr = resolveSelfTime(input.time)
  const nowInstant = new Date()

  const user = await prisma.user.findFirst({
    where: { id: viewer.id, deletedAt: null, isActive: true },
    select: {
      id: true,
      employeeProfile: { select: { shiftStart: true } },
    },
  })
  if (!user) {
    throw new AttendanceServiceError('Employee account not found', 404)
  }

  const existing = await prisma.attendance.findUnique({
    where: { userId_date: { userId: viewer.id, date } },
    select: {
      id: true,
      checkIn: true,
      checkOut: true,
      status: true,
      sessionState: true,
      workMode: true,
      workingMinutes: true,
      notes: true,
    },
  })

  if (existing?.sessionState === 'WORKING') {
    throw new AttendanceServiceError('You are already checked in', 409)
  }
  if (existing?.sessionState === 'ON_BREAK') {
    throw new AttendanceServiceError('You are currently on break. End your break to resume work.', 409)
  }
  if (existing && !existing.checkIn && ['ABSENT', 'LEAVE', 'HOLIDAY', 'WEEKEND'].includes(existing.status)) {
    throw new AttendanceServiceError(
      `Attendance for this date is already marked as ${existing.status}`,
      409,
    )
  }

  const isFirstCheckIn = !existing?.checkIn
  const checkInMinutes = timeToMinutes(timeStr)
  const shiftStartMinutes = user.employeeProfile?.shiftStart
    ? timeToMinutes(user.employeeProfile.shiftStart)
    : null
  const status: AttendanceStatus = isFirstCheckIn
    ? checkInMinutes !== null &&
      shiftStartMinutes !== null &&
      checkInMinutes > shiftStartMinutes + LATE_GRACE_MINUTES
      ? 'LATE'
      : 'PRESENT'
    : existing.status

  const checkInDate = isFirstCheckIn ? toTimeDate(dateStr, timeStr) : existing.checkIn
  const workMode: AttendanceWorkMode = input.workMode ?? existing?.workMode ?? 'OFFICE'
  const notesValue = input.notes !== undefined ? input.notes : (existing?.notes ?? null)
  const { latDec, lngDec, addressVal, ipVal, deviceVal } = resolvePunchGeoAndDevice(input, meta)

  const record = await prisma.$transaction(async (tx) => {
    const saved = existing
      ? await tx.attendance.update({
          where: { id: existing.id },
          data: {
            checkIn: checkInDate,
            checkOut: null,
            status,
            sessionState: 'WORKING',
            workMode,
            activeSessionAt: nowInstant,
            activeBreakAt: null,
            ...(isFirstCheckIn
              ? {
                  checkInLat: latDec,
                  checkInLng: lngDec,
                  checkInAddress: addressVal,
                  checkInIp: ipVal,
                }
              : {}),
            notes: notesValue,
          },
          select: { id: true },
        })
      : await tx.attendance.create({
          data: {
            userId: viewer.id,
            date,
            checkIn: checkInDate,
            status,
            workingMinutes: 0,
            breakMinutes: 0,
            sessionState: 'WORKING',
            workMode,
            activeSessionAt: nowInstant,
            checkInLat: latDec,
            checkInLng: lngDec,
            checkInAddress: addressVal,
            checkInIp: ipVal,
            notes: notesValue,
          },
          select: { id: true },
        })

    await tx.attendanceLog.create({
      data: {
        attendanceId: saved.id,
        userId: viewer.id,
        eventType: 'CHECK_IN',
        eventAt: nowInstant,
        workMode,
        latitude: latDec,
        longitude: lngDec,
        address: addressVal,
        ipAddress: ipVal,
        deviceInfo: deviceVal,
        notes: input.notes ?? null,
      },
    })

    return tx.attendance.findUniqueOrThrow({
      where: { id: saved.id },
      select: attendanceSelect,
    })
  })

  await logAudit({
    actorId: viewer.id,
    action: 'SELF_CHECK_IN',
    entityType: 'ATTENDANCE',
    entityId: record.id,
    after: { date: dateStr, checkIn: timeStr, status, workMode, session: isFirstCheckIn ? 1 : 'resume' },
  })

  return record
}

export async function selfBreakStart(
  input: SelfBreakInput,
  viewer: AttendanceViewer,
  meta?: PunchRequestMeta,
) {
  const dateStr = resolveSelfDate(input.date)
  const date = toDate(dateStr)
  const nowInstant = new Date()

  const existing = await prisma.attendance.findUnique({
    where: { userId_date: { userId: viewer.id, date } },
    select: {
      id: true,
      sessionState: true,
      workMode: true,
      workingMinutes: true,
      activeSessionAt: true,
      checkIn: true,
    },
  })

  if (!existing || existing.sessionState !== 'WORKING') {
    throw new AttendanceServiceError('You must be checked in and working to start a break', 400)
  }

  const elapsedWork = calcElapsedMinutes(existing.activeSessionAt, nowInstant)
  const workMode: AttendanceWorkMode = input.workMode ?? existing.workMode
  const { latDec, lngDec, addressVal, ipVal, deviceVal } = resolvePunchGeoAndDevice(input, meta)

  const record = await prisma.$transaction(async (tx) => {
    await tx.attendance.update({
      where: { id: existing.id },
      data: {
        workingMinutes: existing.workingMinutes + elapsedWork,
        sessionState: 'ON_BREAK',
        activeSessionAt: null,
        activeBreakAt: nowInstant,
      },
    })

    await tx.attendanceLog.create({
      data: {
        attendanceId: existing.id,
        userId: viewer.id,
        eventType: 'BREAK_START',
        eventAt: nowInstant,
        workMode,
        latitude: latDec,
        longitude: lngDec,
        address: addressVal,
        ipAddress: ipVal,
        deviceInfo: deviceVal,
        notes: input.notes ?? null,
      },
    })

    return tx.attendance.findUniqueOrThrow({
      where: { id: existing.id },
      select: attendanceSelect,
    })
  })

  await logAudit({
    actorId: viewer.id,
    action: 'SELF_BREAK_START',
    entityType: 'ATTENDANCE',
    entityId: record.id,
    after: { date: dateStr, workingMinutes: record.workingMinutes },
  })

  return record
}

export async function selfBreakEnd(
  input: SelfBreakInput,
  viewer: AttendanceViewer,
  meta?: PunchRequestMeta,
) {
  const dateStr = resolveSelfDate(input.date)
  const date = toDate(dateStr)
  const nowInstant = new Date()

  const existing = await prisma.attendance.findUnique({
    where: { userId_date: { userId: viewer.id, date } },
    select: {
      id: true,
      sessionState: true,
      workMode: true,
      breakMinutes: true,
      activeBreakAt: true,
    },
  })

  if (!existing || existing.sessionState !== 'ON_BREAK') {
    throw new AttendanceServiceError('You are not currently on a break', 400)
  }

  const elapsedBreak = calcElapsedMinutes(existing.activeBreakAt, nowInstant)
  const workMode: AttendanceWorkMode = input.workMode ?? existing.workMode
  const { latDec, lngDec, addressVal, ipVal, deviceVal } = resolvePunchGeoAndDevice(input, meta)

  const record = await prisma.$transaction(async (tx) => {
    await tx.attendance.update({
      where: { id: existing.id },
      data: {
        breakMinutes: existing.breakMinutes + elapsedBreak,
        sessionState: 'WORKING',
        activeBreakAt: null,
        activeSessionAt: nowInstant,
        workMode,
      },
    })

    await tx.attendanceLog.create({
      data: {
        attendanceId: existing.id,
        userId: viewer.id,
        eventType: 'BREAK_END',
        eventAt: nowInstant,
        workMode,
        latitude: latDec,
        longitude: lngDec,
        address: addressVal,
        ipAddress: ipVal,
        deviceInfo: deviceVal,
        notes: input.notes ?? null,
      },
    })

    return tx.attendance.findUniqueOrThrow({
      where: { id: existing.id },
      select: attendanceSelect,
    })
  })

  await logAudit({
    actorId: viewer.id,
    action: 'SELF_BREAK_END',
    entityType: 'ATTENDANCE',
    entityId: record.id,
    after: { date: dateStr, breakMinutes: record.breakMinutes },
  })

  return record
}

export async function selfCheckOut(
  input: SelfPunchInput,
  viewer: AttendanceViewer,
  meta?: PunchRequestMeta,
) {
  const dateStr = resolveSelfDate(input.date)
  const date = toDate(dateStr)
  const timeStr = resolveSelfTime(input.time)
  const nowInstant = new Date()

  const existing = await prisma.attendance.findUnique({
    where: { userId_date: { userId: viewer.id, date } },
    select: {
      id: true,
      checkIn: true,
      checkOut: true,
      status: true,
      sessionState: true,
      workMode: true,
      workingMinutes: true,
      breakMinutes: true,
      activeSessionAt: true,
      activeBreakAt: true,
      notes: true,
    },
  })

  if (!existing || !existing.checkIn) {
    throw new AttendanceServiceError('Please check in before checking out', 400)
  }

  if (existing.sessionState === 'CHECKED_OUT' || (!existing.activeSessionAt && existing.checkOut)) {
    throw new AttendanceServiceError('You are already checked out for this session', 409)
  }

  const checkInTime = formatTime(existing.checkIn)
  if (checkInTime && timeStr < checkInTime && existing.workingMinutes === 0) {
    throw new AttendanceServiceError('Check-out time must be after check-in', 400)
  }

  const wasOnBreak = existing.sessionState === 'ON_BREAK'
  const addedBreak = wasOnBreak ? calcElapsedMinutes(existing.activeBreakAt, nowInstant) : 0
  const addedWork =
    existing.sessionState === 'WORKING'
      ? existing.activeSessionAt && existing.activeSessionAt <= nowInstant
        ? calcElapsedMinutes(existing.activeSessionAt, nowInstant)
        : minutesBetween(checkInTime, timeStr)
      : 0

  const totalWorkingMinutes = Math.max(0, existing.workingMinutes + addedWork)
  const totalBreakMinutes = Math.max(0, existing.breakMinutes + addedBreak)
  const workMode: AttendanceWorkMode = input.workMode ?? existing.workMode
  const notesValue = input.notes !== undefined ? input.notes : existing.notes
  const { latDec, lngDec, addressVal, ipVal, deviceVal } = resolvePunchGeoAndDevice(input, meta)

  const updated = await prisma.$transaction(async (tx) => {
    await tx.attendance.update({
      where: { id: existing.id },
      data: {
        checkOut: toTimeDate(dateStr, timeStr),
        workingMinutes: totalWorkingMinutes,
        breakMinutes: totalBreakMinutes,
        sessionState: 'CHECKED_OUT',
        activeSessionAt: null,
        activeBreakAt: null,
        checkOutLat: latDec,
        checkOutLng: lngDec,
        checkOutAddress: addressVal,
        checkOutIp: ipVal,
        notes: notesValue,
      },
    })

    if (wasOnBreak) {
      await tx.attendanceLog.create({
        data: {
          attendanceId: existing.id,
          userId: viewer.id,
          eventType: 'BREAK_END',
          eventAt: nowInstant,
          workMode,
          latitude: latDec,
          longitude: lngDec,
          address: addressVal,
          ipAddress: ipVal,
          deviceInfo: deviceVal,
          notes: 'Auto-ended break on check-out',
        },
      })
    }

    await tx.attendanceLog.create({
      data: {
        attendanceId: existing.id,
        userId: viewer.id,
        eventType: 'CHECK_OUT',
        eventAt: nowInstant,
        workMode,
        latitude: latDec,
        longitude: lngDec,
        address: addressVal,
        ipAddress: ipVal,
        deviceInfo: deviceVal,
        notes: input.notes ?? null,
      },
    })

    return tx.attendance.findUniqueOrThrow({
      where: { id: existing.id },
      select: attendanceSelect,
    })
  })

  await logAudit({
    actorId: viewer.id,
    action: 'SELF_CHECK_OUT',
    entityType: 'ATTENDANCE',
    entityId: updated.id,
    after: {
      date: dateStr,
      checkOut: timeStr,
      workingMinutes: totalWorkingMinutes,
      breakMinutes: totalBreakMinutes,
    },
  })

  return updated
}

export async function getLiveAttendanceTracking(
  query: AttendanceTrackingQueryInput,
  viewer?: AttendanceViewer,
) {
  if (!canViewLiveTracking(viewer)) {
    throw new AttendanceServiceError('You do not have permission to view live team tracking', 403)
  }

  const canViewAll = canViewAllAttendance(viewer)
  const dateStr = query.date ?? new Date().toISOString().slice(0, 10)
  const date = toDate(dateStr)
  const nowInstant = new Date()
  const searchTerm = query.search?.trim().toLowerCase()

  const [employees, attendanceRows, departments] = await Promise.all([
    prisma.user.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        ...(viewer && !canViewAll ? { id: viewer.id } : {}),
        ...(query.userId && (!viewer || canViewAll || query.userId === viewer.id)
          ? { id: query.userId }
          : {}),
        ...(query.departmentId
          ? { employeeProfile: { is: { departmentId: query.departmentId } } }
          : {}),
      },
      orderBy: [{ name: 'asc' }],
      select: {
        id: true,
        name: true,
        email: true,
        role: { select: { name: true } },
        employeeProfile: {
          select: {
            employeeCode: true,
            designationTitle: true,
            avatarPath: true,
            shiftStart: true,
            shiftEnd: true,
            department: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.attendance.findMany({
      where: {
        date,
        ...(viewer && !canViewAll ? { userId: viewer.id } : {}),
      },
      select: attendanceSelect,
    }),
    prisma.hrDepartment.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
  ])

  const recordByUserId = new Map(attendanceRows.map((row) => [row.userId, row]))

  const summary = {
    totalEmployees: employees.length,
    workingNow: 0,
    onBreak: 0,
    checkedOut: 0,
    notCheckedIn: 0,
    onLeaveOrAbsent: 0,
    byWorkMode: {
      OFFICE: 0,
      WFH: 0,
      FIELD_VISIT: 0,
    },
  }

  const allItems = employees.map((emp) => {
    const rec = recordByUserId.get(emp.id) ?? null
    const sessionState = rec
      ? rec.sessionState !== 'NOT_CHECKED_IN'
        ? rec.sessionState
        : rec.checkIn && !rec.checkOut
        ? ('WORKING' as const)
        : rec.checkIn && rec.checkOut
        ? ('CHECKED_OUT' as const)
        : ('NOT_CHECKED_IN' as const)
      : ('NOT_CHECKED_IN' as const)

    const isLeaveOrAbsent =
      Boolean(rec) &&
      !rec?.checkIn &&
      ['ABSENT', 'LEAVE', 'HOLIDAY', 'WEEKEND'].includes(rec!.status)

    if (isLeaveOrAbsent) {
      summary.onLeaveOrAbsent += 1
    } else if (sessionState === 'WORKING') {
      summary.workingNow += 1
    } else if (sessionState === 'ON_BREAK') {
      summary.onBreak += 1
    } else if (sessionState === 'CHECKED_OUT') {
      summary.checkedOut += 1
    } else {
      summary.notCheckedIn += 1
    }

    if (rec?.checkIn && rec.workMode) {
      summary.byWorkMode[rec.workMode] = (summary.byWorkMode[rec.workMode] ?? 0) + 1
    }

    const liveWorkingMinutes =
      (rec?.workingMinutes ?? 0) +
      (sessionState === 'WORKING' ? calcElapsedMinutes(rec?.activeSessionAt, nowInstant) : 0)
    const liveBreakMinutes =
      (rec?.breakMinutes ?? 0) +
      (sessionState === 'ON_BREAK' ? calcElapsedMinutes(rec?.activeBreakAt, nowInstant) : 0)

    return {
      user: emp,
      sessionState,
      isLeaveOrAbsent,
      liveWorkingMinutes,
      liveBreakMinutes,
      attendance: rec,
    }
  })

  const stateRank: Record<string, number> = {
    WORKING: 0,
    ON_BREAK: 1,
    CHECKED_OUT: 2,
    NOT_CHECKED_IN: 3,
  }

  const items = allItems
    .filter((item) => {
      if (query.sessionState && item.sessionState !== query.sessionState) return false
      if (query.workMode) {
        if (!item.attendance?.checkIn || item.attendance.workMode !== query.workMode) return false
      }
      if (searchTerm) {
        const matchName = item.user.name.toLowerCase().includes(searchTerm)
        const matchEmail = item.user.email.toLowerCase().includes(searchTerm)
        const matchCode = item.user.employeeProfile?.employeeCode?.toLowerCase().includes(searchTerm)
        if (!matchName && !matchEmail && !matchCode) return false
      }
      return true
    })
    .sort((a, b) => {
      const rankDiff = (stateRank[a.sessionState] ?? 9) - (stateRank[b.sessionState] ?? 9)
      if (rankDiff !== 0) return rankDiff
      return a.user.name.localeCompare(b.user.name)
    })

  return {
    date: dateStr,
    serverNow: nowInstant.toISOString(),
    summary,
    departments,
    items,
  }
}

export async function saveBulkAttendance(
  input: BulkAttendanceInput,
  viewer?: AttendanceViewer,
) {
  const actorId = viewer?.id
  const date = toDate(input.date)
  const requestedUserIds = [
    ...input.records.map((record) => record.userId),
    ...(input.clearUserIds ?? []),
  ]
  const uniqueUserIds = [...new Set(requestedUserIds)]

  if (uniqueUserIds.length) {
    const employeeCount = await prisma.user.count({
      where: { id: { in: uniqueUserIds }, deletedAt: null },
    })
    if (employeeCount !== uniqueUserIds.length) {
      throw new AttendanceServiceError('One or more selected employees were not found', 404)
    }
  }

  const isAdminOrManage =
    !viewer ||
    viewer.role?.toUpperCase() === 'ADMIN' ||
    (viewer.permissions ?? []).includes('attendance.manage')

  if (!isAdminOrManage) {
    const perms = viewer.permissions ?? []
    if (input.clearUserIds?.length && !perms.includes('attendance.delete')) {
      throw new AttendanceServiceError(
        'You do not have permission to clear attendance records',
        403,
      )
    }

    if (input.records.length) {
      const existingRows = await prisma.attendance.findMany({
        where: {
          date,
          userId: { in: input.records.map((r) => r.userId) },
        },
        select: { userId: true },
      })
      const existingUserIds = new Set(existingRows.map((r) => r.userId))
      const needsCreate = input.records.some((r) => !existingUserIds.has(r.userId))
      const needsEdit = input.records.some((r) => existingUserIds.has(r.userId))

      if (needsCreate && !perms.includes('attendance.create')) {
        throw new AttendanceServiceError(
          'You do not have permission to create new attendance records',
          403,
        )
      }
      if (needsEdit && !perms.includes('attendance.edit')) {
        throw new AttendanceServiceError(
          'You do not have permission to edit existing attendance records',
          403,
        )
      }
    }
  }

  const saved = await prisma.$transaction(async (tx) => {
    if (input.clearUserIds?.length) {
      await tx.attendance.deleteMany({
        where: { date, userId: { in: input.clearUserIds } },
      })
    }

    const results: unknown[] = []
    for (const entry of input.records) {
      const checkIn = entry.checkIn ?? null
      const checkOut = entry.checkOut ?? null
      const values = {
        status: entry.status,
        checkIn: toTimeDate(input.date, checkIn),
        checkOut: toTimeDate(input.date, checkOut),
        workingMinutes: minutesBetween(checkIn, checkOut),
        notes: entry.notes ?? null,
      }

      results.push(
        await tx.attendance.upsert({
          where: { userId_date: { userId: entry.userId, date } },
          create: { userId: entry.userId, date, ...values },
          update: values,
          select: attendanceSelect,
        }),
      )
    }
    return results
  })

  await logAudit({
    actorId,
    action: 'BULK_SAVE',
    entityType: 'ATTENDANCE',
    entityId: 0,
    after: {
      date: input.date,
      saved: saved.length,
      cleared: input.clearUserIds?.length ?? 0,
    },
  })

  return {
    records: saved,
    count: saved.length,
    cleared: input.clearUserIds?.length ?? 0,
  }
}

export async function updateAttendance(
  id: number,
  input: UpdateAttendanceInput,
  actorId?: number,
) {
  const existing = await prisma.attendance.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      date: true,
      checkIn: true,
      checkOut: true,
      status: true,
      workingMinutes: true,
      notes: true,
    },
  })

  if (!existing) {
    throw new AttendanceServiceError('Attendance record not found', 404)
  }

  if (input.userId) {
    const employee = await prisma.user.findFirst({
      where: { id: input.userId, deletedAt: null },
      select: { id: true },
    })
    if (!employee) {
      throw new AttendanceServiceError('Selected employee was not found', 404)
    }
  }

  const recordDate = input.date ?? existing.date.toISOString().slice(0, 10)
  const checkIn = input.checkIn !== undefined ? input.checkIn : formatTime(existing.checkIn)
  const checkOut = input.checkOut !== undefined ? input.checkOut : formatTime(existing.checkOut)
  const timesChanged = input.checkIn !== undefined || input.checkOut !== undefined

  try {
    const updated = await prisma.attendance.update({
      where: { id },
      data: {
        userId: input.userId ?? existing.userId,
        date: toDate(recordDate),
        checkIn: toTimeDate(recordDate, checkIn),
        checkOut: toTimeDate(recordDate, checkOut),
        status: input.status ?? existing.status,
        workingMinutes:
          input.workingMinutes !== undefined
            ? input.workingMinutes
            : timesChanged
              ? minutesBetween(checkIn, checkOut)
              : existing.workingMinutes,
        notes: input.notes !== undefined ? input.notes : existing.notes,
      },
      select: attendanceSelect,
    })

    await logAudit({
      actorId,
      action: 'UPDATE',
      entityType: 'ATTENDANCE',
      entityId: id,
      before: { ...existing },
      after: { ...updated },
    })

    return updated
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AttendanceServiceError('Attendance for this employee and date already exists', 409)
    }
    throw error
  }
}

export async function deleteAttendance(id: number, actorId?: number) {
  const existing = await prisma.attendance.findUnique({
    where: { id },
    select: attendanceSelect,
  })

  if (!existing) {
    throw new AttendanceServiceError('Attendance record not found', 404)
  }

  await prisma.attendance.delete({ where: { id } })

  await logAudit({
    actorId,
    action: 'DELETE',
    entityType: 'ATTENDANCE',
    entityId: id,
    before: { ...existing },
  })

  return { id, deleted: true }
}