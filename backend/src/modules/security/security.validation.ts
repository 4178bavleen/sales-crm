import { z } from 'zod'

export const updateSecuritySettingsSchema = z.object({
  captchaEnabled: z.boolean().optional(),
  turnstileSiteKey: z.string().trim().max(255).optional(),
  turnstileSecretKey: z.string().trim().max(255).optional(),
  mfaEnabled: z.boolean().optional(),
  mfaCodeExpiryMinutes: z.coerce.number().int().min(3).max(30).optional(),
})

export type UpdateSecuritySettingsInput = z.infer<typeof updateSecuritySettingsSchema>
