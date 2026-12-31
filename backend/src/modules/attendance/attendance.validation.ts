import { z } from 'zod'

export const ATTENDANCE_STATUSES = [
  'PRESENT',
  'ABSENT',
  'LATE',
  'HALF_DAY',
  'LEAVE',
  'WEEKEND',
  'HOLIDAY',
] as const

export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number]

const dateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`)
    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    )
  }, 'Enter a valid calendar date')

const timeSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM format')

const monthSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM format')

export const attendanceIdSchema = z.coerce.number().int().positive()

export const ATTENDANCE_WORK_MODES = ['OFFICE', 'WFH', 'FIELD_VISIT'] as const
export type AttendanceWorkMode = (typeof ATTENDANCE_WORK_MODES)[number]

export const listAttendanceSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(500).default(20),
    date: dateSchema.optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    userId: z.coerce.number().int().positive().optional(),
    departmentId: z.coerce.number().int().positive().optional(),
    status: z.enum(ATTENDANCE_STATUSES).optional(),
    workMode: z.enum(ATTENDANCE_WORK_MODES).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    message: 'From date must be before to date',
    path: ['to'],
  })

export const monthlyAttendanceSchema = z.object({
  month: monthSchema,
  userId: z.coerce.number().int().positive().optional(),
  departmentId: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(100).optional(),
})

export const selfPunchSchema = z.object({
  date: dateSchema.optional(),
  time: timeSchema.optional(),
  workMode: z.enum(ATTENDANCE_WORK_MODES).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
  longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
  address: z.string().trim().max(255).nullable().optional(),
})

export const selfBreakSchema = z.object({
  date: dateSchema.optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  workMode: z.enum(ATTENDANCE_WORK_MODES).optional(),
  latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
  longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
  address: z.string().trim().max(255).nullable().optional(),
})

export const selfTodayQuerySchema = z.object({
  date: dateSchema.optional(),
})

export const attendanceTrackingQuerySchema = z.object({
  date: dateSchema.optional(),
  userId: z.coerce.number().int().positive().optional(),
  departmentId: z.coerce.number().int().positive().optional(),
  workMode: z.enum(ATTENDANCE_WORK_MODES).optional(),
  sessionState: z.enum(['NOT_CHECKED_IN', 'WORKING', 'ON_BREAK', 'CHECKED_OUT']).optional(),
  search: z.string().trim().max(100).optional(),
})

export const createAttendanceSchema = z
  .object({
    userId: z.coerce.number().int().positive(),
    date: dateSchema,
    checkIn: timeSchema.nullable().optional(),
    checkOut: timeSchema.nullable().optional(),
    status: z.enum(ATTENDANCE_STATUSES).default('PRESENT'),
    workingMinutes: z.coerce.number().int().min(0).max(1440).optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine(
    (data) => !data.checkIn || !data.checkOut || data.checkIn <= data.checkOut,
    { message: 'Check-out time must be after check-in', path: ['checkOut'] },
  )

export const updateAttendanceSchema = z
  .object({
    userId: z.coerce.number().int().positive().optional(),
    date: dateSchema.optional(),
    checkIn: timeSchema.nullable().optional(),
    checkOut: timeSchema.nullable().optional(),
    status: z.enum(ATTENDANCE_STATUSES).optional(),
    workingMinutes: z.coerce.number().int().min(0).max(1440).optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  })

export const bulkAttendanceSchema = z
  .object({
    date: dateSchema,
    clearUserIds: z.array(z.coerce.number().int().positive()).max(500).optional(),
    records: z
      .array(
        z
          .object({
            userId: z.coerce.number().int().positive(),
            status: z.enum(ATTENDANCE_STATUSES),
            checkIn: timeSchema.nullable().optional(),
            checkOut: timeSchema.nullable().optional(),
            notes: z.string().trim().max(500).nullable().optional(),
          })
          .refine(
            (data) => !data.checkIn || !data.checkOut || data.checkIn <= data.checkOut,
            { message: 'Check-out time must be after check-in', path: ['checkOut'] },
          ),
      )
      .max(500),
  })
  .refine(
    (data) => data.records.length > 0 || (data.clearUserIds?.length ?? 0) > 0,
    { message: 'Provide at least one mark or employee to clear', path: ['records'] },
  )
  .refine(
    (data) => new Set(data.records.map((record) => record.userId)).size === data.records.length,
    { message: 'Each employee can appear only once', path: ['records'] },
  )

export type ListAttendanceInput = z.infer<typeof listAttendanceSchema>
export type MonthlyAttendanceInput = z.infer<typeof monthlyAttendanceSchema>
export type SelfPunchInput = z.infer<typeof selfPunchSchema>
export type SelfBreakInput = z.infer<typeof selfBreakSchema>
export type SelfTodayQueryInput = z.infer<typeof selfTodayQuerySchema>
export type AttendanceTrackingQueryInput = z.infer<typeof attendanceTrackingQuerySchema>
export type CreateAttendanceInput = z.infer<typeof createAttendanceSchema>
export type UpdateAttendanceInput = z.infer<typeof updateAttendanceSchema>
export type BulkAttendanceInput = z.infer<typeof bulkAttendanceSchema>
