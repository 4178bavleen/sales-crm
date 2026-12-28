import { z } from 'zod'

export const CELEBRATION_TEMPLATE_TYPES = ['BIRTHDAY', 'WORK_ANNIVERSARY'] as const
export type CelebrationTemplateType = (typeof CELEBRATION_TEMPLATE_TYPES)[number]

export const PHOTO_SHAPES = ['CIRCLE', 'ROUNDED', 'SQUARE'] as const
export type PhotoShape = (typeof PHOTO_SHAPES)[number]

const booleanField = z.preprocess((val) => {
  if (typeof val === 'boolean') return val
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase()
    if (lower === 'true' || lower === '1') return true
    if (lower === 'false' || lower === '0' || lower === '') return false
  }
  return val
}, z.boolean())

const nullableMilestoneYear = z.preprocess((val) => {
  if (val === undefined) return undefined
  if (val === null || val === '' || val === 'null' || val === 'ALL') return null
  return Number(val)
}, z.number().int().min(1).max(60).nullable())

const hexOrColorString = z
  .string()
  .trim()
  .min(1)
  .max(30)

export const wishTemplateIdSchema = z.coerce
  .number()
  .int()
  .positive('Invalid template ID')

export const wishEmployeeUserIdSchema = z.coerce
  .number()
  .int()
  .positive('Invalid employee ID')

export const listWishTemplatesSchema = z.object({
  type: z.enum(['ALL', ...CELEBRATION_TEMPLATE_TYPES]).optional(),
  activeOnly: booleanField.optional(),
})

export const createWishTemplateSchema = z.object({
  name: z.string().trim().min(2, 'Template name is required').max(160),
  type: z.enum(CELEBRATION_TEMPLATE_TYPES),
  milestoneYear: nullableMilestoneYear.optional(),
  photoX: z.coerce.number().min(0).max(100).default(50),
  photoY: z.coerce.number().min(0).max(100).default(40),
  photoSize: z.coerce.number().min(10).max(80).default(30),
  photoShape: z.enum(PHOTO_SHAPES).default('CIRCLE'),
  photoBorderColor: hexOrColorString.default('#ffffff'),
  photoBorderWidth: z.coerce.number().int().min(0).max(30).default(6),
  nameX: z.coerce.number().min(0).max(100).default(50),
  nameY: z.coerce.number().min(0).max(100).default(66),
  nameColor: hexOrColorString.default('#0f172a'),
  nameFontSize: z.coerce.number().min(1.5).max(14).default(5),
  messageX: z.coerce.number().min(0).max(100).default(50),
  messageY: z.coerce.number().min(0).max(100).default(75),
  messageColor: hexOrColorString.default('#475569'),
  messageFontSize: z.coerce.number().min(1.2).max(10).default(2.7),
  defaultMessage: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .optional()
    .or(z.literal('').transform(() => null)),
  isDefault: booleanField.default(false),
  isActive: booleanField.default(true),
})

export const updateWishTemplateSchema = z
  .object({
    name: z.string().trim().min(2, 'Template name is required').max(160).optional(),
    type: z.enum(CELEBRATION_TEMPLATE_TYPES).optional(),
    milestoneYear: nullableMilestoneYear.optional(),
    photoX: z.coerce.number().min(0).max(100).optional(),
    photoY: z.coerce.number().min(0).max(100).optional(),
    photoSize: z.coerce.number().min(10).max(80).optional(),
    photoShape: z.enum(PHOTO_SHAPES).optional(),
    photoBorderColor: hexOrColorString.optional(),
    photoBorderWidth: z.coerce.number().int().min(0).max(30).optional(),
    nameX: z.coerce.number().min(0).max(100).optional(),
    nameY: z.coerce.number().min(0).max(100).optional(),
    nameColor: hexOrColorString.optional(),
    nameFontSize: z.coerce.number().min(1.5).max(14).optional(),
    messageX: z.coerce.number().min(0).max(100).optional(),
    messageY: z.coerce.number().min(0).max(100).optional(),
    messageColor: hexOrColorString.optional(),
    messageFontSize: z.coerce.number().min(1.2).max(10).optional(),
    defaultMessage: z
      .string()
      .trim()
      .max(300)
      .nullable()
      .optional()
      .or(z.literal('').transform(() => null)),
    isDefault: booleanField.optional(),
    isActive: booleanField.optional(),
  })

export type ListWishTemplatesInput = z.infer<typeof listWishTemplatesSchema>
export type CreateWishTemplateInput = z.infer<typeof createWishTemplateSchema>
export type UpdateWishTemplateInput = z.infer<typeof updateWishTemplateSchema>
