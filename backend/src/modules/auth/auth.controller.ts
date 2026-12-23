import type { Request, Response, NextFunction } from 'express'
import { ZodError } from 'zod'
import * as authService from './auth.service.js'
import { AuthError } from './auth.service.js'
import {
  loginSchema,
  resendMfaSchema,
  verifyMfaSchema,
} from './auth.validation.js'
import { logAudit } from '../audit/audit.service.js'
import type { AuthenticatedRequest } from './auth.middleware.js'
import { extractClientIp } from '../../common/context/request-context.js'
import { clearUserAvatar, saveUserAvatar } from '../users/user-detail.service.js'
import { UserServiceError } from '../users/user.service.js'

export async function loginConfig(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const config = await authService.getLoginConfig()
    res.status(200).json({
      success: true,
      data: config,
    })
  } catch (error) {
    next(error)
  }
}

export async function login(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const ipAddress = extractClientIp(req)
  try {
    const input = loginSchema.parse(req.body)
    const result = await authService.loginUser(input, ipAddress)

    if (!result.mfaRequired) {
      void logAudit({
        actorId: result.user.id,
        action: 'LOGIN',
        entityType: 'AUTH',
        entityId: result.user.id,
        ipAddress,
        after: {
          email: result.user.email,
          name: result.user.name,
          role: result.user.role,
        },
      })
    }

    res.status(200).json({
      success: true,
      message: result.mfaRequired
        ? 'Email verification code sent'
        : 'Login successful',
      data: result,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      res.status(400).json({
        success: false,
        error: { message: error.issues[0]?.message || 'Invalid login input' },
      })
      return
    }
    if (req.body?.email) {
      const reason =
        error instanceof AuthError && error.statusCode === 403
          ? 'Employee account disabled'
          : error instanceof AuthError && error.statusCode === 400
            ? error.message
            : 'Invalid credentials or inactive account'
      void logAudit({
        actorId: null,
        action: 'LOGIN_FAILED',
        entityType: 'AUTH',
        entityId: 0,
        ipAddress,
        after: {
          attemptedEmail: String(req.body.email),
          reason,
        },
      })
    }
    next(error)
  }
}

export async function verifyMfa(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const ipAddress = extractClientIp(req)
  try {
    const input = verifyMfaSchema.parse(req.body)
    const result = await authService.verifyMfaLogin(input, ipAddress)
    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: result,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      res.status(400).json({
        success: false,
        error: { message: error.issues[0]?.message || 'Invalid verification code' },
      })
      return
    }
    next(error)
  }
}

export async function resendMfa(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const ipAddress = extractClientIp(req)
  try {
    const input = resendMfaSchema.parse(req.body)
    const result = await authService.resendMfaOtp(input, ipAddress)
    res.status(200).json({
      success: true,
      data: result,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      res.status(400).json({
        success: false,
        error: { message: error.issues[0]?.message || 'Invalid MFA request' },
      })
      return
    }
    next(error)
  }
}

export async function me(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = (req as Request & { user?: { id: number } }).user?.id

    if (!userId) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }

    const user = await authService.getUserProfile(userId)

    res.status(200).json({
      success: true,
      data: { user },
    })
  } catch (error) {
    next(error)
  }
}

export async function uploadMyAvatar(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }

    if (!req.file) {
      res.status(400).json({
        success: false,
        message: 'Profile photo file is required',
      })
      return
    }

    await saveUserAvatar(userId, req.file)
    const user = await authService.getUserProfile(userId)

    res.status(200).json({
      success: true,
      message: 'Profile photo updated',
      data: { user },
    })
  } catch (error) {
    if (error instanceof UserServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      })
      return
    }
    next(error)
  }
}

export async function deleteMyAvatar(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user?.id
    if (!userId) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }

    await clearUserAvatar(userId)
    const user = await authService.getUserProfile(userId)

    res.status(200).json({
      success: true,
      message: 'Profile photo removed',
      data: { user },
    })
  } catch (error) {
    if (error instanceof UserServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      })
      return
    }
    next(error)
  }
}

export function logout(req: Request, res: Response): void {
  const userId = (req as AuthenticatedRequest).user?.id
  const ipAddress = extractClientIp(req)

  if (userId) {
    void logAudit({
      actorId: userId,
      action: 'LOGOUT',
      entityType: 'AUTH',
      entityId: userId,
      ipAddress,
      after: {
        status: 'User session closed',
      },
    })
  }

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  })
}
