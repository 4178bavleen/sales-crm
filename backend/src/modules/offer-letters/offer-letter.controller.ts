import type { Response, NextFunction } from 'express'
import { ZodError } from 'zod'
import type { AuthenticatedRequest } from '../auth/auth.middleware.js'
import {
  createOfferLetter,
  deleteOfferLetter,
  duplicateOfferLetter,
  generateOfferLetterPdf,
  getOfferLetterById,
  getOfferLetterOptions,
  getOfferLetterStats,
  listOfferLetters,
  OfferLetterError,
  updateOfferLetter,
  updateOfferLetterStatus,
} from './offer-letter.service.js'
import {
  createOfferLetterSchema,
  offerLetterFilterSchema,
  offerLetterIdSchema,
  updateOfferLetterSchema,
  updateOfferLetterStatusSchema,
} from './offer-letter.validation.js'

function handleOfferLetterError(error: unknown, res: Response, next: NextFunction) {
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

  if (error instanceof OfferLetterError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    })
    return
  }

  next(error)
}

export async function getOfferLetterOptionsController(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await getOfferLetterOptions()
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleOfferLetterError(error, res, next)
  }
}

export async function getOfferLetterStatsController(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await getOfferLetterStats()
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleOfferLetterError(error, res, next)
  }
}

export async function listOfferLettersController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const filters = offerLetterFilterSchema.parse(req.query)
    const result = await listOfferLetters(filters)
    res.status(200).json({ success: true, data: result })
  } catch (error) {
    handleOfferLetterError(error, res, next)
  }
}

export async function getOfferLetterByIdController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = offerLetterIdSchema.parse(req.params.id)
    const data = await getOfferLetterById(id)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleOfferLetterError(error, res, next)
  }
}

export async function createOfferLetterController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const payload = createOfferLetterSchema.parse(req.body)
    const actorId = req.user!.id
    const data = await createOfferLetter(payload, actorId)
    res.status(201).json({ success: true, data })
  } catch (error) {
    handleOfferLetterError(error, res, next)
  }
}

export async function updateOfferLetterController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = offerLetterIdSchema.parse(req.params.id)
    const payload = updateOfferLetterSchema.parse(req.body)
    const actorId = req.user!.id
    const data = await updateOfferLetter(id, payload, actorId)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleOfferLetterError(error, res, next)
  }
}

export async function updateOfferLetterStatusController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = offerLetterIdSchema.parse(req.params.id)
    const payload = updateOfferLetterStatusSchema.parse(req.body)
    const actorId = req.user!.id
    const data = await updateOfferLetterStatus(id, payload.status, payload.reason, actorId)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleOfferLetterError(error, res, next)
  }
}

export async function duplicateOfferLetterController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = offerLetterIdSchema.parse(req.params.id)
    const actorId = req.user!.id
    const data = await duplicateOfferLetter(id, actorId)
    res.status(201).json({ success: true, data })
  } catch (error) {
    handleOfferLetterError(error, res, next)
  }
}

export async function deleteOfferLetterController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = offerLetterIdSchema.parse(req.params.id)
    const actorId = req.user!.id
    const data = await deleteOfferLetter(id, actorId)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleOfferLetterError(error, res, next)
  }
}

export async function downloadOfferLetterPdfController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = offerLetterIdSchema.parse(req.params.id)
    const { buffer, filename } = await generateOfferLetterPdf(id)

    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.status(200).send(buffer)
  } catch (error) {
    handleOfferLetterError(error, res, next)
  }
}
