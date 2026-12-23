import { z } from 'zod'

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(72),
  turnstileToken: z.string().trim().min(1).optional(),
})

export const verifyMfaSchema = z.object({
  mfaToken: z.string().trim().min(1),
  code: z.string().trim().min(4).max(12),
})

export const resendMfaSchema = z.object({
  mfaToken: z.string().trim().min(1),
})

export type LoginInput = z.infer<typeof loginSchema>
export type VerifyMfaInput = z.infer<typeof verifyMfaSchema>
export type ResendMfaInput = z.infer<typeof resendMfaSchema>
