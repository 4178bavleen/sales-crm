
import fs from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { prisma } from '../../config/database.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { logAudit } from '../audit/audit.service.js'
import type {
  CreateUserInput,
  ListUsersInput,
  UpdateUserInput,
} from './user.validation.js'

export class UserServiceError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message)
    this.name = 'UserServiceError'
  }
}

const employeePhoneSelect = {
  orderBy: [{ isPrimary: 'desc' }, { id: 'asc' }],
  select: {
    id: true,
    countryCode: true,
    dialCode: true,
    number: true,
    label: true,
    isPrimary: true,
  },
} satisfies Prisma.EmployeePhoneFindManyArgs

type EmployeePhoneInput = NonNullable<CreateUserInput['phones']>[number]

function formatEmployeePhone(phone: EmployeePhoneInput): string {
  return `${phone.dialCode}${phone.number.replace(/\s+/g, '')}`
}

function parseJoiningDate(value?: string | null): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null
}

async function syncEmployeePhones(
  userId: number,
  phones?: EmployeePhoneInput[],
): Promise<void> {
  if (!phones) return

  const entries = phones
    .map((phone, index) => ({
      countryCode: phone.countryCode.toUpperCase(),
      dialCode: phone.dialCode,
      number: phone.number.trim(),
      label: phone.label?.trim() || null,
      isPrimary: phones.some((item) => item.isPrimary)
        ? Boolean(phone.isPrimary)
        : index === 0,
    }))
    .filter((phone) => phone.number.length > 0)

  const primary = entries.find((phone) => phone.isPrimary) ?? entries[0]
  if (primary) primary.isPrimary = true

  await prisma.$transaction([
    prisma.employeePhone.deleteMany({ where: { userId } }),
    ...(entries.length > 0
      ? [
          prisma.employeePhone.createMany({
            data: entries.map((phone) => ({ ...phone, userId })),
          }),
        ]
      : []),
    prisma.user.update({
      where: { id: userId },
      data: { phone: primary ? formatEmployeePhone(primary) : null },
    }),
  ])
}

export async function createUser(input: CreateUserInput) {
  const existingUser = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  })

  if (existingUser) {
    throw new UserServiceError('A user with this email already exists', 409)
  }

  const role = await prisma.role.findUnique({
    where: { name: input.roleName },
  })

  if (!role) {
    throw new UserServiceError(
      `Role ${input.roleName} does not exist. Run the role seeder first.`,
      400,
    )
  }


  const passwordHash = await bcrypt.hash(input.password, 12)
  const primaryPhone = input.phones?.find((phone) => phone.isPrimary) ?? input.phones?.[0]

  let createdUserId: number
  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        phone: primaryPhone ? formatEmployeePhone(primaryPhone) : input.phone,
        joiningDate: parseJoiningDate(input.joiningDate),
        roleId: role.id,
        isActive: true,
      },
      select: { id: true },
    })
    createdUserId = user.id
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new UserServiceError(
        'A user with this email already exists',
        409,
      )
    }

    throw error
  }

  await syncEmployeePhones(createdUserId, input.phones)
  const createdUser = await getUserById(createdUserId)

  void logAudit({
    action: 'CREATE',
    entityType: 'USER',
    entityId: createdUser.id,
    after: {
      id: createdUser.id,
      name: createdUser.name,
      email: createdUser.email,
      phone: createdUser.phone,
      role: createdUser.role?.name,
    },
  })

  return createdUser
}

export async function getUsers(input: ListUsersInput) {
  const { page, limit } = input
  const search = input.search?.trim()

  const where = {
    deletedAt: null,
    ...(input.roleName ? { role: { name: input.roleName } } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' as const } },
            { email: { contains: search, mode: 'insensitive' as const } },
            { phone: { contains: search, mode: 'insensitive' as const } },
            {
              phones: {
                some: { number: { contains: search, mode: 'insensitive' as const } },
              },
            },
          ],
        }
      : {}),
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        joiningDate: true,
        createdAt: true,
        updatedAt: true,
        role: { select: { id: true, name: true } },
        employeeProfile: { select: { avatarPath: true } },
        phones: employeePhoneSelect,
      },
    }),
    prisma.user.count({ where }),
  ])

  return {
    users,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  }
}

export async function getUserById(id: number) {
  const user = await prisma.user.findFirst({
    where: { id, deletedAt: null },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      isActive: true,
      joiningDate: true,
      createdAt: true,
      updatedAt: true,
      role: { select: { id: true, name: true } },
      employeeProfile: { select: { avatarPath: true } },
      phones: employeePhoneSelect,
    },
  })

  if (!user) {
    throw new UserServiceError('User not found', 404)
  }

  return user
}

export async function updateUser(id: number, input: UpdateUserInput) {
  const existingUser = await prisma.user.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, name: true, email: true, phone: true, isActive: true, roleId: true },
  })

  if (!existingUser) {
    throw new UserServiceError('User not found', 404)
  }

  const data: {
    name?: string
    email?: string
    passwordHash?: string
    phone?: string | null
    joiningDate?: Date | null
    roleId?: number

    isActive?: boolean
  } = {}

  if (input.name !== undefined) data.name = input.name
  if (input.email !== undefined) data.email = input.email
  if (input.phone !== undefined) data.phone = input.phone
  if (input.joiningDate !== undefined) {
    data.joiningDate = parseJoiningDate(input.joiningDate)
  }
  if (input.isActive !== undefined) data.isActive = input.isActive
 

  if (input.password !== undefined) {
    data.passwordHash = await bcrypt.hash(input.password, 12)
  }

  if (input.roleName !== undefined) {
    const role = await prisma.role.findUnique({
      where: { name: input.roleName },
      select: { id: true },
    })

    if (!role) {
      throw new UserServiceError('Selected role not found', 400)
    }

    data.roleId = role.id
  }



  try {
    await prisma.user.update({
      where: { id },
      data,
      select: { id: true },
    })
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new UserServiceError('Email is already in use', 409)
    }

    throw error
  }

  if (input.phones !== undefined) {
    await syncEmployeePhones(id, input.phones)
  }
  const updatedUser = await getUserById(id)

  void logAudit({
    action: 'UPDATE',
    entityType: 'USER',
    entityId: updatedUser.id,
    before: {
      name: existingUser.name,
      email: existingUser.email,
      phone: existingUser.phone,
      isActive: existingUser.isActive,
    },
    after: {
      name: updatedUser.name,
      email: updatedUser.email,
      phone: updatedUser.phone,
      isActive: updatedUser.isActive,
      role: updatedUser.role?.name,
    },
  })

  return updatedUser
}

function removeUploadedFileIfLocal(urlPath?: string | null) {
  if (!urlPath || !urlPath.startsWith('/uploads/')) return
  const baseRoot = process.env.VERCEL ? '/tmp' : process.cwd()
  const rel = urlPath.replace(/^\/+/, '')
  const resolved = path.resolve(baseRoot, rel)
  const uploadsDir = path.resolve(baseRoot, 'uploads')
  if (!resolved.startsWith(uploadsDir + path.sep)) return
  try {
    if (fs.existsSync(resolved)) fs.unlinkSync(resolved)
  } catch {
    // ignore file cleanup failures
  }
}

export async function deleteUser(id: number, actorId: number) {
  if (id === actorId) {
    throw new UserServiceError('You cannot delete your own account', 400)
  }

  const actor = await prisma.user.findFirst({
    where: { id: actorId, deletedAt: null },
    select: { id: true },
  })
  if (!actor) {
    throw new UserServiceError('Authenticated administrator account not found', 401)
  }

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      employeeProfile: {
        select: { avatarPath: true, idCardPath: true },
      },
      hrDocuments: {
        select: { filePath: true },
      },
    },
  })

  if (!user) {
    throw new UserServiceError('User not found', 404)
  }

  await prisma.$transaction(async (tx) => {
    // Nullify optional references (and remove meeting participant links)
    await Promise.all([
      tx.team.updateMany({ where: { managerId: id }, data: { managerId: null } }),
      tx.hrDepartment.updateMany({ where: { headUserId: id }, data: { headUserId: null } }),
      tx.employeeProfile.updateMany({ where: { managerId: id }, data: { managerId: null } }),
      tx.leaveRequest.updateMany({ where: { approvedById: id }, data: { approvedById: null } }),
      tx.leaveRequest.updateMany({ where: { handoverEmployeeId: id }, data: { handoverEmployeeId: null } }),
      tx.customer.updateMany({ where: { ownerId: id }, data: { ownerId: null } }),
      tx.lead.updateMany({ where: { ownerId: id }, data: { ownerId: null } }),
      tx.task.updateMany({ where: { completedById: id }, data: { completedById: null } }),
      tx.meetingParticipant.deleteMany({ where: { userId: id } }),
      tx.revenueTarget.updateMany({ where: { userId: id }, data: { userId: null } }),
      tx.auditLog.updateMany({ where: { actorId: id }, data: { actorId: null } }),
      tx.facebookSetting.updateMany({ where: { defaultOwnerId: id }, data: { defaultOwnerId: null } }),
      tx.proposal.updateMany({ where: { approvedById: id }, data: { approvedById: null } }),
    ])

    // Reassign required CRM ownership/creator references to the deleting admin
    await Promise.all([
      tx.lead.updateMany({ where: { createdById: id }, data: { createdById: actorId } }),
      tx.leadAssignment.updateMany({ where: { assignedToId: id }, data: { assignedToId: actorId } }),
      tx.leadAssignment.updateMany({ where: { assignedById: id }, data: { assignedById: actorId } }),
      tx.deal.updateMany({ where: { ownerId: id }, data: { ownerId: actorId } }),
      tx.deal.updateMany({ where: { createdById: id }, data: { createdById: actorId } }),
      tx.dealStageHistory.updateMany({ where: { changedById: id }, data: { changedById: actorId } }),
      tx.task.updateMany({ where: { assignedToId: id }, data: { assignedToId: actorId } }),
      tx.task.updateMany({ where: { createdById: id }, data: { createdById: actorId } }),
      tx.activity.updateMany({ where: { performedById: id }, data: { performedById: actorId } }),
      tx.meeting.updateMany({ where: { organizerId: id }, data: { organizerId: actorId } }),
      tx.document.updateMany({ where: { uploadedById: id }, data: { uploadedById: actorId } }),
      tx.documentVersion.updateMany({ where: { uploadedById: id }, data: { uploadedById: actorId } }),
      tx.revenueTarget.updateMany({ where: { createdById: id }, data: { createdById: actorId } }),
      tx.targetChange.updateMany({ where: { changedById: id }, data: { changedById: actorId } }),
      tx.importBatch.updateMany({ where: { uploadedById: id }, data: { uploadedById: actorId } }),
      tx.proposal.updateMany({ where: { ownerId: id }, data: { ownerId: actorId } }),
      tx.proposal.updateMany({ where: { createdById: id }, data: { createdById: actorId } }),
    ])

    // Permanently delete User (cascades EmployeePhone, EmployeeProfile, Attendance, LeaveRequest, PayrollRecord, EmployeeDocument, Notification; sets null on OfferLetter, SalarySlip, FinancialTransaction, Invoice)
    await tx.user.delete({ where: { id } })
  })

  removeUploadedFileIfLocal(user.employeeProfile?.avatarPath)
  removeUploadedFileIfLocal(user.employeeProfile?.idCardPath)
  for (const doc of user.hrDocuments) {
    removeUploadedFileIfLocal(doc.filePath)
  }

  void logAudit({
    actorId,
    action: 'DELETE',
    entityType: 'USER',
    entityId: id,
    before: { id: user.id, name: user.name, email: user.email },
  })

  return { id, deleted: true }
}
