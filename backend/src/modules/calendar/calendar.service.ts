import { prisma } from '../../config/database.js'
import { AppError } from '../../common/errors/AppErrors.js'
import { logAudit } from '../audit/audit.service.js'
import { syncModulePermissions } from '../permission/permission.service.js'
import type { Prisma } from '../../generated/prisma/client.js'
import type {
  CalendarEventType,
  CreateCalendarEventInput,
  ListCalendarEventsInput,
  UpdateCalendarEventInput,
} from './calendar.validation.js'


export class CalendarServiceError extends AppError {
  constructor(message: string, statusCode = 400) {
    super(statusCode, message)
    this.name = 'CalendarServiceError'
  }
}

const calendarSelect = {
  id: true,
  title: true,
  date: true,
  endDate: true,
  type: true,
  isPaidHoliday: true,
  isOptional: true,
  description: true,
  color: true,
  createdById: true,
  updatedById: true,
  createdAt: true,
  updatedAt: true,
  createdBy: {
    select: { id: true, name: true, email: true },
  },
} satisfies Prisma.CalendarEventSelect

function parseDateOnly(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`)
}

function formatDateOnly(value?: Date | null): string | null {
  if (!value) return null
  return value.toISOString().slice(0, 10)
}

function serializeCalendarEvent(record: any) {
  return {
    id: record.id,
    title: record.title,
    date: formatDateOnly(record.date)!,
    endDate: formatDateOnly(record.endDate),
    type: record.type as CalendarEventType,
    isPaidHoliday: Boolean(record.isPaidHoliday),
    isOptional: Boolean(record.isOptional),
    description: record.description ?? null,
    color: record.color ?? null,
    createdById: record.createdById ?? null,
    createdBy: record.createdBy ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  }
}

/**
 * Ensures `calendar.view` (all roles by default) and `calendar.manage` (ADMIN by default)
 * exist in the RBAC database without overwriting manual role edits on restart.
 */
export async function ensureCalendarPermissions(): Promise<void> {
  try {
    const definitions = [
      ['calendar.view', 'View company calendar, holidays, and events'],
      ['calendar.manage', 'Create, edit, and delete company holidays and calendar events'],
    ] as const

    const { newlyCreatedPermissions } = await syncModulePermissions(definitions)
    const viewPerm = newlyCreatedPermissions.find((p) => p.code === 'calendar.view')
    if (viewPerm) {
      const nonAdminRoles = await prisma.role.findMany({
        where: { name: { not: 'ADMIN' } },
        select: { id: true },
      })
      if (nonAdminRoles.length > 0) {
        await prisma.rolePermission.createMany({
          data: nonAdminRoles.map((r) => ({
            roleId: r.id,
            permissionId: viewPerm.id,
          })),
          skipDuplicates: true,
        })
      }
    }
  } catch (err) {
    console.warn('Could not auto-seed calendar permissions:', err)
  }
}
     
function buildPeriodRange(year?: number, month?: number) {
  if (!year && !month) return null
  const targetYear = year ?? new Date().getUTCFullYear()
  if (month) {
    const mm = String(month).padStart(2, '0')
    const days = new Date(Date.UTC(targetYear, month, 0)).getUTCDate()
    return {
      start: new Date(`${targetYear}-${mm}-01T00:00:00.000Z`),
      end: new Date(`${targetYear}-${mm}-${String(days).padStart(2, '0')}T00:00:00.000Z`),
    }
  }
  return {
    start: new Date(`${targetYear}-01-01T00:00:00.000Z`),
    end: new Date(`${targetYear}-12-31T00:00:00.000Z`),
  }
}

export async function listCalendarEvents(filters: ListCalendarEventsInput) {
  const where: Prisma.CalendarEventWhereInput = {}

  if (filters.type && filters.type !== 'ALL') {
    where.type = filters.type
  }

  if (filters.search?.trim()) {
    const q = filters.search.trim()
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
    ]
  }

  const range = buildPeriodRange(filters.year, filters.month)
  if (range) {
    where.AND = [
      {
        OR: [
          { date: { gte: range.start, lte: range.end } },
          {
            AND: [
              { date: { lte: range.end } },
              { endDate: { gte: range.start } },
            ],
          },
        ],
      },
    ]
  }

  const rows = await prisma.calendarEvent.findMany({
    where,
    orderBy: [{ date: 'asc' }, { id: 'asc' }],
    select: calendarSelect,
  })

  const events = rows.map(serializeCalendarEvent)
  const todayStr = new Date().toISOString().slice(0, 10)

  const summary = {
    total: events.length,
    publicHolidays: events.filter((e) => e.type === 'PUBLIC_HOLIDAY').length,
    companyHolidays: events.filter((e) => e.type === 'COMPANY_HOLIDAY').length,
    optionalHolidays: events.filter((e) => e.type === 'OPTIONAL_HOLIDAY').length,
    companyEvents: events.filter((e) => e.type === 'COMPANY_EVENT').length,
    upcomingCount: events.filter((e) => (e.endDate ?? e.date) >= todayStr).length,
  }

  return { events, summary }
}

export async function getCalendarOverviewForUser(
  userId: number,
  year?: number,
  month?: number,
) {
  const now = new Date()
  const targetYear = year ?? now.getUTCFullYear()
  const todayStr = now.toISOString().slice(0, 10)

  const yearStart = new Date(`${targetYear}-01-01T00:00:00.000Z`)
  const yearEnd = new Date(`${targetYear}-12-31T00:00:00.000Z`)

  const [yearEventsRaw, upcomingRaw, myApprovedLeavesRaw] = await Promise.all([
    prisma.calendarEvent.findMany({
      where: {
        OR: [
          { date: { gte: yearStart, lte: yearEnd } },
          { AND: [{ date: { lte: yearEnd } }, { endDate: { gte: yearStart } }] },
        ],
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
      select: calendarSelect,
    }),
    prisma.calendarEvent.findMany({
      where: {
        OR: [
          { date: { gte: parseDateOnly(todayStr) } },
          { endDate: { gte: parseDateOnly(todayStr) } },
        ],
      },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
      take: 10,
      select: calendarSelect,
    }),
    prisma.leaveRequest.findMany({
      where: {
        userId,
        status: 'APPROVED',
        startDate: { lte: yearEnd },
        endDate: { gte: yearStart },
      },
      orderBy: { startDate: 'asc' },
      select: {
        id: true,
        leaveType: true,
        startDate: true,
        endDate: true,
        totalDays: true,
        isLwp: true,
        reason: true,
        policy: { select: { name: true, isPaid: true } },
      },
    }),
  ])

  const yearEvents = yearEventsRaw.map(serializeCalendarEvent)
  const monthPrefix = month ? `${targetYear}-${String(month).padStart(2, '0')}` : null
  const monthEvents = monthPrefix
    ? yearEvents.filter((e) => {
        const end = e.endDate ?? e.date
        const mStart = `${monthPrefix}-01`
        const days = new Date(Date.UTC(targetYear, month!, 0)).getUTCDate()
        const mEnd = `${monthPrefix}-${String(days).padStart(2, '0')}`
        return e.date <= mEnd && end >= mStart
      })
    : yearEvents

  const myApprovedLeaves = myApprovedLeavesRaw.map((lv) => ({
    id: lv.id,
    leaveType: lv.leaveType,
    policyName: lv.policy?.name ?? lv.leaveType,
    startDate: formatDateOnly(lv.startDate)!,
    endDate: formatDateOnly(lv.endDate)!,
    totalDays: Number(lv.totalDays ?? 1),
    isLwp: Boolean(lv.isLwp),
    reason: lv.reason ?? null,
  }))

  return {
    year: targetYear,
    month: month ?? null,
    events: yearEvents,
    monthEvents,
    upcomingHolidays: upcomingRaw.map(serializeCalendarEvent),
    myApprovedLeaves,
  }
}

export async function createCalendarEvent(input: CreateCalendarEventInput, actorId: number) {
  const startDate = parseDateOnly(input.date)
  const endDate = input.endDate ? parseDateOnly(input.endDate) : null

  if (endDate && endDate < startDate) {
    throw new CalendarServiceError('End date cannot be before start date', 400)
  }

  const created = await prisma.calendarEvent.create({
    data: {
      title: input.title.trim(),
      date: startDate,
      endDate,
      type: input.type,
      isPaidHoliday: input.type === 'COMPANY_EVENT' ? false : input.isPaidHoliday,
      isOptional: input.type === 'OPTIONAL_HOLIDAY' ? true : input.isOptional,
      description: input.description?.trim() || null,
      color: input.color?.trim() || null,
      createdById: actorId,
      updatedById: actorId,
    },
    select: calendarSelect,
  })

  await logAudit({
    actorId,
    action: 'CREATE',
    entityType: 'CALENDAR_EVENT',
    entityId: created.id,
    after: {
      title: created.title,
      date: formatDateOnly(created.date),
      endDate: formatDateOnly(created.endDate),
      type: created.type,
    },
  })

  return serializeCalendarEvent(created)
}

export async function updateCalendarEvent(
  id: number,
  input: UpdateCalendarEventInput,
  actorId: number,
) {
  const existing = await prisma.calendarEvent.findUnique({
    where: { id },
    select: calendarSelect,
  })
  if (!existing) {
    throw new CalendarServiceError('Calendar event not found', 404)
  }

  const nextStart = input.date ? parseDateOnly(input.date) : existing.date
  const nextEnd =
    input.endDate !== undefined
      ? input.endDate
        ? parseDateOnly(input.endDate)
        : null
      : existing.endDate

  if (nextEnd && nextEnd < nextStart) {
    throw new CalendarServiceError('End date cannot be before start date', 400)
  }

  const nextType = input.type ?? existing.type
  const updated = await prisma.calendarEvent.update({
    where: { id },
    data: {
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.date !== undefined ? { date: nextStart } : {}),
      ...(input.endDate !== undefined ? { endDate: nextEnd } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.isPaidHoliday !== undefined ? { isPaidHoliday: input.isPaidHoliday } : {}),
      ...(input.isOptional !== undefined
        ? { isOptional: nextType === 'OPTIONAL_HOLIDAY' ? true : input.isOptional }
        : {}),
      ...(input.description !== undefined
        ? { description: input.description?.trim() || null }
        : {}),
      ...(input.color !== undefined ? { color: input.color?.trim() || null } : {}),
      updatedById: actorId,
    },
    select: calendarSelect,
  })

  await logAudit({
    actorId,
    action: 'UPDATE',
    entityType: 'CALENDAR_EVENT',
    entityId: id,
    before: {
      title: existing.title,
      date: formatDateOnly(existing.date),
      type: existing.type,
    },
    after: {
      title: updated.title,
      date: formatDateOnly(updated.date),
      type: updated.type,
    },
  })

  return serializeCalendarEvent(updated)
}

export async function deleteCalendarEvent(id: number, actorId: number) {
  const existing = await prisma.calendarEvent.findUnique({
    where: { id },
    select: { id: true, title: true, date: true, type: true },
  })
  if (!existing) {
    throw new CalendarServiceError('Calendar event not found', 404)
  }

  await prisma.calendarEvent.delete({ where: { id } })

  await logAudit({
    actorId,
    action: 'DELETE',
    entityType: 'CALENDAR_EVENT',
    entityId: id,
    before: {
      title: existing.title,
      date: formatDateOnly(existing.date),
      type: existing.type,
    },
  })

  return { id, deleted: true }
}

export async function seedStandardHolidays(year: number, actorId: number) {
  const templates: Array<{
    monthDay: string
    title: string
    type: CalendarEventType
    description: string
  }> = [
    {
      monthDay: '01-01',
      title: "New Year's Day",
      type: 'PUBLIC_HOLIDAY',
      description: 'New Year public holiday',
    },
    {
      monthDay: '01-26',
      title: 'Republic Day',
      type: 'PUBLIC_HOLIDAY',
      description: 'National holiday — Republic Day of India',
    },
    {
      monthDay: '05-01',
      title: 'International Workers Day (May Day)',
      type: 'PUBLIC_HOLIDAY',
      description: 'Labour / May Day holiday',
    },
    {
      monthDay: '08-15',
      title: 'Independence Day',
      type: 'PUBLIC_HOLIDAY',
      description: 'National holiday — Independence Day of India',
    },
    {
      monthDay: '10-02',
      title: 'Gandhi Jayanti',
      type: 'PUBLIC_HOLIDAY',
      description: 'National holiday — Mahatma Gandhi Jayanti',
    },
    {
      monthDay: '12-25',
      title: 'Christmas Day',
      type: 'PUBLIC_HOLIDAY',
      description: 'Christmas public holiday',
    },
  ]

  const yearStart = parseDateOnly(`${year}-01-01`)
  const yearEnd = parseDateOnly(`${year}-12-31`)

  const existing = await prisma.calendarEvent.findMany({
    where: { date: { gte: yearStart, lte: yearEnd } },
    select: { date: true, title: true },
  })

  const existingDates = new Set(existing.map((e) => formatDateOnly(e.date)))
  const createdEvents: any[] = []

  for (const tpl of templates) {
    const dateStr = `${year}-${tpl.monthDay}`
    if (existingDates.has(dateStr)) continue

    const created = await prisma.calendarEvent.create({
      data: {
        title: tpl.title,
        date: parseDateOnly(dateStr),
        type: tpl.type,
        isPaidHoliday: true,
        isOptional: false,
        description: tpl.description,
        createdById: actorId,
        updatedById: actorId,
      },
      select: calendarSelect,
    })
    createdEvents.push(serializeCalendarEvent(created))
  }

  if (createdEvents.length > 0) {
    await logAudit({
      actorId,
      action: 'SEED_STANDARD_HOLIDAYS',
      entityType: 'CALENDAR_EVENT',
      entityId: createdEvents[0].id,
      after: { year, createdCount: createdEvents.length },
    })
  }

  return {
    year,
    createdCount: createdEvents.length,
    skippedCount: templates.length - createdEvents.length,
    createdEvents,
  }
}
