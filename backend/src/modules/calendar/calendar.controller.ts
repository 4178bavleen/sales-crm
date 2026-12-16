import type { NextFunction, Response } from 'express'
import { ZodError } from 'zod'
import type { AuthenticatedRequest } from '../auth/auth.middleware.js'
import {
  CalendarServiceError,
  createCalendarEvent,
  deleteCalendarEvent,
  getCalendarOverviewForUser,
  listCalendarEvents,
  seedStandardHolidays,
  updateCalendarEvent,
} from './calendar.service.js'
import {
  calendarEventIdSchema,
  calendarSummaryQuerySchema,
  createCalendarEventSchema,
  listCalendarEventsSchema,
  seedStandardHolidaysSchema,
  updateCalendarEventSchema,
} from './calendar.validation.js'

function handleCalendarError(error: unknown, res: Response, next: NextFunction) {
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

  if (error instanceof CalendarServiceError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    })
    return
  }

  next(error)
}

export async function listCalendarEventsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const filters = listCalendarEventsSchema.parse(req.query)
    const data = await listCalendarEvents(filters)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleCalendarError(error, res, next)
  }
}

export async function getCalendarOverviewController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = calendarSummaryQuerySchema.parse(req.query)
    const data = await getCalendarOverviewForUser(req.user!.id, query.year, query.month)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleCalendarError(error, res, next)
  }
}

export async function createCalendarEventController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const payload = createCalendarEventSchema.parse(req.body)
    const data = await createCalendarEvent(payload, req.user!.id)
    res.status(201).json({ success: true, data })
  } catch (error) {
    handleCalendarError(error, res, next)
  }
}

export async function updateCalendarEventController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = calendarEventIdSchema.parse(req.params.id)
    const payload = updateCalendarEventSchema.parse(req.body)
    const data = await updateCalendarEvent(id, payload, req.user!.id)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleCalendarError(error, res, next)
  }
}

export async function deleteCalendarEventController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = calendarEventIdSchema.parse(req.params.id)
    const data = await deleteCalendarEvent(id, req.user!.id)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleCalendarError(error, res, next)
  }
}

export async function seedStandardHolidaysController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const payload = seedStandardHolidaysSchema.parse(req.body)
    const data = await seedStandardHolidays(payload.year, req.user!.id)
    res.status(201).json({ success: true, data })
  } catch (error) {
    handleCalendarError(error, res, next)
  }
}
