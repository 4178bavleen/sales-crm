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

export type CelebrationType = 'BIRTHDAY' | 'WORK_ANNIVERSARY'

export interface CalendarCelebrationItem {
  id: string
  userId: number
  name: string
  type: CelebrationType
  date: string
  daysUntil: number
  yearsCompleted: number | null
  avatarPath: string | null
  designation: string | null
  department: string | null
  roleName: string | null
}

function getTodayDateString(now: Date): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now)
  } catch {
    return now.toISOString().slice(0, 10)
  }
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function formatYearMonthDay(year: number, month: number, day: number): string {
  const safeDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day
  return `${year}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`
}

function diffDaysBetweenDateStrings(fromDateStr: string, toDateStr: string): number {
  const fromMs = parseDateOnly(fromDateStr).getTime()
  const toMs = parseDateOnly(toDateStr).getTime()
  return Math.round((toMs - fromMs) / 86_400_000)
}

interface CelebrationEmployeeRow {
  id: number
  name: string
  joiningDate: Date | null
  role: { name: string } | null
  employeeProfile: {
    dateOfBirth: Date | null
    avatarPath: string | null
    designationTitle: string | null
    designation: { name: string } | null
    department: { name: string } | null
  } | null
}

function buildCelebrations(
  employees: CelebrationEmployeeRow[],
  todayStr: string,
  targetYear: number,
  windowDays = 60,
): {
  upcomingCelebrations: CalendarCelebrationItem[]
  yearCelebrations: CalendarCelebrationItem[]
} {
  const todayYear = Number(todayStr.slice(0, 4))
  const upcomingCelebrations: CalendarCelebrationItem[] = []
  const yearCelebrations: CalendarCelebrationItem[] = []

  const pushNextUpcoming = (
    emp: CelebrationEmployeeRow,
    sourceDate: Date,
    type: CelebrationType,
  ) => {
    const srcYear = sourceDate.getUTCFullYear()
    const srcMonth = sourceDate.getUTCMonth() + 1
    const srcDay = sourceDate.getUTCDate()

    let occYear = todayYear
    let occDate = formatYearMonthDay(occYear, srcMonth, srcDay)
    if (occDate < todayStr) {
      occYear += 1
      occDate = formatYearMonthDay(occYear, srcMonth, srcDay)
    }

    if (type === 'WORK_ANNIVERSARY' && occYear <= srcYear) {
      return
    }

    const daysUntil = diffDaysBetweenDateStrings(todayStr, occDate)
    if (daysUntil < 0 || daysUntil > windowDays) return

    const designation =
      emp.employeeProfile?.designationTitle ||
      emp.employeeProfile?.designation?.name ||
      null

    upcomingCelebrations.push({
      id: `${type === 'BIRTHDAY' ? 'bday' : 'anniv'}-${emp.id}-${occDate}`,
      userId: emp.id,
      name: emp.name,
      type,
      date: occDate,
      daysUntil,
      yearsCompleted: type === 'WORK_ANNIVERSARY' ? occYear - srcYear : null,
      avatarPath: emp.employeeProfile?.avatarPath ?? null,
      designation,
      department: emp.employeeProfile?.department?.name ?? null,
      roleName: emp.role?.name ?? null,
    })
  }

  const pushForCalendarYearWindow = (
    emp: CelebrationEmployeeRow,
    sourceDate: Date,
    type: CelebrationType,
  ) => {
    const srcYear = sourceDate.getUTCFullYear()
    const srcMonth = sourceDate.getUTCMonth() + 1
    const srcDay = sourceDate.getUTCDate()

    const candidateYears = [targetYear - 1, targetYear, targetYear + 1]
    const windowStart = `${targetYear - 1}-12-24`
    const windowEnd = `${targetYear + 1}-01-07`

    for (const yr of candidateYears) {
      if (type === 'WORK_ANNIVERSARY' && yr <= srcYear) {
        continue
      }
      const occDate = formatYearMonthDay(yr, srcMonth, srcDay)
      if (occDate < windowStart || occDate > windowEnd) {
        continue
      }

      const designation =
        emp.employeeProfile?.designationTitle ||
        emp.employeeProfile?.designation?.name ||
        null

      yearCelebrations.push({
        id: `yr-${type === 'BIRTHDAY' ? 'bday' : 'anniv'}-${emp.id}-${occDate}`,
        userId: emp.id,
        name: emp.name,
        type,
        date: occDate,
        daysUntil: diffDaysBetweenDateStrings(todayStr, occDate),
        yearsCompleted: type === 'WORK_ANNIVERSARY' ? yr - srcYear : null,
        avatarPath: emp.employeeProfile?.avatarPath ?? null,
        designation,
        department: emp.employeeProfile?.department?.name ?? null,
        roleName: emp.role?.name ?? null,
      })
    }
  }

  for (const emp of employees) {
    const dob = emp.employeeProfile?.dateOfBirth
    if (dob) {
      pushNextUpcoming(emp, dob, 'BIRTHDAY')
      pushForCalendarYearWindow(emp, dob, 'BIRTHDAY')
    }
    if (emp.joiningDate) {
      pushNextUpcoming(emp, emp.joiningDate, 'WORK_ANNIVERSARY')
      pushForCalendarYearWindow(emp, emp.joiningDate, 'WORK_ANNIVERSARY')
    }
  }

  const sortCelebrations = (a: CalendarCelebrationItem, b: CalendarCelebrationItem) => {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil
    if (a.type !== b.type) return a.type === 'BIRTHDAY' ? -1 : 1
    return a.name.localeCompare(b.name)
  }

  upcomingCelebrations.sort(sortCelebrations)
  yearCelebrations.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date)
    if (a.type !== b.type) return a.type === 'BIRTHDAY' ? -1 : 1
    return a.name.localeCompare(b.name)
  })

  return { upcomingCelebrations, yearCelebrations }
}

export async function getCalendarOverviewForUser(
  userId: number,
  year?: number,
  month?: number,
) {
  const now = new Date()
  const todayStr = getTodayDateString(now)
  const targetYear = year ?? Number(todayStr.slice(0, 4))

  const yearStart = new Date(`${targetYear}-01-01T00:00:00.000Z`)
  const yearEnd = new Date(`${targetYear}-12-31T00:00:00.000Z`)

  const [yearEventsRaw, upcomingRaw, myApprovedLeavesRaw, celebrationUsersRaw] = await Promise.all([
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
    prisma.user.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        OR: [
          { joiningDate: { not: null } },
          { employeeProfile: { is: { dateOfBirth: { not: null } } } },
        ],
      },
      select: {
        id: true,
        name: true,
        joiningDate: true,
        role: { select: { name: true } },
        employeeProfile: {
          select: {
            dateOfBirth: true,
            avatarPath: true,
            designationTitle: true,
            designation: { select: { name: true } },
            department: { select: { name: true } },
          },
        },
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

  const { upcomingCelebrations, yearCelebrations } = buildCelebrations(
    celebrationUsersRaw,
    todayStr,
    targetYear,
    60,
  )

  return {
    year: targetYear,
    month: month ?? null,
    events: yearEvents,
    monthEvents,
    upcomingHolidays: upcomingRaw.map(serializeCalendarEvent),
    myApprovedLeaves,
    upcomingCelebrations,
    yearCelebrations,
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
