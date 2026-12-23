import fs from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { Prisma } from '../../generated/prisma/client.js'
import { prisma } from '../../config/database.js'
import { logAudit } from '../audit/audit.service.js'
import { UserServiceError } from './user.service.js'
import type {
  BankDetailsInput,
  CompanyDetailsInput,
  CreateEmployeeDetailsInput,
  PersonalDetailsInput,
} from './user-detail.validation.js'

const ALLOWED_AVATAR_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp'])
const ALLOWED_AVATAR_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
])

const detailSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  joiningDate: true,
  isActive: true,
  role: { select: { id: true, name: true } },
  employeeProfile: {
    select: {
      id: true,
      userId: true,
      employeeCode: true,
      departmentId: true,
      designationId: true,
      designationTitle: true,
      managerId: true,
      employmentType: true,
      employmentStatus: true,
      workLocation: true,
      shiftStart: true,
      shiftEnd: true,
      dateOfBirth: true,
      gender: true,
      maritalStatus: true,
      nationality: true,
      bloodGroup: true,
      addressLine1: true,
      addressLine2: true,
      city: true,
      state: true,
      postalCode: true,
      countryCode: true,
      permanentAddress: true,
      fatherName: true,
      avatarPath: true,
      aadharNumber: true,
      panNumber: true,
      emergencyContactName: true,
      emergencyContactPhone: true,
      emergencyMobile: true,
      officialMail: true,
      idCardPath: true,
      idCardName: true,
      laptopOrMobile: true,
      assignedClient: true,
      workAssigned: true,
      lastWorkingDate: true,
      handoverName: true,
      handoverDate: true,
      bankName: true,
      bankAccountNumber: true,
      bankIfscCode: true,
      taxId: true,
      salary: true,
      notes: true,
      createdAt: true,
      updatedAt: true,
      department: { select: { id: true, name: true } },
      designation: { select: { id: true, name: true } },
      manager: { select: { id: true, name: true, email: true } },
    },
  },
} satisfies Prisma.UserSelect

function parseDate(value?: string | null) {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  return new Date(`${value}T00:00:00.000Z`)
}

export async function getUserDetail(userId: number) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: detailSelect,
  })
  if (!user) throw new UserServiceError('User not found', 404)
  return {
    ...user,
    employeeProfile: user.employeeProfile
      ? {
          ...user.employeeProfile,
          salary:
            user.employeeProfile.salary !== null && user.employeeProfile.salary !== undefined
              ? Number(user.employeeProfile.salary)
              : null,
        }
      : null,
  }
}

export async function getUserDetailOptions() {
  const [departments, designations, managers, roles] = await Promise.all([
    prisma.hrDepartment.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
    prisma.hrDesignation.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, departmentId: true },
    }),
    prisma.user.findMany({
      where: { deletedAt: null },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        role: { select: { id: true, name: true } },
      },
    }),
    prisma.role.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, description: true },
    }),
  ])

  return {
    departments,
    designations,
    managers,
    roles,
  }
}

async function ensureUser(userId: number) {
  const user = await prisma.user.findFirst({ where: { id: userId, deletedAt: null }, select: { id: true, email: true } })
  if (!user) throw new UserServiceError('User not found', 404)
  return user
}

export async function updatePersonalDetails(userId: number, input: PersonalDetailsInput) {
  await ensureUser(userId)
  const email = input.email.toLowerCase()
  const existing = await prisma.user.findFirst({ where: { email, NOT: { id: userId }, deletedAt: null }, select: { id: true } })
  if (existing) throw new UserServiceError('Email is already in use', 409)

  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { name: input.fullName, email, phone: input.mobileNumber || null },
    }),
    prisma.employeeProfile.upsert({
      where: { userId },
      create: {
        userId,
        fatherName: input.fatherName || null,
        emergencyMobile: input.emergencyMobileNumber || null,
        aadharNumber: input.aadharNumber || null,
        panNumber: input.panNumber || null,
        bloodGroup: input.bloodGroup || null,
        dateOfBirth: parseDate(input.dateOfBirth) as any,
        state: input.state || null,
        city: input.city || null,
        permanentAddress: input.permanentAddress || null,
      },
      update: {
        fatherName: input.fatherName || null,
        emergencyMobile: input.emergencyMobileNumber || null,
        aadharNumber: input.aadharNumber || null,
        panNumber: input.panNumber || null,
        bloodGroup: input.bloodGroup || null,
        dateOfBirth: parseDate(input.dateOfBirth) as any,
        state: input.state || null,
        city: input.city || null,
        permanentAddress: input.permanentAddress || null,
      },
    }),
  ])
  return getUserDetail(userId)
}

export async function updateBankDetails(userId: number, input: BankDetailsInput) {
  await ensureUser(userId)
  await prisma.employeeProfile.upsert({
    where: { userId },
    create: {
      userId,
      bankName: input.bankName || null,
      bankAccountNumber: input.accountNumber || null,
      bankIfscCode: input.ifscCode || null,
    },
    update: {
      bankName: input.bankName || null,
      bankAccountNumber: input.accountNumber || null,
      bankIfscCode: input.ifscCode || null,
    },
  })
  return getUserDetail(userId)
}

async function resolveCompanyProfileLinks(
  input: Pick<CompanyDetailsInput, 'departmentId' | 'departmentName' | 'designation' | 'managerId'>,
  selfUserId?: number,
) {
  if (input.managerId !== undefined && input.managerId !== null) {
    if (selfUserId && input.managerId === selfUserId) {
      throw new UserServiceError('Employee cannot be their own reporting manager', 400)
    }
    const manager = await prisma.user.findFirst({
      where: { id: input.managerId, deletedAt: null },
      select: { id: true },
    })
    if (!manager) {
      throw new UserServiceError('Selected reporting manager not found', 404)
    }
  }

  let resolvedDepartmentId: number | null | undefined = input.departmentId
  const customDeptName = input.departmentName?.trim()
  if (customDeptName) {
    const existingDept = await prisma.hrDepartment.findFirst({
      where: { name: { equals: customDeptName, mode: 'insensitive' } },
      select: { id: true },
    })
    if (existingDept) {
      resolvedDepartmentId = existingDept.id
    } else {
      const createdDept = await prisma.hrDepartment.create({
        data: { name: customDeptName },
        select: { id: true },
      })
      resolvedDepartmentId = createdDept.id
    }
  } else if (input.departmentId !== undefined && input.departmentId !== null) {
    const dept = await prisma.hrDepartment.findUnique({
      where: { id: input.departmentId },
      select: { id: true },
    })
    if (!dept) {
      throw new UserServiceError('Selected department not found', 404)
    }
  }

  let resolvedDesignationId: number | null | undefined = undefined
  if (input.designation !== undefined) {
    const trimmedDesignation = input.designation?.trim()
    if (trimmedDesignation) {
      const existingDesig = await prisma.hrDesignation.findFirst({
        where: { name: { equals: trimmedDesignation, mode: 'insensitive' } },
        select: { id: true },
      })
      resolvedDesignationId = existingDesig?.id ?? null
    } else {
      resolvedDesignationId = null
    }
  }

  return { resolvedDepartmentId, resolvedDesignationId }
}

export async function createEmployeeWithDetails(input: CreateEmployeeDetailsInput) {
  const email = input.email.toLowerCase()
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  })
  if (existingUser) {
    throw new UserServiceError('A user with this email already exists', 409)
  }

  if (input.employeeCode) {
    const existingCode = await prisma.employeeProfile.findUnique({
      where: { employeeCode: input.employeeCode },
      select: { id: true },
    })
    if (existingCode) {
      throw new UserServiceError('Employee code is already in use', 409)
    }
  }

  const role = await prisma.role.findUnique({
    where: { name: input.roleName },
    select: { id: true, name: true },
  })
  if (!role) {
    throw new UserServiceError(`Role ${input.roleName} does not exist`, 400)
  }

  const { resolvedDepartmentId, resolvedDesignationId } = await resolveCompanyProfileLinks(input)
  const passwordHash = await bcrypt.hash(input.password, 12)

  let createdUserId: number
  try {
    createdUserId = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: input.fullName,
          email,
          passwordHash,
          phone: input.mobileNumber || null,
          joiningDate: parseDate(input.joiningDate) as any,
          roleId: role.id,
          isActive: true,
        },
        select: { id: true },
      })

      await tx.employeeProfile.create({
        data: {
          userId: user.id,
          fatherName: input.fatherName || null,
          emergencyMobile: input.emergencyMobileNumber || null,
          aadharNumber: input.aadharNumber || null,
          panNumber: input.panNumber || null,
          bloodGroup: input.bloodGroup || null,
          dateOfBirth: parseDate(input.dateOfBirth) as any,
          state: input.state || null,
          city: input.city || null,
          permanentAddress: input.permanentAddress || null,
          bankName: input.bankName || null,
          bankAccountNumber: input.accountNumber || null,
          bankIfscCode: input.ifscCode || null,
          employeeCode: input.employeeCode || null,
          departmentId: resolvedDepartmentId ?? null,
          designationId: resolvedDesignationId ?? null,
          designationTitle: input.designation || null,
          managerId: input.managerId ?? null,
          salary: input.salary ?? null,
          shiftStart: input.shiftStart || null,
          shiftEnd: input.shiftEnd || null,
          workLocation: input.workLocation || null,
          officialMail: input.officialMail || null,
          laptopOrMobile: input.laptopOrMobile || null,
          employmentType: (input.employmentType as any) ?? undefined,
          employmentStatus: (input.employmentStatus as any) ?? undefined,
          assignedClient: input.assignedClient || null,
          workAssigned: input.workAssigned || null,
          lastWorkingDate: parseDate(input.lastWorkingDate) as any,
          handoverName: input.handoverName || null,
          handoverDate: parseDate(input.handoverDate) as any,
        },
      })

      return user.id
    })
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      throw new UserServiceError('Email or employee code is already in use', 409)
    }
    throw error
  }

  const created = await getUserDetail(createdUserId)

  void logAudit({
    action: 'CREATE',
    entityType: 'USER',
    entityId: created.id,
    after: {
      id: created.id,
      name: created.name,
      email: created.email,
      phone: created.phone,
      role: created.role?.name,
    },
  })

  return created
}

export async function updateCompanyDetails(userId: number, input: CompanyDetailsInput) {
  await ensureUser(userId)

  const { resolvedDepartmentId, resolvedDesignationId } = await resolveCompanyProfileLinks(
    input,
    userId,
  )

  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { joiningDate: parseDate(input.joiningDate) as any },
      }),
      prisma.employeeProfile.upsert({
        where: { userId },
        create: {
          userId,
          employeeCode: input.employeeCode || null,
          departmentId: resolvedDepartmentId ?? null,
          designationId: resolvedDesignationId ?? null,
          designationTitle: input.designation || null,
          managerId: input.managerId ?? null,
          salary: input.salary ?? null,
          shiftStart: input.shiftStart || null,
          shiftEnd: input.shiftEnd || null,
          workLocation: input.workLocation || null,
          officialMail: input.officialMail || null,
          laptopOrMobile: input.laptopOrMobile || null,
          employmentType: (input.employmentType as any) ?? undefined,
          employmentStatus: (input.employmentStatus as any) ?? undefined,
          assignedClient: input.assignedClient || null,
          workAssigned: input.workAssigned || null,
          lastWorkingDate: parseDate(input.lastWorkingDate) as any,
          handoverName: input.handoverName || null,
          handoverDate: parseDate(input.handoverDate) as any,
        },
        update: {
          employeeCode: input.employeeCode || null,
          ...(resolvedDepartmentId !== undefined ? { departmentId: resolvedDepartmentId } : {}),
          ...(resolvedDesignationId !== undefined ? { designationId: resolvedDesignationId } : {}),
          designationTitle: input.designation || null,
          ...(input.managerId !== undefined ? { managerId: input.managerId } : {}),
          ...(input.salary !== undefined ? { salary: input.salary } : {}),
          ...(input.shiftStart !== undefined ? { shiftStart: input.shiftStart || null } : {}),
          ...(input.shiftEnd !== undefined ? { shiftEnd: input.shiftEnd || null } : {}),
          ...(input.workLocation !== undefined ? { workLocation: input.workLocation || null } : {}),
          officialMail: input.officialMail || null,
          laptopOrMobile: input.laptopOrMobile || null,
          ...(input.employmentType ? { employmentType: input.employmentType as any } : {}),
          ...(input.employmentStatus ? { employmentStatus: input.employmentStatus as any } : {}),
          assignedClient: input.assignedClient || null,
          workAssigned: input.workAssigned || null,
          lastWorkingDate: parseDate(input.lastWorkingDate) as any,
          handoverName: input.handoverName || null,
          handoverDate: parseDate(input.handoverDate) as any,
        },
      }),
    ])
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      throw new UserServiceError('Employee code is already in use', 409)
    }
    throw error
  }
  return getUserDetail(userId)
}

function removeAvatarFileIfLocal(urlPath?: string | null) {
  if (!urlPath || !urlPath.startsWith('/uploads/')) return
  const baseRoot = process.env.VERCEL ? '/tmp' : process.cwd()
  const rel = urlPath.replace(/^\/+/, '')
  const resolved = path.resolve(baseRoot, rel)
  const uploadsDir = path.resolve(baseRoot, 'uploads')
  if (!resolved.startsWith(uploadsDir + path.sep)) return
  try {
    if (fs.existsSync(resolved)) fs.unlinkSync(resolved)
  } catch {
    // ignore cleanup failures
  }
}

function validateAvatarFile(file?: Express.Multer.File): { ext: string; mimeType: string } {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new UserServiceError('Profile photo file is required', 400)
  }
  const ext = path.extname(file.originalname || '').toLowerCase()
  const mime = (file.mimetype || '').toLowerCase()
  if (!ALLOWED_AVATAR_EXTENSIONS.has(ext) && !ALLOWED_AVATAR_MIME_TYPES.has(mime)) {
    throw new UserServiceError('Only JPG, PNG, and WEBP image files are allowed for profile photos.', 400)
  }
  if (ext && !ALLOWED_AVATAR_EXTENSIONS.has(ext)) {
    throw new UserServiceError('Only JPG, PNG, and WEBP image files are allowed for profile photos.', 400)
  }
  if (mime && !ALLOWED_AVATAR_MIME_TYPES.has(mime)) {
    throw new UserServiceError('Only JPG, PNG, and WEBP image files are allowed for profile photos.', 400)
  }

  const resolvedExt = ext || (mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg')
  const resolvedMime =
    mime && mime !== 'image/jpg'
      ? mime
      : resolvedExt === '.png'
        ? 'image/png'
        : resolvedExt === '.webp'
          ? 'image/webp'
          : 'image/jpeg'

  return { ext: resolvedExt, mimeType: resolvedMime }
}

export async function saveUserAvatar(userId: number, file: Express.Multer.File) {
  await ensureUser(userId)
  const { ext, mimeType } = validateAvatarFile(file)

  const existingProfile = await prisma.employeeProfile.findUnique({
    where: { userId },
    select: { avatarPath: true },
  })

  const baseRoot = process.env.VERCEL ? '/tmp' : process.cwd()
  const baseDir = path.join(baseRoot, 'uploads', 'employee-avatars')
  fs.mkdirSync(baseDir, { recursive: true })
  const fileName = `employee-avatars-${userId}-${Date.now()}${ext}`
  fs.writeFileSync(path.join(baseDir, fileName), file.buffer)
  const avatarPath = `/uploads/employee-avatars/${fileName}`

  await prisma.employeeProfile.upsert({
    where: { userId },
    create: {
      userId,
      avatarPath,
      avatarData: new Uint8Array(file.buffer),
      avatarMimeType: mimeType,
    },
    update: {
      avatarPath,
      avatarData: new Uint8Array(file.buffer),
      avatarMimeType: mimeType,
    },
  })

  if (existingProfile?.avatarPath && existingProfile.avatarPath !== avatarPath) {
    removeAvatarFileIfLocal(existingProfile.avatarPath)
  }

  void logAudit({
    action: 'UPDATE',
    entityType: 'USER',
    entityId: userId,
    before: { avatarPath: existingProfile?.avatarPath ?? null },
    after: { avatarPath },
  })

  return avatarPath
}

export async function clearUserAvatar(userId: number) {
  await ensureUser(userId)
  const existingProfile = await prisma.employeeProfile.findUnique({
    where: { userId },
    select: { avatarPath: true },
  })

  if (existingProfile) {
    await prisma.employeeProfile.update({
      where: { userId },
      data: {
        avatarPath: null,
        avatarData: null,
        avatarMimeType: null,
      },
    })
  }

  if (existingProfile?.avatarPath) {
    removeAvatarFileIfLocal(existingProfile.avatarPath)
  }

  void logAudit({
    action: 'UPDATE',
    entityType: 'USER',
    entityId: userId,
    before: { avatarPath: existingProfile?.avatarPath ?? null },
    after: { avatarPath: null },
  })

  return null
}

export async function updateEmployeeAvatar(userId: number, file: Express.Multer.File) {
  await saveUserAvatar(userId, file)
  return getUserDetail(userId)
}

export async function removeEmployeeAvatar(userId: number) {
  await clearUserAvatar(userId)
  return getUserDetail(userId)
}

export async function updateEmployeeIdCard(userId: number, filePath: string | null, fileName: string | null) {
  await ensureUser(userId)
  await prisma.employeeProfile.upsert({
    where: { userId },
    create: { userId, idCardPath: filePath, idCardName: fileName },
    update: { idCardPath: filePath, idCardName: fileName },
  })
  return getUserDetail(userId)
}
