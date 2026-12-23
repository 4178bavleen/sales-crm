import { z } from 'zod'

export const createProductServiceSchema = z.object({
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(5000).nullable().optional(),
  hsnCode: z.string().trim().max(50).nullable().optional(),
  unitPrice: z.coerce.number().min(0).max(999999999999.99).nullable().optional(),
  currency: z
    .string()
    .trim()
    .min(3)
    .max(10)
    .transform((v) => v.toUpperCase())
    .optional()
    .default('INR'),
  type: z.enum(['PRODUCT', 'SERVICE']).default('PRODUCT'),
  isActive: z.boolean().optional().default(true),
})

export const updateProductServiceSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  hsnCode: z.string().trim().max(50).nullable().optional(),
  unitPrice: z.coerce.number().min(0).max(999999999999.99).nullable().optional(),
  currency: z
    .string()
    .trim()
    .min(3)
    .max(10)
    .transform((v) => v.toUpperCase())
    .optional(),
  type: z.enum(['PRODUCT', 'SERVICE']).optional(),
  isActive: z.boolean().optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: 'Provide at least one field to update' },
)

export const listProductServicesSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(100).optional(),
  isActive: z.enum(['true', 'false']).optional(),
  type: z.enum(['PRODUCT', 'SERVICE']).optional(),
})

export const productServiceIdSchema = z.coerce.number().int().positive()

export type CreateProductServiceInput =
  z.infer<typeof createProductServiceSchema>

export type UpdateProductServiceInput =
  z.infer<typeof updateProductServiceSchema>

export type ListProductServicesInput =
  z.infer<typeof listProductServicesSchema>
