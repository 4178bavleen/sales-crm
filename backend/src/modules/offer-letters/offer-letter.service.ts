import { prisma } from '../../config/database.js'
import { AppError } from '../../common/errors/AppErrors.js'
import { logAudit } from '../audit/audit.service.js'
import { createInAppNotification } from '../notifications/notification.service.js'
import { generateOfferLetterPdfBuffer } from './offer-letter.pdf.js'
import type { Prisma } from '../../generated/prisma/client.js'
import type {
  CreateOfferLetterInput,
  OfferLetterFilterInput,
  UpdateOfferLetterInput,
} from './offer-letter.validation.js'

export class OfferLetterError extends AppError {
  constructor(message: string, statusCode = 400) {
    super(statusCode, message)
    this.name = 'OfferLetterError'
  }
}

type OfferLetterType = 'EMPLOYEE' | 'INTERN' | 'PROMOTION' | 'SALARY_REVISION'
type OfferLetterStatus = 'DRAFT' | 'ISSUED' | 'ACCEPTED' | 'DECLINED' | 'REVOKED' | 'EXPIRED'

const TYPE_PREFIX_MAP: Record<OfferLetterType, string> = {
  EMPLOYEE: 'EMP',
  INTERN: 'INT',
  PROMOTION: 'PRM',
  SALARY_REVISION: 'REV',
}

const offerLetterInclude = {
  clauses: {
    orderBy: { sortOrder: 'asc' },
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
  reportingMgrUser: {
    select: {
      id: true,
      name: true,
      email: true,
      role: { select: { name: true } },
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
} satisfies Prisma.OfferLetterInclude

function parseDateOnly(value?: string | null): Date | null {
  if (!value) return null
  const clean = value.slice(0, 10)
  const parsed = new Date(`${clean}T00:00:00.000Z`)
  if (Number.isNaN(parsed.getTime())) {
    throw new OfferLetterError(`Invalid date format: ${value}`, 400)
  }
  return parsed
}

function formatDateOnly(value?: Date | null): string | null {
  if (!value) return null
  return value.toISOString().slice(0, 10)
}

function serializeOfferLetter(record: any) {
  return {
    id: record.id,
    referenceNumber: record.referenceNumber,
    letterType: record.letterType,
    status: record.status,
    issueDate: formatDateOnly(record.issueDate),
    joiningDate: formatDateOnly(record.joiningDate),
    validUntil: formatDateOnly(record.validUntil),
    duration: record.duration,

    employeeId: record.employeeId,
    linkedEmployeeId: record.employeeId,
    candidateName: record.candidateName,
    candidateEmail: record.candidateEmail ?? '',
    candidatePhone: record.candidatePhone ?? '',

    departmentId: record.departmentId,
    designationId: record.designationId,
    designation: record.designation,
    employmentType: record.employmentType,
    reportingManagerId: record.reportingManagerId,
    reportingManager: record.reportingManager,
    workingHours: record.workingHours,

    currency: record.currency,
    salaryPeriod: record.salaryPeriod,
    salaryAmount: Number(record.salaryAmount ?? 0),
    incentiveNote: record.incentiveNote ?? '',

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

    introParagraph: record.introParagraph ?? '',
    employeeSubIntro: record.employeeSubIntro ?? '',
    termsHeading: record.termsHeading ?? '',
    stipendSectionTitle: record.stipendSectionTitle ?? 'Internship Stipend Clause:',
    stipendClauses: Array.isArray(record.stipendClauses) ? record.stipendClauses : [],
    acceptanceNote: record.acceptanceNote ?? '',
    closingSalutation: record.closingSalutation ?? '',
    closingDepartment: record.closingDepartment ?? '',

    signatoryName: record.signatoryName,
    signatoryDesignation: record.signatoryDesignation,
    signatureDataUrl: record.signatureDataUrl ?? null,

    issuedAt: record.issuedAt ? record.issuedAt.toISOString() : null,
    acceptedAt: record.acceptedAt ? record.acceptedAt.toISOString() : null,
    declinedAt: record.declinedAt ? record.declinedAt.toISOString() : null,
    revokedAt: record.revokedAt ? record.revokedAt.toISOString() : null,
    statusReason: record.statusReason ?? null,

    clauses: (record.clauses ?? []).map((c: any) => ({
      id: c.id,
      sortOrder: c.sortOrder,
      title: c.title ?? '',
      content: c.content ?? '',
      bullets: Array.isArray(c.bullets) ? c.bullets : undefined,
      enabled: Boolean(c.enabled),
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
    reportingMgrUser: record.reportingMgrUser ?? null,
    department: record.department ?? null,
    designationRef: record.designationRef ?? null,
    createdBy: record.createdBy ?? null,
    updatedBy: record.updatedBy ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  }
}

export async function ensureOfferLetterPermissions(): Promise<void> {
  try {
    const permissions = [
      ['offer_letters.view', 'View offer letters'],
      ['offer_letters.create', 'Create and generate offer letters'],
      ['offer_letters.edit', 'Edit offer letters and update status'],
      ['offer_letters.delete', 'Delete offer letters'],
      ['offer_letters.issue', 'Issue offer letters'],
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
        where: { code: { startsWith: 'offer_letters.' } },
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
    console.warn('Could not auto-seed offer letter permissions:', err)
  }
}

export async function generateNextReferenceNumber(
  letterType: OfferLetterType = 'EMPLOYEE',
): Promise<string> {
  const year = new Date().getFullYear()
  const typeCode = TYPE_PREFIX_MAP[letterType] ?? 'EMP'
  const prefix = `VIS/${typeCode}/${year}/`

  const existing = await prisma.offerLetter.findMany({
    where: {
      referenceNumber: { startsWith: prefix },
    },
    select: { referenceNumber: true },
  })

  let maxSeq = 0
  for (const row of existing) {
    const match = row.referenceNumber.match(/(\d+)\s*$/)
    if (match) {
      const n = Number.parseInt(match[1], 10)
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`
}

async function validateLinkedUsers(
  employeeId?: number | null,
  reportingManagerId?: number | null,
  departmentId?: number | null,
  designationId?: number | null,
) {
  if (employeeId) {
    const emp = await prisma.user.findFirst({
      where: { id: employeeId, deletedAt: null },
      select: { id: true },
    })
    if (!emp) throw new OfferLetterError('Linked employee not found', 404)
  }

  if (reportingManagerId) {
    const mgr = await prisma.user.findFirst({
      where: { id: reportingManagerId, deletedAt: null },
      select: { id: true },
    })
    if (!mgr) throw new OfferLetterError('Reporting manager not found', 404)
  }

  if (departmentId) {
    const dept = await prisma.hrDepartment.findUnique({
      where: { id: departmentId },
      select: { id: true },
    })
    if (!dept) throw new OfferLetterError('Department not found', 404)
  }

  if (designationId) {
    const desig = await prisma.hrDesignation.findUnique({
      where: { id: designationId },
      select: { id: true },
    })
    if (!desig) throw new OfferLetterError('Designation not found', 404)
  }
}

function lifecycleTimestampsForStatus(status: OfferLetterStatus, existing?: any) {
  const now = new Date()
  return {
    issuedAt:
      status === 'ISSUED' && !existing?.issuedAt ? now : existing?.issuedAt ?? undefined,
    acceptedAt:
      status === 'ACCEPTED' && !existing?.acceptedAt ? now : existing?.acceptedAt ?? undefined,
    declinedAt:
      status === 'DECLINED' && !existing?.declinedAt ? now : existing?.declinedAt ?? undefined,
    revokedAt:
      status === 'REVOKED' && !existing?.revokedAt ? now : existing?.revokedAt ?? undefined,
  }
}

export async function getOfferLetterOptions() {
  const [employees, departments, designations, roles, nextEmp, nextInt, nextPrm, nextRev] =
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
          phones: {
            orderBy: [{ isPrimary: 'desc' }, { id: 'asc' }],
            take: 1,
            select: { dialCode: true, number: true },
          },
          employeeProfile: {
            select: {
              employeeCode: true,
              designationTitle: true,
              officialMail: true,
              departmentId: true,
              department: { select: { id: true, name: true } },
              designationId: true,
              designation: { select: { id: true, name: true } },
              managerId: true,
              manager: { select: { id: true, name: true } },
              salary: true,
              shiftStart: true,
              shiftEnd: true,
              workLocation: true,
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
      generateNextReferenceNumber('EMPLOYEE'),
      generateNextReferenceNumber('INTERN'),
      generateNextReferenceNumber('PROMOTION'),
      generateNextReferenceNumber('SALARY_REVISION'),
    ])

  return {
    employees: employees.map((u) => {
      const fallbackPhone = u.phones?.[0]
        ? `${u.phones[0].dialCode}${u.phones[0].number}`
        : null
      return {
        id: u.id,
        name: u.name,
        email: u.employeeProfile?.officialMail || u.email,
        phone: u.phone || fallbackPhone,
        isActive: u.isActive,
        roleName: u.role?.name ?? null,
        joiningDate: u.joiningDate ? u.joiningDate.toISOString().slice(0, 10) : null,
        employeeCode: u.employeeProfile?.employeeCode ?? null,
        designationTitle:
          u.employeeProfile?.designationTitle ??
          u.employeeProfile?.designation?.name ??
          null,
        departmentId: u.employeeProfile?.departmentId ?? null,
        departmentName: u.employeeProfile?.department?.name ?? null,
        designationId: u.employeeProfile?.designationId ?? null,
        managerId: u.employeeProfile?.managerId ?? null,
        managerName: u.employeeProfile?.manager?.name ?? null,
        salary: u.employeeProfile?.salary != null ? Number(u.employeeProfile.salary) : null,
        shiftStart: u.employeeProfile?.shiftStart ?? null,
        shiftEnd: u.employeeProfile?.shiftEnd ?? null,
        workLocation: u.employeeProfile?.workLocation ?? null,
      }
    }),
    departments,
    designations,
    roles,
    nextReferenceNumbers: {
      EMPLOYEE: nextEmp,
      INTERN: nextInt,
      PROMOTION: nextPrm,
      SALARY_REVISION: nextRev,
    },
  }
}

export async function getOfferLetterStats() {
  const rows = await prisma.offerLetter.findMany({
    where: { deletedAt: null },
    select: { letterType: true, status: true },
  })

  const stats = {
    total: rows.length,
    employeeOffers: 0,
    internOffers: 0,
    promotions: 0,
    salaryRevisions: 0,
    drafts: 0,
    issued: 0,
    accepted: 0,
    declined: 0,
    revoked: 0,
    expired: 0,
  }

  for (const row of rows) {
    if (row.letterType === 'EMPLOYEE') stats.employeeOffers += 1
    else if (row.letterType === 'INTERN') stats.internOffers += 1
    else if (row.letterType === 'PROMOTION') stats.promotions += 1
    else if (row.letterType === 'SALARY_REVISION') stats.salaryRevisions += 1

    if (row.status === 'DRAFT') stats.drafts += 1
    else if (row.status === 'ISSUED') stats.issued += 1
    else if (row.status === 'ACCEPTED') stats.accepted += 1
    else if (row.status === 'DECLINED') stats.declined += 1
    else if (row.status === 'REVOKED') stats.revoked += 1
    else if (row.status === 'EXPIRED') stats.expired += 1
  }

  return stats
}

export async function listOfferLetters(filters: OfferLetterFilterInput) {
  const page = filters.page ?? 1
  const limit = filters.limit ?? 50
  const skip = (page - 1) * limit

  const where: Prisma.OfferLetterWhereInput = {
    deletedAt: null,
  }

  if (filters.letterType && filters.letterType !== 'ALL') {
    where.letterType = filters.letterType
  }

  if (filters.status && filters.status !== 'ALL') {
    where.status = filters.status
  }

  if (filters.employeeId) {
    where.employeeId = filters.employeeId
  }

  if (filters.search?.trim()) {
    const q = filters.search.trim()
    where.OR = [
      { referenceNumber: { contains: q, mode: 'insensitive' } },
      { candidateName: { contains: q, mode: 'insensitive' } },
      { candidateEmail: { contains: q, mode: 'insensitive' } },
      { designation: { contains: q, mode: 'insensitive' } },
      { reportingManager: { contains: q, mode: 'insensitive' } },
      { duration: { contains: q, mode: 'insensitive' } },
    ]
  }

  const [total, items] = await Promise.all([
    prisma.offerLetter.count({ where }),
    prisma.offerLetter.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      include: offerLetterInclude,
    }),
  ])

  return {
    data: items.map(serializeOfferLetter),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  }
}

export async function getOfferLetterById(id: number) {
  const record = await prisma.offerLetter.findFirst({
    where: { id, deletedAt: null },
    include: offerLetterInclude,
  })

  if (!record) {
    throw new OfferLetterError('Offer letter not found', 404)
  }

  return serializeOfferLetter(record)
}

export async function createOfferLetter(input: CreateOfferLetterInput, actorId: number) {
  await validateLinkedUsers(
    input.employeeId,
    input.reportingManagerId,
    input.departmentId,
    input.designationId,
  )

  const letterType = input.letterType ?? 'EMPLOYEE'
  const referenceNumber = input.referenceNumber?.trim()
    ? input.referenceNumber.trim()
    : await generateNextReferenceNumber(letterType)

  const duplicate = await prisma.offerLetter.findUnique({
    where: { referenceNumber },
    select: { id: true },
  })
  if (duplicate) {
    throw new OfferLetterError(`Reference number "${referenceNumber}" already exists`, 409)
  }

  const issueDate = parseDateOnly(input.issueDate)
  const joiningDate = parseDateOnly(input.joiningDate)
  const validUntil = parseDateOnly(input.validUntil ?? null)

  if (!issueDate || !joiningDate) {
    throw new OfferLetterError('Issue date and joining/effective date are required', 400)
  }

  const status = input.status ?? 'DRAFT'
  const timestamps = lifecycleTimestampsForStatus(status)

  const created = await prisma.$transaction(async (tx) => {
    const letter = await tx.offerLetter.create({
      data: {
        referenceNumber,
        letterType,
        status,
        issueDate,
        joiningDate,
        validUntil,
        duration: input.duration,

        employeeId: input.employeeId ?? null,
        candidateName: input.candidateName,
        candidateEmail: input.candidateEmail || null,
        candidatePhone: input.candidatePhone || null,

        departmentId: input.departmentId ?? null,
        designationId: input.designationId ?? null,
        designation: input.designation,
        employmentType: input.employmentType ?? 'ON_SITE',
        reportingManagerId: input.reportingManagerId ?? null,
        reportingManager: input.reportingManager ?? '',
        workingHours: input.workingHours || '10:00 AM to 6:30 PM, Monday to Friday',

        currency: input.currency || 'INR',
        salaryPeriod: input.salaryPeriod ?? 'MONTHLY',
        salaryAmount: input.salaryAmount ?? 0,
        incentiveNote: input.incentiveNote ?? null,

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

        introParagraph: input.introParagraph ?? null,
        employeeSubIntro: input.employeeSubIntro ?? null,
        termsHeading: input.termsHeading ?? null,
        stipendSectionTitle: input.stipendSectionTitle ?? null,
        stipendClauses: (input.stipendClauses ?? []) as Prisma.InputJsonValue,
        acceptanceNote: input.acceptanceNote ?? null,
        closingSalutation: input.closingSalutation ?? null,
        closingDepartment: input.closingDepartment ?? null,

        signatoryName: input.signatoryName || 'Auth. Signatory',
        signatoryDesignation: input.signatoryDesignation || 'Auth. Signatory',
        signatureDataUrl: input.signatureDataUrl ?? null,
        statusReason: input.statusReason ?? null,

        ...timestamps,
        createdById: actorId,
        updatedById: actorId,

        clauses: {
          create: (input.clauses ?? []).map((c, idx) => ({
            sortOrder: c.sortOrder ?? idx,
            title: c.title ?? '',
            content: c.content ?? '',
            bullets: c.bullets ? (c.bullets as Prisma.InputJsonValue) : undefined,
            enabled: c.enabled ?? true,
          })),
        },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: status,
            changedById: actorId,
            note: status === 'ISSUED' ? 'Offer letter created and issued' : 'Offer letter created',
          },
        },
      },
      include: offerLetterInclude,
    })

    return letter
  }, { timeout: 20000, maxWait: 10000 })

  await logAudit({
    actorId,
    action: 'CREATE',
    entityType: 'OFFER_LETTER',
    entityId: created.id,
    after: {
      referenceNumber: created.referenceNumber,
      letterType: created.letterType,
      status: created.status,
      candidateName: created.candidateName,
    },
  })

  if (created.employeeId && created.status === 'ISSUED') {
    try {
      await createInAppNotification({
        userId: created.employeeId,
        type: 'OFFER_LETTER_ISSUED',
        title: `Offer Letter Issued (${created.referenceNumber})`,
        body: `A ${created.letterType.replace('_', ' ').toLowerCase()} letter has been issued for ${created.designation}.`,
        entityType: 'offer_letter',
        entityId: created.id,
      })
    } catch {
      // ignore notification delivery errors
    }
  }

  return serializeOfferLetter(created)
}

export async function updateOfferLetter(
  id: number,
  input: UpdateOfferLetterInput,
  actorId: number,
) {
  const existing = await prisma.offerLetter.findFirst({
    where: { id, deletedAt: null },
    include: offerLetterInclude,
  })
  if (!existing) {
    throw new OfferLetterError('Offer letter not found', 404)
  }

  await validateLinkedUsers(
    input.employeeId,
    input.reportingManagerId,
    input.departmentId,
    input.designationId,
  )

  if (input.referenceNumber && input.referenceNumber.trim() !== existing.referenceNumber) {
    const duplicate = await prisma.offerLetter.findUnique({
      where: { referenceNumber: input.referenceNumber.trim() },
      select: { id: true },
    })
    if (duplicate && duplicate.id !== id) {
      throw new OfferLetterError(
        `Reference number "${input.referenceNumber.trim()}" already exists`,
        409,
      )
    }
  }

  const nextStatus = (input.status ?? existing.status) as OfferLetterStatus
  const statusChanged = nextStatus !== existing.status
  const timestamps = lifecycleTimestampsForStatus(nextStatus, existing)

  const updated = await prisma.$transaction(async (tx) => {
    if (input.clauses) {
      await tx.offerLetterClause.deleteMany({
        where: { offerLetterId: id },
      })
    }

    const record = await tx.offerLetter.update({
      where: { id },
      data: {
        ...(input.letterType !== undefined ? { letterType: input.letterType } : {}),
        ...(input.referenceNumber !== undefined
          ? { referenceNumber: input.referenceNumber.trim() }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.issueDate !== undefined
          ? { issueDate: parseDateOnly(input.issueDate) ?? existing.issueDate }
          : {}),
        ...(input.joiningDate !== undefined
          ? { joiningDate: parseDateOnly(input.joiningDate) ?? existing.joiningDate }
          : {}),
        ...(input.validUntil !== undefined
          ? { validUntil: parseDateOnly(input.validUntil) }
          : {}),
        ...(input.duration !== undefined ? { duration: input.duration } : {}),

        ...(input.employeeId !== undefined ? { employeeId: input.employeeId } : {}),
        ...(input.candidateName !== undefined ? { candidateName: input.candidateName } : {}),
        ...(input.candidateEmail !== undefined
          ? { candidateEmail: input.candidateEmail || null }
          : {}),
        ...(input.candidatePhone !== undefined
          ? { candidatePhone: input.candidatePhone || null }
          : {}),

        ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
        ...(input.designationId !== undefined ? { designationId: input.designationId } : {}),
        ...(input.designation !== undefined ? { designation: input.designation } : {}),
        ...(input.employmentType !== undefined ? { employmentType: input.employmentType } : {}),
        ...(input.reportingManagerId !== undefined
          ? { reportingManagerId: input.reportingManagerId }
          : {}),
        ...(input.reportingManager !== undefined
          ? { reportingManager: input.reportingManager }
          : {}),
        ...(input.workingHours !== undefined ? { workingHours: input.workingHours } : {}),

        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.salaryPeriod !== undefined ? { salaryPeriod: input.salaryPeriod } : {}),
        ...(input.salaryAmount !== undefined ? { salaryAmount: input.salaryAmount } : {}),
        ...(input.incentiveNote !== undefined ? { incentiveNote: input.incentiveNote } : {}),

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

        ...(input.introParagraph !== undefined ? { introParagraph: input.introParagraph } : {}),
        ...(input.employeeSubIntro !== undefined
          ? { employeeSubIntro: input.employeeSubIntro }
          : {}),
        ...(input.termsHeading !== undefined ? { termsHeading: input.termsHeading } : {}),
        ...(input.stipendSectionTitle !== undefined
          ? { stipendSectionTitle: input.stipendSectionTitle }
          : {}),
        ...(input.stipendClauses !== undefined
          ? {
              stipendClauses: (input.stipendClauses ?? []) as Prisma.InputJsonValue,
            }
          : {}),
        ...(input.acceptanceNote !== undefined ? { acceptanceNote: input.acceptanceNote } : {}),
        ...(input.closingSalutation !== undefined
          ? { closingSalutation: input.closingSalutation }
          : {}),
        ...(input.closingDepartment !== undefined
          ? { closingDepartment: input.closingDepartment }
          : {}),

        ...(input.signatoryName !== undefined ? { signatoryName: input.signatoryName } : {}),
        ...(input.signatoryDesignation !== undefined
          ? { signatoryDesignation: input.signatoryDesignation }
          : {}),
        ...(input.signatureDataUrl !== undefined
          ? { signatureDataUrl: input.signatureDataUrl }
          : {}),
        ...(input.statusReason !== undefined ? { statusReason: input.statusReason } : {}),

        ...timestamps,
        updatedById: actorId,

        ...(input.clauses
          ? {
              clauses: {
                create: input.clauses.map((c, idx) => ({
                  sortOrder: c.sortOrder ?? idx,
                  title: c.title ?? '',
                  content: c.content ?? '',
                  bullets: c.bullets ? (c.bullets as Prisma.InputJsonValue) : undefined,
                  enabled: c.enabled ?? true,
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
      include: offerLetterInclude,
    })

    return record
  }, { timeout: 20000, maxWait: 10000 })

  await logAudit({
    actorId,
    action: 'UPDATE',
    entityType: 'OFFER_LETTER',
    entityId: updated.id,
    before: {
      referenceNumber: existing.referenceNumber,
      status: existing.status,
      designation: existing.designation,
    },
    after: {
      referenceNumber: updated.referenceNumber,
      status: updated.status,
      designation: updated.designation,
    },
  })

  if (updated.employeeId && statusChanged && nextStatus === 'ISSUED') {
    try {
      await createInAppNotification({
        userId: updated.employeeId,
        type: 'OFFER_LETTER_ISSUED',
        title: `Offer Letter Issued (${updated.referenceNumber})`,
        body: `Your ${updated.letterType.replace('_', ' ').toLowerCase()} letter for ${updated.designation} has been issued.`,
        entityType: 'offer_letter',
        entityId: updated.id,
      })
    } catch {
      // ignore notification delivery errors
    }
  }

  return serializeOfferLetter(updated)
}

export async function updateOfferLetterStatus(
  id: number,
  status: OfferLetterStatus,
  reason: string | null | undefined,
  actorId: number,
) {
  const existing = await prisma.offerLetter.findFirst({
    where: { id, deletedAt: null },
    select: {
      id: true,
      referenceNumber: true,
      status: true,
      employeeId: true,
      letterType: true,
      designation: true,
      issuedAt: true,
      acceptedAt: true,
      declinedAt: true,
      revokedAt: true,
    },
  })

  if (!existing) {
    throw new OfferLetterError('Offer letter not found', 404)
  }

  const timestamps = lifecycleTimestampsForStatus(status, existing)

  const updated = await prisma.offerLetter.update({
    where: { id },
    data: {
      status,
      statusReason: reason ?? null,
      ...timestamps,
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
    include: offerLetterInclude,
  })

  await logAudit({
    actorId,
    action: 'STATUS_CHANGE',
    entityType: 'OFFER_LETTER',
    entityId: id,
    before: { status: existing.status },
    after: { status, reason: reason ?? null },
  })

  if (existing.employeeId && status === 'ISSUED' && existing.status !== 'ISSUED') {
    try {
      await createInAppNotification({
        userId: existing.employeeId,
        type: 'OFFER_LETTER_ISSUED',
        title: `Offer Letter Issued (${existing.referenceNumber})`,
        body: `Your ${existing.letterType.replace('_', ' ').toLowerCase()} letter for ${existing.designation} has been issued.`,
        entityType: 'offer_letter',
        entityId: id,
      })
    } catch {
      // ignore notification delivery errors
    }
  }

  return serializeOfferLetter(updated)
}

export async function duplicateOfferLetter(id: number, actorId: number) {
  const source = await prisma.offerLetter.findFirst({
    where: { id, deletedAt: null },
    include: {
      clauses: { orderBy: { sortOrder: 'asc' } },
    },
  })

  if (!source) {
    throw new OfferLetterError('Offer letter not found', 404)
  }

  const referenceNumber = await generateNextReferenceNumber(source.letterType as OfferLetterType)

  const cloned = await prisma.offerLetter.create({
    data: {
      referenceNumber,
      letterType: source.letterType,
      status: 'DRAFT',
      issueDate: new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`),
      joiningDate: source.joiningDate,
      validUntil: source.validUntil,
      duration: source.duration,

      employeeId: source.employeeId,
      candidateName: source.candidateName,
      candidateEmail: source.candidateEmail,
      candidatePhone: source.candidatePhone,

      departmentId: source.departmentId,
      designationId: source.designationId,
      designation: source.designation,
      employmentType: source.employmentType,
      reportingManagerId: source.reportingManagerId,
      reportingManager: source.reportingManager,
      workingHours: source.workingHours,

      currency: source.currency,
      salaryPeriod: source.salaryPeriod,
      salaryAmount: source.salaryAmount,
      incentiveNote: source.incentiveNote,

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

      introParagraph: source.introParagraph,
      employeeSubIntro: source.employeeSubIntro,
      termsHeading: source.termsHeading,
      stipendSectionTitle: source.stipendSectionTitle,
      stipendClauses: source.stipendClauses as Prisma.InputJsonValue,
      acceptanceNote: source.acceptanceNote,
      closingSalutation: source.closingSalutation,
      closingDepartment: source.closingDepartment,

      signatoryName: source.signatoryName,
      signatoryDesignation: source.signatoryDesignation,
      signatureDataUrl: source.signatureDataUrl,

      createdById: actorId,
      updatedById: actorId,

      clauses: {
        create: source.clauses.map((c, idx) => ({
          sortOrder: c.sortOrder ?? idx,
          title: c.title,
          content: c.content,
          bullets: c.bullets ? (c.bullets as Prisma.InputJsonValue) : undefined,
          enabled: c.enabled,
        })),
      },
      statusHistory: {
        create: {
          fromStatus: null,
          toStatus: 'DRAFT',
          changedById: actorId,
          note: `Duplicated from ${source.referenceNumber}`,
        },
      },
    },
    include: offerLetterInclude,
  })

  await logAudit({
    actorId,
    action: 'CREATE',
    entityType: 'OFFER_LETTER',
    entityId: cloned.id,
    after: {
      referenceNumber: cloned.referenceNumber,
      duplicatedFrom: source.referenceNumber,
    },
  })

  return serializeOfferLetter(cloned)
}

export async function deleteOfferLetter(id: number, actorId: number) {
  const existing = await prisma.offerLetter.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, referenceNumber: true, candidateName: true },
  })

  if (!existing) {
    throw new OfferLetterError('Offer letter not found', 404)
  }

  await prisma.offerLetter.update({
    where: { id },
    data: {
      deletedAt: new Date(),
      updatedById: actorId,
    },
  })

  await logAudit({
    actorId,
    action: 'DELETE',
    entityType: 'OFFER_LETTER',
    entityId: id,
    before: {
      referenceNumber: existing.referenceNumber,
      candidateName: existing.candidateName,
    },
  })

  return { id, deleted: true }
}

export async function generateOfferLetterPdf(id: number) {
  const offerLetter = await getOfferLetterById(id)
  return generateOfferLetterPdfBuffer(offerLetter)
}
