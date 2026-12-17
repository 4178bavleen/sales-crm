import { prisma } from '../../config/database.js'
import { AppError } from '../../common/errors/AppErrors.js'
import { logAudit } from '../audit/audit.service.js'
import { createInAppNotification } from '../notifications/notification.service.js'
import { syncModulePermissions } from '../permission/permission.service.js'
import { getMyLeaveStats } from '../leaves/leave.service.js'
import type { Prisma } from '../../generated/prisma/client.js'
import type {
  CreateSalarySlipInput,
  GenerateMonthlyPayrollInput,
  SalarySlipFilterInput,
  UpdateSalarySlipInput,
} from './salary-slip.validation.js'

export class SalarySlipError extends AppError {
  constructor(message: string, statusCode = 400) {
    super(statusCode, message)
    this.name = 'SalarySlipError'
  }
}

type SalarySlipStatus = 'DRAFT' | 'ISSUED' | 'PAID' | 'CANCELLED'

const salarySlipInclude = {
  items: {
    orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
  },
  statusHistory: {
    orderBy: { changedAt: 'desc' },
    include: {
      changedBy: {
        select: { id: true, name: true, email: true },
      },
    },
  },
  employee: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      joiningDate: true,
      role: { select: { id: true, name: true } },
      employeeProfile: {
        select: {
          employeeCode: true,
          designationTitle: true,
          departmentId: true,
          designationId: true,
        },
      },
    },
  },
  department: {
    select: { id: true, name: true },
  },
  designationRef: {
    select: { id: true, name: true },
  },
  createdBy: {
    select: { id: true, name: true, email: true },
  },
  updatedBy: {
    select: { id: true, name: true, email: true },
  },
} satisfies Prisma.SalarySlipInclude

function parseDateOnly(value?: string | null): Date | null {
  if (!value) return null
  const clean = value.slice(0, 10)
  const parsed = new Date(`${clean}T00:00:00.000Z`)
  if (Number.isNaN(parsed.getTime())) {
    throw new SalarySlipError(`Invalid date format: ${value}`, 400)
  }
  return parsed
}

function formatDateOnly(value?: Date | null): string | null {
  if (!value) return null
  return value.toISOString().slice(0, 10)
}

function monthPeriodBounds(payMonth: number, payYear: number) {
  const daysInMonth = new Date(Date.UTC(payYear, payMonth, 0)).getUTCDate()
  const mm = String(payMonth).padStart(2, '0')
  const start = new Date(`${payYear}-${mm}-01T00:00:00.000Z`)
  const end = new Date(`${payYear}-${mm}-${String(daysInMonth).padStart(2, '0')}T00:00:00.000Z`)
  return { start, end, daysInMonth }
}

function computeTotals(items: Array<{ type: 'EARNING' | 'DEDUCTION'; amount: number }>) {
  let grossEarnings = 0
  let totalDeductions = 0

  for (const item of items) {
    const amt = Math.max(0, Number(item.amount) || 0)
    if (item.type === 'EARNING') grossEarnings += amt
    else totalDeductions += amt
  }

  grossEarnings = Math.round(grossEarnings * 100) / 100
  totalDeductions = Math.round(totalDeductions * 100) / 100
  const netPay = Math.max(0, Math.round((grossEarnings - totalDeductions) * 100) / 100)

  return { grossEarnings, totalDeductions, netPay }
}

function serializeSalarySlip(record: any) {
  return {
    id: record.id,
    slipNumber: record.slipNumber,
    status: record.status,
    payMonth: record.payMonth,
    payYear: record.payYear,
    periodStart: formatDateOnly(record.periodStart),
    periodEnd: formatDateOnly(record.periodEnd),
    issueDate: formatDateOnly(record.issueDate),
    paidAt: record.paidAt ? record.paidAt.toISOString() : null,
    paymentMethod: record.paymentMethod,
    paymentReference: record.paymentReference ?? '',

    employeeId: record.employeeId,
    employeeName: record.employeeName,
    employeeEmail: record.employeeEmail ?? '',
    employeeCode: record.employeeCode ?? '',
    fatherName: record.fatherName ?? '',
    dateOfBirth: formatDateOnly(record.dateOfBirth),
    departmentId: record.departmentId,
    departmentName: record.departmentName ?? record.department?.name ?? '',
    designationId: record.designationId,
    designation: record.designation,
    joiningDate: formatDateOnly(record.joiningDate),
    panNumber: record.panNumber ?? '',
    bankName: record.bankName ?? '',
    bankAccountNumber: record.bankAccountNumber ?? '',
    bankIfscCode: record.bankIfscCode ?? '',

    totalDays: Number(record.totalDays ?? 30),
    paidDays: Number(record.paidDays ?? 30),
    lopDays: Number(record.lopDays ?? 0),

    currency: record.currency ?? 'INR',
    grossEarnings: Number(record.grossEarnings ?? 0),
    totalDeductions: Number(record.totalDeductions ?? 0),
    netPay: Number(record.netPay ?? 0),

    companyName: record.companyName,
    companyAddressLine1: record.companyAddressLine1 ?? '',
    companyAddressLine2: record.companyAddressLine2 ?? '',
    companyEmail: record.companyEmail ?? '',
    companyPhone1: record.companyPhone1 ?? '',
    companyPhone2: record.companyPhone2 ?? '',
    companyWebsite: record.companyWebsite ?? '',
    registrationNumber: record.registrationNumber ?? '',
    companyLogo: record.companyLogo ?? '/logo/vis-logo.png',
    showIsoBadge: record.showIsoBadge,

    notes: record.notes ?? '',
    signatoryName: record.signatoryName,
    signatoryDesignation: record.signatoryDesignation,
    signatureDataUrl: record.signatureDataUrl ?? null,

    issuedAt: record.issuedAt ? record.issuedAt.toISOString() : null,
    cancelledAt: record.cancelledAt ? record.cancelledAt.toISOString() : null,
    statusReason: record.statusReason ?? null,

    items: (record.items ?? []).map((item: any) => ({
      id: item.id,
      type: item.type,
      label: item.label,
      scale: item.scale ?? '',
      amount: Number(item.amount ?? 0),
      sortOrder: item.sortOrder,
    })),

    statusHistory: (record.statusHistory ?? []).map((h: any) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      note: h.note ?? null,
      changedAt: h.changedAt.toISOString(),
      changedBy: h.changedBy ?? null,
    })),

    employee: record.employee ?? null,
    department: record.department ?? null,
    designationRef: record.designationRef ?? null,
    createdBy: record.createdBy ?? null,
    updatedBy: record.updatedBy ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  }
}

export async function ensureSalarySlipPermissions(): Promise<void> {
  try {
    const definitions = [
      ['salary_slips.view', 'View salary slips'],
      ['salary_slips.view_own', 'View own monthly salary tracker and issued salary slips'],
      ['salary_slips.create', 'Create and generate salary slips'],
      ['salary_slips.edit', 'Edit salary slips and update status'],
      ['salary_slips.delete', 'Delete salary slips'],
      ['salary_slips.issue', 'Issue and mark salary slips paid'],
    ] as const

    const { newlyCreatedPermissions } = await syncModulePermissions(definitions)
    const viewOwnPerm = newlyCreatedPermissions.find((p) => p.code === 'salary_slips.view_own')
    if (viewOwnPerm) {
      const nonAdminRoles = await prisma.role.findMany({
        where: { name: { not: 'ADMIN' } },
        select: { id: true },
      })
      if (nonAdminRoles.length > 0) {
        await prisma.rolePermission.createMany({
          data: nonAdminRoles.map((r) => ({
            roleId: r.id,
            permissionId: viewOwnPerm.id,
          })),
          skipDuplicates: true,
        })
      }
    }
  } catch (err) {
    console.warn('Could not auto-seed salary slip permissions:', err)
  }
}

export async function generateNextSlipNumber(payMonth?: number, payYear?: number): Promise<string> {
  const now = new Date()
  const year = payYear ?? now.getFullYear()
  const month = payMonth ?? now.getMonth() + 1
  const prefix = `VIS/PAY/${year}/${String(month).padStart(2, '0')}/`

  const existing = await prisma.salarySlip.findMany({
    where: {
      slipNumber: { startsWith: prefix },
    },
    select: { slipNumber: true },
  })

  let maxSeq = 0
  for (const row of existing) {
    const match = row.slipNumber.match(/(\d+)\s*$/)
    if (match) {
      const n = Number.parseInt(match[1], 10)
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`
}

async function validateLinks(
  employeeId?: number | null,
  departmentId?: number | null,
  designationId?: number | null,
) {
  if (employeeId) {
    const emp = await prisma.user.findFirst({
      where: { id: employeeId, deletedAt: null },
      select: { id: true },
    })
    if (!emp) throw new SalarySlipError('Linked employee not found', 404)
  }

  if (departmentId) {
    const dept = await prisma.hrDepartment.findUnique({
      where: { id: departmentId },
      select: { id: true },
    })
    if (!dept) throw new SalarySlipError('Department not found', 404)
  }

  if (designationId) {
    const desig = await prisma.hrDesignation.findUnique({
      where: { id: designationId },
      select: { id: true },
    })
    if (!desig) throw new SalarySlipError('Designation not found', 404)
  }
}

function lifecycleTimestampsForStatus(status: SalarySlipStatus, existing?: any) {
  const now = new Date()
  return {
    issuedAt:
      (status === 'ISSUED' || status === 'PAID') && !existing?.issuedAt
        ? now
        : existing?.issuedAt ?? undefined,
    paidAt:
      status === 'PAID' && !existing?.paidAt
        ? now
        : existing?.paidAt ?? undefined,
    cancelledAt:
      status === 'CANCELLED' && !existing?.cancelledAt
        ? now
        : existing?.cancelledAt ?? undefined,
  }
}

type AttendanceRowLite = {
  date: Date
  status: string
  notes?: string | null
}

type LeaveRowLite = {
  id?: number
  leaveType: string
  status: string
  startDate: Date
  endDate: Date
  lwpDays?: Prisma.Decimal | number | null
  paidDays?: Prisma.Decimal | number | null
  isLwp?: boolean | null
  lwpDates?: Prisma.JsonValue | null
  reason?: string | null
  policy?: { name?: string | null; isPaid: boolean } | null
}

export interface PayrollBreakdownEvent {
  date: string
  endDate?: string
  type: 'LWP_LEAVE' | 'PAID_LEAVE' | 'ABSENT' | 'HALF_DAY' | 'PENDING_LWP'
  label: string
  days: number
  impactAmount: number
}

function getDateStringsBetween(start: Date, end: Date): string[] {
  const out: string[] = []
  const cur = new Date(start)
  while (cur <= end) {
    out.push(cur.toISOString().slice(0, 10))
    cur.setUTCDate(cur.getUTCDate() + 1)
  }
  return out
}

function splitLeaveDatesForMonth(lv: LeaveRowLite, monthStartStr: string, monthEndStr: string) {
  const allDates = getDateStringsBetween(lv.startDate, lv.endDate)
  let paidDates: string[]
  let lwpDates: string[]

  if (Array.isArray(lv.lwpDates)) {
    const lwpSet = new Set(lv.lwpDates.map((d) => String(d).slice(0, 10)))
    lwpDates = allDates.filter((d) => lwpSet.has(d))
    paidDates = allDates.filter((d) => !lwpSet.has(d))
  } else if (lv.leaveType.toUpperCase() === 'UNPAID' || lv.policy?.isPaid === false) {
    paidDates = []
    lwpDates = allDates
  } else {
    const lwpCount = Math.round(Number(lv.lwpDays ?? 0))
    const paidCount = Math.max(0, allDates.length - lwpCount)
    paidDates = allDates.slice(0, paidCount)
    lwpDates = allDates.slice(paidCount)
  }

  return {
    paidInMonth: paidDates.filter((d) => d >= monthStartStr && d <= monthEndStr),
    lwpInMonth: lwpDates.filter((d) => d >= monthStartStr && d <= monthEndStr),
  }
}

function buildPayrollSummaryFromRecords(params: {
  monthlySalary: number | null
  payMonth: number
  payYear: number
  attendanceRecords: AttendanceRowLite[]
  leaveRequests: LeaveRowLite[]
}) {
  const { monthlySalary, payMonth, payYear, attendanceRecords, leaveRequests } = params
  const { start, end, daysInMonth } = monthPeriodBounds(payMonth, payYear)
  const monthStartStr = formatDateOnly(start)!
  const monthEndStr = formatDateOnly(end)!

  const salaryVal = monthlySalary && monthlySalary > 0 ? monthlySalary : 0
  const perDayRate = salaryVal > 0 ? Math.round((salaryVal / daysInMonth) * 100) / 100 : 0
  const rawPerDay = salaryVal > 0 ? salaryVal / daysInMonth : 0

  const approvedLwpDates = new Set<string>()
  const approvedPaidDates = new Set<string>()
  const pendingLwpDates = new Set<string>()
  const breakdown: PayrollBreakdownEvent[] = []

  for (const lv of leaveRequests) {
    const { paidInMonth, lwpInMonth } = splitLeaveDatesForMonth(lv, monthStartStr, monthEndStr)
    const policyLabel = lv.policy?.name || lv.leaveType

    if (lv.status === 'APPROVED') {
      for (const d of lwpInMonth) approvedLwpDates.add(d)
      for (const d of paidInMonth) approvedPaidDates.add(d)

      if (paidInMonth.length > 0) {
        breakdown.push({
          date: paidInMonth[0],
          endDate: paidInMonth[paidInMonth.length - 1],
          type: 'PAID_LEAVE',
          label: `${policyLabel} (Paid)`,
          days: paidInMonth.length,
          impactAmount: 0,
        })
      }
      if (lwpInMonth.length > 0) {
        breakdown.push({
          date: lwpInMonth[0],
          endDate: lwpInMonth[lwpInMonth.length - 1],
          type: 'LWP_LEAVE',
          label:
            lv.leaveType.toUpperCase() === 'UNPAID'
              ? 'Unpaid Leave (LWP)'
              : `${policyLabel} — LWP (Quota Exhausted)`,
          days: lwpInMonth.length,
          impactAmount: Math.round(rawPerDay * lwpInMonth.length * 100) / 100,
        })
      }
    } else if (lv.status === 'PENDING') {
      const uniquePendingLwp = lwpInMonth.filter((d) => !approvedLwpDates.has(d))
      for (const d of uniquePendingLwp) pendingLwpDates.add(d)
      if (uniquePendingLwp.length > 0) {
        breakdown.push({
          date: uniquePendingLwp[0],
          endDate: uniquePendingLwp[uniquePendingLwp.length - 1],
          type: 'PENDING_LWP',
          label: `Pending ${policyLabel} (Will be LWP if approved)`,
          days: uniquePendingLwp.length,
          impactAmount: Math.round(rawPerDay * uniquePendingLwp.length * 100) / 100,
        })
      }
    }
  }

  let absentDays = 0
  let halfDays = 0
  let presentDays = 0

  for (const r of attendanceRecords) {
    const dStr = formatDateOnly(r.date)!
    if (approvedLwpDates.has(dStr)) {
      continue
    }
    if (r.status === 'ABSENT') {
      absentDays += 1
      breakdown.push({
        date: dStr,
        type: 'ABSENT',
        label: 'Marked Absent (LOP)',
        days: 1,
        impactAmount: Math.round(rawPerDay * 100) / 100,
      })
    } else if (r.status === 'HALF_DAY') {
      halfDays += 0.5
      breakdown.push({
        date: dStr,
        type: 'HALF_DAY',
        label: 'Half Day (0.5 LOP)',
        days: 0.5,
        impactAmount: Math.round(rawPerDay * 0.5 * 100) / 100,
      })
    } else if (r.status === 'PRESENT' || r.status === 'LATE') {
      presentDays += 1
    }
  }

  breakdown.sort((a, b) => a.date.localeCompare(b.date))

  const lwpLeaveDays = approvedLwpDates.size
  const paidLeaveDays = approvedPaidDates.size
  const lopDays = Math.min(daysInMonth, Math.round((lwpLeaveDays + absentDays + halfDays) * 10) / 10)
  const paidDays = Math.max(0, Math.round((daysInMonth - lopDays) * 10) / 10)
  const lopDeduction = salaryVal > 0 ? Math.round(rawPerDay * lopDays * 100) / 100 : 0
  const estimatedNetPay =
    salaryVal > 0 ? Math.max(0, Math.round((salaryVal - lopDeduction) * 100) / 100) : 0

  const pendingLwpDays = pendingLwpDates.size
  const pendingLopDeduction =
    salaryVal > 0 ? Math.round(rawPerDay * pendingLwpDays * 100) / 100 : 0
  const netPayIfPendingApproved =
    salaryVal > 0
      ? Math.max(0, Math.round((estimatedNetPay - pendingLopDeduction) * 100) / 100)
      : 0

  return {
    totalDays: daysInMonth,
    paidDays,
    lopDays,
    lwpLeaveDays,
    paidLeaveDays,
    absentDays,
    halfDays,
    presentDays,
    monthlySalary: salaryVal > 0 ? salaryVal : null,
    perDayRate,
    lopDeduction,
    estimatedNetPay,
    pendingLwpDays,
    pendingLopDeduction,
    netPayIfPendingApproved,
    attendanceRecordsCount: attendanceRecords.length,
    breakdown,
  }
}

export async function getSalarySlipOptions(payMonth?: number, payYear?: number) {
  const now = new Date()
  const targetMonth = payMonth ?? now.getMonth() + 1
  const targetYear = payYear ?? now.getFullYear()
  const { start, end } = monthPeriodBounds(targetMonth, targetYear)

  const [employees, departments, designations, roles, nextSlipNumber, monthAttendance, monthLeaves] =
    await Promise.all([
      prisma.user.findMany({
        where: { deletedAt: null },
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          joiningDate: true,
          role: { select: { id: true, name: true } },
          employeeProfile: {
            select: {
              employeeCode: true,
              fatherName: true,
              dateOfBirth: true,
              designationTitle: true,
              officialMail: true,
              departmentId: true,
              department: { select: { id: true, name: true } },
              designationId: true,
              designation: { select: { id: true, name: true } },
              panNumber: true,
              bankName: true,
              bankAccountNumber: true,
              bankIfscCode: true,
              salary: true,
            },
          },
        },
      }),
      prisma.hrDepartment.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true },
      }),
      prisma.hrDesignation.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true, departmentId: true },
      }),
      prisma.role.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true },
      }),
      generateNextSlipNumber(targetMonth, targetYear),
      prisma.attendance.findMany({
        where: { date: { gte: start, lte: end } },
        select: { userId: true, date: true, status: true, notes: true },
      }),
      prisma.leaveRequest.findMany({
        where: {
          status: { in: ['APPROVED', 'PENDING'] },
          startDate: { lte: end },
          endDate: { gte: start },
        },
        select: {
          id: true,
          userId: true,
          leaveType: true,
          status: true,
          startDate: true,
          endDate: true,
          lwpDays: true,
          paidDays: true,
          isLwp: true,
          lwpDates: true,
          policy: { select: { name: true, isPaid: true } },
        },
      }),
    ])

  const attendanceByUser = new Map<number, AttendanceRowLite[]>()
  for (const row of monthAttendance) {
    const list = attendanceByUser.get(row.userId)
    if (list) list.push(row)
    else attendanceByUser.set(row.userId, [row])
  }

  const leavesByUser = new Map<number, LeaveRowLite[]>()
  for (const row of monthLeaves) {
    const list = leavesByUser.get(row.userId)
    if (list) list.push(row)
    else leavesByUser.set(row.userId, [row])
  }

  return {
    employees: employees.map((u) => {
      const salary = u.employeeProfile?.salary ? Number(u.employeeProfile.salary) : null
      const summary = buildPayrollSummaryFromRecords({
        monthlySalary: salary,
        payMonth: targetMonth,
        payYear: targetYear,
        attendanceRecords: attendanceByUser.get(u.id) ?? [],
        leaveRequests: leavesByUser.get(u.id) ?? [],
      })

      return {
        id: u.id,
        name: u.name,
        email: u.employeeProfile?.officialMail || u.email,
        phone: u.phone,
        isActive: u.isActive,
        roleName: u.role?.name ?? null,
        joiningDate: u.joiningDate ? u.joiningDate.toISOString().slice(0, 10) : null,
        employeeCode: u.employeeProfile?.employeeCode ?? null,
        fatherName: u.employeeProfile?.fatherName ?? null,
        dateOfBirth: u.employeeProfile?.dateOfBirth
          ? u.employeeProfile.dateOfBirth.toISOString().slice(0, 10)
          : null,
        designationTitle:
          u.employeeProfile?.designationTitle ??
          u.employeeProfile?.designation?.name ??
          null,
        departmentId: u.employeeProfile?.departmentId ?? null,
        departmentName: u.employeeProfile?.department?.name ?? null,
        designationId: u.employeeProfile?.designationId ?? null,
        panNumber: u.employeeProfile?.panNumber ?? null,
        bankName: u.employeeProfile?.bankName ?? null,
        bankAccountNumber: u.employeeProfile?.bankAccountNumber ?? null,
        bankIfscCode: u.employeeProfile?.bankIfscCode ?? null,
        salary,
        payrollSummary: {
          totalDays: summary.totalDays,
          paidDays: summary.paidDays,
          lopDays: summary.lopDays,
          lwpLeaveDays: summary.lwpLeaveDays,
          absentDays: summary.absentDays,
          halfDays: summary.halfDays,
          perDayRate: summary.perDayRate,
          lopDeduction: summary.lopDeduction,
          estimatedNetPay: summary.estimatedNetPay,
        },
      }
    }),
    departments,
    designations,
    roles,
    nextSlipNumber,
  }
}

export async function getEmployeeAttendanceSummary(
  employeeId: number,
  payMonth: number,
  payYear: number,
) {
  const { start, end } = monthPeriodBounds(payMonth, payYear)

  const [profile, records, leaves] = await Promise.all([
    prisma.employeeProfile.findUnique({
      where: { userId: employeeId },
      select: { salary: true },
    }),
    prisma.attendance.findMany({
      where: {
        userId: employeeId,
        date: { gte: start, lte: end },
      },
      select: { date: true, status: true, notes: true },
    }),
    prisma.leaveRequest.findMany({
      where: {
        userId: employeeId,
        status: { in: ['APPROVED', 'PENDING'] },
        startDate: { lte: end },
        endDate: { gte: start },
      },
      select: {
        id: true,
        leaveType: true,
        status: true,
        startDate: true,
        endDate: true,
        lwpDays: true,
        paidDays: true,
        isLwp: true,
        lwpDates: true,
        policy: { select: { name: true, isPaid: true } },
      },
    }),
  ])

  const monthlySalary =
    profile?.salary !== null && profile?.salary !== undefined ? Number(profile.salary) : null

  return buildPayrollSummaryFromRecords({
    monthlySalary,
    payMonth,
    payYear,
    attendanceRecords: records,
    leaveRequests: leaves,
  })
}

export async function getSalarySlipStats(payMonth?: number, payYear?: number) {
  const where: Prisma.SalarySlipWhereInput = { deletedAt: null }
  if (payMonth) where.payMonth = payMonth
  if (payYear) where.payYear = payYear

  const rows = await prisma.salarySlip.findMany({
    where,
    select: {
      status: true,
      grossEarnings: true,
      totalDeductions: true,
      netPay: true,
    },
  })

  const stats = {
    total: rows.length,
    drafts: 0,
    issued: 0,
    paid: 0,
    cancelled: 0,
    totalGrossEarnings: 0,
    totalDeductions: 0,
    totalNetPay: 0,
  }

  for (const row of rows) {
    if (row.status === 'DRAFT') stats.drafts += 1
    else if (row.status === 'ISSUED') stats.issued += 1
    else if (row.status === 'PAID') stats.paid += 1
    else if (row.status === 'CANCELLED') stats.cancelled += 1

    if (row.status !== 'CANCELLED') {
      stats.totalGrossEarnings += Number(row.grossEarnings ?? 0)
      stats.totalDeductions += Number(row.totalDeductions ?? 0)
      stats.totalNetPay += Number(row.netPay ?? 0)
    }
  }

  stats.totalGrossEarnings = Math.round(stats.totalGrossEarnings * 100) / 100
  stats.totalDeductions = Math.round(stats.totalDeductions * 100) / 100
  stats.totalNetPay = Math.round(stats.totalNetPay * 100) / 100

  return stats
}

export async function listSalarySlips(filters: SalarySlipFilterInput) {
  const page = filters.page ?? 1
  const limit = filters.limit ?? 50
  const skip = (page - 1) * limit

  const where: Prisma.SalarySlipWhereInput = {
    deletedAt: null,
  }

  if (filters.status && filters.status !== 'ALL') {
    where.status = filters.status
  }
  if (filters.payMonth) {
    where.payMonth = filters.payMonth
  }
  if (filters.payYear) {
    where.payYear = filters.payYear
  }
  if (filters.employeeId) {
    where.employeeId = filters.employeeId
  }

  if (filters.search?.trim()) {
    const q = filters.search.trim()
    where.OR = [
      { slipNumber: { contains: q, mode: 'insensitive' } },
      { employeeName: { contains: q, mode: 'insensitive' } },
      { employeeCode: { contains: q, mode: 'insensitive' } },
      { employeeEmail: { contains: q, mode: 'insensitive' } },
      { designation: { contains: q, mode: 'insensitive' } },
      { departmentName: { contains: q, mode: 'insensitive' } },
    ]
  }

  const [total, items] = await Promise.all([
    prisma.salarySlip.count({ where }),
    prisma.salarySlip.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ payYear: 'desc' }, { payMonth: 'desc' }, { updatedAt: 'desc' }],
      include: salarySlipInclude,
    }),
  ])

  return {
    data: items.map(serializeSalarySlip),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  }
}

export async function getSalarySlipById(id: number) {
  const record = await prisma.salarySlip.findFirst({
    where: { id, deletedAt: null },
    include: salarySlipInclude,
  })

  if (!record) {
    throw new SalarySlipError('Salary slip not found', 404)
  }

  return serializeSalarySlip(record)
}

export async function createSalarySlip(input: CreateSalarySlipInput, actorId: number) {
  await validateLinks(input.employeeId, input.departmentId, input.designationId)

  const slipNumber = input.slipNumber?.trim()
    ? input.slipNumber.trim()
    : await generateNextSlipNumber(input.payMonth, input.payYear)

  const duplicate = await prisma.salarySlip.findUnique({
    where: { slipNumber },
    select: { id: true },
  })
  if (duplicate) {
    throw new SalarySlipError(`Salary slip number "${slipNumber}" already exists`, 409)
  }

  const bounds = monthPeriodBounds(input.payMonth, input.payYear)
  const periodStart = parseDateOnly(input.periodStart) ?? bounds.start
  const periodEnd = parseDateOnly(input.periodEnd) ?? bounds.end
  const issueDate = parseDateOnly(input.issueDate)
  const joiningDate = parseDateOnly(input.joiningDate)
  const dateOfBirth = parseDateOnly(input.dateOfBirth)

  if (!issueDate) {
    throw new SalarySlipError('Issue date is required', 400)
  }

  const totals = computeTotals(input.items)
  const status = (input.status ?? 'DRAFT') as SalarySlipStatus
  const timestamps = lifecycleTimestampsForStatus(status)
  const explicitPaidAt = input.paidAt ? new Date(input.paidAt) : undefined

  const created = await prisma.$transaction(async (tx) => {
    const slip = await tx.salarySlip.create({
      data: {
        slipNumber,
        status,
        payMonth: input.payMonth,
        payYear: input.payYear,
        periodStart,
        periodEnd,
        issueDate,
        paidAt: explicitPaidAt ?? timestamps.paidAt,
        paymentMethod: input.paymentMethod ?? 'BANK_TRANSFER',
        paymentReference: input.paymentReference || null,

        employeeId: input.employeeId ?? null,
        employeeName: input.employeeName,
        employeeEmail: input.employeeEmail || null,
        employeeCode: input.employeeCode || null,
        fatherName: input.fatherName || null,
        dateOfBirth,
        departmentId: input.departmentId ?? null,
        departmentName: input.departmentName || null,
        designationId: input.designationId ?? null,
        designation: input.designation,
        joiningDate,
        panNumber: input.panNumber || null,
        bankName: input.bankName || null,
        bankAccountNumber: input.bankAccountNumber || null,
        bankIfscCode: input.bankIfscCode || null,

        totalDays: input.totalDays ?? bounds.daysInMonth,
        paidDays: input.paidDays ?? bounds.daysInMonth,
        lopDays: input.lopDays ?? 0,

        currency: input.currency || 'INR',
        grossEarnings: totals.grossEarnings,
        totalDeductions: totals.totalDeductions,
        netPay: totals.netPay,

        companyName: input.companyName || 'Vibrantick Infotech Solutions',
        companyAddressLine1: input.companyAddressLine1 ?? null,
        companyAddressLine2: input.companyAddressLine2 ?? null,
        companyEmail: input.companyEmail ?? null,
        companyPhone1: input.companyPhone1 ?? null,
        companyPhone2: input.companyPhone2 ?? null,
        companyWebsite: input.companyWebsite ?? null,
        registrationNumber: input.registrationNumber ?? null,
        companyLogo: input.companyLogo ?? '/logo/vis-logo.png',
        showIsoBadge: input.showIsoBadge ?? true,

        notes: input.notes ?? null,
        signatoryName: input.signatoryName || 'Auth. Signatory',
        signatoryDesignation: input.signatoryDesignation || 'Auth. Signatory',
        signatureDataUrl: input.signatureDataUrl ?? null,
        statusReason: input.statusReason ?? null,

        issuedAt: timestamps.issuedAt,
        cancelledAt: timestamps.cancelledAt,
        createdById: actorId,
        updatedById: actorId,

        items: {
          create: input.items.map((item, idx) => ({
            type: item.type,
            label: item.label.trim(),
            scale: item.scale?.trim() || null,
            amount: Math.max(0, Number(item.amount) || 0),
            sortOrder: item.sortOrder ?? idx,
          })),
        },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: status,
            changedById: actorId,
            note: `Salary slip created (${status})`,
          },
        },
      },
      include: salarySlipInclude,
    })

    return slip
  }, { timeout: 20000, maxWait: 10000 })

  await logAudit({
    actorId,
    action: 'CREATE',
    entityType: 'SALARY_SLIP',
    entityId: created.id,
    after: {
      slipNumber: created.slipNumber,
      employeeName: created.employeeName,
      payMonth: created.payMonth,
      payYear: created.payYear,
      netPay: Number(created.netPay),
      status: created.status,
    },
  })

  if (created.employeeId && (created.status === 'ISSUED' || created.status === 'PAID')) {
    try {
      await createInAppNotification({
        userId: created.employeeId,
        type: 'SALARY_SLIP_ISSUED',
        title: `Salary Slip ${created.status === 'PAID' ? 'Paid' : 'Issued'} (${created.slipNumber})`,
        body: `Your salary slip for ${String(created.payMonth).padStart(2, '0')}/${created.payYear} (Net Pay: ${created.currency} ${Number(created.netPay).toLocaleString('en-IN')}) is ready.`,
        entityType: 'salary_slip',
        entityId: created.id,
      })
    } catch {
      // ignore notification delivery errors
    }
  }

  if (created.employeeId && (created.status === 'ISSUED' || created.status === 'PAID')) {
    try {
      await fulfillPendingSalarySlipRequestsForSlip(
        { id: created.id, employeeId: created.employeeId, payMonth: created.payMonth, payYear: created.payYear, status: created.status },
        actorId,
      )
    } catch {}
  }

  return serializeSalarySlip(created)
}

export async function updateSalarySlip(
  id: number,
  input: UpdateSalarySlipInput,
  actorId: number,
) {
  const existing = await prisma.salarySlip.findFirst({
    where: { id, deletedAt: null },
    include: salarySlipInclude,
  })
  if (!existing) {
    throw new SalarySlipError('Salary slip not found', 404)
  }

  await validateLinks(input.employeeId, input.departmentId, input.designationId)

  if (input.slipNumber && input.slipNumber.trim() !== existing.slipNumber) {
    const duplicate = await prisma.salarySlip.findUnique({
      where: { slipNumber: input.slipNumber.trim() },
      select: { id: true },
    })
    if (duplicate && duplicate.id !== id) {
      throw new SalarySlipError(
        `Salary slip number "${input.slipNumber.trim()}" already exists`,
        409,
      )
    }
  }

  const nextStatus = (input.status ?? existing.status) as SalarySlipStatus
  const statusChanged = nextStatus !== existing.status
  const timestamps = lifecycleTimestampsForStatus(nextStatus, existing)
  const totals = input.items
    ? computeTotals(input.items)
    : {
        grossEarnings: Number(existing.grossEarnings),
        totalDeductions: Number(existing.totalDeductions),
        netPay: Number(existing.netPay),
      }

  const updated = await prisma.$transaction(async (tx) => {
    if (input.items) {
      await tx.salarySlipItem.deleteMany({
        where: { salarySlipId: id },
      })
    }

    return tx.salarySlip.update({
      where: { id },
      data: {
        ...(input.slipNumber !== undefined ? { slipNumber: input.slipNumber.trim() } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.payMonth !== undefined ? { payMonth: input.payMonth } : {}),
        ...(input.payYear !== undefined ? { payYear: input.payYear } : {}),
        ...(input.periodStart !== undefined
          ? { periodStart: parseDateOnly(input.periodStart) ?? existing.periodStart }
          : {}),
        ...(input.periodEnd !== undefined
          ? { periodEnd: parseDateOnly(input.periodEnd) ?? existing.periodEnd }
          : {}),
        ...(input.issueDate !== undefined
          ? { issueDate: parseDateOnly(input.issueDate) ?? existing.issueDate }
          : {}),
        ...(input.paymentMethod !== undefined ? { paymentMethod: input.paymentMethod } : {}),
        ...(input.paymentReference !== undefined
          ? { paymentReference: input.paymentReference || null }
          : {}),

        ...(input.employeeId !== undefined ? { employeeId: input.employeeId } : {}),
        ...(input.employeeName !== undefined ? { employeeName: input.employeeName } : {}),
        ...(input.employeeEmail !== undefined
          ? { employeeEmail: input.employeeEmail || null }
          : {}),
        ...(input.employeeCode !== undefined
          ? { employeeCode: input.employeeCode || null }
          : {}),
        ...(input.fatherName !== undefined
          ? { fatherName: input.fatherName || null }
          : {}),
        ...(input.dateOfBirth !== undefined
          ? { dateOfBirth: parseDateOnly(input.dateOfBirth) }
          : {}),
        ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
        ...(input.departmentName !== undefined
          ? { departmentName: input.departmentName || null }
          : {}),
        ...(input.designationId !== undefined ? { designationId: input.designationId } : {}),
        ...(input.designation !== undefined ? { designation: input.designation } : {}),
        ...(input.joiningDate !== undefined
          ? { joiningDate: parseDateOnly(input.joiningDate) }
          : {}),
        ...(input.panNumber !== undefined ? { panNumber: input.panNumber || null } : {}),
        ...(input.bankName !== undefined ? { bankName: input.bankName || null } : {}),
        ...(input.bankAccountNumber !== undefined
          ? { bankAccountNumber: input.bankAccountNumber || null }
          : {}),
        ...(input.bankIfscCode !== undefined
          ? { bankIfscCode: input.bankIfscCode || null }
          : {}),

        ...(input.totalDays !== undefined ? { totalDays: input.totalDays } : {}),
        ...(input.paidDays !== undefined ? { paidDays: input.paidDays } : {}),
        ...(input.lopDays !== undefined ? { lopDays: input.lopDays } : {}),

        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        grossEarnings: totals.grossEarnings,
        totalDeductions: totals.totalDeductions,
        netPay: totals.netPay,

        ...(input.companyName !== undefined ? { companyName: input.companyName } : {}),
        ...(input.companyAddressLine1 !== undefined
          ? { companyAddressLine1: input.companyAddressLine1 }
          : {}),
        ...(input.companyAddressLine2 !== undefined
          ? { companyAddressLine2: input.companyAddressLine2 }
          : {}),
        ...(input.companyEmail !== undefined ? { companyEmail: input.companyEmail } : {}),
        ...(input.companyPhone1 !== undefined ? { companyPhone1: input.companyPhone1 } : {}),
        ...(input.companyPhone2 !== undefined ? { companyPhone2: input.companyPhone2 } : {}),
        ...(input.companyWebsite !== undefined ? { companyWebsite: input.companyWebsite } : {}),
        ...(input.registrationNumber !== undefined
          ? { registrationNumber: input.registrationNumber }
          : {}),
        ...(input.companyLogo !== undefined ? { companyLogo: input.companyLogo } : {}),
        ...(input.showIsoBadge !== undefined ? { showIsoBadge: input.showIsoBadge } : {}),

        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.signatoryName !== undefined ? { signatoryName: input.signatoryName } : {}),
        ...(input.signatoryDesignation !== undefined
          ? { signatoryDesignation: input.signatoryDesignation }
          : {}),
        ...(input.signatureDataUrl !== undefined
          ? { signatureDataUrl: input.signatureDataUrl }
          : {}),
        ...(input.statusReason !== undefined ? { statusReason: input.statusReason } : {}),

        issuedAt: timestamps.issuedAt,
        paidAt: timestamps.paidAt,
        cancelledAt: timestamps.cancelledAt,
        updatedById: actorId,

        ...(input.items
          ? {
              items: {
                create: input.items.map((item, idx) => ({
                  type: item.type,
                  label: item.label.trim(),
                  scale: item.scale?.trim() || null,
                  amount: Math.max(0, Number(item.amount) || 0),
                  sortOrder: item.sortOrder ?? idx,
                })),
              },
            }
          : {}),
        ...(statusChanged
          ? {
              statusHistory: {
                create: {
                  fromStatus: existing.status,
                  toStatus: nextStatus,
                  changedById: actorId,
                  note: input.statusReason ?? `Status updated to ${nextStatus}`,
                },
              },
            }
          : {}),
      },
      include: salarySlipInclude,
    })
  }, { timeout: 20000, maxWait: 10000 })

  await logAudit({
    actorId,
    action: 'UPDATE',
    entityType: 'SALARY_SLIP',
    entityId: updated.id,
    before: {
      slipNumber: existing.slipNumber,
      status: existing.status,
      netPay: Number(existing.netPay),
    },
    after: {
      slipNumber: updated.slipNumber,
      status: updated.status,
      netPay: Number(updated.netPay),
    },
  })

  if (
    updated.employeeId &&
    statusChanged &&
    (nextStatus === 'ISSUED' || nextStatus === 'PAID')
  ) {
    try {
      await createInAppNotification({
        userId: updated.employeeId,
        type: 'SALARY_SLIP_ISSUED',
        title: `Salary Slip ${nextStatus === 'PAID' ? 'Paid' : 'Issued'} (${updated.slipNumber})`,
        body: `Your salary slip for ${String(updated.payMonth).padStart(2, '0')}/${updated.payYear} (Net Pay: ${updated.currency} ${Number(updated.netPay).toLocaleString('en-IN')}) is ready.`,
        entityType: 'salary_slip',
        entityId: updated.id,
      })
    } catch {
      // ignore notification delivery errors
    }
  }

  return serializeSalarySlip(updated)
}

export async function updateSalarySlipStatus(
  id: number,
  status: SalarySlipStatus,
  reason: string | null | undefined,
  paymentReference: string | null | undefined,
  actorId: number,
) {
  const existing = await prisma.salarySlip.findFirst({
    where: { id, deletedAt: null },
    select: {
      id: true,
      slipNumber: true,
      status: true,
      employeeId: true,
      payMonth: true,
      payYear: true,
      currency: true,
      netPay: true,
      issuedAt: true,
      paidAt: true,
      cancelledAt: true,
    },
  })

  if (!existing) {
    throw new SalarySlipError('Salary slip not found', 404)
  }

  const timestamps = lifecycleTimestampsForStatus(status, existing)

  const updated = await prisma.salarySlip.update({
    where: { id },
    data: {
      status,
      statusReason: reason ?? null,
      ...(paymentReference !== undefined ? { paymentReference: paymentReference || null } : {}),
      issuedAt: timestamps.issuedAt,
      paidAt: timestamps.paidAt,
      cancelledAt: timestamps.cancelledAt,
      updatedById: actorId,
      statusHistory: {
        create: {
          fromStatus: existing.status,
          toStatus: status,
          changedById: actorId,
          note: reason ?? `Status changed to ${status}`,
        },
      },
    },
    include: salarySlipInclude,
  })

  await logAudit({
    actorId,
    action: 'STATUS_CHANGE',
    entityType: 'SALARY_SLIP',
    entityId: id,
    before: { status: existing.status },
    after: { status, reason: reason ?? null },
  })

  if (
    existing.employeeId &&
    (status === 'ISSUED' || status === 'PAID') &&
    existing.status !== status
  ) {
    try {
      await createInAppNotification({
        userId: existing.employeeId,
        type: 'SALARY_SLIP_ISSUED',
        title: `Salary Slip ${status === 'PAID' ? 'Paid' : 'Issued'} (${existing.slipNumber})`,
        body: `Your salary slip for ${String(existing.payMonth).padStart(2, '0')}/${existing.payYear} (Net Pay: ${existing.currency} ${Number(existing.netPay).toLocaleString('en-IN')}) is marked ${status.toLowerCase()}.`,
        entityType: 'salary_slip',
        entityId: id,
      })
    } catch {
      // ignore notification delivery errors
    }
  }

  if (existing.employeeId && (status === 'ISSUED' || status === 'PAID')) {
    try {
      await fulfillPendingSalarySlipRequestsForSlip(
        { id, employeeId: existing.employeeId, payMonth: existing.payMonth, payYear: existing.payYear, status },
        actorId,
      )
    } catch {
      // ignore request fulfillment side effects
    }
  }

  return serializeSalarySlip(updated)
}

export async function duplicateSalarySlip(id: number, actorId: number) {
  const source = await prisma.salarySlip.findFirst({
    where: { id, deletedAt: null },
    include: {
      items: { orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }] },
    },
  })

  if (!source) {
    throw new SalarySlipError('Salary slip not found', 404)
  }

  const slipNumber = await generateNextSlipNumber(source.payMonth, source.payYear)

  const cloned = await prisma.salarySlip.create({
    data: {
      slipNumber,
      status: 'DRAFT',
      payMonth: source.payMonth,
      payYear: source.payYear,
      periodStart: source.periodStart,
      periodEnd: source.periodEnd,
      issueDate: new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`),
      paymentMethod: source.paymentMethod,

      employeeId: source.employeeId,
      employeeName: source.employeeName,
      employeeEmail: source.employeeEmail,
      employeeCode: source.employeeCode,
      fatherName: source.fatherName,
      dateOfBirth: source.dateOfBirth,
      departmentId: source.departmentId,
      departmentName: source.departmentName,
      designationId: source.designationId,
      designation: source.designation,
      joiningDate: source.joiningDate,
      panNumber: source.panNumber,
      bankName: source.bankName,
      bankAccountNumber: source.bankAccountNumber,
      bankIfscCode: source.bankIfscCode,

      totalDays: source.totalDays,
      paidDays: source.paidDays,
      lopDays: source.lopDays,

      currency: source.currency,
      grossEarnings: source.grossEarnings,
      totalDeductions: source.totalDeductions,
      netPay: source.netPay,

      companyName: source.companyName,
      companyAddressLine1: source.companyAddressLine1,
      companyAddressLine2: source.companyAddressLine2,
      companyEmail: source.companyEmail,
      companyPhone1: source.companyPhone1,
      companyPhone2: source.companyPhone2,
      companyWebsite: source.companyWebsite,
      registrationNumber: source.registrationNumber,
      companyLogo: source.companyLogo,
      showIsoBadge: source.showIsoBadge,

      notes: source.notes,
      signatoryName: source.signatoryName,
      signatoryDesignation: source.signatoryDesignation,
      signatureDataUrl: source.signatureDataUrl,

      createdById: actorId,
      updatedById: actorId,

      items: {
        create: source.items.map((item, idx) => ({
          type: item.type,
          label: item.label,
          scale: item.scale,
          amount: item.amount,
          sortOrder: item.sortOrder ?? idx,
        })),
      },
      statusHistory: {
        create: {
          fromStatus: null,
          toStatus: 'DRAFT',
          changedById: actorId,
          note: `Duplicated from ${source.slipNumber}`,
        },
      },
    },
    include: salarySlipInclude,
  })

  await logAudit({
    actorId,
    action: 'CREATE',
    entityType: 'SALARY_SLIP',
    entityId: cloned.id,
    after: {
      slipNumber: cloned.slipNumber,
      duplicatedFrom: source.slipNumber,
    },
  })

  return serializeSalarySlip(cloned)
}

export async function deleteSalarySlip(id: number, actorId: number) {
  const existing = await prisma.salarySlip.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, slipNumber: true, employeeName: true },
  })

  if (!existing) {
    throw new SalarySlipError('Salary slip not found', 404)
  }

  await prisma.salarySlip.update({
    where: { id },
    data: {
      deletedAt: new Date(),
      updatedById: actorId,
    },
  })

  await logAudit({
    actorId,
    action: 'DELETE',
    entityType: 'SALARY_SLIP',
    entityId: id,
    before: {
      slipNumber: existing.slipNumber,
      employeeName: existing.employeeName,
    },
  })

  return { id, deleted: true }
}

function defaultPayrollItemsForSalary(
  monthlySalary: number,
  lopDays: number,
  lopDeduction: number,
) {
  const safeSalary = Math.max(0, Number(monthlySalary) || 0)

  const items: Array<{
    type: 'EARNING' | 'DEDUCTION'
    label: string
    scale: string | null
    amount: number
    sortOrder: number
  }> = [
    {
      type: 'EARNING',
      label: 'BASIC SALARY',
      scale: String(safeSalary),
      amount: safeSalary,
      sortOrder: 0,
    },
  ]

  let dedOrder = 0
  if (lopDays > 0 && lopDeduction > 0) {
    items.push({
      type: 'DEDUCTION',
      label: 'Loss of Pay (LWP)',
      scale: `${lopDays} day(s)`,
      amount: lopDeduction,
      sortOrder: dedOrder++,
    })
  }
  items.push({ type: 'DEDUCTION', label: 'PF', scale: 'NA', amount: 0, sortOrder: dedOrder++ })

  return items
}

export async function generateMonthlyPayroll(
  input: GenerateMonthlyPayrollInput,
  actorId: number,
) {
  const { payMonth, payYear, status, employeeIds } = input
  const { start, end } = monthPeriodBounds(payMonth, payYear)
  const issueDate =
    parseDateOnly(input.issueDate) ??
    new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`)

  const [employees, existingSlips, monthAttendance, monthLeaves] = await Promise.all([
    prisma.user.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        ...(employeeIds && employeeIds.length > 0 ? { id: { in: employeeIds } } : {}),
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        email: true,
        joiningDate: true,
        role: { select: { name: true } },
        employeeProfile: {
          select: {
            employeeCode: true,
            fatherName: true,
            dateOfBirth: true,
            designationTitle: true,
            officialMail: true,
            departmentId: true,
            department: { select: { name: true } },
            designationId: true,
            designation: { select: { name: true } },
            panNumber: true,
            bankName: true,
            bankAccountNumber: true,
            bankIfscCode: true,
            salary: true,
          },
        },
      },
    }),
    prisma.salarySlip.findMany({
      where: {
        deletedAt: null,
        payMonth,
        payYear,
        status: { not: 'CANCELLED' },
        employeeId: { not: null },
      },
      select: { employeeId: true, slipNumber: true },
    }),
    prisma.attendance.findMany({
      where: { date: { gte: start, lte: end } },
      select: { userId: true, date: true, status: true, notes: true },
    }),
    prisma.leaveRequest.findMany({
      where: {
        status: { in: ['APPROVED', 'PENDING'] },
        startDate: { lte: end },
        endDate: { gte: start },
      },
      select: {
        id: true,
        userId: true,
        leaveType: true,
        status: true,
        startDate: true,
        endDate: true,
        lwpDays: true,
        paidDays: true,
        isLwp: true,
        lwpDates: true,
        policy: { select: { name: true, isPaid: true } },
      },
    }),
  ])

  const existingByEmp = new Map<number, string>()
  for (const s of existingSlips) {
    if (s.employeeId) existingByEmp.set(s.employeeId, s.slipNumber)
  }

  const attendanceByUser = new Map<number, AttendanceRowLite[]>()
  for (const row of monthAttendance) {
    const list = attendanceByUser.get(row.userId)
    if (list) list.push(row)
    else attendanceByUser.set(row.userId, [row])
  }

  const leavesByUser = new Map<number, LeaveRowLite[]>()
  for (const row of monthLeaves) {
    const list = leavesByUser.get(row.userId)
    if (list) list.push(row)
    else leavesByUser.set(row.userId, [row])
  }

  const firstSlipNumber = await generateNextSlipNumber(payMonth, payYear)
  const prefix = `VIS/PAY/${payYear}/${String(payMonth).padStart(2, '0')}/`
  const seqMatch = firstSlipNumber.match(/(\d+)\s*$/)
  let nextSeq = seqMatch ? Number.parseInt(seqMatch[1], 10) : 1

  const createdSlips: any[] = []
  const skippedEmployees: Array<{ id: number; name: string; reason: string }> = []
  const timestamps = lifecycleTimestampsForStatus(status)

  for (const emp of employees) {
    const existingNo = existingByEmp.get(emp.id)
    if (existingNo) {
      skippedEmployees.push({
        id: emp.id,
        name: emp.name,
        reason: `Already has ${existingNo}`,
      })
      continue
    }

    const salary = emp.employeeProfile?.salary ? Number(emp.employeeProfile.salary) : 0
    if (salary <= 0) {
      skippedEmployees.push({
        id: emp.id,
        name: emp.name,
        reason: 'Monthly salary not configured',
      })
      continue
    }

    const summary = buildPayrollSummaryFromRecords({
      monthlySalary: salary,
      payMonth,
      payYear,
      attendanceRecords: attendanceByUser.get(emp.id) ?? [],
      leaveRequests: leavesByUser.get(emp.id) ?? [],
    })

    const items = defaultPayrollItemsForSalary(salary, summary.lopDays, summary.lopDeduction)
    const totals = computeTotals(items)
    const slipNumber = `${prefix}${String(nextSeq++).padStart(3, '0')}`
    const designation =
      emp.employeeProfile?.designationTitle ||
      emp.employeeProfile?.designation?.name ||
      emp.role?.name ||
      'Employee'

    const created = await prisma.salarySlip.create({
      data: {
        slipNumber,
        status,
        payMonth,
        payYear,
        periodStart: start,
        periodEnd: end,
        issueDate,
        paymentMethod: 'BANK_TRANSFER',
        employeeId: emp.id,
        employeeName: emp.name,
        employeeEmail: emp.employeeProfile?.officialMail || emp.email || null,
        employeeCode: emp.employeeProfile?.employeeCode || null,
        fatherName: emp.employeeProfile?.fatherName || null,
        dateOfBirth: emp.employeeProfile?.dateOfBirth ?? null,
        departmentId: emp.employeeProfile?.departmentId ?? null,
        departmentName: emp.employeeProfile?.department?.name ?? null,
        designationId: emp.employeeProfile?.designationId ?? null,
        designation,
        joiningDate: emp.joiningDate ?? null,
        panNumber: emp.employeeProfile?.panNumber || null,
        bankName: emp.employeeProfile?.bankName || null,
        bankAccountNumber: emp.employeeProfile?.bankAccountNumber || null,
        bankIfscCode: emp.employeeProfile?.bankIfscCode || null,
        totalDays: summary.totalDays,
        paidDays: summary.paidDays,
        lopDays: summary.lopDays,
        currency: 'INR',
        grossEarnings: totals.grossEarnings,
        totalDeductions: totals.totalDeductions,
        netPay: totals.netPay,
        issuedAt: timestamps.issuedAt,
        createdById: actorId,
        updatedById: actorId,
        items: { create: items },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: status,
            changedById: actorId,
            note: `Auto-generated monthly payroll (${summary.lopDays} LOP day(s))`,
          },
        },
      },
      include: salarySlipInclude,
    })

    createdSlips.push(serializeSalarySlip(created))

    if (status === 'ISSUED') {
      try {
        await createInAppNotification({
          userId: emp.id,
          type: 'SALARY_SLIP_ISSUED',
          title: `Salary Slip Issued (${created.slipNumber})`,
          body: `Your salary slip for ${String(payMonth).padStart(2, '0')}/${payYear} (Net Pay: INR ${totals.netPay.toLocaleString('en-IN')}) has been issued.`,
          entityType: 'salary_slip',
          entityId: created.id,
        })
      } catch {
        // ignore notification errors
      }
    }
  }

  await logAudit({
    actorId,
    action: 'GENERATE_MONTHLY_PAYROLL',
    entityType: 'SALARY_SLIP',
    entityId: createdSlips[0]?.id ?? payYear * 100 + payMonth,
    after: {
      payMonth,
      payYear,
      status,
      createdCount: createdSlips.length,
      skippedCount: skippedEmployees.length,
    },
  })

  return {
    createdCount: createdSlips.length,
    skippedCount: skippedEmployees.length,
    createdSlips,
    skippedEmployees,
  }
}

export async function syncSalarySlipLop(id: number, actorId: number) {
  const existing = await prisma.salarySlip.findFirst({
    where: { id, deletedAt: null },
    include: salarySlipInclude,
  })
  if (!existing) {
    throw new SalarySlipError('Salary slip not found', 404)
  }
  if (existing.status !== 'DRAFT') {
    throw new SalarySlipError('Only DRAFT salary slips can be auto-synced with LOP', 400)
  }
  if (!existing.employeeId) {
    throw new SalarySlipError('Salary slip is not linked to an employee', 400)
  }

  const summary = await getEmployeeAttendanceSummary(
    existing.employeeId,
    existing.payMonth,
    existing.payYear,
  )

  const earningItems = existing.items.filter((i) => i.type === 'EARNING')
  const salaryForCalc =
    summary.monthlySalary && summary.monthlySalary > 0
      ? summary.monthlySalary
      : earningItems.reduce((acc, i) => acc + Number(i.amount ?? 0), 0)
  const lopDeduction =
    salaryForCalc > 0 && summary.totalDays > 0
      ? Math.round((salaryForCalc / summary.totalDays) * summary.lopDays * 100) / 100
      : 0

  const otherDeductions = existing.items.filter(
    (i) => i.type === 'DEDUCTION' && !/loss of pay|\blwp\b|\blop\b/i.test(i.label),
  )

  const nextItems = [
    ...earningItems.map((i, idx) => ({
      type: 'EARNING' as const,
      label: i.label,
      scale: i.scale,
      amount: Number(i.amount ?? 0),
      sortOrder: idx,
    })),
    ...(summary.lopDays > 0 && lopDeduction > 0
      ? [
          {
            type: 'DEDUCTION' as const,
            label: 'Loss of Pay (LWP)',
            scale: `${summary.lopDays} day(s)`,
            amount: lopDeduction,
            sortOrder: 0,
          },
        ]
      : []),
    ...otherDeductions.map((i, idx) => ({
      type: 'DEDUCTION' as const,
      label: i.label,
      scale: i.scale,
      amount: Number(i.amount ?? 0),
      sortOrder: idx + (summary.lopDays > 0 && lopDeduction > 0 ? 1 : 0),
    })),
  ]

  const totals = computeTotals(nextItems)

  const updated = await prisma.$transaction(async (tx) => {
    await tx.salarySlipItem.deleteMany({ where: { salarySlipId: id } })
    return tx.salarySlip.update({
      where: { id },
      data: {
        totalDays: summary.totalDays,
        paidDays: summary.paidDays,
        lopDays: summary.lopDays,
        grossEarnings: totals.grossEarnings,
        totalDeductions: totals.totalDeductions,
        netPay: totals.netPay,
        updatedById: actorId,
        items: { create: nextItems },
      },
      include: salarySlipInclude,
    })
  })

  return serializeSalarySlip(updated)
}

export async function getMyPayrollTracker(
  userId: number,
  payMonth?: number,
  payYear?: number,
) {
  const now = new Date()
  const targetMonth = payMonth ?? now.getMonth() + 1
  const targetYear = payYear ?? now.getFullYear()
  const { start, end } = monthPeriodBounds(targetMonth, targetYear)

  const [user, payroll, leaveStats, officialSlip] = await Promise.all([
    prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        joiningDate: true,
        role: { select: { name: true } },
        employeeProfile: {
          select: {
            employeeCode: true,
            designationTitle: true,
            officialMail: true,
            salary: true,
            bankName: true,
            bankAccountNumber: true,
            bankIfscCode: true,
            department: { select: { name: true } },
            designation: { select: { name: true } },
          },
        },
      },
    }),
    getEmployeeAttendanceSummary(userId, targetMonth, targetYear),
    getMyLeaveStats(userId, targetYear, targetMonth),
    prisma.salarySlip.findFirst({
      where: {
        employeeId: userId,
        payMonth: targetMonth,
        payYear: targetYear,
        deletedAt: null,
        status: { in: ['ISSUED', 'PAID'] },
      },
      orderBy: { updatedAt: 'desc' },
      include: salarySlipInclude,
    }),
  ])

  if (!user) {
    throw new SalarySlipError('Employee record not found', 404)
  }

  return {
    payMonth: targetMonth,
    payYear: targetYear,
    periodStart: formatDateOnly(start),
    periodEnd: formatDateOnly(end),
    employee: {
      id: user.id,
      name: user.name,
      email: user.employeeProfile?.officialMail || user.email,
      employeeCode: user.employeeProfile?.employeeCode ?? null,
      departmentName: user.employeeProfile?.department?.name ?? null,
      designation:
        user.employeeProfile?.designationTitle ||
        user.employeeProfile?.designation?.name ||
        user.role?.name ||
        null,
      joiningDate: user.joiningDate ? user.joiningDate.toISOString().slice(0, 10) : null,
      bankName: user.employeeProfile?.bankName ?? null,
      bankAccountNumber: user.employeeProfile?.bankAccountNumber ?? null,
      bankIfscCode: user.employeeProfile?.bankIfscCode ?? null,
      salary: user.employeeProfile?.salary ? Number(user.employeeProfile.salary) : null,
    },
    payroll,
    leaveStats,
    officialSlip: officialSlip ? serializeSalarySlip(officialSlip) : null,
  }
}

export async function listMySalarySlips(userId: number) {
  const items = await prisma.salarySlip.findMany({
    where: {
      employeeId: userId,
      deletedAt: null,
      status: { in: ['ISSUED', 'PAID'] },
    },
    orderBy: [{ payYear: 'desc' }, { payMonth: 'desc' }, { updatedAt: 'desc' }],
    include: salarySlipInclude,
  })

  return items.map(serializeSalarySlip)
}

export async function getMySalarySlipById(userId: number, id: number) {
  const record = await prisma.salarySlip.findFirst({
    where: {
      id,
      employeeId: userId,
      deletedAt: null,
      status: { in: ['ISSUED', 'PAID'] },
    },
    include: salarySlipInclude,
  })

  if (!record) {
    throw new SalarySlipError('Salary slip not found', 404)
  }

  return serializeSalarySlip(record)
}
const salarySlipRequestInclude = {
  employee: {
    select: {
      id: true,
      name: true,
      email: true,
      employeeProfile: {
        select: {
          employeeCode: true,
          department: { select: { name: true } },
          designation: { select: { name: true } },
          designationTitle: true,
        },
      },
    },
  },
  reviewedBy: {
    select: { id: true, name: true, email: true },
  },
  fulfilledSlip: {
    select: {
      id: true,
      slipNumber: true,
      status: true,
      payMonth: true,
      payYear: true,
      netPay: true,
      currency: true,
      issueDate: true,
    },
  },
} satisfies Prisma.SalarySlipRequestInclude

function serializeSalarySlipRequest(record: any) {
  return {
    id: record.id,
    employeeId: record.employeeId,
    payMonth: record.payMonth,
    payYear: record.payYear,
    message: record.message ?? '',
    status: record.status,
    reviewedById: record.reviewedById ?? null,
    reviewedAt: record.reviewedAt ? record.reviewedAt.toISOString() : null,
    reviewNote: record.reviewNote ?? '',
    fulfilledSlipId: record.fulfilledSlipId ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    employee: record.employee
      ? {
          id: record.employee.id,
          name: record.employee.name,
          email: record.employee.email,
          employeeCode: record.employee.employeeProfile?.employeeCode ?? null,
          departmentName: record.employee.employeeProfile?.department?.name ?? null,
          designation:
            record.employee.employeeProfile?.designationTitle ||
            record.employee.employeeProfile?.designation?.name ||
            null,
        }
      : null,
    reviewedBy: record.reviewedBy ?? null,
    fulfilledSlip: record.fulfilledSlip
      ? {
          ...record.fulfilledSlip,
          netPay: Number(record.fulfilledSlip.netPay ?? 0),
          issueDate: formatDateOnly(record.fulfilledSlip.issueDate),
        }
      : null,
  }
}

async function getSalarySlipRequestRecipients(excludeUserId?: number) {
  const users = await prisma.user.findMany({
    where: {
      deletedAt: null,
      isActive: true,
      ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
      OR: [
        { role: { name: { equals: 'ADMIN', mode: 'insensitive' } } },
        { role: { name: { contains: 'HR', mode: 'insensitive' } } },
        { role: { permissions: { some: { permission: { code: { in: ['salary_slips.create', 'salary_slips.edit', 'salary_slips.issue'] } } } } } },
      ],
    },
    select: { id: true },
  })
  return Array.from(new Set(users.map((u) => u.id)))
}

export async function createSalarySlipRequest(userId: number, input: { payMonth: number; payYear: number; message?: string | null }) {
  const existingIssued = await prisma.salarySlip.findFirst({
    where: {
      employeeId: userId,
      payMonth: input.payMonth,
      payYear: input.payYear,
      deletedAt: null,
      status: { in: ['ISSUED', 'PAID'] },
    },
    select: { id: true, slipNumber: true },
  })
  if (existingIssued) {
    throw new SalarySlipError(`Salary slip for this month is already ${existingIssued.slipNumber ? `issued (${existingIssued.slipNumber})` : 'issued'}.`, 409)
  }

  const existingPending = await prisma.salarySlipRequest.findFirst({
    where: {
      employeeId: userId,
      payMonth: input.payMonth,
      payYear: input.payYear,
      status: 'PENDING',
    },
    select: { id: true },
  })
  if (existingPending) {
    throw new SalarySlipError('A pending salary slip request for this month already exists.', 409)
  }

  const created = await prisma.salarySlipRequest.create({
    data: {
      employeeId: userId,
      payMonth: input.payMonth,
      payYear: input.payYear,
      message: input.message?.trim() || null,
      status: 'PENDING',
    },
    include: salarySlipRequestInclude,
  })

  const recipientIds = await getSalarySlipRequestRecipients(userId)
  const period = `${String(input.payMonth).padStart(2, '0')}/${input.payYear}`
  await Promise.allSettled(
    recipientIds.map((rid) =>
      createInAppNotification({
        userId: rid,
        type: 'SALARY_SLIP_REQUESTED',
        title: `Salary Slip Requested (${period})`,
        body: `${created.employee?.name || 'An employee'} requested a salary slip for ${period}.${created.message ? ` Note: ${created.message}` : ''}`,
        entityType: 'salary_slip_request',
        entityId: created.id,
      }),
    ),
  )

  await logAudit({
    actorId: userId,
    action: 'CREATE',
    entityType: 'SALARY_SLIP_REQUEST',
    entityId: created.id,
    after: { payMonth: input.payMonth, payYear: input.payYear, status: 'PENDING' },
  })

  return serializeSalarySlipRequest(created)
}

export async function listMySalarySlipRequests(userId: number) {
  const items = await prisma.salarySlipRequest.findMany({
    where: { employeeId: userId },
    orderBy: [{ createdAt: 'desc' }],
    include: salarySlipRequestInclude,
  })
  return items.map(serializeSalarySlipRequest)
}

export async function cancelMySalarySlipRequest(userId: number, requestId: number) {
  const existing = await prisma.salarySlipRequest.findFirst({
    where: { id: requestId, employeeId: userId },
    select: { id: true, status: true },
  })
  if (!existing) throw new SalarySlipError('Salary slip request not found', 404)
  if (existing.status !== 'PENDING') {
    throw new SalarySlipError('Only pending requests can be cancelled', 400)
  }

  const updated = await prisma.salarySlipRequest.update({
    where: { id: requestId },
    data: { status: 'CANCELLED', reviewNote: 'Cancelled by employee', reviewedAt: new Date() },
    include: salarySlipRequestInclude,
  })

  await logAudit({
    actorId: userId,
    action: 'CANCEL',
    entityType: 'SALARY_SLIP_REQUEST',
    entityId: requestId,
    before: { status: existing.status },
    after: { status: 'CANCELLED' },
  })

  return serializeSalarySlipRequest(updated)
}

export async function listSalarySlipRequests(filters: { status?: string; employeeId?: number; payMonth?: number; payYear?: number; page?: number; limit?: number }) {
  const page = Math.max(1, filters.page ?? 1)
  const limit = Math.min(200, Math.max(1, filters.limit ?? 50))
  const skip = (page - 1) * limit

  const where: Prisma.SalarySlipRequestWhereInput = {}
  if (filters.status && filters.status !== 'ALL') where.status = filters.status as any
  if (filters.employeeId) where.employeeId = filters.employeeId
  if (filters.payMonth) where.payMonth = filters.payMonth
  if (filters.payYear) where.payYear = filters.payYear

  const [items, total] = await prisma.$transaction([
    prisma.salarySlipRequest.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: salarySlipRequestInclude,
    }),
    prisma.salarySlipRequest.count({ where }),
  ])

  return {
    data: items.map(serializeSalarySlipRequest),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  }
}

export async function reviewSalarySlipRequest(requestId: number, actorId: number, input: { status: 'FULFILLED' | 'REJECTED'; reviewNote?: string | null; fulfilledSlipId?: number | null }) {
  const existing = await prisma.salarySlipRequest.findFirst({
    where: { id: requestId },
    include: { employee: { select: { id: true, name: true } } },
  })
  if (!existing) throw new SalarySlipError('Salary slip request not found', 404)
  if (existing.status !== 'PENDING') {
    throw new SalarySlipError('Only pending requests can be reviewed', 400)
  }

  let fulfilledSlipId = input.fulfilledSlipId ?? null
  if (input.status === 'FULFILLED') {
    if (fulfilledSlipId) {
      const slip = await prisma.salarySlip.findFirst({
        where: { id: fulfilledSlipId, deletedAt: null, employeeId: existing.employeeId },
        select: { id: true, status: true },
      })
      if (!slip) throw new SalarySlipError('Fulfilled slip not found for this employee', 404)
    } else {
      const slip = await prisma.salarySlip.findFirst({
        where: {
          employeeId: existing.employeeId,
          payMonth: existing.payMonth,
          payYear: existing.payYear,
          deletedAt: null,
          status: { in: ['ISSUED', 'PAID'] },
        },
        orderBy: { updatedAt: 'desc' },
        select: { id: true },
      })
      fulfilledSlipId = slip?.id ?? null
    }
  }

  const updated = await prisma.salarySlipRequest.update({
    where: { id: requestId },
    data: {
      status: input.status,
      reviewedById: actorId,
      reviewedAt: new Date(),
      reviewNote: input.reviewNote?.trim() || null,
      fulfilledSlipId: input.status === 'FULFILLED' ? fulfilledSlipId : null,
    },
    include: salarySlipRequestInclude,
  })

  await logAudit({
    actorId,
    action: input.status === 'FULFILLED' ? 'FULFILL' : 'REJECT',
    entityType: 'SALARY_SLIP_REQUEST',
    entityId: requestId,
    before: { status: existing.status },
    after: { status: input.status, fulfilledSlipId: updated.fulfilledSlipId },
  })

  try {
    await createInAppNotification({
      userId: existing.employeeId,
      type: input.status === 'FULFILLED' ? 'SALARY_SLIP_REQUEST_FULFILLED' : 'SALARY_SLIP_REQUEST_REJECTED',
      title: `Salary Slip Request ${input.status === 'FULFILLED' ? 'Fulfilled' : 'Rejected'}`,
      body: `Your salary slip request for ${String(existing.payMonth).padStart(2, '0')}/${existing.payYear} was ${input.status.toLowerCase()}.${input.reviewNote?.trim() ? ` Note: ${input.reviewNote.trim()}` : ''}`,
      entityType: 'salary_slip_request',
      entityId: requestId,
    })
  } catch {}

  return serializeSalarySlipRequest(updated)
}

export async function fulfillPendingSalarySlipRequestsForSlip(slip: { id: number; employeeId: number | null; payMonth: number; payYear: number; status: string }, actorId: number) {
  if (!slip.employeeId) return
  if (slip.status !== 'ISSUED' && slip.status !== 'PAID') return
  await prisma.salarySlipRequest.updateMany({
    where: {
      employeeId: slip.employeeId,
      payMonth: slip.payMonth,
      payYear: slip.payYear,
      status: 'PENDING',
    },
    data: {
      status: 'FULFILLED',
      reviewedById: actorId,
      reviewedAt: new Date(),
      fulfilledSlipId: slip.id,
      reviewNote: 'Fulfilled by issued salary slip',
    },
  })
}
