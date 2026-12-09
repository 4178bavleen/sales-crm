import { z } from 'zod'

export const EMPLOYEE_DOCUMENT_TYPES = [
  'AADHAR',
  'PAN',
  'PASSPORT',
  'RESUME',
  'DEGREE_CERTIFICATE',
  'EXPERIENCE_LETTER',
  'RELIEVING_LETTER',
  'BANK_PROOF',
  'NDA_CONTRACT',
  'ID_CARD',
  'OTHER',
] as const

export const MANDATORY_EMPLOYEE_DOCUMENT_TYPES = [
  'AADHAR',
  'PAN',
  'BANK_PROOF',
  'RESUME',
  'NDA_CONTRACT',
] as const

export const employeeDocumentIdSchema = z.coerce
  .number()
  .int()
  .positive('Invalid employee document ID')

export const employeeDocumentFilterSchema = z.object({
  userId: z.coerce.number().int().positive().optional(),
  type: z.string().trim().max(60).optional(),
  verificationStatus: z.enum(['ALL', 'PENDING', 'VERIFIED', 'REJECTED']).optional(),
  search: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
})

export const createEmployeeDocumentSchema = z.object({
  userId: z.coerce.number().int().positive().optional(),
  type: z.string().trim().min(1, 'Document type is required').max(60),
  name: z.string().trim().min(1, 'Document name is required').max(200),
  documentNumber: z.string().trim().max(100).nullable().optional(),
  issuedAt: z.string().trim().nullable().optional(),
  expiresAt: z.string().trim().nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
})

export const updateEmployeeDocumentSchema = z.object({
  type: z.string().trim().min(1).max(60).optional(),
  name: z.string().trim().min(1).max(200).optional(),
  documentNumber: z.string().trim().max(100).nullable().optional(),
  issuedAt: z.string().trim().nullable().optional(),
  expiresAt: z.string().trim().nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
})

export const verifyEmployeeDocumentSchema = z.object({
  status: z.enum(['PENDING', 'VERIFIED', 'REJECTED']),
  rejectionReason: z.string().trim().max(1000).nullable().optional(),
})

export const createDocumentRequirementSchema = z.object({
  name: z.string().trim().min(1, 'Document name is required').max(120),
  code: z.string().trim().max(60).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  isMandatory: z.boolean().default(true),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).optional(),
})

export const updateDocumentRequirementSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  isMandatory: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
})

export type EmployeeDocumentFilterInput = z.infer<typeof employeeDocumentFilterSchema>
export type CreateEmployeeDocumentInput = z.infer<typeof createEmployeeDocumentSchema>
export type UpdateEmployeeDocumentInput = z.infer<typeof updateEmployeeDocumentSchema>
export type VerifyEmployeeDocumentInput = z.infer<typeof verifyEmployeeDocumentSchema>
export type CreateDocumentRequirementInput = z.infer<typeof createDocumentRequirementSchema>
export type UpdateDocumentRequirementInput = z.infer<typeof updateDocumentRequirementSchema>
