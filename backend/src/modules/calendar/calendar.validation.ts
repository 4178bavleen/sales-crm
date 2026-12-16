import { z } from 'zod'

export const CALENDAR_EVENT_TYPES = [
  'PUBLIC_HOLIDAY',
  'COMPANY_HOLIDAY',
  'OPTIONAL_HOLIDAY',
  'COMPANY_EVENT',
] as const

export type CalendarEventType = (typeof CALENDAR_EVENT_TYPES)[number]

const dateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format')
  .refine((value) => {
    const d = new Date(`${value}T00:00:00.000Z`)
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
  }, 'Enter a valid calendar date')

export const calendarEventIdSchema = z.coerce.number().int().positive('Invalid calendar event ID')

export const listCalendarEventsSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  type: z.enum(['ALL', ...CALENDAR_EVENT_TYPES]).optional(),
  search: z.string().trim().max(120).optional(),
})

export const calendarSummaryQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
})

export const createCalendarEventSchema = z
  .object({
    title: z.string().trim().min(2, 'Title is required').max(200),
    date: dateSchema,
    endDate: dateSchema.nullable().optional().or(z.literal('').transform(() => null)),
    type: z.enum(CALENDAR_EVENT_TYPES).default('PUBLIC_HOLIDAY'),
    isPaidHoliday: z.boolean().default(true),
    isOptional: z.boolean().default(false),
    description: z.string().trim().max(2000).nullable().optional(),
    color: z.string().trim().max(30).nullable().optional(),
  })
  .refine((data) => !data.endDate || data.endDate >= data.date, {
    message: 'End date cannot be before start date',
    path: ['endDate'],
  })

export const updateCalendarEventSchema = z
  .object({
    title: z.string().trim().min(2, 'Title is required').max(200).optional(),
    date: dateSchema.optional(),
    endDate: dateSchema.nullable().optional().or(z.literal('').transform(() => null)),
    type: z.enum(CALENDAR_EVENT_TYPES).optional(),
    isPaidHoliday: z.boolean().optional(),
    isOptional: z.boolean().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    color: z.string().trim().max(30).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  })

export const seedStandardHolidaysSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
})

export type ListCalendarEventsInput = z.infer<typeof listCalendarEventsSchema>
export type CreateCalendarEventInput = z.infer<typeof createCalendarEventSchema>
export type UpdateCalendarEventInput = z.infer<typeof updateCalendarEventSchema>
