import fs from 'fs'
import { prisma } from '../../config/database.js'
import { AppError } from '../../common/errors/AppErrors.js'
import { logAudit } from '../audit/audit.service.js'
import { createInAppNotification } from '../notifications/notification.service.js'
import { syncModulePermissions } from '../permission/permission.service.js'
import type { Prisma } from '../../generated/prisma/client.js'
import type {
  ApplyLeaveInput,
  ListLeavesQueryInput,
  ReviewLeaveInput,
  LeaveStatus,
  LeaveAccrualPeriod,
  PreviewLeaveQueryInput,
  CreateLeavePolicyInput,
  UpdateLeavePolicyInput,
} from './leave.validation.js'

export class LeaveServiceError extends AppError {
  constructor(message: string, statusCode = 400) {
    super(statusCode, message)
    this.name = 'LeaveServiceError'
  }
}

export interface LeaveDocumentData {
  path: string
  name: string
  mimeType: string
}

type PrismaDbClient = Prisma.TransactionClient | typeof prisma

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

const leaveSelect = {
  id: true,
  userId: true,
  leaveType: true,
  policyId: true,
  policy: {
    select: {
      id: true,
      name: true,
      code: true,
      quota: true,
      period: true,
      isPaid: true,
      requiresDocument: true,
    },
  },
  startDate: true,
  endDate: true,
  totalDays: true,
  paidDays: true,
  lwpDays: true,
  isLwp: true,
  lwpDates: true,
  reason: true,
  handoverEmployeeId: true,
  handoverNotes: true,
  documentPath: true,
  documentName: true,
  documentType: true,
  rejectionReason: true,
  status: true,
  approvedById: true,
  approvedAt: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      role: { select: { name: true } },
      employeeProfile: {
        select: {
          employeeCode: true,
          salary: true,
          department: { select: { name: true } },
          designation: { select: { name: true } },
        },
      },
    },
  },
  approvedBy: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  handoverEmployee: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: { select: { name: true } },
      phones: {
        where: { isPrimary: true },
        take: 1,
        select: { dialCode: true, number: true },
      },
      employeeProfile: {
        select: {
          employeeCode: true,
          officialMail: true,
          designationTitle: true,
          department: { select: { name: true } },
          designation: { select: { name: true } },
        },
      },
    },
  },
} satisfies Prisma.LeaveRequestSelect

function toDateOnly(dateStr: string): Date {
  return new Date(`${dateStr.slice(0, 10)}T00:00:00.000Z`)
}

function formatDate(date: Date): string {
  return date.toISOString().split('T')[0]
}

function getDatesInRange(start: Date, end: Date): Date[] {
  const dates: Date[] = []
  const current = new Date(start)
  while (current <= end) {
    dates.push(new Date(current))
    current.setUTCDate(current.getUTCDate() + 1)
  }
  return dates
}

function getDateStringsInRange(start: Date, end: Date): string[] {
  return getDatesInRange(start, end).map(formatDate)
}

function daysInMonthUtc(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function getPeriodInfo(dateStr: string, period: LeaveAccrualPeriod) {
  const [yStr, mStr] = dateStr.split('-')
  const year = Number(yStr)
  const month = Number(mStr)

  if (period === 'MONTHLY') {
    const endDay = daysInMonthUtc(year, month)
    return {
      key: `${year}-${mStr}`,
      label: `${MONTH_SHORT[month - 1]} ${year}`,
      startDateStr: `${year}-${mStr}-01`,
      endDateStr: `${year}-${mStr}-${String(endDay).padStart(2, '0')}`,
    }
  }

  if (period === 'QUARTERLY') {
    const q = Math.ceil(month / 3)
    const startMonth = (q - 1) * 3 + 1
    const endMonth = q * 3
    const endDay = daysInMonthUtc(year, endMonth)
    return {
      key: `${year}-Q${q}`,
      label: `Q${q} ${year}`,
      startDateStr: `${year}-${String(startMonth).padStart(2, '0')}-01`,
      endDateStr: `${year}-${String(endMonth).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`,
    }
  }

  if (period === 'HALF_YEARLY') {
    const h = month <= 6 ? 1 : 2
    const startMonth = h === 1 ? 1 : 7
    const endMonth = h === 1 ? 6 : 12
    const endDay = daysInMonthUtc(year, endMonth)
    return {
      key: `${year}-H${h}`,
      label: `H${h} ${year}`,
      startDateStr: `${year}-${String(startMonth).padStart(2, '0')}-01`,
      endDateStr: `${year}-${String(endMonth).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`,
    }
  }

  return {
    key: `${year}`,
    label: `${year}`,
    startDateStr: `${year}-01-01`,
    endDateStr: `${year}-12-31`,
  }
}

function extractRecordLwpAndPaidDates(record: {
  startDate: Date
  endDate: Date
  leaveType: string
  isLwp?: boolean | null
  lwpDays?: Prisma.Decimal | number | null
  paidDays?: Prisma.Decimal | number | null
  lwpDates?: Prisma.JsonValue | null
  policy?: { isPaid: boolean } | null
}) {
  const allDates = getDateStringsInRange(record.startDate, record.endDate)
  if (Array.isArray(record.lwpDates)) {
    const lwpSet = new Set(record.lwpDates.map((d) => String(d).slice(0, 10)))
    const lwpDates = allDates.filter((d) => lwpSet.has(d))
    const paidDates = allDates.filter((d) => !lwpSet.has(d))
    return { paidDates, lwpDates, allDates }
  }

  const explicitlyUnpaid =
    record.leaveType.toUpperCase() === 'UNPAID' || record.policy?.isPaid === false
  if (explicitlyUnpaid) {
    return { paidDates: [] as string[], lwpDates: allDates, allDates }
  }

  const lwpCount = Math.round(Number(record.lwpDays ?? 0))
  const paidCount = Math.max(0, allDates.length - lwpCount)
  return {
    paidDates: allDates.slice(0, paidCount),
    lwpDates: allDates.slice(paidCount),
    allDates,
  }
}

function serializeLeave(record: any) {
  const { salary: profileSalary, ...profileRest } = record.user?.employeeProfile ?? {}
  const totalDays = Number(record.totalDays ?? getDateStringsInRange(record.startDate, record.endDate).length)
  const lwpDays = Number(record.lwpDays ?? 0)
  const paidDays = Number(record.paidDays ?? Math.max(0, totalDays - lwpDays))
  const lwpDates = Array.isArray(record.lwpDates)
    ? record.lwpDates.map((d: unknown) => String(d).slice(0, 10))
    : []

  return {
    ...record,
    totalDays,
    paidDays,
    lwpDays,
    isLwp: Boolean(record.isLwp || lwpDays > 0),
    lwpDates,
    policy: record.policy
      ? {
          ...record.policy,
          quota: Number(record.policy.quota),
        }
      : null,
    user: record.user
      ? {
          ...record.user,
          employeeProfile: record.user.employeeProfile
            ? {
                ...profileRest,
                ...(profileSalary !== undefined
                  ? { salary: profileSalary !== null ? Number(profileSalary) : null }
                  : {}),
              }
            : null,
        }
      : record.user,
  }
}

async function resolveLeavePolicy(db: PrismaDbClient, leaveType: string) {
  return db.leaveTypePolicy.findFirst({
    where: {
      OR: [
        { code: { equals: leaveType.trim(), mode: 'insensitive' } },
        { name: { equals: leaveType.trim(), mode: 'insensitive' } },
      ],
    },
    select: {
      id: true,
      code: true,
      name: true,
      quota: true,
      period: true,
      isPaid: true,
      requiresDocument: true,
      documentDescription: true,
      description: true,
    },
  })
}

export interface LeaveQuotaEvaluation {
  policy: {
    id: number | null
    code: string
    name: string
    quota: number
    period: LeaveAccrualPeriod
    isPaid: boolean
  }
  totalDays: number
  paidDays: number
  lwpDays: number
  isLwp: boolean
  paidDates: string[]
  lwpDates: string[]
  monthlySalary: number | null
  estimatedLopDeduction: number
  pendingPaidDaysInPeriod: number
  periodBreakdown: Array<{
    periodKey: string
    periodLabel: string
    quota: number
    approvedPaidUsed: number
    remainingBeforeRequest: number
    requestedInPeriod: number
    allocatedPaid: number
    allocatedLwp: number
  }>
  warningMessage: string | null
}

/**
 * Evaluates how many days of a leave request fall within paid policy quota vs LWP.
 */
export async function evaluateLeaveQuotaAllocation(
  db: PrismaDbClient,
  params: {
    userId: number
    leaveType: string
    startDate: Date
    endDate: Date
    excludeLeaveId?: number
  },
): Promise<LeaveQuotaEvaluation> {
  const { userId, leaveType, startDate, endDate, excludeLeaveId } = params
  const policyRecord = await resolveLeavePolicy(db, leaveType)
  const requestedDates = getDateStringsInRange(startDate, endDate)
  const totalDays = requestedDates.length

  const profile = await db.employeeProfile.findUnique({
    where: { userId },
    select: { salary: true },
  })
  const monthlySalary =
    profile?.salary !== null && profile?.salary !== undefined ? Number(profile.salary) : null

  const normalizedCode = (policyRecord?.code || leaveType).toUpperCase()
  const policy = {
    id: policyRecord?.id ?? null,
    code: normalizedCode,
    name: policyRecord?.name || leaveType,
    quota: policyRecord ? Number(policyRecord.quota) : normalizedCode === 'UNPAID' ? 0 : 12,
    period: (policyRecord?.period ?? 'YEARLY') as LeaveAccrualPeriod,
    isPaid: policyRecord ? policyRecord.isPaid : normalizedCode !== 'UNPAID',
  }

  // Group requested dates by period key
  const periodGroups = new Map<
    string,
    { info: ReturnType<typeof getPeriodInfo>; dates: string[] }
  >()
  for (const d of requestedDates) {
    const info = getPeriodInfo(d, policy.period)
    const existingGroup = periodGroups.get(info.key)
    if (existingGroup) {
      existingGroup.dates.push(d)
    } else {
      periodGroups.set(info.key, { info, dates: [d] })
    }
  }

  // Explicitly unpaid leave category => all days are LWP
  if (!policy.isPaid || policy.code === 'UNPAID') {
    let estimatedLopDeduction = 0
    if (monthlySalary && monthlySalary > 0) {
      for (const d of requestedDates) {
        const [yStr, mStr] = d.split('-')
        estimatedLopDeduction += monthlySalary / daysInMonthUtc(Number(yStr), Number(mStr))
      }
      estimatedLopDeduction = Math.round(estimatedLopDeduction * 100) / 100
    }

    const periodBreakdown = Array.from(periodGroups.values()).map((g) => ({
      periodKey: g.info.key,
      periodLabel: g.info.label,
      quota: policy.quota,
      approvedPaidUsed: 0,
      remainingBeforeRequest: 0,
      requestedInPeriod: g.dates.length,
      allocatedPaid: 0,
      allocatedLwp: g.dates.length,
    }))

    return {
      policy,
      totalDays,
      paidDays: 0,
      lwpDays: totalDays,
      isLwp: totalDays > 0,
      paidDates: [],
      lwpDates: requestedDates,
      monthlySalary,
      estimatedLopDeduction,
      pendingPaidDaysInPeriod: 0,
      periodBreakdown,
      warningMessage:
        totalDays > 0
          ? `Unpaid Leave (LWP): ${totalDays} day(s) will be deducted from salary.`
          : null,
    }
  }

  // Query all APPROVED and PENDING requests for the same leave policy/type across the min..max period bounds
  const allPeriodBounds = Array.from(periodGroups.values()).map((g) => g.info)
  const minBoundStart = allPeriodBounds.reduce(
    (min, b) => (b.startDateStr < min ? b.startDateStr : min),
    allPeriodBounds[0].startDateStr,
  )
  const maxBoundEnd = allPeriodBounds.reduce(
    (max, b) => (b.endDateStr > max ? b.endDateStr : max),
    allPeriodBounds[0].endDateStr,
  )

  const matchingLeaves = await db.leaveRequest.findMany({
    where: {
      userId,
      status: { in: ['APPROVED', 'PENDING'] },
      ...(excludeLeaveId ? { id: { not: excludeLeaveId } } : {}),
      startDate: { lte: toDateOnly(maxBoundEnd) },
      endDate: { gte: toDateOnly(minBoundStart) },
      OR: [
        ...(policy.id ? [{ policyId: policy.id }] : []),
        { leaveType: { equals: policy.code, mode: 'insensitive' } },
      ],
    },
    select: {
      id: true,
      status: true,
      leaveType: true,
      startDate: true,
      endDate: true,
      paidDays: true,
      lwpDays: true,
      isLwp: true,
      lwpDates: true,
      policy: { select: { isPaid: true } },
    },
  })

  const paidDates: string[] = []
  const lwpDates: string[] = []
  const periodBreakdown: LeaveQuotaEvaluation['periodBreakdown'] = []
  let pendingPaidDaysInPeriod = 0

  for (const group of periodGroups.values()) {
    const { info, dates } = group
    let approvedPaidUsed = 0

    for (const lv of matchingLeaves) {
      const { paidDates: lvPaidDates } = extractRecordLwpAndPaidDates(lv)
      const countInPeriod = lvPaidDates.filter(
        (d) => d >= info.startDateStr && d <= info.endDateStr,
      ).length
      if (lv.status === 'APPROVED') {
        approvedPaidUsed += countInPeriod
      } else if (lv.status === 'PENDING') {
        pendingPaidDaysInPeriod += countInPeriod
      }
    }

    const remainingBeforeRequest = Math.max(0, policy.quota - approvedPaidUsed)
    let remainingCursor = remainingBeforeRequest
    let allocatedPaid = 0
    let allocatedLwp = 0

    for (const d of dates) {
      if (remainingCursor >= 1) {
        paidDates.push(d)
        allocatedPaid += 1
        remainingCursor -= 1
      } else {
        lwpDates.push(d)
        allocatedLwp += 1
      }
    }

    periodBreakdown.push({
      periodKey: info.key,
      periodLabel: info.label,
      quota: policy.quota,
      approvedPaidUsed,
      remainingBeforeRequest,
      requestedInPeriod: dates.length,
      allocatedPaid,
      allocatedLwp,
    })
  }

  let estimatedLopDeduction = 0
  if (monthlySalary && monthlySalary > 0 && lwpDates.length > 0) {
    for (const d of lwpDates) {
      const [yStr, mStr] = d.split('-')
      estimatedLopDeduction += monthlySalary / daysInMonthUtc(Number(yStr), Number(mStr))
    }
    estimatedLopDeduction = Math.round(estimatedLopDeduction * 100) / 100
  }

  let warningMessage: string | null = null
  if (lwpDates.length > 0) {
    const exhaustedPeriods = periodBreakdown
      .filter((p) => p.allocatedLwp > 0)
      .map((p) => `${p.periodLabel} (${p.approvedPaidUsed}/${p.quota} used)`)
      .join(', ')

    if (paidDates.length === 0) {
      warningMessage = `${policy.name} quota for ${exhaustedPeriods} is exhausted. All ${lwpDates.length} day(s) will be treated as LWP (Loss of Pay).`
    } else {
      warningMessage = `${policy.name} quota partially exhausted for ${exhaustedPeriods}: ${paidDates.length} day(s) Paid + ${lwpDates.length} day(s) LWP (Loss of Pay).`
    }
  } else if (pendingPaidDaysInPeriod > 0) {
    const totalNeeded = pendingPaidDaysInPeriod + paidDates.length
    const firstPeriod = periodBreakdown[0]
    if (firstPeriod && totalNeeded > firstPeriod.remainingBeforeRequest) {
      warningMessage = `You already have pending ${policy.name} request(s) (${pendingPaidDaysInPeriod} day(s)) in ${firstPeriod.periodLabel}. If those are approved first, this leave may become LWP.`
    }
  }

  return {
    policy,
    totalDays,
    paidDays: paidDates.length,
    lwpDays: lwpDates.length,
    isLwp: lwpDates.length > 0,
    paidDates,
    lwpDates,
    monthlySalary,
    estimatedLopDeduction,
    pendingPaidDaysInPeriod,
    periodBreakdown,
    warningMessage,
  }
}

export async function ensureLeavePermissions(): Promise<void> {
  try {
    const definitions = [
      ['leave.view', 'View employee leave history and requests'],
      ['leave.manage', 'Approve, reject, and manage employee leave requests'],
    ] as const

    const { newlyCreatedPermissions } = await syncModulePermissions(definitions)
    if (newlyCreatedPermissions.length === 0) return

    const nonAdminRoles = await prisma.role.findMany({
      where: { name: { not: 'ADMIN' } },
      select: { id: true, name: true },
    })

    const viewPermission = newlyCreatedPermissions.find((p) => p.code === 'leave.view')
    const managePermission = newlyCreatedPermissions.find((p) => p.code === 'leave.manage')

    for (const role of nonAdminRoles) {
      if (viewPermission) {
        await prisma.rolePermission.createMany({
          data: [{ roleId: role.id, permissionId: viewPermission.id }],
          skipDuplicates: true,
        })
      }

      const roleNameUpper = role.name.toUpperCase()
      const isManagementRole =
        ['MANAGER', 'HR_MANAGER', 'SUPER_ADMIN'].includes(roleNameUpper) ||
        roleNameUpper.includes('MANAGER')

      if (isManagementRole && managePermission) {
        await prisma.rolePermission.createMany({
          data: [{ roleId: role.id, permissionId: managePermission.id }],
          skipDuplicates: true,
        })
      }
    }
  } catch (error) {
    console.error('[LeaveService] Failed to ensure leave permissions:', error)
  }
}

/**
 * Seeds default leave policies if none exist in the database.
 */
export async function ensureDefaultLeavePolicies() {
  try {
    const count = await prisma.leaveTypePolicy.count()
    if (count === 0) {
      const defaults = [
        {
          name: 'Casual Leave',
          code: 'CASUAL',
          quota: 1,
          period: 'MONTHLY' as const,
          isPaid: true,
          requiresDocument: false,
          description:
            '1 paid casual leave per month; extra leaves beyond monthly quota are treated as LWP',
          sortOrder: 1,
        },
        {
          name: 'Sick Leave',
          code: 'SICK',
          quota: 10,
          period: 'YEARLY' as const,
          isPaid: true,
          requiresDocument: true,
          documentDescription: "Doctor's prescription or medical slip",
          description: 'For illness, recovery, and medical appointments',
          sortOrder: 2,
        },
        {
          name: 'Earned Leave',
          code: 'EARNED',
          quota: 15,
          period: 'YEARLY' as const,
          isPaid: true,
          requiresDocument: false,
          description: 'Privileged paid annual leave for planned vacations and time off',
          sortOrder: 3,
        },
        {
          name: 'Compensatory Off',
          code: 'COMP_OFF',
          quota: 0,
          period: 'YEARLY' as const,
          isPaid: true,
          requiresDocument: false,
          description: 'Time off earned by working overtime or on holidays',
          sortOrder: 4,
        },
        {
          name: 'Maternity Leave',
          code: 'MATERNITY',
          quota: 180,
          period: 'YEARLY' as const,
          isPaid: true,
          requiresDocument: true,
          documentDescription: 'Medical certificate',
          description: 'Statutory maternity leave for new mothers',
          sortOrder: 5,
        },
        {
          name: 'Paternity Leave',
          code: 'PATERNITY',
          quota: 15,
          period: 'YEARLY' as const,
          isPaid: true,
          requiresDocument: true,
          documentDescription: 'Medical certificate',
          description: 'Paternity time off for new fathers',
          sortOrder: 6,
        },
        {
          name: 'Unpaid Leave',
          code: 'UNPAID',
          quota: 0,
          period: 'YEARLY' as const,
          isPaid: false,
          requiresDocument: false,
          description: 'Leave without pay / unpaid absence (LWP)',
          sortOrder: 7,
        },
      ]

      for (const item of defaults) {
        await prisma.leaveTypePolicy.create({ data: item })
      }
    }
  } catch (error) {
    console.error('[LeaveService] Failed to seed default leave policies:', error)
  }
}

/**
 * Previews leave quota & LWP impact before submitting.
 */
export async function previewLeaveImpact(userId: number, input: PreviewLeaveQueryInput) {
  const startDate = toDateOnly(input.startDate)
  const endDate = toDateOnly(input.endDate)
  return evaluateLeaveQuotaAllocation(prisma, {
    userId,
    leaveType: input.leaveType,
    startDate,
    endDate,
  })
}

/**
 * Returns active colleague employees eligible for leave handover assignment.
 */
export async function getHandoverEmployeeOptions(currentUserId: number) {
  const employees = await prisma.user.findMany({
    where: {
      id: { not: currentUserId },
      deletedAt: null,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: { select: { name: true } },
      phones: {
        where: { isPrimary: true },
        take: 1,
        select: { dialCode: true, number: true },
      },
      employeeProfile: {
        select: {
          employeeCode: true,
          officialMail: true,
          designationTitle: true,
          department: { select: { name: true } },
          designation: { select: { name: true } },
        },
      },
    },
    orderBy: [{ name: 'asc' }],
  })

  return employees
}

/**
 * Submits a new leave application for the current user.
 */
export async function applyLeave(
  userId: number,
  input: ApplyLeaveInput,
  document?: LeaveDocumentData,
) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null, isActive: true },
    select: { id: true, name: true, email: true },
  })

  if (!user) {
    throw new LeaveServiceError('User account not found or inactive', 404)
  }

  if (input.handoverEmployeeId === userId) {
    throw new LeaveServiceError(
      'You cannot assign leave handover to yourself. Please select another employee.',
      400,
    )
  }

  const handoverEmployee = await prisma.user.findFirst({
    where: { id: input.handoverEmployeeId, deletedAt: null, isActive: true },
    select: { id: true, name: true, email: true },
  })

  if (!handoverEmployee) {
    throw new LeaveServiceError(
      'Selected handover employee was not found or is inactive',
      404,
    )
  }

  const startDate = toDateOnly(input.startDate)
  const endDate = toDateOnly(input.endDate)

  // Prevent overlapping pending or approved leave requests
  const overlapping = await prisma.leaveRequest.findFirst({
    where: {
      userId,
      status: { in: ['PENDING', 'APPROVED'] },
      startDate: { lte: endDate },
      endDate: { gte: startDate },
    },
    select: {
      id: true,
      startDate: true,
      endDate: true,
      leaveType: true,
      status: true,
    },
  })

  if (overlapping) {
    throw new LeaveServiceError(
      `You already have an existing ${overlapping.status.toLowerCase()} leave request (${formatDate(overlapping.startDate)} to ${formatDate(overlapping.endDate)}) overlapping these dates.`,
      409,
    )
  }

  const evaluation = await evaluateLeaveQuotaAllocation(prisma, {
    userId,
    leaveType: input.leaveType,
    startDate,
    endDate,
  })

  const leave = await prisma.leaveRequest.create({
    data: {
      userId,
      leaveType: evaluation.policy.code || input.leaveType,
      policyId: evaluation.policy.id,
      startDate,
      endDate,
      totalDays: evaluation.totalDays,
      paidDays: evaluation.paidDays,
      lwpDays: evaluation.lwpDays,
      isLwp: evaluation.isLwp,
      lwpDates: evaluation.lwpDates,
      reason: input.reason.trim(),
      handoverEmployeeId: handoverEmployee.id,
      handoverNotes: input.handoverNotes.trim(),
      status: 'PENDING',
      documentPath: document?.path || null,
      documentName: document?.name || null,
      documentType: document?.mimeType || null,
    },
    select: leaveSelect,
  })

  void logAudit({
    actorId: userId,
    action: 'APPLY_LEAVE',
    entityType: 'LEAVE_REQUEST',
    entityId: leave.id,
    after: {
      userId,
      leaveType: leave.leaveType,
      startDate: input.startDate,
      endDate: input.endDate,
      totalDays: evaluation.totalDays,
      paidDays: evaluation.paidDays,
      lwpDays: evaluation.lwpDays,
      isLwp: evaluation.isLwp,
      reason: leave.reason,
      handoverEmployeeId: handoverEmployee.id,
      handoverEmployeeName: handoverEmployee.name,
      handoverNotes: leave.handoverNotes,
    },
  })

  // Notify Managers / Admins
  try {
    const employeeWithManager = await prisma.employeeProfile.findUnique({
      where: { userId },
      select: { managerId: true },
    })

    const managers = await prisma.user.findMany({
      where: {
        id: { not: userId },
        deletedAt: null,
        isActive: true,
        OR: [
          {
            role: {
              OR: [
                { name: { in: ['ADMIN', 'MANAGER', 'HR_MANAGER'], mode: 'insensitive' } },
                { name: { contains: 'MANAGER', mode: 'insensitive' } },
                { permissions: { some: { permission: { code: 'leave.manage' } } } },
              ],
            },
          },
          ...(employeeWithManager?.managerId ? [{ id: employeeWithManager.managerId }] : []),
        ],
      },
      select: { id: true },
    })

    if (managers.length > 0) {
      const recipientIds = Array.from(new Set(managers.map((m) => m.id)))
      const bodyReason = input.reason?.trim() ? ` Reason: ${input.reason.trim()}` : ''
      const bodyHandover = ` Handover to: ${handoverEmployee.name} (${input.handoverNotes.trim()}).`
      const bodyDoc = document ? ' (Supporting document attached)' : ''
      const lwpNote =
        evaluation.lwpDays > 0
          ? ` [LWP Notice: ${evaluation.paidDays} Paid, ${evaluation.lwpDays} LWP]`
          : ''
      await Promise.allSettled(
        recipientIds.map((mId) =>
          createInAppNotification({
            userId: mId,
            type: 'LEAVE_REQUESTED',
            title: `New Leave Request from ${user.name}`,
            body: `${user.name} applied for ${evaluation.policy.name} from ${input.startDate} to ${input.endDate}.${lwpNote}${bodyReason}${bodyHandover}${bodyDoc}`,
            entityType: 'LEAVE_REQUEST',
            entityId: leave.id,
          }),
        ),
      )
    }

    await createInAppNotification({
      userId: handoverEmployee.id,
      type: 'LEAVE_HANDOVER',
      title: `Leave Handover Assigned by ${user.name}`,
      body: `${user.name} listed you as handover contact for ${evaluation.policy.name} from ${input.startDate} to ${input.endDate}. Handover details: ${input.handoverNotes.trim()}`,
      entityType: 'LEAVE_REQUEST',
      entityId: leave.id,
    }).catch((err) => {
      console.error('[LeaveService] Failed to notify handover employee:', err)
    })
  } catch (err) {
    console.error('[LeaveService] Failed to send leave notification:', err)
  }

  return serializeLeave(leave)
}

/**
 * Returns paginated leave requests for the logged in user.
 */
export async function getMyLeaves(userId: number, query: ListLeavesQueryInput) {
  const page = Math.max(1, query.page || 1)
  const limit = Math.min(100, Math.max(1, query.limit || 20))
  const skip = (page - 1) * limit

  const where: Prisma.LeaveRequestWhereInput = {
    userId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.leaveType ? { leaveType: query.leaveType } : {}),
    ...(query.startDate ? { startDate: { gte: toDateOnly(query.startDate) } } : {}),
    ...(query.endDate ? { endDate: { lte: toDateOnly(query.endDate) } } : {}),
  }

  const [records, total] = await Promise.all([
    prisma.leaveRequest.findMany({
      where,
      select: leaveSelect,
      orderBy: [{ createdAt: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.leaveRequest.count({ where }),
  ])

  return {
    records: records.map(serializeLeave),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  }
}

/**
 * Aggregates period-aware leave statistics and balances for an employee.
 */
export async function getMyLeaveStats(
  userId: number,
  year = new Date().getFullYear(),
  month = new Date().getMonth() + 1,
) {
  const safeMonth = Math.min(12, Math.max(1, month))
  const yearStartStr = `${year}-01-01`
  const yearEndStr = `${year}-12-31`
  const monthStr = String(safeMonth).padStart(2, '0')
  const monthStartStr = `${year}-${monthStr}-01`
  const monthEndStr = `${year}-${monthStr}-${String(daysInMonthUtc(year, safeMonth)).padStart(2, '0')}`
  const refDateStr = `${year}-${monthStr}-01`

  const [leaves, policies] = await Promise.all([
    prisma.leaveRequest.findMany({
      where: {
        userId,
        startDate: { lte: toDateOnly(yearEndStr) },
        endDate: { gte: toDateOnly(yearStartStr) },
      },
      select: {
        leaveType: true,
        policyId: true,
        status: true,
        startDate: true,
        endDate: true,
        paidDays: true,
        lwpDays: true,
        isLwp: true,
        lwpDates: true,
        policy: { select: { isPaid: true } },
      },
    }),
    prisma.leaveTypePolicy.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    }),
  ])

  let pendingCount = 0
  let approvedDays = 0
  let lwpDaysThisMonth = 0
  let lwpDaysThisYear = 0
  const daysByType: Record<string, number> = {
    CASUAL: 0,
    SICK: 0,
    EARNED: 0,
    UNPAID: 0,
    MATERNITY: 0,
    PATERNITY: 0,
    COMP_OFF: 0,
    OTHER: 0,
  }

  const approvedLeaves = leaves.filter((l) => l.status === 'APPROVED')
  for (const item of leaves) {
    if (item.status === 'PENDING') {
      pendingCount++
    } else if (item.status === 'APPROVED') {
      const { paidDates, lwpDates, allDates } = extractRecordLwpAndPaidDates(item)
      const inYearAll = allDates.filter((d) => d >= yearStartStr && d <= yearEndStr)
      const inYearPaid = paidDates.filter((d) => d >= yearStartStr && d <= yearEndStr)
      const inYearLwp = lwpDates.filter((d) => d >= yearStartStr && d <= yearEndStr)
      const inMonthLwp = lwpDates.filter((d) => d >= monthStartStr && d <= monthEndStr)

      approvedDays += inYearAll.length
      lwpDaysThisYear += inYearLwp.length
      lwpDaysThisMonth += inMonthLwp.length

      if (item.leaveType.toUpperCase() === 'UNPAID') {
        daysByType.UNPAID = (daysByType.UNPAID || 0) + inYearAll.length
      } else {
        daysByType[item.leaveType] = (daysByType[item.leaveType] || 0) + inYearPaid.length
        daysByType.UNPAID = (daysByType.UNPAID || 0) + inYearLwp.length
      }
    }
  }

  const allowances: Record<string, number> = {
    CASUAL: 1,
    SICK: 10,
    EARNED: 15,
  }
  for (const p of policies) {
    allowances[p.code] = Number(p.quota)
  }

  const policyStats = policies.map((p) => {
    const quota = Number(p.quota)
    const periodInfo = getPeriodInfo(refDateStr, p.period as LeaveAccrualPeriod)

    let usedPaidInPeriod = 0
    let lwpInPeriod = 0
    for (const lv of approvedLeaves) {
      const matchesPolicy =
        lv.policyId === p.id || lv.leaveType.toUpperCase() === p.code.toUpperCase()
      if (!matchesPolicy) continue

      const { paidDates, lwpDates } = extractRecordLwpAndPaidDates(lv)
      usedPaidInPeriod += paidDates.filter(
        (d) => d >= periodInfo.startDateStr && d <= periodInfo.endDateStr,
      ).length
      lwpInPeriod += lwpDates.filter(
        (d) => d >= periodInfo.startDateStr && d <= periodInfo.endDateStr,
      ).length
    }

    const remaining = p.isPaid ? Math.max(0, quota - usedPaidInPeriod) : 0

    let periodLabel = 'Per Year'
    if (p.period === 'MONTHLY') periodLabel = 'Per Month'
    else if (p.period === 'QUARTERLY') periodLabel = 'Per Quarter'
    else if (p.period === 'HALF_YEARLY') periodLabel = 'Per Half-Year'

    return {
      id: p.id,
      code: p.code,
      name: p.name,
      quota,
      period: p.period,
      periodLabel,
      activePeriodLabel: periodInfo.label,
      isPaid: p.isPaid,
      requiresDocument: p.requiresDocument,
      documentDescription: p.documentDescription,
      description: p.description,
      usedDays: p.isPaid ? usedPaidInPeriod : lwpInPeriod,
      lwpDays: lwpInPeriod,
      remainingDays: remaining,
    }
  })

  const remainingBalance: Record<string, number> = {}
  for (const ps of policyStats) {
    remainingBalance[ps.code] = ps.remainingDays
  }

  return {
    year,
    month: safeMonth,
    monthLabel: `${MONTH_SHORT[safeMonth - 1]} ${year}`,
    pendingRequests: pendingCount,
    totalApprovedDays: approvedDays,
    lwpDaysThisMonth,
    lwpDaysThisYear,
    daysByType,
    policies: policyStats,
    remainingBalance,
    annualQuota: allowances,
  }
}

/**
 * Cancels a pending leave application.
 */
export async function cancelMyLeave(userId: number, leaveId: number) {
  const existing = await prisma.leaveRequest.findFirst({
    where: { id: leaveId, userId },
    select: { id: true, status: true, startDate: true, endDate: true },
  })

  if (!existing) {
    throw new LeaveServiceError('Leave request not found', 404)
  }

  if (existing.status !== 'PENDING') {
    throw new LeaveServiceError(
      `Cannot cancel a leave request with status "${existing.status}". Only pending leaves can be cancelled.`,
      400,
    )
  }

  const updated = await prisma.leaveRequest.update({
    where: { id: leaveId },
    data: { status: 'CANCELLED' },
    select: leaveSelect,
  })

  void logAudit({
    actorId: userId,
    action: 'CANCEL_LEAVE',
    entityType: 'LEAVE_REQUEST',
    entityId: leaveId,
    before: { status: 'PENDING' },
    after: { status: 'CANCELLED' },
  })

  return serializeLeave(updated)
}

/**
 * Returns all employee leaves for Admins and Managers, including live LWP preview on PENDING requests.
 */
export async function getAllLeaves(query: ListLeavesQueryInput) {
  const page = Math.max(1, query.page || 1)
  const limit = Math.min(100, Math.max(1, query.limit || 20))
  const skip = (page - 1) * limit

  const where: Prisma.LeaveRequestWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.leaveType ? { leaveType: query.leaveType } : {}),
    ...(query.userId ? { userId: query.userId } : {}),
    ...(query.startDate ? { startDate: { gte: toDateOnly(query.startDate) } } : {}),
    ...(query.endDate ? { endDate: { lte: toDateOnly(query.endDate) } } : {}),
    ...(query.search
      ? {
          user: {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
            ],
          },
        }
      : {}),
  }

  const [records, total, pendingCount] = await Promise.all([
    prisma.leaveRequest.findMany({
      where,
      select: leaveSelect,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.leaveRequest.count({ where }),
    prisma.leaveRequest.count({ where: { status: 'PENDING' } }),
  ])

  const enriched = await Promise.all(
    records.map(async (row) => {
      const base = serializeLeave(row)
      if (row.status !== 'PENDING') {
        return base
      }
      const evaluation = await evaluateLeaveQuotaAllocation(prisma, {
        userId: row.userId,
        leaveType: row.leaveType,
        startDate: row.startDate,
        endDate: row.endDate,
        excludeLeaveId: row.id,
      })
      return {
        ...base,
        approvalPreview: {
          paidDays: evaluation.paidDays,
          lwpDays: evaluation.lwpDays,
          isLwp: evaluation.isLwp,
          warningMessage: evaluation.warningMessage,
        },
      }
    }),
  )

  return {
    records: enriched,
    pendingCount,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  }
}

/**
 * Approves or Rejects an employee leave request.
 * On approval, re-evaluates remaining period quota inside the transaction and marks excess days as LWP.
 */
export async function reviewLeave(
  adminId: number,
  leaveId: number,
  input: ReviewLeaveInput,
) {
  const leave = await prisma.leaveRequest.findUnique({
    where: { id: leaveId },
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  })

  if (!leave) {
    throw new LeaveServiceError('Leave request not found', 404)
  }

  if (leave.status !== 'PENDING') {
    throw new LeaveServiceError(
      `This leave request has already been ${leave.status.toLowerCase()}.`,
      400,
    )
  }

  const newStatus: LeaveStatus = input.action === 'APPROVE' ? 'APPROVED' : 'REJECTED'

  const { updated, evaluation } = await prisma.$transaction(async (tx) => {
    let evalResult: LeaveQuotaEvaluation | null = null
    let nextReason = input.remarks
      ? `${leave.reason || ''} [Reviewer Note: ${input.remarks}]`.trim()
      : leave.reason

    if (newStatus === 'APPROVED') {
      evalResult = await evaluateLeaveQuotaAllocation(tx, {
        userId: leave.userId,
        leaveType: leave.leaveType,
        startDate: leave.startDate,
        endDate: leave.endDate,
        excludeLeaveId: leave.id,
      })

      if (evalResult.lwpDays > 0 && evalResult.policy.isPaid) {
        const autoTag =
          evalResult.paidDays === 0
            ? `[Auto LWP: ${evalResult.lwpDays} day(s) beyond quota]`
            : `[Auto Split: ${evalResult.paidDays} Paid, ${evalResult.lwpDays} LWP]`
        if (!nextReason?.includes('[Auto ')) {
          nextReason = `${nextReason || ''} ${autoTag}`.trim()
        }
      }
    }

    const reviewed = await tx.leaveRequest.update({
      where: { id: leaveId },
      data: {
        status: newStatus,
        approvedById: adminId,
        approvedAt: new Date(),
        reason: nextReason,
        rejectionReason:
          newStatus === 'REJECTED' ? input.remarks || 'Rejected by reviewer' : null,
        ...(evalResult
          ? {
              totalDays: evalResult.totalDays,
              paidDays: evalResult.paidDays,
              lwpDays: evalResult.lwpDays,
              isLwp: evalResult.isLwp,
              lwpDates: evalResult.lwpDates,
            }
          : {}),
      },
      select: leaveSelect,
    })

    // If approved, automatically sync attendance days as 'LEAVE'
    if (newStatus === 'APPROVED' && evalResult) {
      const lwpSet = new Set(evalResult.lwpDates)
      const dates = getDatesInRange(leave.startDate, leave.endDate)
      for (const d of dates) {
        const dStr = formatDate(d)
        const isLwpDay = lwpSet.has(dStr)
        const noteText = isLwpDay
          ? `Approved Leave (${leave.leaveType} - LWP)`
          : `Approved Leave (${leave.leaveType} - Paid)`

        await tx.attendance.upsert({
          where: {
            userId_date: {
              userId: leave.userId,
              date: d,
            },
          },
          update: {
            status: 'LEAVE',
            notes: noteText,
          },
          create: {
            userId: leave.userId,
            date: d,
            status: 'LEAVE',
            notes: noteText,
          },
        })
      }
    }

    return { updated: reviewed, evaluation: evalResult }
  })

  void logAudit({
    actorId: adminId,
    action: `LEAVE_${newStatus}`,
    entityType: 'LEAVE_REQUEST',
    entityId: leaveId,
    before: { status: 'PENDING' },
    after: {
      status: newStatus,
      approvedById: adminId,
      remarks: input.remarks,
      ...(evaluation
        ? {
            paidDays: evaluation.paidDays,
            lwpDays: evaluation.lwpDays,
            isLwp: evaluation.isLwp,
          }
        : {}),
    },
  })

  // Notify the employee
  try {
    const lwpNotice =
      newStatus === 'APPROVED' && evaluation && evaluation.lwpDays > 0
        ? ` Note: ${evaluation.lwpDays} day(s) marked as LWP (Loss of Pay) due to leave quota exhaustion.`
        : ''

    await createInAppNotification({
      userId: leave.userId,
      type: newStatus === 'APPROVED' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
      title: `Leave Request ${newStatus === 'APPROVED' ? 'Approved' : 'Rejected'}`,
      body: `Your leave request for ${formatDate(leave.startDate)} to ${formatDate(leave.endDate)} has been ${newStatus.toLowerCase()}.${lwpNotice}${input.remarks ? ` Reviewer note: ${input.remarks}` : ''}`,
      entityType: 'LEAVE_REQUEST',
      entityId: leave.id,
    })
  } catch (err) {
    console.error('[LeaveService] Failed to notify employee:', err)
  }

  return serializeLeave(updated)
}

/**
 * Retrieves the document file path and metadata for a leave request.
 * Authorizes the leave owner, admin, or users with leave.manage permission.
 */
export async function getLeaveDocument(
  leaveId: number,
  viewer: { id: number; role?: string; permissions?: string[] },
) {
  const leave = await prisma.leaveRequest.findUnique({
    where: { id: leaveId },
    select: {
      id: true,
      userId: true,
      documentPath: true,
      documentName: true,
      documentType: true,
    },
  })

  if (!leave) {
    throw new LeaveServiceError('Leave request not found', 404)
  }

  const isOwner = leave.userId === viewer.id
  const isAdmin = viewer.role?.toUpperCase() === 'ADMIN'
  const canManage = Boolean(viewer.permissions?.includes('leave.manage'))

  if (!isOwner && !isAdmin && !canManage) {
    throw new LeaveServiceError('You do not have permission to view this document', 403)
  }

  if (!leave.documentPath) {
    throw new LeaveServiceError('No document attached to this leave request', 404)
  }

  if (!fs.existsSync(leave.documentPath)) {
    throw new LeaveServiceError('Attached document file was not found on server', 404)
  }

  return {
    filePath: leave.documentPath,
    documentName: leave.documentName || 'leave-document',
    documentType: leave.documentType || 'application/octet-stream',
  }
}

/**
 * Returns all configured leave policies (active and inactive), ordered by sortOrder.
 */
export async function getLeavePolicies() {
  const rows = await prisma.leaveTypePolicy.findMany({
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  })
  return rows.map((r) => ({ ...r, quota: Number(r.quota) }))
}

/**
 * Returns only active leave policies for employee selection and dashboard stat cards.
 */
export async function getActiveLeavePolicies() {
  const rows = await prisma.leaveTypePolicy.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  })
  return rows.map((r) => ({ ...r, quota: Number(r.quota) }))
}

/**
 * Creates a new leave category / policy.
 */
export async function createLeavePolicy(input: CreateLeavePolicyInput) {
  const code =
    input.code?.trim() || input.name.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_')
  const existing = await prisma.leaveTypePolicy.findFirst({
    where: {
      OR: [
        { code },
        { name: { equals: input.name.trim(), mode: 'insensitive' } },
      ],
    },
  })

  if (existing) {
    throw new LeaveServiceError(
      `A leave policy with name "${input.name}" or code "${code}" already exists`,
      409,
    )
  }

  const created = await prisma.leaveTypePolicy.create({
    data: {
      name: input.name.trim(),
      code,
      quota: input.quota,
      period: input.period,
      isPaid: input.isPaid,
      requiresDocument: input.requiresDocument,
      documentDescription: input.documentDescription?.trim() || null,
      description: input.description?.trim() || null,
      isActive: input.isActive ?? true,
      sortOrder: input.sortOrder ?? 0,
    },
  })
  return { ...created, quota: Number(created.quota) }
}

/**
 * Updates an existing leave policy (quotas, periods, rules, etc.).
 */
export async function updateLeavePolicy(id: number, input: UpdateLeavePolicyInput) {
  const existing = await prisma.leaveTypePolicy.findUnique({
    where: { id },
  })

  if (!existing) {
    throw new LeaveServiceError('Leave policy not found', 404)
  }

  if (input.name && input.name.trim() !== existing.name) {
    const duplicate = await prisma.leaveTypePolicy.findFirst({
      where: {
        id: { not: id },
        name: { equals: input.name.trim(), mode: 'insensitive' },
      },
    })
    if (duplicate) {
      throw new LeaveServiceError(
        `A leave policy with name "${input.name}" already exists`,
        409,
      )
    }
  }

  const updated = await prisma.leaveTypePolicy.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.code !== undefined ? { code: input.code.trim().toUpperCase() } : {}),
      ...(input.quota !== undefined ? { quota: input.quota } : {}),
      ...(input.period !== undefined ? { period: input.period } : {}),
      ...(input.isPaid !== undefined ? { isPaid: input.isPaid } : {}),
      ...(input.requiresDocument !== undefined
        ? { requiresDocument: input.requiresDocument }
        : {}),
      ...(input.documentDescription !== undefined
        ? { documentDescription: input.documentDescription?.trim() || null }
        : {}),
      ...(input.description !== undefined
        ? { description: input.description?.trim() || null }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
  })
  return { ...updated, quota: Number(updated.quota) }
}

/**
 * Deletes or deactivates a leave policy.
 */
export async function deleteLeavePolicy(id: number) {
  const existing = await prisma.leaveTypePolicy.findUnique({
    where: { id },
    include: { _count: { select: { leaveRequests: true } } },
  })

  if (!existing) {
    throw new LeaveServiceError('Leave policy not found', 404)
  }

  if (existing._count.leaveRequests > 0) {
    const deactivated = await prisma.leaveTypePolicy.update({
      where: { id },
      data: { isActive: false },
    })
    return {
      ...deactivated,
      quota: Number(deactivated.quota),
      softDeleted: true,
      message: 'Policy has existing leave records, deactivated successfully.',
    }
  }

  const deleted = await prisma.leaveTypePolicy.delete({
    where: { id },
  })
  return { ...deleted, quota: Number(deleted.quota) }
}
