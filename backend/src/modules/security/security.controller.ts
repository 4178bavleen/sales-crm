import type { NextFunction, Response } from 'express'
import { ZodError } from 'zod'
import type { AuthenticatedRequest } from '../auth/auth.middleware.js'
import { updateSecuritySettingsSchema } from './security.validation.js'
import {
  getAdminSecuritySettings,
  updateSecuritySettings,
} from './security.service.js'

export async function getSecuritySettingsHandler(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await getAdminSecuritySettings()
    res.json({ success: true, data })
  } catch (error) {
    next(error)
  }
}

export async function updateSecuritySettingsHandler(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const parsed = updateSecuritySettingsSchema.parse(req.body)
    const data = await updateSecuritySettings(parsed, req.user?.id)
    res.json({
      success: true,
      message: 'Security settings updated successfully',
      data,
    })
  } catch (error) {
    if (error instanceof ZodError) {
      res.status(400).json({
        success: false,
        error: { message: error.issues[0]?.message || 'Invalid security settings payload' },
      })
      return
    }
    next(error)
  }
}
