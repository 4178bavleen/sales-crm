import { prisma } from '../../config/database.js'
import { AppError } from '../../common/errors/AppErrors.js'
import { logAudit } from '../audit/audit.service.js'
import type { UpdateSecuritySettingsInput } from './security.validation.js'

export class SecuritySettingError extends AppError {
  constructor(message: string, statusCode = 400) {
    super(statusCode, message)
    this.name = 'SecuritySettingError'
  }
}

export async function getOrCreateSecuritySettings() {
  let settings = await prisma.securitySetting.findFirst({
    orderBy: { id: 'asc' },
  })

  if (!settings) {
    settings = await prisma.securitySetting.create({
      data: {
        captchaEnabled: false,
        turnstileSiteKey: '',
        turnstileSecretKey: '',
        mfaEnabled: false,
        mfaCodeExpiryMinutes: 10,
      },
    })
  }

  return settings
}

export async function getPublicLoginSecurityConfig() {
  const settings = await getOrCreateSecuritySettings()
  const siteKey = settings.turnstileSiteKey.trim()
  const secretKey = settings.turnstileSecretKey.trim()
  const captchaReady = Boolean(settings.captchaEnabled && siteKey && secretKey)

  return {
    captchaEnabled: captchaReady,
    turnstileSiteKey: captchaReady ? siteKey : null,
    mfaEnabled: settings.mfaEnabled,
  }
}

export async function isSmtpReadyForOtp(): Promise<boolean> {
  const emailSettings = await prisma.emailSetting.findFirst({
    orderBy: { id: 'asc' },
  })
  return Boolean(
    emailSettings &&
      emailSettings.isEnabled &&
      emailSettings.smtpHost.trim().length > 0 &&
      emailSettings.smtpPort > 0,
  )
}

export async function getAdminSecuritySettings() {
  const [settings, smtpReady] = await Promise.all([
    getOrCreateSecuritySettings(),
    isSmtpReadyForOtp(),
  ])

  return {
    settings: {
      id: settings.id,
      captchaEnabled: settings.captchaEnabled,
      turnstileSiteKey: settings.turnstileSiteKey,
      hasTurnstileSecretKey: settings.turnstileSecretKey.trim().length > 0,
      mfaEnabled: settings.mfaEnabled,
      mfaCodeExpiryMinutes: settings.mfaCodeExpiryMinutes,
      updatedAt: settings.updatedAt,
    },
    smtpConfigured: smtpReady,
  }
}

export async function updateSecuritySettings(
  input: UpdateSecuritySettingsInput,
  actorId?: number,
) {
  const existing = await getOrCreateSecuritySettings()

  const nextCaptcha =
    input.captchaEnabled !== undefined
      ? input.captchaEnabled
      : existing.captchaEnabled
  const nextSiteKey =
    input.turnstileSiteKey !== undefined
      ? input.turnstileSiteKey.trim()
      : existing.turnstileSiteKey
  const nextSecretKey =
    input.turnstileSecretKey !== undefined && input.turnstileSecretKey.trim().length > 0
      ? input.turnstileSecretKey.trim()
      : existing.turnstileSecretKey
  const nextMfaEnabled =
    input.mfaEnabled !== undefined ? input.mfaEnabled : existing.mfaEnabled
  const nextExpiry =
    input.mfaCodeExpiryMinutes !== undefined
      ? input.mfaCodeExpiryMinutes
      : existing.mfaCodeExpiryMinutes

  if (nextCaptcha && (!nextSiteKey || !nextSecretKey)) {
    throw new SecuritySettingError(
      'Please enter both Cloudflare Turnstile Site Key and Secret Key before enabling CAPTCHA.',
      400,
    )
  }

  if (nextMfaEnabled) {
    const smtpReady = await isSmtpReadyForOtp()
    if (!smtpReady) {
      throw new SecuritySettingError(
        'Please configure and enable Email Alerts (SMTP) before enabling Email OTP multi-factor authentication.',
        400,
      )
    }
  }

  const updated = await prisma.securitySetting.update({
    where: { id: existing.id },
    data: {
      captchaEnabled: nextCaptcha,
      turnstileSiteKey: nextSiteKey,
      turnstileSecretKey: nextSecretKey,
      mfaEnabled: nextMfaEnabled,
      mfaCodeExpiryMinutes: nextExpiry,
      updatedById: actorId ?? null,
    },
  })

  void logAudit({
    actorId: actorId ?? null,
    action: 'UPDATE',
    entityType: 'SECURITY_SETTING',
    entityId: updated.id,
    before: {
      captchaEnabled: existing.captchaEnabled,
      turnstileSiteKey: existing.turnstileSiteKey,
      hasTurnstileSecretKey: existing.turnstileSecretKey.trim().length > 0,
      mfaEnabled: existing.mfaEnabled,
      mfaCodeExpiryMinutes: existing.mfaCodeExpiryMinutes,
    },
    after: {
      captchaEnabled: updated.captchaEnabled,
      turnstileSiteKey: updated.turnstileSiteKey,
      hasTurnstileSecretKey: updated.turnstileSecretKey.trim().length > 0,
      mfaEnabled: updated.mfaEnabled,
      mfaCodeExpiryMinutes: updated.mfaCodeExpiryMinutes,
    },
  })

  return getAdminSecuritySettings()
}
