import fs from 'node:fs'
import path from 'node:path'
import { prisma } from '../../config/database.js'
import { logAudit } from '../audit/audit.service.js'
import { saveUserAvatar } from '../users/user-detail.service.js'
import { CalendarServiceError } from './calendar.service.js'
import type { Prisma } from '../../generated/prisma/client.js'
import type {
  CreateWishTemplateInput,
  ListWishTemplatesInput,
  PhotoShape,
  UpdateWishTemplateInput,
} from './wish-template.validation.js'

const ALLOWED_TEMPLATE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp'])
const ALLOWED_TEMPLATE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
])

const templateSelect = {
  id: true,
  name: true,
  type: true,
  milestoneYear: true,
  imagePath: true,
  imageMimeType: true,
  photoX: true,
  photoY: true,
  photoSize: true,
  photoShape: true,
  photoBorderColor: true,
  photoBorderWidth: true,
  nameX: true,
  nameY: true,
  nameColor: true,
  nameFontSize: true,
  messageX: true,
  messageY: true,
  messageColor: true,
  messageFontSize: true,
  defaultMessage: true,
  isDefault: true,
  isActive: true,
  createdById: true,
  updatedById: true,
  createdAt: true,
  updatedAt: true,
  createdBy: {
    select: { id: true, name: true, email: true },
  },
} satisfies Prisma.CelebrationTemplateSelect

function serializeWishTemplate(record: any) {
  return {
    id: record.id,
    name: record.name,
    type: record.type as 'BIRTHDAY' | 'WORK_ANNIVERSARY',
    milestoneYear: record.milestoneYear ?? null,
    imagePath: record.imagePath,
    imageMimeType: record.imageMimeType ?? null,
    photoX: Number(record.photoX),
    photoY: Number(record.photoY),
    photoSize: Number(record.photoSize),
    photoShape: (record.photoShape || 'CIRCLE') as PhotoShape,
    photoBorderColor: record.photoBorderColor || '#ffffff',
    photoBorderWidth: Number(record.photoBorderWidth ?? 6),
    nameX: Number(record.nameX),
    nameY: Number(record.nameY),
    nameColor: record.nameColor || '#0f172a',
    nameFontSize: Number(record.nameFontSize),
    messageX: Number(record.messageX),
    messageY: Number(record.messageY),
    messageColor: record.messageColor || '#475569',
    messageFontSize: Number(record.messageFontSize),
    defaultMessage: record.defaultMessage ?? null,
    isDefault: Boolean(record.isDefault),
    isActive: Boolean(record.isActive),
    createdById: record.createdById ?? null,
    createdBy: record.createdBy ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  }
}

function validateTemplateImageFile(file: Express.Multer.File) {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new CalendarServiceError('Template image file is required', 400)
  }
  const ext = path.extname(file.originalname || '').toLowerCase()
  const mime = (file.mimetype || '').toLowerCase()

  if (!ALLOWED_TEMPLATE_EXTENSIONS.has(ext) && !ALLOWED_TEMPLATE_MIME_TYPES.has(mime)) {
    throw new CalendarServiceError('Only PNG, JPG, and WEBP image templates are allowed.', 400)
  }
  if (ext && !ALLOWED_TEMPLATE_EXTENSIONS.has(ext)) {
    throw new CalendarServiceError('Only PNG, JPG, and WEBP image templates are allowed.', 400)
  }
  if (mime && !ALLOWED_TEMPLATE_MIME_TYPES.has(mime)) {
    throw new CalendarServiceError('Only PNG, JPG, and WEBP image templates are allowed.', 400)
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

function writeTemplateImageToDisk(file: Express.Multer.File, ext: string): string {
  const baseRoot = process.env.VERCEL ? '/tmp' : process.cwd()
  const baseDir = path.join(baseRoot, 'uploads', 'celebration-templates')
  fs.mkdirSync(baseDir, { recursive: true })
  const fileName = `tpl-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`
  fs.writeFileSync(path.join(baseDir, fileName), file.buffer)
  return `/uploads/celebration-templates/${fileName}`
}

function removeTemplateImageIfLocal(imagePath?: string | null) {
  if (!imagePath || !imagePath.startsWith('/uploads/celebration-templates/')) return
  const baseRoot = process.env.VERCEL ? '/tmp' : process.cwd()
  const fullPath = path.join(baseRoot, imagePath.replace(/^\//, ''))
  try {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath)
    }
  } catch {
    // Ignore local cleanup failure
  }
}

export async function listWishTemplates(filters: ListWishTemplatesInput) {
  const where: Prisma.CelebrationTemplateWhereInput = {}
  if (filters.type && filters.type !== 'ALL') {
    where.type = filters.type
  }
  if (filters.activeOnly) {
    where.isActive = true
  }

  const rows = await prisma.celebrationTemplate.findMany({
    where,
    orderBy: [
      { type: 'asc' },
      { isDefault: 'desc' },
      { milestoneYear: 'asc' },
      { updatedAt: 'desc' },
    ],
    select: templateSelect,
  })

  return { templates: rows.map(serializeWishTemplate) }
}

export async function listWishTemplateEmployees() {
  const currentYear = new Date().getUTCFullYear()
  const users = await prisma.user.findMany({
    where: {
      isActive: true,
      deletedAt: null,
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
          avatarPath: true,
          dateOfBirth: true,
          designationTitle: true,
          designation: { select: { name: true } },
          department: { select: { name: true } },
        },
      },
    },
  })

  const employees = users.map((u) => {
    const joiningDateStr = u.joiningDate ? u.joiningDate.toISOString().slice(0, 10) : null
    const dobStr = u.employeeProfile?.dateOfBirth
      ? u.employeeProfile.dateOfBirth.toISOString().slice(0, 10)
      : null
    const yearsCompleted = u.joiningDate
      ? Math.max(1, currentYear - u.joiningDate.getUTCFullYear())
      : null

    return {
      id: u.id,
      name: u.name,
      email: u.email,
      avatarPath: u.employeeProfile?.avatarPath ?? null,
      designation:
        u.employeeProfile?.designationTitle ||
        u.employeeProfile?.designation?.name ||
        null,
      department: u.employeeProfile?.department?.name ?? null,
      roleName: u.role?.name ?? null,
      dateOfBirth: dobStr,
      joiningDate: joiningDateStr,
      yearsCompleted,
    }
  })

  return { employees }
}

export async function createWishTemplate(
  input: CreateWishTemplateInput,
  file: Express.Multer.File | undefined,
  actorId: number,
) {
  if (!file) {
    throw new CalendarServiceError('Please upload a template background image (PNG, JPG, or WEBP).', 400)
  }
  const { ext, mimeType } = validateTemplateImageFile(file)
  const imagePath = writeTemplateImageToDisk(file, ext)
  const milestoneYear = input.type === 'BIRTHDAY' ? null : (input.milestoneYear ?? null)

  const created = await prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.celebrationTemplate.updateMany({
        where: {
          type: input.type,
          milestoneYear,
          isDefault: true,
        },
        data: { isDefault: false },
      })
    }

    return tx.celebrationTemplate.create({
      data: {
        name: input.name.trim(),
        type: input.type,
        milestoneYear,
        imagePath,
        imageData: Uint8Array.from(file.buffer),
        imageMimeType: mimeType,
        photoX: input.photoX,
        photoY: input.photoY,
        photoSize: input.photoSize,
        photoShape: input.photoShape,
        photoBorderColor: input.photoBorderColor,
        photoBorderWidth: input.photoBorderWidth,
        nameX: input.nameX,
        nameY: input.nameY,
        nameColor: input.nameColor,
        nameFontSize: input.nameFontSize,
        messageX: input.messageX,
        messageY: input.messageY,
        messageColor: input.messageColor,
        messageFontSize: input.messageFontSize,
        defaultMessage: input.defaultMessage ?? null,
        isDefault: input.isDefault,
        isActive: input.isActive,
        createdById: actorId,
        updatedById: actorId,
      },
      select: templateSelect,
    })
  })

  await logAudit({
    actorId,
    action: 'CREATE',
    entityType: 'CELEBRATION_TEMPLATE',
    entityId: created.id,
    after: {
      name: created.name,
      type: created.type,
      milestoneYear: created.milestoneYear,
      isDefault: created.isDefault,
    },
  })

  return serializeWishTemplate(created)
}

export async function updateWishTemplate(
  id: number,
  input: UpdateWishTemplateInput,
  file: Express.Multer.File | undefined,
  actorId: number,
) {
  const existing = await prisma.celebrationTemplate.findUnique({
    where: { id },
    select: templateSelect,
  })
  if (!existing) {
    throw new CalendarServiceError('Wish template not found', 404)
  }

  let nextImagePath = existing.imagePath
  let nextImageData: Uint8Array<ArrayBuffer> | undefined
  let nextImageMimeType: string | undefined

  if (file) {
    const { ext, mimeType } = validateTemplateImageFile(file)
    nextImagePath = writeTemplateImageToDisk(file, ext)
    nextImageData = Uint8Array.from(file.buffer)
    nextImageMimeType = mimeType
  }

  const nextType = input.type ?? existing.type
  const nextMilestone =
    nextType === 'BIRTHDAY'
      ? null
      : input.milestoneYear !== undefined
        ? input.milestoneYear
        : existing.milestoneYear

  const updated = await prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.celebrationTemplate.updateMany({
        where: {
          id: { not: id },
          type: nextType,
          milestoneYear: nextMilestone,
          isDefault: true,
        },
        data: { isDefault: false },
      })
    }

    return tx.celebrationTemplate.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        milestoneYear: nextMilestone,
        ...(file
          ? {
              imagePath: nextImagePath,
              imageData: nextImageData,
              imageMimeType: nextImageMimeType,
            }
          : {}),
        ...(input.photoX !== undefined ? { photoX: input.photoX } : {}),
        ...(input.photoY !== undefined ? { photoY: input.photoY } : {}),
        ...(input.photoSize !== undefined ? { photoSize: input.photoSize } : {}),
        ...(input.photoShape !== undefined ? { photoShape: input.photoShape } : {}),
        ...(input.photoBorderColor !== undefined ? { photoBorderColor: input.photoBorderColor } : {}),
        ...(input.photoBorderWidth !== undefined ? { photoBorderWidth: input.photoBorderWidth } : {}),
        ...(input.nameX !== undefined ? { nameX: input.nameX } : {}),
        ...(input.nameY !== undefined ? { nameY: input.nameY } : {}),
        ...(input.nameColor !== undefined ? { nameColor: input.nameColor } : {}),
        ...(input.nameFontSize !== undefined ? { nameFontSize: input.nameFontSize } : {}),
        ...(input.messageX !== undefined ? { messageX: input.messageX } : {}),
        ...(input.messageY !== undefined ? { messageY: input.messageY } : {}),
        ...(input.messageColor !== undefined ? { messageColor: input.messageColor } : {}),
        ...(input.messageFontSize !== undefined ? { messageFontSize: input.messageFontSize } : {}),
        ...(input.defaultMessage !== undefined ? { defaultMessage: input.defaultMessage } : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedById: actorId,
      },
      select: templateSelect,
    })
  })

  if (file && existing.imagePath && existing.imagePath !== nextImagePath) {
    removeTemplateImageIfLocal(existing.imagePath)
  }

  await logAudit({
    actorId,
    action: 'UPDATE',
    entityType: 'CELEBRATION_TEMPLATE',
    entityId: id,
    before: { name: existing.name, type: existing.type, milestoneYear: existing.milestoneYear },
    after: { name: updated.name, type: updated.type, milestoneYear: updated.milestoneYear },
  })

  return serializeWishTemplate(updated)
}

export async function deleteWishTemplate(id: number, actorId: number) {
  const existing = await prisma.celebrationTemplate.findUnique({
    where: { id },
    select: { id: true, name: true, type: true, imagePath: true },
  })
  if (!existing) {
    throw new CalendarServiceError('Wish template not found', 404)
  }

  await prisma.celebrationTemplate.delete({ where: { id } })
  removeTemplateImageIfLocal(existing.imagePath)

  await logAudit({
    actorId,
    action: 'DELETE',
    entityType: 'CELEBRATION_TEMPLATE',
    entityId: id,
    before: { name: existing.name, type: existing.type },
  })

  return { id, deleted: true }
}

export async function uploadWishEmployeePhoto(
  userId: number,
  file: Express.Multer.File | undefined,
  actorId: number,
) {
  if (!file) {
    throw new CalendarServiceError('Employee photo file is required', 400)
  }
  const avatarPath = await saveUserAvatar(userId, file)

  await logAudit({
    actorId,
    action: 'UPDATE',
    entityType: 'USER',
    entityId: userId,
    after: { avatarPath, source: 'WISH_STUDIO' },
  })

  return { userId, avatarPath }
}
