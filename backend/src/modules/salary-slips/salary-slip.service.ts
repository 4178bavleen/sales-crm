import { prisma } from '../../config/database.js'
import { AppError } from '../../common/errors/AppErrors.js'
import { logAudit } from '../audit/audit.service.js'
import { createInAppNotification } from '../notifications/notification.service.js'
import type { Prisma } from '../../generated/prisma/client.js'
import type {
  CreateSalarySlipInput,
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
    const permissions = [
      ['salary_slips.view', 'View salary slips'],
      ['salary_slips.create', 'Create and generate salary slips'],
      ['salary_slips.edit', 'Edit salary slips and update status'],
      ['salary_slips.delete', 'Delete salary slips'],
      ['salary_slips.issue', 'Issue and mark salary slips paid'],
    ]

    for (const [code, description] of permissions) {
      await prisma.permission.upsert({
        where: { code },
        update: { description },
        create: { code, description },
      })
    }

    const adminRole = await prisma.role.findFirst({
      where: { name: 'ADMIN' },
      select: { id: true },
    })

    if (adminRole) {
      const dbPermissions = await prisma.permission.findMany({
        where: { code: { startsWith: 'salary_slips.' } },
        select: { id: true },
      })

      await prisma.rolePermission.createMany({
        data: dbPermissions.map((p) => ({
          roleId: adminRole.id,
          permissionId: p.id,
        })),
        skipDuplicates: true,
      })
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

export async function getSalarySlipOptions(payMonth?: number, payYear?: number) {
  const [employees, departments, designations, roles, nextSlipNumber] = await Promise.all([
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
    generateNextSlipNumber(payMonth, payYear),
  ])

  return {
    employees: employees.map((u) => ({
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
      salary: u.employeeProfile?.salary ? Number(u.employeeProfile.salary) : null,
    })),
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
  const { start, end, daysInMonth } = monthPeriodBounds(payMonth, payYear)

  const [records, unpaidLeaves] = await Promise.all([
    prisma.attendance.findMany({
      where: {
        userId: employeeId,
        date: { gte: start, lte: end },
      },
      select: { status: true },
    }),
    prisma.leaveRequest.findMany({
      where: {
        userId: employeeId,
        status: 'APPROVED',
        startDate: { lte: end },
        endDate: { gte: start },
        OR: [{ leaveType: 'UNPAID' }, { policy: { isPaid: false } }],
      },
      select: { startDate: true, endDate: true },
    }),
  ])

  let absentDays = 0
  let halfDays = 0
  for (const r of records) {
    if (r.status === 'ABSENT') absentDays += 1
    else if (r.status === 'HALF_DAY') halfDays += 0.5
  }

  let unpaidLeaveDays = 0
  for (const lv of unpaidLeaves) {
    const s = lv.startDate > start ? lv.startDate : start
    const e = lv.endDate < end ? lv.endDate : end
    const diff = Math.floor((e.getTime() - s.getTime()) / 86400000) + 1
    if (diff > 0) unpaidLeaveDays += diff
  }

  const lopDays = Math.min(daysInMonth, Math.max(absentDays + halfDays, unpaidLeaveDays))
  const paidDays = Math.max(0, daysInMonth - lopDays)

  return {
    totalDays: daysInMonth,
    paidDays,
    lopDays,
    attendanceRecordsCount: records.length,
  }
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
