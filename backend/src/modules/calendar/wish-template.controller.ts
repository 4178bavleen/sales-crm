import type { NextFunction, Request, Response } from 'express'
import multer from 'multer'
import { ZodError } from 'zod'
import type { AuthenticatedRequest } from '../auth/auth.middleware.js'
import { UserServiceError } from '../users/user.service.js'
import { CalendarServiceError } from './calendar.service.js'
import {
  createWishTemplate,
  deleteWishTemplate,
  listWishTemplateEmployees,
  listWishTemplates,
  updateWishTemplate,
  uploadWishEmployeePhoto,
} from './wish-template.service.js'
import {
  createWishTemplateSchema,
  listWishTemplatesSchema,
  updateWishTemplateSchema,
  wishEmployeeUserIdSchema,
  wishTemplateIdSchema,
} from './wish-template.validation.js'

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
})
const rawUploadImage = upload.single('file')

export function uploadWishTemplateImage(req: Request, res: Response, next: NextFunction) {
  rawUploadImage(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Image must be 10 MB or smaller.'
          : err.message
      res.status(400).json({ success: false, message })
      return
    }
    if (err) {
      next(err)
      return
    }
    next()
  })
}

function handleWishTemplateError(error: unknown, res: Response, next: NextFunction) {
  if (error instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      })),
    })
    return
  }

  if (error instanceof CalendarServiceError || error instanceof UserServiceError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    })
    return
  }

  next(error)
}

export async function listWishTemplatesController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const filters = listWishTemplatesSchema.parse(req.query)
    const data = await listWishTemplates(filters)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleWishTemplateError(error, res, next)
  }
}

export async function listWishTemplateEmployeesController(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await listWishTemplateEmployees()
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleWishTemplateError(error, res, next)
  }
}

export async function createWishTemplateController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const payload = createWishTemplateSchema.parse(req.body)
    const template = await createWishTemplate(payload, req.file, req.user!.id)
    res.status(201).json({ success: true, data: template })
  } catch (error) {
    handleWishTemplateError(error, res, next)
  }
}

export async function updateWishTemplateController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = wishTemplateIdSchema.parse(req.params.id)
    const payload = updateWishTemplateSchema.parse(req.body)
    const template = await updateWishTemplate(id, payload, req.file, req.user!.id)
    res.status(200).json({ success: true, data: template })
  } catch (error) {
    handleWishTemplateError(error, res, next)
  }
}

export async function deleteWishTemplateController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = wishTemplateIdSchema.parse(req.params.id)
    const data = await deleteWishTemplate(id, req.user!.id)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleWishTemplateError(error, res, next)
  }
}

export async function uploadWishEmployeePhotoController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = wishEmployeeUserIdSchema.parse(req.params.userId)
    const data = await uploadWishEmployeePhoto(userId, req.file, req.user!.id)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleWishTemplateError(error, res, next)
  }
}
