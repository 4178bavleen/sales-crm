import fs from 'node:fs'
import path from 'node:path'
import { prisma } from '../../config/database.js'
import { AppError } from '../../common/errors/AppErrors.js'
import { logAudit } from '../audit/audit.service.js'
import { createInAppNotification } from '../notifications/notification.service.js'
import type { Prisma } from '../../generated/prisma/client.js'
import {
  type CreateDocumentRequirementInput,
  type CreateEmployeeDocumentInput,
  type EmployeeDocumentFilterInput,
  type UpdateDocumentRequirementInput,
  type UpdateEmployeeDocumentInput,
} from './employee-document.validation.js'

export class EmployeeDocumentError extends AppError {
  constructor(message: string, statusCode = 400) {
    super(statusCode, message)
    this.name = 'EmployeeDocumentError'
  }
}

export interface EmployeeDocActor {
  id: number
  name?: string
  roleName: string
  permissions: string[]
}

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.doc',
  '.docx',
])

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
])

const DEFAULT_REQUIREMENTS = [
  {
    name: 'Aadhaar Card',
    code: 'AADHAR',
    description: 'Government identity proof (front & back)',
    isMandatory: true,
    isActive: true,
    sortOrder: 1,
  },
  {
    name: 'PAN Card',
    code: 'PAN',
    description: 'Permanent Account Number card for payroll & TDS',
    isMandatory: true,
    isActive: true,
    sortOrder: 2,
  },
  {
    name: 'Bank Proof / Cancelled Cheque',
    code: 'BANK_PROOF',
    description: 'Cancelled cheque or bank passbook first page',
    isMandatory: true,
    isActive: true,
    sortOrder: 3,
  },
  {
    name: 'Resume / CV',
    code: 'RESUME',
    description: 'Latest updated resume or curriculum vitae',
    isMandatory: true,
    isActive: true,
    sortOrder: 4,
  },
  {
    name: 'Signed NDA / Contract',
    code: 'NDA_CONTRACT',
    description: 'Signed employment agreement and NDA',
    isMandatory: true,
    isActive: true,
    sortOrder: 5,
  },
]

const employeeDocumentSelect = {
  id: true,
  userId: true,
  type: true,
  name: true,
  documentNumber: true,
  filePath: true,
  fileName: true,
  mimeType: true,
  fileSize: true,
  issuedAt: true,
  expiresAt: true,
  verificationStatus: true,
  verifiedById: true,
  verifiedAt: true,
  rejectionReason: true,
  notes: true,
  uploadedById: true,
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
          designationTitle: true,
          department: { select: { id: true, name: true } },
        },
      },
    },
  },
  verifiedBy: {
    select: { id: true, name: true, email: true },
  },
  uploadedBy: {
    select: { id: true, name: true, email: true },
  },
} satisfies Prisma.EmployeeDocumentSelect

function canManageAll(actor: EmployeeDocActor): boolean {
  return (
    actor.roleName === 'ADMIN' ||
    actor.permissions.includes('employee_documents.manage')
  )
}

function canVerifyDocuments(actor: EmployeeDocActor): boolean {
  return (
    actor.roleName === 'ADMIN' ||
    actor.permissions.includes('employee_documents.verify') ||
    actor.permissions.includes('employee_documents.manage')
  )
}

function parseOptionalDate(value?: string | null): Date | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  const clean = value.slice(0, 10)
  const parsed = new Date(`${clean}T00:00:00.000Z`)
  if (Number.isNaN(parsed.getTime())) {
    throw new EmployeeDocumentError(`Invalid date format: ${value}`, 400)
  }
  return parsed
}

function formatDateOnly(value?: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null
}

function slugifyRequirementCode(raw: string): string {
  const clean = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50)
  return clean || `DOC_${Date.now()}`
}

function validateUploadedFile(file?: Express.Multer.File): void {
  if (!file) {
    throw new EmployeeDocumentError('Document file is required', 400)
  }
  if (!file.buffer || file.buffer.length === 0) {
    throw new EmployeeDocumentError('Uploaded file is empty', 400)
  }
  if (file.buffer.length > 10 * 1024 * 1024) {
    throw new EmployeeDocumentError('File size must be 10 MB or less', 400)
  }
  const ext = path.extname(file.originalname || '').toLowerCase()
  const mime = (file.mimetype || '').toLowerCase()
  if (!ALLOWED_EXTENSIONS.has(ext) && !ALLOWED_MIME_TYPES.has(mime)) {
    throw new EmployeeDocumentError(
      'Unsupported file format. Please upload PDF, JPG, PNG, WebP, or DOC/DOCX.',
      400,
    )
  }
}

function serializeDocument(record: any) {
  return {
    id: record.id,
    userId: record.userId,
    type: record.type,
    name: record.name ?? record.fileName ?? record.type,
    documentNumber: record.documentNumber ?? '',
    filePath: record.filePath ?? null,
    fileName: record.fileName ?? (record.filePath ? path.basename(record.filePath) : null),
    mimeType: record.mimeType ?? null,
    fileSize: record.fileSize ?? null,
    hasFile: Boolean(record.fileName || record.filePath || (record.fileSize ?? 0) > 0),
    issuedAt: formatDateOnly(record.issuedAt),
    expiresAt: formatDateOnly(record.expiresAt),
    verificationStatus: record.verificationStatus,
    verifiedById: record.verifiedById ?? null,
    verifiedAt: record.verifiedAt ? record.verifiedAt.toISOString() : null,
    rejectionReason: record.rejectionReason ?? null,
    notes: record.notes ?? '',
    uploadedById: record.uploadedById ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    user: record.user
      ? {
          id: record.user.id,
          name: record.user.name,
          email: record.user.email,
          roleName: record.user.role?.name ?? null,
          employeeCode: record.user.employeeProfile?.employeeCode ?? null,
          designationTitle: record.user.employeeProfile?.designationTitle ?? null,
          departmentName: record.user.employeeProfile?.department?.name ?? null,
        }
      : null,
    verifiedBy: record.verifiedBy ?? null,
    uploadedBy: record.uploadedBy ?? null,
  }
}

function removeLocalFileIfExists(urlPath?: string | null) {
  if (!urlPath || !urlPath.startsWith('/uploads/')) return
  const baseRoot = process.env.VERCEL ? '/tmp' : process.cwd()
  const resolved = path.resolve(baseRoot, urlPath.replace(/^\/+/, ''))
  const uploadsDir = path.resolve(baseRoot, 'uploads')
  if (!resolved.startsWith(uploadsDir + path.sep)) return
  try {
    if (fs.existsSync(resolved)) fs.unlinkSync(resolved)
  } catch {
    // ignore cleanup failures
  }
}

export async function ensureEmployeeDocumentPermissions(): Promise<void> {
  try {
    const definitions: Array<[string, string]> = [
      ['employee_documents.view', 'View own employee documents'],
      ['employee_documents.create', 'Upload employee documents'],
      ['employee_documents.edit', 'Edit employee document metadata or files'],
      ['employee_documents.verify', 'Verify or reject employee documents'],
      ['employee_documents.delete', 'Delete employee documents'],
      ['employee_documents.manage', 'Manage and view documents for all employees'],
    ]

    for (const [code, description] of definitions) {
      await prisma.permission.upsert({
        where: { code },
        update: { description },
        create: { code, description },
      })
    }

    const perms = await prisma.permission.findMany({
      where: { code: { startsWith: 'employee_documents.' } },
      select: { id: true, code: true },
    })

    const allRoles = await prisma.role.findMany({
      select: { id: true, name: true },
    })

    const selfServiceCodes = new Set([
      'employee_documents.view',
      'employee_documents.create',
    ])

    for (const role of allRoles) {
      const targetPerms =
        role.name === 'ADMIN'
          ? perms
          : perms.filter((p) => selfServiceCodes.has(p.code))

      if (targetPerms.length > 0) {
        await prisma.rolePermission.createMany({
          data: targetPerms.map((p) => ({
            roleId: role.id,
            permissionId: p.id,
          })),
          skipDuplicates: true,
        })
      }
    }
  } catch (error) {
    console.warn('Could not auto-seed employee document permissions:', error)
  }
}

export async function ensureDefaultDocumentRequirements(): Promise<void> {
  try {
    const count = await prisma.employeeDocumentRequirement.count()
    if (count === 0) {
      await prisma.employeeDocumentRequirement.createMany({
        data: DEFAULT_REQUIREMENTS,
        skipDuplicates: true,
      })
    }
  } catch (error) {
    console.warn('Could not seed default employee document requirements:', error)
  }
}

export async function listDocumentRequirements(includeInactive = false) {
  await ensureDefaultDocumentRequirements()
  return prisma.employeeDocumentRequirement.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      name: true,
      code: true,
      description: true,
      isMandatory: true,
      isActive: true,
      sortOrder: true,
      createdAt: true,
      updatedAt: true,
    },
  })
}

export async function createDocumentRequirement(
  input: CreateDocumentRequirementInput,
  actor: EmployeeDocActor,
) {
  if (!canManageAll(actor)) {
    throw new EmployeeDocumentError('Only Admin/HR can manage the document list', 403)
  }

  const code = slugifyRequirementCode(input.code?.trim() || input.name)
  const existing = await prisma.employeeDocumentRequirement.findUnique({
    where: { code },
    select: { id: true },
  })
  if (existing) {
    throw new EmployeeDocumentError(
      `A document requirement with code "${code}" already exists`,
      409,
    )
  }

  let sortOrder = input.sortOrder
  if (sortOrder === undefined) {
    const maxRow = await prisma.employeeDocumentRequirement.aggregate({
      _max: { sortOrder: true },
    })
    sortOrder = (maxRow._max.sortOrder ?? 0) + 1
  }

  const created = await prisma.employeeDocumentRequirement.create({
    data: {
      name: input.name.trim(),
      code,
      description: input.description?.trim() || null,
      isMandatory: input.isMandatory ?? true,
      isActive: input.isActive ?? true,
      sortOrder,
      createdById: actor.id,
    },
  })

  await logAudit({
    actorId: actor.id,
    action: 'CREATE',
    entityType: 'EMPLOYEE_DOCUMENT_REQUIREMENT',
    entityId: created.id,
    after: {
      name: created.name,
      code: created.code,
      isMandatory: created.isMandatory,
      isActive: created.isActive,
    },
  })

  return created
}

export async function updateDocumentRequirement(
  id: number,
  input: UpdateDocumentRequirementInput,
  actor: EmployeeDocActor,
) {
  if (!canManageAll(actor)) {
    throw new EmployeeDocumentError('Only Admin/HR can manage the document list', 403)
  }

  const existing = await prisma.employeeDocumentRequirement.findUnique({
    where: { id },
  })
  if (!existing) {
    throw new EmployeeDocumentError('Document requirement not found', 404)
  }

  const updated = await prisma.employeeDocumentRequirement.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined
        ? { description: input.description?.trim() || null }
        : {}),
      ...(input.isMandatory !== undefined ? { isMandatory: input.isMandatory } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
  })

  await logAudit({
    actorId: actor.id,
    action: 'UPDATE',
    entityType: 'EMPLOYEE_DOCUMENT_REQUIREMENT',
    entityId: id,
    before: {
      name: existing.name,
      isMandatory: existing.isMandatory,
      isActive: existing.isActive,
    },
    after: {
      name: updated.name,
      isMandatory: updated.isMandatory,
      isActive: updated.isActive,
    },
  })

  return updated
}

export async function deleteDocumentRequirement(id: number, actor: EmployeeDocActor) {
  if (!canManageAll(actor)) {
    throw new EmployeeDocumentError('Only Admin/HR can manage the document list', 403)
  }

  const existing = await prisma.employeeDocumentRequirement.findUnique({
    where: { id },
  })
  if (!existing) {
    throw new EmployeeDocumentError('Document requirement not found', 404)
  }

  await prisma.employeeDocumentRequirement.delete({ where: { id } })

  await logAudit({
    actorId: actor.id,
    action: 'DELETE',
    entityType: 'EMPLOYEE_DOCUMENT_REQUIREMENT',
    entityId: id,
    before: { name: existing.name, code: existing.code },
  })

  return { id, deleted: true }
}

export async function getEmployeeDocumentOptions(actor: EmployeeDocActor) {
  const manageAll = canManageAll(actor)
  const [requirements, employees] = await Promise.all([
    listDocumentRequirements(manageAll),
    prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(manageAll ? {} : { id: actor.id }),
      },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        role: { select: { name: true } },
        employeeProfile: {
          select: {
            employeeCode: true,
            designationTitle: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
      },
    }),
  ])

  const activeRequirements = requirements.filter((r) => r.isActive)
  const documentTypes = activeRequirements.map((r) => r.code)
  if (!documentTypes.includes('OTHER')) {
    documentTypes.push('OTHER')
  }
  const mandatoryTypes = activeRequirements
    .filter((r) => r.isMandatory)
    .map((r) => r.code)

  return {
    canManageAll: manageAll,
    canVerify: canVerifyDocuments(actor),
    requirements: activeRequirements,
    allRequirements: manageAll ? requirements : activeRequirements,
    documentTypes,
    mandatoryTypes,
    employees: employees.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      isActive: u.isActive,
      roleName: u.role?.name ?? null,
      employeeCode: u.employeeProfile?.employeeCode ?? null,
      designationTitle:
        u.employeeProfile?.designationTitle ??
        u.employeeProfile?.designation?.name ??
        null,
      departmentName: u.employeeProfile?.department?.name ?? null,
    })),
  }
}

export async function getEmployeeDocumentSummary(actor: EmployeeDocActor) {
  const manageAll = canManageAll(actor)
  const where: Prisma.EmployeeDocumentWhereInput = manageAll ? {} : { userId: actor.id }

  const [requirements, docs, employees] = await Promise.all([
    listDocumentRequirements(false),
    prisma.employeeDocument.findMany({
      where,
      select: {
        id: true,
        userId: true,
        type: true,
        verificationStatus: true,
        expiresAt: true,
      },
    }),
    prisma.user.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        ...(manageAll ? {} : { id: actor.id }),
      },
      select: { id: true },
    }),
  ])

  const mandatoryCodes = requirements
    .filter((r) => r.isMandatory)
    .map((r) => r.code.toUpperCase())

  let pending = 0
  let verified = 0
  let rejected = 0
  let expired = 0
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)

  const docsByUser = new Map<number, Set<string>>()
  const usersWithPending = new Set<number>()

  for (const doc of docs) {
    if (doc.verificationStatus === 'PENDING') {
      pending += 1
      usersWithPending.add(doc.userId)
    } else if (doc.verificationStatus === 'VERIFIED') {
      verified += 1
    } else if (doc.verificationStatus === 'REJECTED') {
      rejected += 1
    }

    if (doc.expiresAt && doc.expiresAt < today) {
      expired += 1
    }

    if (doc.verificationStatus !== 'REJECTED') {
      const set = docsByUser.get(doc.userId) ?? new Set<string>()
      set.add(doc.type.toUpperCase())
      docsByUser.set(doc.userId, set)
    }
  }

  let employeesComplete = 0
  for (const emp of employees) {
    const types = docsByUser.get(emp.id)
    if (
      mandatoryCodes.length > 0 &&
      types &&
      mandatoryCodes.every((reqType) => types.has(reqType))
    ) {
      employeesComplete += 1
    }
  }

  return {
    total: docs.length,
    pending,
    verified,
    rejected,
    expired,
    totalEmployees: employees.length,
    employeesComplete,
    employeesWithPending: usersWithPending.size,
  }
}

export async function getEmployeeChecklist(
  actor: EmployeeDocActor,
  targetUserId?: number,
) {
  const manageAll = canManageAll(actor)
  const resolvedTargetId = manageAll ? targetUserId : actor.id

  const [requirements, employees, docs] = await Promise.all([
    listDocumentRequirements(false),
    prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(resolvedTargetId ? { id: resolvedTargetId } : { isActive: true }),
      },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        role: { select: { name: true } },
        employeeProfile: {
          select: {
            employeeCode: true,
            designationTitle: true,
            department: { select: { name: true } },
            designation: { select: { name: true } },
          },
        },
      },
    }),
    prisma.employeeDocument.findMany({
      where: resolvedTargetId ? { userId: resolvedTargetId } : {},
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        userId: true,
        type: true,
        name: true,
        fileName: true,
        verificationStatus: true,
        rejectionReason: true,
        updatedAt: true,
      },
    }),
  ])

  const docsByUser = new Map<number, typeof docs>()
  for (const d of docs) {
    const arr = docsByUser.get(d.userId) ?? []
    arr.push(d)
    docsByUser.set(d.userId, arr)
  }

  const mandatoryReqs = requirements.filter((r) => r.isMandatory)

  return employees.map((emp) => {
    const empDocs = docsByUser.get(emp.id) ?? []
    const checklist: Record<
      string,
      {
        documentId: number
        name: string
        fileName: string | null
        verificationStatus: string
        rejectionReason: string | null
        updatedAt: string
      } | null
    > = {}

    let completedCount = 0
    let verifiedCount = 0

    for (const reqItem of requirements) {
      const codeUpper = reqItem.code.toUpperCase()
      const match = empDocs.find((d) => d.type.toUpperCase() === codeUpper)
      if (match) {
        checklist[reqItem.code] = {
          documentId: match.id,
          name: match.name ?? match.fileName ?? reqItem.name,
          fileName: match.fileName ?? null,
          verificationStatus: match.verificationStatus,
          rejectionReason: match.rejectionReason ?? null,
          updatedAt: match.updatedAt.toISOString(),
        }
        if (reqItem.isMandatory) {
          if (match.verificationStatus !== 'REJECTED') completedCount += 1
          if (match.verificationStatus === 'VERIFIED') verifiedCount += 1
        }
      } else {
        checklist[reqItem.code] = null
      }
    }

    return {
      employeeId: emp.id,
      name: emp.name,
      email: emp.email,
      isActive: emp.isActive,
      roleName: emp.role?.name ?? null,
      employeeCode: emp.employeeProfile?.employeeCode ?? null,
      designationTitle:
        emp.employeeProfile?.designationTitle ??
        emp.employeeProfile?.designation?.name ??
        null,
      departmentName: emp.employeeProfile?.department?.name ?? null,
      totalDocuments: empDocs.length,
      mandatoryCompleted: completedCount,
      mandatoryVerified: verifiedCount,
      mandatoryTotal: mandatoryReqs.length,
      checklist,
    }
  })
}

export async function listEmployeeDocuments(
  filters: EmployeeDocumentFilterInput,
  actor: EmployeeDocActor,
) {
  const manageAll = canManageAll(actor)
  const page = filters.page ?? 1
  const limit = filters.limit ?? 50
  const skip = (page - 1) * limit

  const where: Prisma.EmployeeDocumentWhereInput = {}
  if (!manageAll) {
    where.userId = actor.id
  } else if (filters.userId) {
    where.userId = filters.userId
  }

  if (filters.type && filters.type.toUpperCase() !== 'ALL') {
    where.type = filters.type.trim().toUpperCase()
  }

  if (filters.verificationStatus && filters.verificationStatus !== 'ALL') {
    where.verificationStatus = filters.verificationStatus
  }

  if (filters.search?.trim()) {
    const q = filters.search.trim()
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { documentNumber: { contains: q, mode: 'insensitive' } },
      { fileName: { contains: q, mode: 'insensitive' } },
      { type: { contains: q, mode: 'insensitive' } },
      { user: { name: { contains: q, mode: 'insensitive' } } },
      { user: { email: { contains: q, mode: 'insensitive' } } },
    ]
  }

  const [total, rows] = await Promise.all([
    prisma.employeeDocument.count({ where }),
    prisma.employeeDocument.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      select: employeeDocumentSelect,
    }),
  ])

  return {
    items: rows.map(serializeDocument),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  }
}

export async function createEmployeeDocument(
  input: CreateEmployeeDocumentInput,
  file: Express.Multer.File | undefined,
  actor: EmployeeDocActor,
) {
  validateUploadedFile(file)
  const manageAll = canManageAll(actor)
  const targetUserId = input.userId ?? actor.id

  if (!manageAll && targetUserId !== actor.id) {
    throw new EmployeeDocumentError(
      'You can only upload documents for your own profile',
      403,
    )
  }

  const targetUser = await prisma.user.findFirst({
    where: { id: targetUserId, deletedAt: null },
    select: { id: true, name: true },
  })
  if (!targetUser) {
    throw new EmployeeDocumentError('Employee not found', 404)
  }

  const issuedAt = parseOptionalDate(input.issuedAt) ?? null
  const expiresAt = parseOptionalDate(input.expiresAt) ?? null
  const normalizedType = input.type.trim().toUpperCase()

  const created = await prisma.employeeDocument.create({
    data: {
      userId: targetUserId,
      type: normalizedType,
      name: input.name.trim(),
      documentNumber: input.documentNumber?.trim() || null,
      fileName: file!.originalname,
      mimeType: file!.mimetype || 'application/octet-stream',
      fileSize: file!.size,
      fileData: new Uint8Array(file!.buffer),
      issuedAt,
      expiresAt,
      notes: input.notes?.trim() || null,
      uploadedById: actor.id,
      verificationStatus: 'PENDING',
    },
    select: employeeDocumentSelect,
  })

  await logAudit({
    actorId: actor.id,
    action: 'CREATE',
    entityType: 'EMPLOYEE_DOCUMENT',
    entityId: created.id,
    after: {
      userId: created.userId,
      type: created.type,
      name: created.name,
      fileName: created.fileName,
    },
  })

  if (!manageAll) {
    try {
      const admins = await prisma.user.findMany({
        where: { isActive: true, deletedAt: null, role: { name: 'ADMIN' } },
        select: { id: true },
      })
      await Promise.all(
        admins.map((admin) =>
          createInAppNotification({
            userId: admin.id,
            type: 'EMPLOYEE_DOCUMENT_UPLOADED',
            title: `New Employee Document (${targetUser.name})`,
            body: `${targetUser.name} uploaded "${created.name || created.type}" for verification.`,
            entityType: 'employee_document',
            entityId: created.id,
          }),
        ),
      )
    } catch {
      // ignore notification delivery errors
    }
  }

  return serializeDocument(created)
}

export async function updateEmployeeDocument(
  id: number,
  input: UpdateEmployeeDocumentInput,
  file: Express.Multer.File | undefined,
  actor: EmployeeDocActor,
) {
  const existing = await prisma.employeeDocument.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      type: true,
      name: true,
      filePath: true,
      verificationStatus: true,
    },
  })
  if (!existing) {
    throw new EmployeeDocumentError('Employee document not found', 404)
  }

  const manageAll = canManageAll(actor)
  const canEdit = manageAll || actor.permissions.includes('employee_documents.edit')
  const isOwner = existing.userId === actor.id

  if (!isOwner && !canEdit) {
    throw new EmployeeDocumentError('Not authorized to update this document', 403)
  }
  if (!canEdit && existing.verificationStatus === 'VERIFIED') {
    throw new EmployeeDocumentError(
      'Verified documents cannot be modified by employee. Contact HR/Admin.',
      403,
    )
  }

  if (file) {
    validateUploadedFile(file)
  }

  const issuedAt = parseOptionalDate(input.issuedAt)
  const expiresAt = parseOptionalDate(input.expiresAt)
  const shouldResetVerification =
    Boolean(file) || (!canEdit && existing.verificationStatus === 'REJECTED')

  const updated = await prisma.employeeDocument.update({
    where: { id },
    data: {
      ...(input.type !== undefined ? { type: input.type.trim().toUpperCase() } : {}),
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.documentNumber !== undefined
        ? { documentNumber: input.documentNumber?.trim() || null }
        : {}),
      ...(issuedAt !== undefined ? { issuedAt } : {}),
      ...(expiresAt !== undefined ? { expiresAt } : {}),
      ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
      ...(file
        ? {
            fileName: file.originalname,
            mimeType: file.mimetype || 'application/octet-stream',
            fileSize: file.size,
            fileData: new Uint8Array(file.buffer),
            filePath: null,
            uploadedById: actor.id,
          }
        : {}),
      ...(shouldResetVerification
        ? {
            verificationStatus: 'PENDING',
            verifiedById: null,
            verifiedAt: null,
            rejectionReason: null,
          }
        : {}),
    },
    select: employeeDocumentSelect,
  })

  if (file && existing.filePath) {
    removeLocalFileIfExists(existing.filePath)
  }

  await logAudit({
    actorId: actor.id,
    action: 'UPDATE',
    entityType: 'EMPLOYEE_DOCUMENT',
    entityId: id,
    before: { type: existing.type, name: existing.name, status: existing.verificationStatus },
    after: {
      type: updated.type,
      name: updated.name,
      status: updated.verificationStatus,
      fileReplaced: Boolean(file),
    },
  })

  return serializeDocument(updated)
}

export async function verifyEmployeeDocument(
  id: number,
  status: 'PENDING' | 'VERIFIED' | 'REJECTED',
  rejectionReason: string | null | undefined,
  actor: EmployeeDocActor,
) {
  if (!canVerifyDocuments(actor)) {
    throw new EmployeeDocumentError('You do not have permission to verify documents', 403)
  }

  const existing = await prisma.employeeDocument.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      type: true,
      name: true,
      verificationStatus: true,
    },
  })
  if (!existing) {
    throw new EmployeeDocumentError('Employee document not found', 404)
  }

  if (status === 'REJECTED' && !rejectionReason?.trim()) {
    throw new EmployeeDocumentError('Please provide a reason for rejecting this document', 400)
  }

  const updated = await prisma.employeeDocument.update({
    where: { id },
    data: {
      verificationStatus: status,
      verifiedById: status === 'PENDING' ? null : actor.id,
      verifiedAt: status === 'PENDING' ? null : new Date(),
      rejectionReason: status === 'REJECTED' ? rejectionReason!.trim() : null,
    },
    select: employeeDocumentSelect,
  })

  await logAudit({
    actorId: actor.id,
    action: 'VERIFY',
    entityType: 'EMPLOYEE_DOCUMENT',
    entityId: id,
    before: { status: existing.verificationStatus },
    after: { status, rejectionReason: status === 'REJECTED' ? rejectionReason?.trim() : null },
  })

  if (status === 'VERIFIED' || status === 'REJECTED') {
    try {
      await createInAppNotification({
        userId: existing.userId,
        type:
          status === 'VERIFIED'
            ? 'EMPLOYEE_DOCUMENT_VERIFIED'
            : 'EMPLOYEE_DOCUMENT_REJECTED',
        title: `Document ${status === 'VERIFIED' ? 'Verified' : 'Rejected'}`,
        body:
          status === 'VERIFIED'
            ? `Your document "${existing.name || existing.type}" has been verified.`
            : `Your document "${existing.name || existing.type}" was rejected: ${rejectionReason!.trim()}`,
        entityType: 'employee_document',
        entityId: id,
      })
    } catch {
      // ignore notification delivery errors
    }
  }

  return serializeDocument(updated)
}

export async function getEmployeeDocumentFile(id: number, actor: EmployeeDocActor) {
  const doc = await prisma.employeeDocument.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      fileData: true,
      filePath: true,
      fileName: true,
      mimeType: true,
      name: true,
      type: true,
    },
  })

  if (!doc) {
    throw new EmployeeDocumentError('Employee document not found', 404)
  }

  if (doc.userId !== actor.id && !canManageAll(actor)) {
    throw new EmployeeDocumentError('Not authorized to access this document', 403)
  }

  const filename =
    doc.fileName ||
    (doc.filePath ? path.basename(doc.filePath) : `${doc.type || 'document'}-${doc.id}.bin`)
  const mimeType = doc.mimeType || 'application/octet-stream'

  if (doc.fileData && doc.fileData.length > 0) {
    return {
      buffer: Buffer.from(doc.fileData),
      filename,
      mimeType,
    }
  }

  if (doc.filePath && doc.filePath.startsWith('/uploads/')) {
    const baseRoot = process.env.VERCEL ? '/tmp' : process.cwd()
    const resolved = path.resolve(baseRoot, doc.filePath.replace(/^\/+/, ''))
    if (fs.existsSync(resolved)) {
      return {
        buffer: fs.readFileSync(resolved),
        filename,
        mimeType,
      }
    }
  }

  throw new EmployeeDocumentError('Document file content not found', 404)
}

export async function deleteEmployeeDocument(id: number, actor: EmployeeDocActor) {
  const existing = await prisma.employeeDocument.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      type: true,
      name: true,
      filePath: true,
      verificationStatus: true,
    },
  })

  if (!existing) {
    throw new EmployeeDocumentError('Employee document not found', 404)
  }

  const canDeleteAll =
    canManageAll(actor) || actor.permissions.includes('employee_documents.delete')
  const isOwnerPendingOrRejected =
    existing.userId === actor.id && existing.verificationStatus !== 'VERIFIED'

  if (!canDeleteAll && !isOwnerPendingOrRejected) {
    throw new EmployeeDocumentError(
      existing.userId === actor.id
        ? 'Verified documents cannot be deleted by employee. Contact HR/Admin.'
        : 'Not authorized to delete this document',
      403,
    )
  }

  await prisma.employeeDocument.delete({ where: { id } })
  removeLocalFileIfExists(existing.filePath)

  await logAudit({
    actorId: actor.id,
    action: 'DELETE',
    entityType: 'EMPLOYEE_DOCUMENT',
    entityId: id,
    before: {
      userId: existing.userId,
      type: existing.type,
      name: existing.name,
    },
  })

  return { id, deleted: true }
}
