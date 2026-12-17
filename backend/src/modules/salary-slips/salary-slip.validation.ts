import { z } from 'zod'

export const salarySlipIdSchema = z.coerce.number().int().positive('Invalid salary slip ID')

export const salarySlipStatusEnum = z.enum(['DRAFT', 'ISSUED', 'PAID', 'CANCELLED'])

export const salarySlipItemTypeEnum = z.enum(['EARNING', 'DEDUCTION'])

export const paymentMethodEnum = z.enum([
  'CASH',
  'BANK_TRANSFER',
  'UPI',
  'CREDIT_CARD',
  'DEBIT_CARD',
  'CHEQUE',
  'OTHER',
])

export const salarySlipItemSchema = z.object({
  id: z.union([z.number().int().positive(), z.string()]).optional(),
  type: salarySlipItemTypeEnum,
  label: z.string().trim().min(1, 'Item label is required').max(150),
  scale: z.string().trim().max(80).nullable().optional(),
  amount: z.coerce.number().min(0, 'Amount cannot be negative').default(0),
  sortOrder: z.coerce.number().int().min(0).optional(),
})

export const createSalarySlipSchema = z.object({
  slipNumber: z.string().trim().max(80).optional(),
  status: salarySlipStatusEnum.default('DRAFT'),
  payMonth: z.coerce.number().int().min(1).max(12),
  payYear: z.coerce.number().int().min(2000).max(2100),
  periodStart: z.string().optional(),
  periodEnd: z.string().optional(),
  issueDate: z.string().min(1, 'Issue date is required'),
  paidAt: z.string().nullable().optional(),
  paymentMethod: paymentMethodEnum.default('BANK_TRANSFER'),
  paymentReference: z.string().trim().max(120).nullable().optional(),

  employeeId: z.coerce.number().int().positive().nullable().optional(),
  employeeName: z.string().trim().min(1, 'Employee name is required').max(200),
  employeeEmail: z.string().trim().max(200).nullable().optional(),
  employeeCode: z.string().trim().max(80).nullable().optional(),
  fatherName: z.string().trim().max(200).nullable().optional(),
  dateOfBirth: z.string().nullable().optional(),
  departmentId: z.coerce.number().int().positive().nullable().optional(),
  departmentName: z.string().trim().max(150).nullable().optional(),
  designationId: z.coerce.number().int().positive().nullable().optional(),
  designation: z.string().trim().min(1, 'Designation is required').max(200),
  joiningDate: z.string().nullable().optional(),
  panNumber: z.string().trim().max(50).nullable().optional(),
  bankName: z.string().trim().max(150).nullable().optional(),
  bankAccountNumber: z.string().trim().max(80).nullable().optional(),
  bankIfscCode: z.string().trim().max(40).nullable().optional(),

  totalDays: z.coerce.number().min(0).max(31).default(30),
  paidDays: z.coerce.number().min(0).max(31).default(30),
  lopDays: z.coerce.number().min(0).max(31).default(0),

  currency: z.string().trim().max(10).default('INR'),

  companyName: z.string().trim().max(255).default('Vibrantick Infotech Solutions'),
  companyAddressLine1: z.string().trim().max(255).nullable().optional(),
  companyAddressLine2: z.string().trim().max(255).nullable().optional(),
  companyEmail: z.string().trim().max(255).nullable().optional(),
  companyPhone1: z.string().trim().max(50).nullable().optional(),
  companyPhone2: z.string().trim().max(50).nullable().optional(),
  companyWebsite: z.string().trim().max(255).nullable().optional(),
  registrationNumber: z.string().trim().max(100).nullable().optional(),
  companyLogo: z.string().trim().max(500).nullable().optional(),
  showIsoBadge: z.boolean().default(true),

  notes: z.string().nullable().optional(),
  signatoryName: z.string().trim().max(200).default('Auth. Signatory'),
  signatoryDesignation: z.string().trim().max(200).default('Auth. Signatory'),
  signatureDataUrl: z.string().nullable().optional(),
  statusReason: z.string().nullable().optional(),

  items: z.array(salarySlipItemSchema).min(1, 'At least one earning or deduction item is required'),
})

export const updateSalarySlipSchema = createSalarySlipSchema.partial()

export const updateSalarySlipStatusSchema = z.object({
  status: salarySlipStatusEnum,
  reason: z.string().trim().max(1000).nullable().optional(),
  paymentReference: z.string().trim().max(120).nullable().optional(),
})

export const salarySlipFilterSchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum(['ALL', 'DRAFT', 'ISSUED', 'PAID', 'CANCELLED']).optional(),
  payMonth: z.coerce.number().int().min(1).max(12).optional(),
  payYear: z.coerce.number().int().min(2000).max(2100).optional(),
  employeeId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
})

export const attendanceSummaryQuerySchema = z.object({
  employeeId: z.coerce.number().int().positive(),
  payMonth: z.coerce.number().int().min(1).max(12),
  payYear: z.coerce.number().int().min(2000).max(2100),
})

export const myPayrollTrackerQuerySchema = z.object({
  payMonth: z.coerce.number().int().min(1).max(12).optional(),
  payYear: z.coerce.number().int().min(2000).max(2100).optional(),
})

export const generateMonthlyPayrollSchema = z.object({
  payMonth: z.coerce.number().int().min(1).max(12),
  payYear: z.coerce.number().int().min(2000).max(2100),
  issueDate: z.string().optional(),
  status: z.enum(['DRAFT', 'ISSUED']).default('DRAFT'),
  employeeIds: z.array(z.coerce.number().int().positive()).optional(),
})

export const salarySlipRequestStatusEnum = z.enum(['PENDING', 'FULFILLED', 'REJECTED', 'CANCELLED'])

export const createSalarySlipRequestSchema = z.object({
  payMonth: z.coerce.number().int().min(1).max(12),
  payYear: z.coerce.number().int().min(2000).max(2100),
  message: z.string().trim().max(1000).optional().nullable(),
})

export const reviewSalarySlipRequestSchema = z.object({
  status: z.enum(['FULFILLED', 'REJECTED']),
  reviewNote: z.string().trim().max(1000).optional().nullable(),
  fulfilledSlipId: z.coerce.number().int().positive().optional().nullable(),
})

export const salarySlipRequestFilterSchema = z.object({
  status: z.enum(['ALL', 'PENDING', 'FULFILLED', 'REJECTED', 'CANCELLED']).optional(),
  employeeId: z.coerce.number().int().positive().optional(),
  payMonth: z.coerce.number().int().min(1).max(12).optional(),
  payYear: z.coerce.number().int().min(2000).max(2100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
})

export const salarySlipRequestIdSchema = z.coerce.number().int().positive('Invalid salary slip request ID')

export type CreateSalarySlipInput = z.infer<typeof createSalarySlipSchema>
export type UpdateSalarySlipInput = z.infer<typeof updateSalarySlipSchema>
export type SalarySlipFilterInput = z.infer<typeof salarySlipFilterSchema>
export type GenerateMonthlyPayrollInput = z.infer<typeof generateMonthlyPayrollSchema>
export type CreateSalarySlipRequestInput = z.infer<typeof createSalarySlipRequestSchema>
export type ReviewSalarySlipRequestInput = z.infer<typeof reviewSalarySlipRequestSchema>
export type SalarySlipRequestFilterInput = z.infer<typeof salarySlipRequestFilterSchema>
