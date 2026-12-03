import { z } from 'zod'

export const offerLetterIdSchema = z.coerce.number().int().positive('Invalid offer letter ID')

export const offerLetterTypeEnum = z.enum([
  'EMPLOYEE',
  'INTERN',
  'PROMOTION',
  'SALARY_REVISION',
])

export const offerLetterStatusEnum = z.enum([
  'DRAFT',
  'ISSUED',
  'ACCEPTED',
  'DECLINED',
  'REVOKED',
  'EXPIRED',
])

export const offerWorkModeEnum = z.enum(['ON_SITE', 'WORK_FROM_HOME', 'REMOTE'])

export const offerSalaryPeriodEnum = z.enum(['MONTHLY', 'ANNUAL'])

export const offerLetterClauseSchema = z.object({
  id: z.union([z.number().int().positive(), z.string()]).optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  title: z.string().max(255).default(''),
  content: z.string().default(''),
  bullets: z.array(z.string()).nullable().optional(),
  enabled: z.boolean().default(true),
})

export const createOfferLetterSchema = z.object({
  letterType: offerLetterTypeEnum.default('EMPLOYEE'),
  referenceNumber: z.string().trim().max(80).optional(),
  status: offerLetterStatusEnum.default('DRAFT'),
  issueDate: z.string().min(1, 'Issue date is required'),
  joiningDate: z.string().min(1, 'Joining / effective date is required'),
  validUntil: z.string().nullable().optional(),
  duration: z.string().trim().min(1, 'Duration is required').max(100),

  employeeId: z.coerce.number().int().positive().nullable().optional(),
  candidateName: z.string().trim().min(1, 'Candidate name is required').max(200),
  candidateEmail: z.string().trim().max(200).nullable().optional(),
  candidatePhone: z.string().trim().max(50).nullable().optional(),

  departmentId: z.coerce.number().int().positive().nullable().optional(),
  designationId: z.coerce.number().int().positive().nullable().optional(),
  designation: z.string().trim().min(1, 'Designation is required').max(200),
  employmentType: offerWorkModeEnum.default('ON_SITE'),
  reportingManagerId: z.coerce.number().int().positive().nullable().optional(),
  reportingManager: z.string().trim().max(200).default(''),
  workingHours: z.string().trim().max(255).default('10:00 AM to 6:30 PM, Monday to Friday'),

  currency: z.string().trim().max(10).default('INR'),
  salaryPeriod: offerSalaryPeriodEnum.default('MONTHLY'),
  salaryAmount: z.coerce.number().min(0, 'Salary cannot be negative').default(0),
  incentiveNote: z.string().nullable().optional(),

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

  introParagraph: z.string().nullable().optional(),
  employeeSubIntro: z.string().nullable().optional(),
  termsHeading: z.string().nullable().optional(),
  stipendSectionTitle: z.string().max(255).nullable().optional(),
  stipendClauses: z.array(z.string()).nullable().optional(),
  acceptanceNote: z.string().nullable().optional(),
  closingSalutation: z.string().nullable().optional(),
  closingDepartment: z.string().max(150).nullable().optional(),

  signatoryName: z.string().trim().max(200).default('Auth. Signatory'),
  signatoryDesignation: z.string().trim().max(200).default('Auth. Signatory'),
  signatureDataUrl: z.string().nullable().optional(),
  statusReason: z.string().nullable().optional(),

  clauses: z.array(offerLetterClauseSchema).default([]),
})

export const updateOfferLetterSchema = createOfferLetterSchema.partial()

export const updateOfferLetterStatusSchema = z.object({
  status: offerLetterStatusEnum,
  reason: z.string().trim().max(1000).nullable().optional(),
})

export const offerLetterFilterSchema = z.object({
  search: z.string().trim().optional(),
  letterType: z
    .enum(['ALL', 'EMPLOYEE', 'INTERN', 'PROMOTION', 'SALARY_REVISION'])
    .optional(),
  status: z
    .enum(['ALL', 'DRAFT', 'ISSUED', 'ACCEPTED', 'DECLINED', 'REVOKED', 'EXPIRED'])
    .optional(),
  employeeId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
})

export type CreateOfferLetterInput = z.infer<typeof createOfferLetterSchema>
export type UpdateOfferLetterInput = z.infer<typeof updateOfferLetterSchema>
export type UpdateOfferLetterStatusInput = z.infer<typeof updateOfferLetterStatusSchema>
export type OfferLetterFilterInput = z.infer<typeof offerLetterFilterSchema>
