import { prisma } from '../../config/database.js'
import type { DashboardOverviewQuery, DashboardPeriod } from './dashboard.validation.js'

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

function toUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`)
}

function toUtcEndOfDay(dateStr: string): Date {
  return new Date(`${dateStr}T23:59:59.999Z`)
}

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function formatTime(value: Date | null): string | null {
  if (!value) return null
  const hour = String(value.getUTCHours()).padStart(2, '0')
  const minute = String(value.getUTCMinutes()).padStart(2, '0')
  return `${hour}:${minute}`
}

function formatShortDayLabel(dateStr: string): string {
  const parts = dateStr.split('-').map(Number)
  if (parts.length !== 3) return dateStr
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
  return `${String(parts[2]).padStart(2, '0')} ${MONTH_SHORT[dt.getUTCMonth()]}`
}

function addDays(dateStr: string, delta: number): string {
  const d = toUtcDate(dateStr)
  d.setUTCDate(d.getUTCDate() + delta)
  return formatUtcDate(d)
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

function countElapsedWorkingDays(
  startStr: string,
  endStr: string,
  holidayDates: Set<string>,
): number {
  let count = 0
  let cur = startStr
  let guard = 0
  while (cur <= endStr && guard < 366) {
    const dayOfWeek = toUtcDate(cur).getUTCDay() // 0 = Sun, 6 = Sat
    if (dayOfWeek !== 0 && dayOfWeek !== 6 && !holidayDates.has(cur)) {
      count += 1
    }
    cur = addDays(cur, 1)
    guard += 1
  }
  return Math.max(1, count)
}

function resolvePeriodRange(period: DashboardPeriod, todayStr: string, monthStartStr: string, evalEndStr: string) {
  if (period === 'today') {
    return {
      startStr: todayStr,
      endStr: todayStr,
      startDate: toUtcDate(todayStr),
      endDate: toUtcDate(todayStr),
      startTs: toUtcDate(todayStr),
      endTs: toUtcEndOfDay(todayStr),
      trendDays: 1,
      label: 'Today',
    }
  }
  if (period === 'last_7_days') {
    const startStr = addDays(todayStr, -6)
    return {
      startStr,
      endStr: todayStr,
      startDate: toUtcDate(startStr),
      endDate: toUtcDate(todayStr),
      startTs: toUtcDate(startStr),
      endTs: toUtcEndOfDay(todayStr),
      trendDays: 7,
      label: 'Last 7 Days',
    }
  }
  if (period === 'all') {
    return {
      startStr: null as string | null,
      endStr: todayStr,
      startDate: null as Date | null,
      endDate: toUtcDate(todayStr),
      startTs: null as Date | null,
      endTs: toUtcEndOfDay(todayStr),
      trendDays: 14,
      label: 'All Time',
    }
  }
  // this_month
  const [, mStr, yStr] = [0, Number(monthStartStr.slice(5, 7)), Number(monthStartStr.slice(0, 4))]
  return {
    startStr: monthStartStr,
    endStr: evalEndStr,
    startDate: toUtcDate(monthStartStr),
    endDate: toUtcDate(evalEndStr),
    startTs: toUtcDate(monthStartStr),
    endTs: toUtcEndOfDay(evalEndStr),
    trendDays: 14,
    label: `${MONTH_SHORT[mStr - 1]} ${yStr}`,
  }
}

export async function getHrmsDashboardOverview(query: DashboardOverviewQuery) {
  const period: DashboardPeriod = query.period ?? 'this_month'
  const now = new Date()
  const todayStr = query.date ?? formatUtcDate(now)
  const [todayYear, todayMonth] = todayStr.split('-').map(Number)
  const payMonth = query.month ?? todayMonth
  const payYear = query.year ?? todayYear

  const todayDate = toUtcDate(todayStr)
  const monthStartStr = `${payYear}-${String(payMonth).padStart(2, '0')}-01`
  const daysInMonth = new Date(Date.UTC(payYear, payMonth, 0)).getUTCDate()
  const monthEndStr = `${payYear}-${String(payMonth).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`

  const evalEndStr = todayStr < monthEndStr && todayStr >= monthStartStr ? todayStr : monthEndStr
  const periodRange = resolvePeriodRange(period, todayStr, monthStartStr, evalEndStr)

  const trendStartStr = addDays(todayStr, -(periodRange.trendDays - 1))
  const trendStartDate = toUtcDate(trendStartStr)

  // Last 6 months (month, year) pairs ending at (payYear, payMonth)
  const sixMonths: Array<{ month: number; year: number; label: string }> = []
  for (let offset = 5; offset >= 0; offset -= 1) {
    const dt = new Date(Date.UTC(payYear, payMonth - 1 - offset, 1))
    const m = dt.getUTCMonth() + 1
    const y = dt.getUTCFullYear()
    sixMonths.push({
      month: m,
      year: y,
      label: `${MONTH_SHORT[m - 1]} ${String(y).slice(-2)}`,
    })
  }

  const periodAttDateFilter = periodRange.startDate
    ? { gte: periodRange.startDate, lte: periodRange.endDate }
    : { lte: periodRange.endDate }

  const periodTsFilter = periodRange.startTs
    ? { gte: periodRange.startTs, lte: periodRange.endTs }
    : { lte: periodRange.endTs }

  const [
    employees,
    departments,
    attendanceWindow,
    periodAttendanceRows,
    periodHolidayEvents,
    pendingLeaveRows,
    pendingLeaveCount,
    onLeaveTodayRows,
    approvedPeriodLeaves,
    salarySlipsWindow,
    allTimeSalarySlips,
    pendingSlipRequestsCount,
    docStatusCounts,
    pendingDocRows,
    activeRequirementsCount,
    offerLetterRows,
    allTaskRows,
    periodActivities,
    periodCompletedMeetings,
  ] = await Promise.all([
    prisma.user.findMany({
      where: { deletedAt: null },
      orderBy: [{ joiningDate: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        joiningDate: true,
        createdAt: true,
        role: { select: { id: true, name: true } },
        employeeProfile: {
          select: {
            employeeCode: true,
            designationTitle: true,
            employmentType: true,
            employmentStatus: true,
            workLocation: true,
            avatarPath: true,
            salary: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.hrDepartment.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
    prisma.attendance.findMany({
      where: {
        date: { gte: trendStartDate, lte: todayDate },
        user: { deletedAt: null },
      },
      orderBy: [{ date: 'desc' }, { checkIn: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        userId: true,
        date: true,
        checkIn: true,
        checkOut: true,
        status: true,
        workingMinutes: true,
        notes: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            employeeProfile: {
              select: {
                employeeCode: true,
                avatarPath: true,
                department: { select: { name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.attendance.findMany({
      where: {
        date: periodAttDateFilter,
        user: { deletedAt: null },
      },
      select: {
        userId: true,
        date: true,
        status: true,
      },
    }),
    prisma.calendarEvent.findMany({
      where: {
        type: { in: ['PUBLIC_HOLIDAY', 'COMPANY_HOLIDAY'] },
        date: { lte: periodRange.endDate },
        ...(periodRange.startDate
          ? { OR: [{ endDate: null }, { endDate: { gte: periodRange.startDate } }] }
          : {}),
      },
      select: { date: true, endDate: true },
    }),
    prisma.leaveRequest.findMany({
      where: { status: 'PENDING', user: { deletedAt: null } },
      orderBy: [{ startDate: 'asc' }, { createdAt: 'desc' }],
      take: 8,
      select: {
        id: true,
        userId: true,
        leaveType: true,
        startDate: true,
        endDate: true,
        totalDays: true,
        paidDays: true,
        lwpDays: true,
        isLwp: true,
        reason: true,
        createdAt: true,
        policy: { select: { name: true, code: true } },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            employeeProfile: {
              select: {
                employeeCode: true,
                avatarPath: true,
                department: { select: { name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.leaveRequest.count({
      where: { status: 'PENDING', user: { deletedAt: null } },
    }),
    prisma.leaveRequest.findMany({
      where: {
        status: 'APPROVED',
        startDate: { lte: todayDate },
        endDate: { gte: todayDate },
        user: { deletedAt: null },
      },
      orderBy: { startDate: 'asc' },
      select: {
        id: true,
        userId: true,
        leaveType: true,
        startDate: true,
        endDate: true,
        totalDays: true,
        isLwp: true,
        policy: { select: { name: true } },
        user: {
          select: {
            id: true,
            name: true,
            employeeProfile: {
              select: {
                employeeCode: true,
                avatarPath: true,
                department: { select: { name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.leaveRequest.findMany({
      where: {
        status: 'APPROVED',
        ...(periodRange.startDate
          ? {
              startDate: { lte: periodRange.endDate },
              endDate: { gte: periodRange.startDate },
            }
          : {}),
        user: { deletedAt: null },
      },
      select: {
        totalDays: true,
        isLwp: true,
        lwpDays: true,
      },
    }),
    prisma.salarySlip.findMany({
      where: {
        deletedAt: null,
        OR: sixMonths.map((m) => ({ payMonth: m.month, payYear: m.year })),
      },
      select: {
        payMonth: true,
        payYear: true,
        status: true,
        grossEarnings: true,
        totalDeductions: true,
        netPay: true,
      },
    }),
    period === 'all'
      ? prisma.salarySlip.findMany({
          where: { deletedAt: null },
          select: {
            status: true,
            grossEarnings: true,
            totalDeductions: true,
            netPay: true,
          },
        })
      : Promise.resolve([]),
    prisma.salarySlipRequest.count({
      where: { status: 'PENDING', employee: { deletedAt: null } },
    }),
    prisma.employeeDocument.groupBy({
      by: ['verificationStatus'],
      where: { user: { deletedAt: null } },
      _count: { _all: true },
    }),
    prisma.employeeDocument.findMany({
      where: { verificationStatus: 'PENDING', user: { deletedAt: null } },
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: {
        id: true,
        userId: true,
        type: true,
        name: true,
        fileName: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            name: true,
            employeeProfile: {
              select: {
                employeeCode: true,
                avatarPath: true,
                department: { select: { name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.employeeDocumentRequirement.count({
      where: { isActive: true },
    }),
    prisma.offerLetter.findMany({
      where: { deletedAt: null },
      select: { letterType: true, status: true },
    }),
    prisma.task.findMany({
      where: { assignedTo: { deletedAt: null } },
      orderBy: { dueAt: 'asc' },
      select: {
        id: true,
        title: true,
        assignedToId: true,
        completedById: true,
        dueAt: true,
        createdAt: true,
        completedAt: true,
        priority: true,
        status: true,
        assignedTo: {
          select: {
            id: true,
            name: true,
            employeeProfile: {
              select: {
                avatarPath: true,
                department: { select: { name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.activity.groupBy({
      by: ['performedById'],
      where: {
        occurredAt: periodTsFilter,
      },
      _count: { _all: true },
    }),
    prisma.meeting.findMany({
      where: {
        status: 'COMPLETED',
        startsAt: periodTsFilter,
      },
      select: {
        organizerId: true,
        participants: { select: { userId: true } },
      },
    }),
  ])

  // --- Workforce breakdown ---
  let activeEmployees = 0
  let inactiveEmployees = 0
  let newJoinersInPeriod = 0
  let totalConfiguredMonthlyPayroll = 0

  const statusCounts: Record<string, number> = {}
  const typeCounts: Record<string, number> = {
    FULL_TIME: 0,
    PART_TIME: 0,
    CONTRACT: 0,
    INTERN: 0,
  }
  const deptCounts = new Map<
    string,
    {
      departmentId: number | null
      name: string
      total: number
      active: number
      members: Array<{
        id: number
        name: string
        avatarPath: string | null
        designationTitle: string | null
        roleName: string | null
        isActive: boolean
      }>
    }
  >()

  for (const dept of departments) {
    deptCounts.set(`dept-${dept.id}`, {
      departmentId: dept.id,
      name: dept.name,
      total: 0,
      active: 0,
      members: [],
    })
  }

  for (const emp of employees) {
    if (emp.isActive) {
      activeEmployees += 1
      totalConfiguredMonthlyPayroll += Number(emp.employeeProfile?.salary ?? 0)
    } else {
      inactiveEmployees += 1
    }

    const joinRef = emp.joiningDate ?? emp.createdAt
    if (
      !periodRange.startTs ||
      (joinRef >= periodRange.startTs && joinRef <= periodRange.endTs)
    ) {
      newJoinersInPeriod += 1
    }

    const empStatus =
      emp.employeeProfile?.employmentStatus ?? (emp.isActive ? 'ACTIVE' : 'INACTIVE')
    statusCounts[empStatus] = (statusCounts[empStatus] ?? 0) + 1

    const empType = emp.employeeProfile?.employmentType ?? 'FULL_TIME'
    typeCounts[empType] = (typeCounts[empType] ?? 0) + 1

    const dept = emp.employeeProfile?.department
    const deptKey = dept ? `dept-${dept.id}` : 'unassigned'
    const existing = deptCounts.get(deptKey) ?? {
      departmentId: dept?.id ?? null,
      name: dept?.name ?? 'Unassigned',
      total: 0,
      active: 0,
      members: [],
    }
    existing.total += 1
    if (emp.isActive) existing.active += 1
    existing.members.push({
      id: emp.id,
      name: emp.name,
      avatarPath: emp.employeeProfile?.avatarPath ?? null,
      designationTitle:
        emp.employeeProfile?.designation?.name ??
        emp.employeeProfile?.designationTitle ??
        null,
      roleName: emp.role?.name ?? null,
      isActive: emp.isActive,
    })
    deptCounts.set(deptKey, existing)
  }

  const departmentHeadcount = Array.from(deptCounts.values())
    .filter((d) => d.total > 0 || d.departmentId !== null)
    .map((d) => ({
      ...d,
      members: d.members.sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => b.active - a.active || a.name.localeCompare(b.name))

  const recentEmployees = employees.slice(0, 8).map((emp) => ({
    id: emp.id,
    name: emp.name,
    email: emp.email,
    isActive: emp.isActive,
    joiningDate: emp.joiningDate ? formatUtcDate(emp.joiningDate) : null,
    roleName: emp.role?.name ?? null,
    employeeCode: emp.employeeProfile?.employeeCode ?? null,
    designationTitle:
      emp.employeeProfile?.designation?.name ??
      emp.employeeProfile?.designationTitle ??
      null,
    departmentName: emp.employeeProfile?.department?.name ?? null,
    employmentStatus:
      emp.employeeProfile?.employmentStatus ?? (emp.isActive ? 'ACTIVE' : 'INACTIVE'),
    employmentType: emp.employeeProfile?.employmentType ?? 'FULL_TIME',
    workLocation: emp.employeeProfile?.workLocation ?? null,
    avatarPath: emp.employeeProfile?.avatarPath ?? null,
  }))

  // --- Attendance Today, Period Summary & Trend ---
  const trendMap = new Map<
    string,
    {
      date: string
      label: string
      present: number
      late: number
      halfDay: number
      absent: number
      leave: number
      holiday: number
      weekend: number
      totalMarked: number
    }
  >()

  for (let i = periodRange.trendDays - 1; i >= 0; i -= 1) {
    const dStr = addDays(todayStr, -i)
    trendMap.set(dStr, {
      date: dStr,
      label: formatShortDayLabel(dStr),
      present: 0,
      late: 0,
      halfDay: 0,
      absent: 0,
      leave: 0,
      holiday: 0,
      weekend: 0,
      totalMarked: 0,
    })
  }

  const todayAttendanceRecords: typeof attendanceWindow = []
  for (const row of attendanceWindow) {
    const dStr = formatUtcDate(row.date)
    const bucket = trendMap.get(dStr)
    if (bucket) {
      bucket.totalMarked += 1
      if (row.status === 'PRESENT') bucket.present += 1
      else if (row.status === 'LATE') bucket.late += 1
      else if (row.status === 'HALF_DAY') bucket.halfDay += 1
      else if (row.status === 'ABSENT') bucket.absent += 1
      else if (row.status === 'LEAVE') bucket.leave += 1
      else if (row.status === 'HOLIDAY') bucket.holiday += 1
      else if (row.status === 'WEEKEND') bucket.weekend += 1
    }
    if (dStr === todayStr) {
      todayAttendanceRecords.push(row)
    }
  }

  const todayBucket = trendMap.get(todayStr)!
  const todayMarkedUsers = new Set(todayAttendanceRecords.map((r) => r.userId))
  const onLeaveUserIds = new Set(onLeaveTodayRows.map((l) => l.userId))
  let unrecordedOnLeaveToday = 0
  for (const uid of onLeaveUserIds) {
    if (!todayMarkedUsers.has(uid)) unrecordedOnLeaveToday += 1
  }

  const presentOrLateToday = todayBucket.present + todayBucket.late + todayBucket.halfDay
  const notMarkedToday = Math.max(
    0,
    activeEmployees - todayBucket.totalMarked - unrecordedOnLeaveToday,
  )
  const attendanceRateToday =
    activeEmployees > 0 ? Math.round((presentOrLateToday / activeEmployees) * 100) : 0

  // Period aggregate attendance
  let periodPresent = 0
  let periodLate = 0
  let periodHalfDay = 0
  let periodAbsent = 0
  const periodDistinctDates = new Set<string>()
  for (const row of periodAttendanceRows) {
    periodDistinctDates.add(formatUtcDate(row.date))
    if (row.status === 'PRESENT') periodPresent += 1
    else if (row.status === 'LATE') periodLate += 1
    else if (row.status === 'HALF_DAY') periodHalfDay += 1
    else if (row.status === 'ABSENT' || row.status === 'LEAVE') periodAbsent += 1
  }
  const periodMarked = periodAttendanceRows.length
  const periodPresentOrLate = periodPresent + periodLate + periodHalfDay
  const periodAttendanceRate =
    period === 'today'
      ? attendanceRateToday
      : periodMarked > 0
      ? Math.round((periodPresentOrLate / periodMarked) * 100)
      : 0

  const todayCheckIns = todayAttendanceRecords.slice(0, 8).map((r) => ({
    id: r.id,
    userId: r.userId,
    userName: r.user.name,
    employeeCode: r.user.employeeProfile?.employeeCode ?? null,
    departmentName: r.user.employeeProfile?.department?.name ?? null,
    avatarPath: r.user.employeeProfile?.avatarPath ?? null,
    status: r.status,
    checkIn: formatTime(r.checkIn),
    checkOut: formatTime(r.checkOut),
    workingMinutes: r.workingMinutes,
    notes: r.notes,
  }))

  // --- Leaves Summary ---
  const approvedPeriodDays = approvedPeriodLeaves.reduce(
    (sum, item) => sum + Number(item.totalDays ?? 0),
    0,
  )
  const lwpRequestsInPeriod = approvedPeriodLeaves.filter((item) => item.isLwp).length

  const pendingLeaveRequests = pendingLeaveRows.map((lv) => ({
    id: lv.id,
    userId: lv.userId,
    userName: lv.user.name,
    employeeCode: lv.user.employeeProfile?.employeeCode ?? null,
    departmentName: lv.user.employeeProfile?.department?.name ?? null,
    avatarPath: lv.user.employeeProfile?.avatarPath ?? null,
    leaveType: lv.leaveType,
    policyName: lv.policy?.name ?? lv.leaveType,
    startDate: formatUtcDate(lv.startDate),
    endDate: formatUtcDate(lv.endDate),
    totalDays: Number(lv.totalDays ?? 0),
    isLwp: lv.isLwp,
    lwpDays: Number(lv.lwpDays ?? 0),
    reason: lv.reason,
    createdAt: lv.createdAt.toISOString(),
  }))

  const onLeaveToday = onLeaveTodayRows.map((lv) => ({
    id: lv.id,
    userId: lv.userId,
    userName: lv.user.name,
    employeeCode: lv.user.employeeProfile?.employeeCode ?? null,
    departmentName: lv.user.employeeProfile?.department?.name ?? null,
    avatarPath: lv.user.employeeProfile?.avatarPath ?? null,
    leaveType: lv.leaveType,
    policyName: lv.policy?.name ?? lv.leaveType,
    startDate: formatUtcDate(lv.startDate),
    endDate: formatUtcDate(lv.endDate),
    totalDays: Number(lv.totalDays ?? 0),
  }))

  // --- Tasks Summary (scoped to period) ---
  const isInPeriodRange = (dt: Date | null | undefined): boolean => {
    if (!dt) return false
    if (!periodRange.startTs) return dt <= periodRange.endTs
    return dt >= periodRange.startTs && dt <= periodRange.endTs
  }

  const scopedTaskRows =
    period === 'all'
      ? allTaskRows
      : allTaskRows.filter(
          (t) =>
            isInPeriodRange(t.dueAt) ||
            isInPeriodRange(t.createdAt) ||
            isInPeriodRange(t.completedAt),
        )

  let openTasks = 0
  let inProgressTasks = 0
  let completedTasks = 0
  let cancelledTasks = 0
  let overdueTasks = 0
  let dueTodayTasks = 0
  let completedInPeriodTasks = 0

  const upcomingOpenTasks: Array<{
    id: number
    title: string
    dueAt: string
    priority: string
    status: string
    assignedToId: number
    assignedToName: string
    assignedToAvatar: string | null
    departmentName: string | null
    isOverdue: boolean
  }> = []

  for (const t of scopedTaskRows) {
    if (t.status === 'OPEN') openTasks += 1
    else if (t.status === 'IN_PROGRESS') inProgressTasks += 1
    else if (t.status === 'COMPLETED') completedTasks += 1
    else if (t.status === 'CANCELLED') cancelledTasks += 1

    const isActiveTask = t.status === 'OPEN' || t.status === 'IN_PROGRESS'
    const dueStr = formatUtcDate(t.dueAt)
    const isOverdue = isActiveTask && t.dueAt < todayDate
    if (isOverdue) overdueTasks += 1
    if (isActiveTask && dueStr === todayStr) dueTodayTasks += 1
    if (t.status === 'COMPLETED' && isInPeriodRange(t.completedAt)) {
      completedInPeriodTasks += 1
    }

    if (isActiveTask && upcomingOpenTasks.length < 8) {
      upcomingOpenTasks.push({
        id: t.id,
        title: t.title,
        dueAt: t.dueAt.toISOString(),
        priority: t.priority,
        status: t.status,
        assignedToId: t.assignedToId,
        assignedToName: t.assignedTo.name,
        assignedToAvatar: t.assignedTo.employeeProfile?.avatarPath ?? null,
        departmentName: t.assignedTo.employeeProfile?.department?.name ?? null,
        isOverdue,
      })
    }
  }

  // --- Best Performer Scoring (Scoped to selected period, 0–100 pts) ---
  const holidayDatesInEval = new Set<string>()
  for (const h of periodHolidayEvents) {
    const startH = formatUtcDate(h.date)
    const endH = h.endDate ? formatUtcDate(h.endDate) : startH
    let cur = startH
    let guard = 0
    while (cur <= endH && guard < 366) {
      holidayDatesInEval.add(cur)
      cur = addDays(cur, 1)
      guard += 1
    }
  }

  const elapsedWorkingDays =
    period === 'today'
      ? 1
      : period === 'all'
      ? Math.max(
          periodDistinctDates.size,
          countElapsedWorkingDays(monthStartStr, evalEndStr, holidayDatesInEval),
        )
      : countElapsedWorkingDays(
          periodRange.startStr ?? monthStartStr,
          periodRange.endStr,
          holidayDatesInEval,
        )

  const attByUser = new Map<
    number,
    { present: number; late: number; halfDay: number; absent: number }
  >()
  for (const a of periodAttendanceRows) {
    const rec = attByUser.get(a.userId) ?? { present: 0, late: 0, halfDay: 0, absent: 0 }
    if (a.status === 'PRESENT') rec.present += 1
    else if (a.status === 'LATE') rec.late += 1
    else if (a.status === 'HALF_DAY') rec.halfDay += 1
    else if (a.status === 'ABSENT') rec.absent += 1
    attByUser.set(a.userId, rec)
  }

  const taskStatsByUser = new Map<
    number,
    { completed: number; onTime: number; active: number; overdue: number }
  >()
  for (const t of scopedTaskRows) {
    if (t.status === 'OPEN' || t.status === 'IN_PROGRESS') {
      const rec = taskStatsByUser.get(t.assignedToId) ?? {
        completed: 0,
        onTime: 0,
        active: 0,
        overdue: 0,
      }
      rec.active += 1
      if (t.dueAt < todayDate) rec.overdue += 1
      taskStatsByUser.set(t.assignedToId, rec)
    } else if (t.status === 'COMPLETED' && isInPeriodRange(t.completedAt)) {
      const ownerUid = t.completedById ?? t.assignedToId
      const rec = taskStatsByUser.get(ownerUid) ?? {
        completed: 0,
        onTime: 0,
        active: 0,
        overdue: 0,
      }
      rec.completed += 1
      if (t.completedAt && t.completedAt <= t.dueAt) rec.onTime += 1
      taskStatsByUser.set(ownerUid, rec)
    }
  }

  const activityByUser = new Map<number, number>()
  for (const act of periodActivities) {
    activityByUser.set(act.performedById, Number(act._count._all))
  }

  const meetingsByUser = new Map<number, number>()
  for (const m of periodCompletedMeetings) {
    const rawIds = [m.organizerId, ...m.participants.map((p) => p.userId)]
    const participants = new Set<number>(
      rawIds.filter((uid): uid is number => typeof uid === 'number'),
    )
    for (const uid of participants) {
      meetingsByUser.set(uid, (meetingsByUser.get(uid) ?? 0) + 1)
    }
  }

  const nonAdminActive = employees.filter((e) => e.isActive && e.role?.name !== 'ADMIN')
  const candidatePool =
    nonAdminActive.length > 0 ? nonAdminActive : employees.filter((e) => e.isActive)

  const rankedPerformers = candidatePool
    .map((emp) => {
      const att = attByUser.get(emp.id) ?? { present: 0, late: 0, halfDay: 0, absent: 0 }
      const effectiveDays = att.present + att.late + att.halfDay * 0.5
      const consistencyPts =
        effectiveDays > 0 ? Math.min(1, effectiveDays / elapsedWorkingDays) * 30 : 0
      const punctualityDenom = att.present + att.late
      const punctualityPts = punctualityDenom > 0 ? (att.present / punctualityDenom) * 15 : 0
      const attendanceScore = clamp(
        Math.round(consistencyPts + punctualityPts),
        0,
        45,
      )

      const tStats = taskStatsByUser.get(emp.id) ?? {
        completed: 0,
        onTime: 0,
        active: 0,
        overdue: 0,
      }
      const completionRatePts =
        tStats.completed > 0
          ? (tStats.completed / (tStats.completed + tStats.active)) * 15
          : 0
      const volumePts = Math.min(15, tStats.completed * 3)
      const onTimePts = tStats.completed > 0 ? (tStats.onTime / tStats.completed) * 10 : 0
      const taskScore = clamp(
        Math.round(completionRatePts + volumePts + onTimePts),
        0,
        40,
      )

      const activitiesCount = activityByUser.get(emp.id) ?? 0
      const meetingsCount = meetingsByUser.get(emp.id) ?? 0
      const engagementScore = Math.min(15, activitiesCount * 1 + meetingsCount * 2)

      const totalScore = attendanceScore + taskScore + engagementScore

      return {
        userId: emp.id,
        name: emp.name,
        employeeCode: emp.employeeProfile?.employeeCode ?? null,
        departmentName: emp.employeeProfile?.department?.name ?? null,
        designationTitle:
          emp.employeeProfile?.designation?.name ??
          emp.employeeProfile?.designationTitle ??
          null,
        roleName: emp.role?.name ?? null,
        avatarPath: emp.employeeProfile?.avatarPath ?? null,
        totalScore,
        breakdown: {
          attendanceScore,
          taskScore,
          engagementScore,
        },
        metrics: {
          presentDays: att.present,
          lateDays: att.late,
          absentDays: att.absent,
          elapsedWorkingDays,
          completedTasks: tStats.completed,
          onTimeTasks: tStats.onTime,
          overdueTasks: tStats.overdue,
          activitiesCount,
          meetingsCount,
        },
      }
    })
    .sort(
      (a, b) =>
        b.totalScore - a.totalScore ||
        b.metrics.completedTasks - a.metrics.completedTasks ||
        b.metrics.presentDays - a.metrics.presentDays ||
        a.name.localeCompare(b.name),
    )

  const bestPerformer =
    rankedPerformers.length > 0 && rankedPerformers[0].totalScore > 0
      ? rankedPerformers[0]
      : null

  // --- Payroll Summary & 6-month Trend ---
  const payrollByMonth = new Map<
    string,
    {
      monthLabel: string
      payMonth: number
      payYear: number
      slipCount: number
      drafts: number
      issued: number
      paid: number
      cancelled: number
      totalGrossEarnings: number
      totalDeductions: number
      totalNetPay: number
    }
  >()

  for (const m of sixMonths) {
    payrollByMonth.set(`${m.year}-${m.month}`, {
      monthLabel: m.label,
      payMonth: m.month,
      payYear: m.year,
      slipCount: 0,
      drafts: 0,
      issued: 0,
      paid: 0,
      cancelled: 0,
      totalGrossEarnings: 0,
      totalDeductions: 0,
      totalNetPay: 0,
    })
  }

  for (const slip of salarySlipsWindow) {
    const entry = payrollByMonth.get(`${slip.payYear}-${slip.payMonth}`)
    if (!entry) continue
    entry.slipCount += 1
    if (slip.status === 'DRAFT') entry.drafts += 1
    else if (slip.status === 'ISSUED') entry.issued += 1
    else if (slip.status === 'PAID') entry.paid += 1
    else if (slip.status === 'CANCELLED') entry.cancelled += 1

    if (slip.status !== 'CANCELLED') {
      entry.totalGrossEarnings += Number(slip.grossEarnings ?? 0)
      entry.totalDeductions += Number(slip.totalDeductions ?? 0)
      entry.totalNetPay += Number(slip.netPay ?? 0)
    }
  }

  const payrollTrend = sixMonths.map((m) => {
    const row = payrollByMonth.get(`${m.year}-${m.month}`)!
    return {
      ...row,
      totalGrossEarnings: Math.round(row.totalGrossEarnings * 100) / 100,
      totalDeductions: Math.round(row.totalDeductions * 100) / 100,
      totalNetPay: Math.round(row.totalNetPay * 100) / 100,
    }
  })

  let payrollSummary = payrollTrend[payrollTrend.length - 1]
  if (period === 'all') {
    const allAgg = {
      monthLabel: 'All Time',
      payMonth,
      payYear,
      slipCount: 0,
      drafts: 0,
      issued: 0,
      paid: 0,
      cancelled: 0,
      totalGrossEarnings: 0,
      totalDeductions: 0,
      totalNetPay: 0,
    }
    for (const slip of allTimeSalarySlips) {
      allAgg.slipCount += 1
      if (slip.status === 'DRAFT') allAgg.drafts += 1
      else if (slip.status === 'ISSUED') allAgg.issued += 1
      else if (slip.status === 'PAID') allAgg.paid += 1
      else if (slip.status === 'CANCELLED') allAgg.cancelled += 1
      if (slip.status !== 'CANCELLED') {
        allAgg.totalGrossEarnings += Number(slip.grossEarnings ?? 0)
        allAgg.totalDeductions += Number(slip.totalDeductions ?? 0)
        allAgg.totalNetPay += Number(slip.netPay ?? 0)
      }
    }
    payrollSummary = {
      ...allAgg,
      totalGrossEarnings: Math.round(allAgg.totalGrossEarnings * 100) / 100,
      totalDeductions: Math.round(allAgg.totalDeductions * 100) / 100,
      totalNetPay: Math.round(allAgg.totalNetPay * 100) / 100,
    }
  }

  // --- Employee Documents ---
  const docSummary = {
    total: 0,
    pending: 0,
    verified: 0,
    rejected: 0,
    activeRequirements: activeRequirementsCount,
  }
  for (const row of docStatusCounts) {
    const c = Number(row._count._all)
    docSummary.total += c
    if (row.verificationStatus === 'PENDING') docSummary.pending = c
    else if (row.verificationStatus === 'VERIFIED') docSummary.verified = c
    else if (row.verificationStatus === 'REJECTED') docSummary.rejected = c
  }

  const pendingDocuments = pendingDocRows.map((doc) => ({
    id: doc.id,
    userId: doc.userId,
    userName: doc.user.name,
    employeeCode: doc.user.employeeProfile?.employeeCode ?? null,
    departmentName: doc.user.employeeProfile?.department?.name ?? null,
    avatarPath: doc.user.employeeProfile?.avatarPath ?? null,
    type: doc.type,
    name: doc.name,
    fileName: doc.fileName,
    createdAt: doc.createdAt.toISOString(),
  }))

  // --- Offer Letters ---
  const offerLetters = {
    total: offerLetterRows.length,
    drafts: 0,
    issued: 0,
    accepted: 0,
    declined: 0,
    revoked: 0,
    expired: 0,
    employeeOffers: 0,
    internOffers: 0,
    promotions: 0,
    salaryRevisions: 0,
  }

  for (const ol of offerLetterRows) {
    if (ol.status === 'DRAFT') offerLetters.drafts += 1
    else if (ol.status === 'ISSUED') offerLetters.issued += 1
    else if (ol.status === 'ACCEPTED') offerLetters.accepted += 1
    else if (ol.status === 'DECLINED') offerLetters.declined += 1
    else if (ol.status === 'REVOKED') offerLetters.revoked += 1
    else if (ol.status === 'EXPIRED') offerLetters.expired += 1

    if (ol.letterType === 'EMPLOYEE') offerLetters.employeeOffers += 1
    else if (ol.letterType === 'INTERN') offerLetters.internOffers += 1
    else if (ol.letterType === 'PROMOTION') offerLetters.promotions += 1
    else if (ol.letterType === 'SALARY_REVISION') offerLetters.salaryRevisions += 1
  }

  return {
    period,
    periodLabel: periodRange.label,
    todayDate: todayStr,
    payMonth,
    payYear,
    workforce: {
      totalEmployees: employees.length,
      activeEmployees,
      inactiveEmployees,
      newJoinersThisMonth: newJoinersInPeriod,
      departmentsCount: departments.length,
      totalConfiguredMonthlyPayroll: Math.round(totalConfiguredMonthlyPayroll * 100) / 100,
      employmentStatusBreakdown: statusCounts,
      employmentTypeBreakdown: typeCounts,
      departmentHeadcount,
      recentEmployees,
    },
    attendance: {
      today: {
        totalActiveEmployees: activeEmployees,
        present: todayBucket.present,
        late: todayBucket.late,
        halfDay: todayBucket.halfDay,
        absent: todayBucket.absent,
        leave: todayBucket.leave + unrecordedOnLeaveToday,
        holiday: todayBucket.holiday,
        weekend: todayBucket.weekend,
        markedCount: todayBucket.totalMarked,
        notMarked: notMarkedToday,
        attendanceRate: attendanceRateToday,
      },
      periodSummary: {
        present: periodPresent,
        late: periodLate,
        halfDay: periodHalfDay,
        absent: periodAbsent,
        markedCount: periodMarked,
        attendanceRate: periodAttendanceRate,
      },
      todayCheckIns,
      trend: Array.from(trendMap.values()),
    },
    leaves: {
      pendingCount: pendingLeaveCount,
      onLeaveTodayCount: onLeaveToday.length,
      approvedThisMonthDays: Math.round(approvedPeriodDays * 10) / 10,
      approvedPeriodCount: approvedPeriodLeaves.length,
      lwpRequestsThisMonth: lwpRequestsInPeriod,
      pendingRequests: pendingLeaveRequests,
      onLeaveToday,
    },
    tasks: {
      total: scopedTaskRows.length,
      open: openTasks,
      inProgress: inProgressTasks,
      completed: completedTasks,
      cancelled: cancelledTasks,
      overdue: overdueTasks,
      dueToday: dueTodayTasks,
      completedThisMonth: completedInPeriodTasks,
      upcomingOpenTasks,
    },
    performance: {
      periodLabel: periodRange.label,
      elapsedWorkingDays,
      excludesAdmin: nonAdminActive.length > 0,
      rubric: [
        {
          key: 'attendance',
          label: 'Attendance & Punctuality',
          maxPoints: 45,
          description:
            'Consistency vs elapsed working days (30) + on-time check-ins (15)',
        },
        {
          key: 'tasks',
          label: 'Task Execution & On-Time',
          maxPoints: 40,
          description:
            'Completion rate (15) + volume completed (15) + on-time delivery (10)',
        },
        {
          key: 'engagement',
          label: 'Engagement & Meetings',
          maxPoints: 15,
          description: 'Logged activities (1 pt each) + completed meetings (2 pts each)',
        },
      ],
      bestPerformer,
      topPerformers: rankedPerformers.filter((p) => p.totalScore > 0).slice(0, 5),
    },
    payroll: {
      ...payrollSummary,
      pendingSlipRequests: pendingSlipRequestsCount,
      totalConfiguredMonthlyPayroll: Math.round(totalConfiguredMonthlyPayroll * 100) / 100,
      trend: payrollTrend,
    },
    documents: {
      ...docSummary,
      pendingDocuments,
    },
    offerLetters,
  }
}
