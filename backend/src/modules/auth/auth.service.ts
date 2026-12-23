import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { prisma } from '../../config/database.js'
import { env } from '../../config/env.js'
import { AppError } from '../../common/errors/AppErrors.js'
import { logAudit } from '../audit/audit.service.js'
import { sendMfaOtpEmail } from '../email/email.service.js'
import {
  getOrCreateSecuritySettings,
  getPublicLoginSecurityConfig,
} from '../security/security.service.js'
import { verifyTurnstileToken } from '../security/turnstile.util.js'
import type {
  LoginInput,
  ResendMfaInput,
  VerifyMfaInput,
} from './auth.validation.js'

const ACCESS_TOKEN_EXPIRY = '7h'
const MFA_SESSION_TTL_MS = 10 * 60 * 1000
const OTP_RESEND_COOLDOWN_MS = 30 * 1000

export class AuthError extends AppError {
  constructor(message: string, statusCode: number) {
    super(statusCode, message)
    this.name = 'AuthError'
  }
}

type MfaLoginPayload = {
  lastOtpSentAt?: string | null
}

function hashOtpCode(code: string): string {
  return crypto
    .createHmac('sha256', `${env.JWT_SECRET}:email-otp-v1`)
    .update(code.trim())
    .digest('hex')
}

function verifyOtpHash(code: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashOtpCode(code), 'hex')
  const expected = Buffer.from(expectedHash, 'hex')
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected)
}

function generateSixDigitOtp(): string {
  return crypto.randomInt(100000, 1000000).toString()
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@')
  if (!local || !domain) return email
  if (local.length <= 2) return `${local[0] || '*'}*@${domain}`
  return `${local[0]}${'*'.repeat(Math.min(5, local.length - 2))}${local[local.length - 1]}@${domain}`
}

function formatUserResponse(user: {
  id: number
  name: string
  email: string
  phone: string | null
  employeeProfile?: { avatarPath: string | null } | null
  role: {
    name: string
    permissions: Array<{ permission: { code: string } | null }>
  }
}) {
  const permissions = user.role.permissions
    .map((p) => p.permission?.code)
    .filter((code): code is string => typeof code === 'string')

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatarPath: user.employeeProfile?.avatarPath ?? null,
    role: user.role.name,
    permissions,
  }
}

async function issueSessionForUser(user: {
  id: number
  name: string
  email: string
  phone: string | null
  employeeProfile?: { avatarPath: string | null } | null
  role: {
    name: string
    permissions: Array<{ permission: { code: string } | null }>
  }
}) {
  const token = jwt.sign({ sub: String(user.id) }, env.JWT_SECRET, {
    expiresIn: ACCESS_TOKEN_EXPIRY,
  })

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  })

  return {
    mfaRequired: false as const,
    token,
    user: formatUserResponse(user),
  }
}

export async function getLoginConfig() {
  return getPublicLoginSecurityConfig()
}

async function createAndSendEmailOtp(params: {
  userId: number
  email: string
  name: string
  mfaChallengeId: string
  expiryMinutes: number
  ipAddress?: string | null
}) {
  const otp = generateSixDigitOtp()
  await prisma.authChallenge.updateMany({
    where: {
      userId: params.userId,
      type: 'EMAIL_OTP',
      consumedAt: null,
    },
    data: { consumedAt: new Date() },
  })

  await prisma.authChallenge.create({
    data: {
      type: 'EMAIL_OTP',
      userId: params.userId,
      codeHash: hashOtpCode(otp),
      payload: { mfaChallengeId: params.mfaChallengeId },
      maxAttempts: 5,
      expiresAt: new Date(Date.now() + params.expiryMinutes * 60 * 1000),
      ipAddress: params.ipAddress ?? null,
    },
  })

  await sendMfaOtpEmail({
    toEmail: params.email,
    toName: params.name,
    code: otp,
    expiryMinutes: params.expiryMinutes,
  })
}

export async function loginUser(input: LoginInput, ipAddress?: string | null) {
  const security = await getOrCreateSecuritySettings()
  const siteKey = security.turnstileSiteKey.trim()
  const secretKey = security.turnstileSecretKey.trim()

  if (security.captchaEnabled && siteKey && secretKey) {
    if (!input.turnstileToken) {
      throw new AuthError('Please complete the Cloudflare verification check.', 400)
    }

    const verifyResult = await verifyTurnstileToken({
      secretKey,
      token: input.turnstileToken,
      ipAddress,
    })

    if (!verifyResult.success) {
      throw new AuthError(
        'Cloudflare verification failed. Please complete the check and try again.',
        400,
      )
    }
  }

  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: {
      employeeProfile: { select: { avatarPath: true } },
      role: {
        include: {
          permissions: {
            include: { permission: true },
          },
        },
      },
    },
  })

  // Use the same response for unknown emails and incorrect passwords.
  if (!user || user.deletedAt) {
    throw new AuthError('Invalid email or password', 401)
  }

  if (!user.isActive) {
    throw new AuthError('Employee account disabled', 403)
  }

  const passwordMatches = await bcrypt.compare(
    input.password,
    user.passwordHash,
  )

  if (!passwordMatches) {
    throw new AuthError('Invalid email or password', 401)
  }

  if (!security.mfaEnabled) {
    return issueSessionForUser(user)
  }

  const mfaChallenge = await prisma.authChallenge.create({
    data: {
      type: 'MFA_LOGIN',
      userId: user.id,
      codeHash: crypto.randomBytes(16).toString('hex'),
      payload: { lastOtpSentAt: new Date().toISOString() },
      maxAttempts: 5,
      expiresAt: new Date(Date.now() + MFA_SESSION_TTL_MS),
      ipAddress: ipAddress ?? null,
    },
  })

  try {
    await createAndSendEmailOtp({
      userId: user.id,
      email: user.email,
      name: user.name,
      mfaChallengeId: mfaChallenge.id,
      expiryMinutes: security.mfaCodeExpiryMinutes,
      ipAddress,
    })
  } catch (err) {
    await prisma.authChallenge
      .delete({ where: { id: mfaChallenge.id } })
      .catch(() => undefined)
    throw err
  }

  return {
    mfaRequired: true as const,
    mfaToken: mfaChallenge.id,
    maskedEmail: maskEmail(user.email),
    expiresInMinutes: security.mfaCodeExpiryMinutes,
  }
}

export async function verifyMfaLogin(
  input: VerifyMfaInput,
  ipAddress?: string | null,
) {
  const mfaChallenge = await prisma.authChallenge.findUnique({
    where: { id: input.mfaToken },
  })

  if (
    !mfaChallenge ||
    mfaChallenge.type !== 'MFA_LOGIN' ||
    mfaChallenge.consumedAt !== null ||
    mfaChallenge.expiresAt.getTime() < Date.now() ||
    !mfaChallenge.userId
  ) {
    throw new AuthError(
      'Your verification session has expired. Please sign in again.',
      401,
    )
  }

  if (mfaChallenge.attempts >= mfaChallenge.maxAttempts) {
    throw new AuthError(
      'Too many invalid verification attempts. Please sign in again.',
      429,
    )
  }

  const user = await prisma.user.findFirst({
    where: { id: mfaChallenge.userId, deletedAt: null },
    include: {
      employeeProfile: { select: { avatarPath: true } },
      role: {
        include: {
          permissions: {
            include: { permission: true },
          },
        },
      },
    },
  })

  if (!user || !user.isActive) {
    throw new AuthError('Employee account disabled or unavailable', 403)
  }

  const otpChallenge = await prisma.authChallenge.findFirst({
    where: {
      userId: user.id,
      type: 'EMAIL_OTP',
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  })

  if (!otpChallenge) {
    throw new AuthError(
      'Email verification code expired. Please request a new code.',
      400,
    )
  }

  if (!verifyOtpHash(input.code, otpChallenge.codeHash)) {
    await prisma.$transaction([
      prisma.authChallenge.update({
        where: { id: mfaChallenge.id },
        data: { attempts: { increment: 1 } },
      }),
      prisma.authChallenge.update({
        where: { id: otpChallenge.id },
        data: { attempts: { increment: 1 } },
      }),
    ])
    throw new AuthError('Invalid email verification code.', 401)
  }

  await prisma.$transaction([
    prisma.authChallenge.update({
      where: { id: otpChallenge.id },
      data: { consumedAt: new Date() },
    }),
    prisma.authChallenge.update({
      where: { id: mfaChallenge.id },
      data: { consumedAt: new Date() },
    }),
  ])

  const sessionResult = await issueSessionForUser(user)

  void logAudit({
    actorId: user.id,
    action: 'LOGIN',
    entityType: 'AUTH',
    entityId: user.id,
    ipAddress: ipAddress ?? null,
    after: {
      email: user.email,
      name: user.name,
      role: user.role.name,
      mfaMethod: 'EMAIL_OTP',
    },
  })

  return sessionResult
}

export async function resendMfaOtp(
  input: ResendMfaInput,
  ipAddress?: string | null,
) {
  const mfaChallenge = await prisma.authChallenge.findUnique({
    where: { id: input.mfaToken },
  })

  if (
    !mfaChallenge ||
    mfaChallenge.type !== 'MFA_LOGIN' ||
    mfaChallenge.consumedAt !== null ||
    mfaChallenge.expiresAt.getTime() < Date.now() ||
    !mfaChallenge.userId
  ) {
    throw new AuthError(
      'Your verification session has expired. Please sign in again.',
      401,
    )
  }

  const user = await prisma.user.findFirst({
    where: { id: mfaChallenge.userId, deletedAt: null, isActive: true },
    select: {
      id: true,
      name: true,
      email: true,
    },
  })

  if (!user) {
    throw new AuthError('Employee account disabled or unavailable', 403)
  }

  const security = await getOrCreateSecuritySettings()
  const payload = (mfaChallenge.payload || {}) as MfaLoginPayload

  if (
    payload.lastOtpSentAt &&
    Date.now() - new Date(payload.lastOtpSentAt).getTime() < OTP_RESEND_COOLDOWN_MS
  ) {
    throw new AuthError(
      'Please wait a few seconds before requesting another email code.',
      429,
    )
  }

  await createAndSendEmailOtp({
    userId: user.id,
    email: user.email,
    name: user.name,
    mfaChallengeId: mfaChallenge.id,
    expiryMinutes: security.mfaCodeExpiryMinutes,
    ipAddress,
  })

  await prisma.authChallenge.update({
    where: { id: mfaChallenge.id },
    data: {
      payload: {
        ...payload,
        lastOtpSentAt: new Date().toISOString(),
      },
    },
  })

  return {
    mfaToken: mfaChallenge.id,
    maskedEmail: maskEmail(user.email),
    expiresInMinutes: security.mfaCodeExpiryMinutes,
  }
}

export async function getUserProfile(userId: number) {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      deletedAt: null,
    },
    include: {
      employeeProfile: {
        select: {
          avatarPath: true,
          employeeCode: true,
          designationTitle: true,
          workLocation: true,
          department: { select: { name: true } },
          designation: { select: { name: true } },
        },
      },
      role: {
        include: {
          permissions: {
            include: { permission: true },
          },
        },
      },
    },
  })

  if (!user) {
    throw new AuthError('User not found or inactive', 401)
  }

  if (!user.isActive) {
    throw new AuthError('Employee account disabled', 403)
  }

  return {
    ...formatUserResponse(user),
    isActive: user.isActive,
    joiningDate: user.joiningDate,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    employeeProfile: user.employeeProfile
      ? {
          avatarPath: user.employeeProfile.avatarPath,
          employeeCode: user.employeeProfile.employeeCode,
          designationTitle:
            user.employeeProfile.designationTitle ??
            user.employeeProfile.designation?.name ??
            null,
          departmentName: user.employeeProfile.department?.name ?? null,
          workLocation: user.employeeProfile.workLocation,
        }
      : null,
  }
}
