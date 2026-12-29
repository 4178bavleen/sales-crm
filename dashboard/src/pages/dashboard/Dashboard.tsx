import { useEffect, useState, useMemo, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Users,
  UserCheck,
  CalendarCheck2,
  CalendarOff,
  Banknote,
  FileCheck2,
  ScrollText,
  DollarSign,
  Trophy,
  CheckSquare,
  Info,
  Calendar as CalendarIcon,
  CalendarClock,
  CalendarHeart,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  AlertCircle,
  ArrowUpRight,
  ExternalLink,
  Shield,
  History,
  Eye,
  CheckCircle2,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

import { fetchHrmsDashboardOverview, getLocalTodayIso } from "../../lib/dashboard";
import { fetchReportOverview, fetchRepPerformanceReport } from "../../lib/reports";
import { fetchLeads } from "../../lib/leads";
import { fetchMeetings } from "../../lib/meetings";
import { fetchUsers, roleLabel } from "../../lib/users";
import { fetchAttendance } from "../../lib/attendance";
import { fetchAllLeaves } from "../../lib/leaves";
import {
  CALENDAR_EVENT_TYPE_CONFIG,
  expandEventDates,
  fetchCalendarOverview,
  formatAnniversaryMilestone,
  formatCalendarDateLabel,
} from "../../lib/calendar";
import {
  fetchAuditLogs,
  getActionBadgeClass,
  formatAuditSummary,
  type AuditLogItem,
} from "../../lib/auditLogs";
import { formatMonthYear } from "../../lib/salarySlips";
import { request } from "../../lib/api";
import { ENDPOINTS } from "../../lib/endpoints";
import { getSession } from "../../lib/auth";

import type { HrmsDashboardOverview } from "../../types/dashboard";
import type {
  ReportOverviewData,
  RepPerformanceItem,
  ReportPeriod,
} from "../../types/reports";
import type { Lead } from "../../types/lead";
import type { MeetingItem } from "../../types/meeting";
import type { Task } from "../../types/task";
import type {
  CalendarCelebrationItem,
  CalendarHolidayEvent,
  CalendarMyLeave,
} from "../../types/calendar";

import Avatar from "../../components/ui/Avatar";
import CelebrationsCard from "../../components/ui/CelebrationsCard";
import CelebrationWishModal from "../../components/ui/CelebrationWishModal";
import AuditLogDetailDialog from "../../components/ui/AuditLogDetailDialog";
import StatCard from "../../components/ui/StatCard";

function formatCurrency(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val || 0);
}

function formatNumber(val: number): string {
  return new Intl.NumberFormat("en-IN").format(val || 0);
}

function formatDateKey(dateStr?: string | null): string {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return "";
    return d.toISOString().split("T")[0];
  } catch {
    return "";
  }
}

function formatShortDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const clean = dateStr.slice(0, 10);
  const parts = clean.split("-").map(Number);
  if (parts.length !== 3) return dateStr;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatEnumLabel(value?: string | null): string {
  if (!value) return "—";
  return value
    .toLowerCase()
    .split("_")
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");
}

const EMP_STATUS_BADGES: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PROBATION: "bg-amber-50 text-amber-700 border-amber-200",
  ON_LEAVE: "bg-sky-50 text-sky-700 border-sky-200",
  NOTICE_PERIOD: "bg-orange-50 text-orange-700 border-orange-200",
  RESIGNED: "bg-slate-100 text-slate-600 border-slate-200",
  TERMINATED: "bg-rose-50 text-rose-700 border-rose-200",
  INACTIVE: "bg-slate-100 text-slate-500 border-slate-200",
};

export default function Dashboard() {
  const navigate = useNavigate();
  const session = getSession();
  const isAdmin = session?.user?.role?.toUpperCase() === "ADMIN";

  const [period, setPeriod] = useState<ReportPeriod>("this_month");
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // HRMS + Workforce Overview
  const [hrms, setHrms] = useState<HrmsDashboardOverview | null>(null);

  // Sales Pulse & Workspace Data
  const [overview, setOverview] = useState<ReportOverviewData | null>(null);
  const [reps, setReps] = useState<RepPerformanceItem[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [holidays, setHolidays] = useState<CalendarHolidayEvent[]>([]);
  const [upcomingHolidays, setUpcomingHolidays] = useState<CalendarHolidayEvent[]>([]);
  const [upcomingCelebrations, setUpcomingCelebrations] = useState<CalendarCelebrationItem[]>([]);
  const [yearCelebrations, setYearCelebrations] = useState<CalendarCelebrationItem[]>([]);
  const [myLeaves, setMyLeaves] = useState<CalendarMyLeave[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  // Clean Unified Tabs
  const [hubTab, setHubTab] = useState<"EMPLOYEES" | "LEAVES" | "TASKS" | "PAYROLL">("EMPLOYEES");
  const [salesTab, setSalesTab] = useState<"TREND" | "LEADS" | "REPS">("TREND");
  const [showScoringRubric, setShowScoringRubric] = useState(false);

  // Calendar States
  const [currentCalendarMonth, setCurrentCalendarMonth] = useState<Date>(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;
  });
  const [agendaTab, setAgendaTab] = useState<"ALL" | "HOLIDAYS" | "MEETINGS" | "TASKS">("ALL");

  // Modals
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLogItem | null>(null);
  const [selectedCelebration, setSelectedCelebration] =
    useState<CalendarCelebrationItem | null>(null);

  const loadDashboardData = useCallback(
    async (showRefreshing = false) => {
      if (showRefreshing) setIsRefreshing(true);
      setError(null);

      const currentSession = getSession();
      const token = currentSession?.token;
      const adminUser = currentSession?.user?.role?.toUpperCase() === "ADMIN";

      try {
        const [
          hrmsRes,
          overviewRes,
          repsRes,
          leadsRes,
          meetingsRes,
          tasksRes,
          auditLogsRes,
          calendarRes,
        ] = await Promise.allSettled([
          fetchHrmsDashboardOverview({ period }),
          fetchReportOverview({ period }),
          fetchRepPerformanceReport({ period }),
          fetchLeads({ limit: 5 }),
          fetchMeetings({ limit: 30 }),
          request<{ items: Task[] }>(ENDPOINTS.tasks.list, {
            method: "GET",
            token,
          }),
          adminUser
            ? fetchAuditLogs({ limit: 5 })
            : Promise.resolve({ items: [] } as { items: AuditLogItem[] }),
          fetchCalendarOverview({
            year: new Date().getFullYear(),
            month: new Date().getMonth() + 1,
          }),
        ]);

        const fetchedTasks =
          tasksRes.status === "fulfilled" ? tasksRes.value.items || [] : [];

        if (hrmsRes.status === "fulfilled") {
          setHrms(hrmsRes.value);
        } else {
          const reasonMsg =
            hrmsRes.reason instanceof Error
              ? hrmsRes.reason.message
              : "Could not load workforce overview";
          const todayStr = getLocalTodayIso();
          const nowDate = new Date();
          const [fbUsers, fbAttendance, fbLeaves] = await Promise.allSettled([
            fetchUsers({ page: 1, limit: 100 }),
            fetchAttendance({ date: todayStr, limit: 100 }),
            fetchAllLeaves({ limit: 100 }),
          ]);

          if (fbUsers.status === "fulfilled") {
            const usersList = fbUsers.value.users || [];
            const totalEmp = fbUsers.value.pagination?.total || usersList.length;
            const activeEmp = usersList.filter((u) => u.isActive).length;
            const attRecords =
              fbAttendance.status === "fulfilled" ? fbAttendance.value.records || [] : [];
            const attSummary =
              fbAttendance.status === "fulfilled" ? fbAttendance.value.summary : undefined;
            const leaveRecords =
              fbLeaves.status === "fulfilled" ? fbLeaves.value.records || [] : [];

            const onLeaveTodayRows = leaveRecords.filter(
              (lv) =>
                lv.status === "APPROVED" &&
                lv.startDate.slice(0, 10) <= todayStr &&
                lv.endDate.slice(0, 10) >= todayStr
            );
            const pendingLeaveRows = leaveRecords.filter((lv) => lv.status === "PENDING");
            const presentCount = attSummary?.PRESENT ?? 0;
            const lateCount = attSummary?.LATE ?? 0;
            const halfDayCount = attSummary?.HALF_DAY ?? 0;
            const absentCount = (attSummary?.ABSENT ?? 0) + (attSummary?.LEAVE ?? 0);
            const markedCount = attSummary?.total ?? attRecords.length;
            const attendanceRate =
              activeEmp > 0
                ? Math.round(((presentCount + lateCount + halfDayCount) / activeEmp) * 100)
                : 0;

            setHrms({
              todayDate: todayStr,
              payMonth: nowDate.getMonth() + 1,
              payYear: nowDate.getFullYear(),
              workforce: {
                totalEmployees: totalEmp,
                activeEmployees: activeEmp,
                inactiveEmployees: Math.max(0, totalEmp - activeEmp),
                newJoinersThisMonth: 0,
                departmentsCount: 0,
                totalConfiguredMonthlyPayroll: 0,
                employmentStatusBreakdown: { ACTIVE: activeEmp },
                employmentTypeBreakdown: {
                  FULL_TIME: totalEmp,
                  PART_TIME: 0,
                  CONTRACT: 0,
                  INTERN: 0,
                },
                departmentHeadcount: [],
                recentEmployees: usersList.slice(0, 8).map((u) => ({
                  id: u.id,
                  name: u.name,
                  email: u.email,
                  isActive: u.isActive,
                  joiningDate: u.joiningDate ?? null,
                  roleName: u.role?.name ?? null,
                  employeeCode: null,
                  designationTitle: null,
                  departmentName: null,
                  employmentStatus: u.isActive ? "ACTIVE" : "INACTIVE",
                  employmentType: "FULL_TIME",
                  workLocation: null,
                  avatarPath: u.employeeProfile?.avatarPath ?? null,
                })),
              },
              attendance: {
                today: {
                  totalActiveEmployees: activeEmp,
                  present: presentCount,
                  late: lateCount,
                  halfDay: halfDayCount,
                  absent: absentCount,
                  leave: 0,
                  holiday: attSummary?.HOLIDAY ?? 0,
                  weekend: attSummary?.WEEKEND ?? 0,
                  markedCount,
                  notMarked: Math.max(0, activeEmp - markedCount),
                  attendanceRate,
                },
                todayCheckIns: attRecords.slice(0, 8).map((r) => ({
                  id: r.id,
                  userId: r.userId,
                  userName: r.user.name,
                  employeeCode: r.user.employeeProfile?.employeeCode ?? null,
                  departmentName: r.user.employeeProfile?.department?.name ?? null,
                  avatarPath: null,
                  status: r.status,
                  checkIn: r.checkIn,
                  checkOut: r.checkOut,
                  workingMinutes: r.workingMinutes,
                  notes: r.notes,
                })),
                trend: [],
              },
              leaves: {
                pendingCount: pendingLeaveRows.length,
                onLeaveTodayCount: onLeaveTodayRows.length,
                approvedThisMonthDays: 0,
                lwpRequestsThisMonth: 0,
                pendingRequests: pendingLeaveRows.slice(0, 8).map((lv) => ({
                  id: lv.id,
                  userId: lv.userId,
                  userName: lv.user.name,
                  employeeCode: lv.user.employeeProfile?.employeeCode ?? null,
                  departmentName: lv.user.employeeProfile?.department?.name ?? null,
                  avatarPath: null,
                  leaveType: lv.leaveType,
                  policyName: lv.leaveType,
                  startDate: lv.startDate.slice(0, 10),
                  endDate: lv.endDate.slice(0, 10),
                  totalDays: Number(lv.totalDays ?? 0),
                  isLwp: Boolean(lv.isLwp),
                  lwpDays: Number(lv.lwpDays ?? 0),
                  reason: lv.reason,
                  createdAt: lv.createdAt,
                })),
                onLeaveToday: onLeaveTodayRows.map((lv) => ({
                  id: lv.id,
                  userId: lv.userId,
                  userName: lv.user.name,
                  employeeCode: lv.user.employeeProfile?.employeeCode ?? null,
                  departmentName: lv.user.employeeProfile?.department?.name ?? null,
                  avatarPath: null,
                  leaveType: lv.leaveType,
                  policyName: lv.leaveType,
                  startDate: lv.startDate.slice(0, 10),
                  endDate: lv.endDate.slice(0, 10),
                  totalDays: Number(lv.totalDays ?? 0),
                })),
              },
              tasks: {
                total: fetchedTasks.length,
                open: fetchedTasks.filter((t) => t.status === "OPEN").length,
                inProgress: fetchedTasks.filter((t) => t.status === "IN_PROGRESS").length,
                completed: fetchedTasks.filter((t) => t.status === "COMPLETED").length,
                cancelled: fetchedTasks.filter((t) => t.status === "CANCELLED").length,
                overdue: fetchedTasks.filter(
                  (t) =>
                    (t.status === "OPEN" || t.status === "IN_PROGRESS") &&
                    t.dueAt &&
                    t.dueAt.slice(0, 10) < todayStr
                ).length,
                dueToday: fetchedTasks.filter(
                  (t) =>
                    (t.status === "OPEN" || t.status === "IN_PROGRESS") &&
                    t.dueAt &&
                    t.dueAt.slice(0, 10) === todayStr
                ).length,
                completedThisMonth: 0,
                upcomingOpenTasks: [],
              },
              performance: {
                periodLabel: nowDate.toLocaleDateString("en-US", {
                  month: "short",
                  year: "numeric",
                }),
                elapsedWorkingDays: 1,
                excludesAdmin: true,
                rubric: [],
                bestPerformer: null,
                topPerformers: [],
              },
              payroll: {
                monthLabel: "",
                payMonth: nowDate.getMonth() + 1,
                payYear: nowDate.getFullYear(),
                slipCount: 0,
                drafts: 0,
                issued: 0,
                paid: 0,
                cancelled: 0,
                totalGrossEarnings: 0,
                totalDeductions: 0,
                totalNetPay: 0,
                pendingSlipRequests: 0,
                totalConfiguredMonthlyPayroll: 0,
                trend: [],
              },
              documents: {
                total: 0,
                pending: 0,
                verified: 0,
                rejected: 0,
                activeRequirements: 0,
                pendingDocuments: [],
              },
              offerLetters: {
                total: 0,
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
              },
            });
          } else {
            setError(`Could not load workforce and HRMS overview (${reasonMsg}).`);
          }
        }
        if (overviewRes.status === "fulfilled") {
          setOverview(overviewRes.value);
        }
        if (repsRes.status === "fulfilled") {
          setReps(repsRes.value);
        }
        if (leadsRes.status === "fulfilled") {
          setLeads(leadsRes.value.leads || []);
        }
        if (meetingsRes.status === "fulfilled") {
          setMeetings(meetingsRes.value.meetings || []);
        }
        if (tasksRes.status === "fulfilled") {
          setTasks(tasksRes.value.items || []);
        }
        if (auditLogsRes.status === "fulfilled") {
          setAuditLogs(auditLogsRes.value.items || []);
        }
        if (calendarRes.status === "fulfilled") {
          setHolidays(calendarRes.value.events || []);
          setUpcomingHolidays(calendarRes.value.upcomingHolidays || []);
          setUpcomingCelebrations(calendarRes.value.upcomingCelebrations || []);
          setYearCelebrations(
            calendarRes.value.yearCelebrations || calendarRes.value.upcomingCelebrations || []
          );
          setMyLeaves(calendarRes.value.myApprovedLeaves || []);
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to load dashboard data";
        setError(message);
      } finally {
        setIsInitialLoading(false);
        setIsRefreshing(false);
      }
    },
    [period]
  );


  useEffect(() => {
    void loadDashboardData(true);
  }, [loadDashboardData]);

  const calendarYear = currentCalendarMonth.getFullYear();
  useEffect(() => {
    fetchCalendarOverview({ year: calendarYear })
      .then((res) => {
        setHolidays(res.events || []);
        setUpcomingHolidays(res.upcomingHolidays || []);
        setUpcomingCelebrations(res.upcomingCelebrations || []);
        setYearCelebrations(res.yearCelebrations || res.upcomingCelebrations || []);
        setMyLeaves(res.myApprovedLeaves || []);
      })
      .catch(() => {
        // ignore background calendar refresh errors
      });
  }, [calendarYear]);

  // Derived Sales Stats
  const salesStats = useMemo(() => {
    const summary = overview?.summary;
    return {
      pipelineValue: summary?.totalPipelineValue ?? 0,
      wonRevenue: summary?.wonRevenue ?? 0,
      totalLeads: summary?.totalLeads ?? leads.length,
      winRate: summary?.winRate ?? 0,
      averageDealSize: summary?.averageDealSize ?? 0,
      openDeals: summary?.openDeals ?? 0,
    };
  }, [overview, leads]);

  const attendanceToday = hrms?.attendance.today;
  const attendancePeriod = hrms?.attendance.periodSummary;
  const presentTodayTotal =
    (attendanceToday?.present ?? 0) +
    (attendanceToday?.late ?? 0) +
    (attendanceToday?.halfDay ?? 0);

  const periodTag =
    period === "today"
      ? "today"
      : period === "last_7_days"
      ? "7 days"
      : period === "all"
      ? "all time"
      : "this mo";

  const tasksSummary = hrms?.tasks;
  const activeTasksCount = (tasksSummary?.open ?? 0) + (tasksSummary?.inProgress ?? 0);
  const bestPerformer = hrms?.performance.bestPerformer ?? null;
  const topPerformers = hrms?.performance.topPerformers ?? [];

  const attendanceTrendData = useMemo(() => {
    if (!hrms?.attendance.trend) return [];
    return hrms.attendance.trend.map((pt) => ({
      ...pt,
      absentDisplay: pt.absent + pt.leave,
    }));
  }, [hrms]);

  const holidayDatesSet = useMemo(() => {
    const set = new Set<string>();
    holidays.forEach((h) => {
      expandEventDates(h.date, h.endDate).forEach((d) => set.add(d));
    });
    return set;
  }, [holidays]);

  
  const leaveDatesSet = useMemo(() => {
    const set = new Set<string>();
    myLeaves.forEach((lv) => {
      expandEventDates(lv.startDate, lv.endDate).forEach((d) => set.add(d));
    });
    return set;
  }, [myLeaves]);

  const celebrationsByDate = useMemo(() => {
    const map = new Map<string, CalendarCelebrationItem[]>();
    const combined =
      yearCelebrations.length > 0 ? yearCelebrations : upcomingCelebrations;
    combined.forEach((c) => {
      const list = map.get(c.date) ?? [];
      list.push(c);
      map.set(c.date, list);
    });
    return map;
  }, [yearCelebrations, upcomingCelebrations]);

  const calendarDays = useMemo(() => {
    const year = currentCalendarMonth.getFullYear();
    const month = currentCalendarMonth.getMonth();

    const firstDayIndex = new Date(year, month, 1).getDay();
    const adjustedFirstDay = (firstDayIndex + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const toLocalKey = (dObj: Date) =>
      `${dObj.getFullYear()}-${String(dObj.getMonth() + 1).padStart(2, "0")}-${String(
        dObj.getDate()
      ).padStart(2, "0")}`;

    const days: Array<{
      date: string;
      dayNum: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      isSelected: boolean;
      hasHoliday: boolean;
      hasLeave: boolean;
      hasBirthday: boolean;
      hasAnniversary: boolean;
      hasMeeting: boolean;
      hasTask: boolean;
    }> = [];

    const todayStr = toLocalKey(new Date());

    for (let i = adjustedFirstDay - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevDate = new Date(year, month - 1, d);
      const dateKey = toLocalKey(prevDate);
      const dayCelebs = celebrationsByDate.get(dateKey) ?? [];
      days.push({
        date: dateKey,
        dayNum: d,
        isCurrentMonth: false,
        isToday: dateKey === todayStr,
        isSelected: dateKey === selectedDate,
        hasHoliday: holidayDatesSet.has(dateKey),
        hasLeave: leaveDatesSet.has(dateKey),
        hasBirthday: dayCelebs.some((c) => c.type === "BIRTHDAY"),
        hasAnniversary: dayCelebs.some((c) => c.type === "WORK_ANNIVERSARY"),
        hasMeeting: meetings.some((m) => formatDateKey(m.startsAt) === dateKey),
        hasTask: tasks.some((t) => formatDateKey(t.dueAt) === dateKey),
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const currentDate = new Date(year, month, d);
      const dateKey = toLocalKey(currentDate);
      const dayCelebs = celebrationsByDate.get(dateKey) ?? [];
      days.push({
        date: dateKey,
        dayNum: d,
        isCurrentMonth: true,
        isToday: dateKey === todayStr,
        isSelected: dateKey === selectedDate,
        hasHoliday: holidayDatesSet.has(dateKey),
        hasLeave: leaveDatesSet.has(dateKey),
        hasBirthday: dayCelebs.some((c) => c.type === "BIRTHDAY"),
        hasAnniversary: dayCelebs.some((c) => c.type === "WORK_ANNIVERSARY"),
        hasMeeting: meetings.some((m) => formatDateKey(m.startsAt) === dateKey),
        hasTask: tasks.some((t) => formatDateKey(t.dueAt) === dateKey),
      });
    }

    const remaining = 35 - days.length >= 0 ? 35 - days.length : 42 - days.length;
    for (let d = 1; d <= remaining; d++) {
      const nextDate = new Date(year, month + 1, d);
      const dateKey = toLocalKey(nextDate);
      const dayCelebs = celebrationsByDate.get(dateKey) ?? [];
      days.push({
        date: dateKey,
        dayNum: d,
        isCurrentMonth: false,
        isToday: dateKey === todayStr,
        isSelected: dateKey === selectedDate,
        hasHoliday: holidayDatesSet.has(dateKey),
        hasLeave: leaveDatesSet.has(dateKey),
        hasBirthday: dayCelebs.some((c) => c.type === "BIRTHDAY"),
        hasAnniversary: dayCelebs.some((c) => c.type === "WORK_ANNIVERSARY"),
        hasMeeting: meetings.some((m) => formatDateKey(m.startsAt) === dateKey),
        hasTask: tasks.some((t) => formatDateKey(t.dueAt) === dateKey),
      });
    }

    return days;
  }, [
    currentCalendarMonth,
    selectedDate,
    meetings,
    tasks,
    holidayDatesSet,
    leaveDatesSet,
    celebrationsByDate,
  ]);

  const agendaItems = useMemo(() => {
    const dayCelebrations = (celebrationsByDate.get(selectedDate) ?? []).map((c) => ({
      id: `cel-${c.id}`,
      type: "CELEBRATION" as const,
      time: c.type === "BIRTHDAY" ? "Birthday" : "Anniversary",
      title: c.name,
      subtitle:
        c.type === "BIRTHDAY"
          ? "Click to send birthday wish"
          : `${formatAnniversaryMilestone(c.yearsCompleted)} • Click to wish`,
      celebration: c,
    }));

    const dayHolidays = holidays
      .filter((h) => expandEventDates(h.date, h.endDate).includes(selectedDate))
      .map((h) => ({
        id: `hol-${h.id}`,
        type: "HOLIDAY" as const,
        time: h.type === "COMPANY_EVENT" ? "Event" : "Holiday",
        title: h.title,
        subtitle:
          h.description ||
          `${CALENDAR_EVENT_TYPE_CONFIG[h.type].label}${
            h.type !== "COMPANY_EVENT" ? (h.isPaidHoliday ? " • Paid" : " • Unpaid") : ""
          }`,
      }));

    const dayLeaves = myLeaves
      .filter((lv) => expandEventDates(lv.startDate, lv.endDate).includes(selectedDate))
      .map((lv) => ({
        id: `lv-${lv.id}`,
        type: "LEAVE" as const,
        time: "Leave",
        title: `${lv.policyName} (Approved)`,
        subtitle: lv.reason || `${lv.totalDays} day(s)${lv.isLwp ? " • LWP" : ""}`,
      }));

    const dayMeetings = meetings
      .filter((m) => formatDateKey(m.startsAt) === selectedDate)
      .map((m) => ({
        id: `meet-${m.id}`,
        type: "MEETING" as const,
        time: m.startsAt
          ? new Date(m.startsAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })
          : "TBD",
        title: m.title,
        subtitle: m.lead?.contactName
          ? `Lead: ${m.lead.contactName}`
          : m.location || m.meetingLink || "Scheduled Conference",
      }));

    const dayTasks = tasks
      .filter((t) => formatDateKey(t.dueAt) === selectedDate)
      .map((t) => ({
        id: `task-${t.id}`,
        type: "TASK" as const,
        time: t.dueAt
          ? new Date(t.dueAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })
          : "All Day",
        title: t.title,
        subtitle: t.assignedTo ? `Assigned to: ${t.assignedTo}` : t.description || "Action Item",
      }));

    if (agendaTab === "HOLIDAYS") return [...dayHolidays, ...dayLeaves];
    if (agendaTab === "MEETINGS") return dayMeetings;
    if (agendaTab === "TASKS") return dayTasks;
    return [...dayCelebrations, ...dayHolidays, ...dayLeaves, ...dayMeetings, ...dayTasks];
  }, [celebrationsByDate, holidays, myLeaves, meetings, tasks, selectedDate, agendaTab]);

  const salesChartTrends = useMemo(() => {
    if (!overview?.trends || overview.trends.length === 0) return [];
    return overview.trends.map((t) => ({
      month: t.month.replace(/\s+\d{4}$/, ""),
      wonRevenue: t.wonRevenue,
      leads: t.leads,
    }));
  }, [overview]);

  const formattedSelectedDate = useMemo(() => {
    try {
      const parts = selectedDate.split("-");
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        return d.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
      }
    } catch {
      // fallback
    }
    return selectedDate;
  }, [selectedDate]);

  const docTotal = hrms?.documents.total ?? 0;
  const docVerifiedPct =
    docTotal > 0 ? Math.round(((hrms?.documents.verified ?? 0) / docTotal) * 100) : 0;

  return (
    <div className="min-w-0 space-y-6 pb-10">
      {/* HEADER */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            HRMS &amp; Workforce Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Employees, attendance, leaves, tasks &amp; top performers — with a concise sales snapshot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-2xs"
            title="Filter dashboard period"
          >
            {(
              [
                { label: "Today", val: "today" },
                { label: "7 Days", val: "last_7_days" },
                { label: "This Month", val: "this_month" },
                { label: "All Time", val: "all" },
              ] as const
            ).map((item) => (
              <button
                key={item.val}
                type="button"
                onClick={() => setPeriod(item.val)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  period === item.val
                    ? "bg-[#1d61e7] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadDashboardData(true)}
            disabled={isRefreshing}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-2xs hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            title="Refresh dashboard"
            aria-label="Refresh dashboard"
          >
            <RotateCw className={`h-4 w-4 ${isRefreshing ? "animate-spin text-[#1d61e7]" : ""}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* TIER 1: 4 CLEAN KPI CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Employees"
          value={
            !hrms && isInitialLoading
              ? "…"
              : formatNumber(hrms?.workforce.totalEmployees ?? 0)
          }
          subtext={
            <span>
              {hrms?.workforce.activeEmployees ?? 0} active
              {hrms?.workforce.newJoinersThisMonth
                ? ` • +${hrms.workforce.newJoinersThisMonth} joined (${periodTag})`
                : ` • ${hrms?.workforce.departmentsCount ?? 0} depts`}
            </span>
          }
          icon={Users}
          color="blue"
          onClick={() => navigate("/employees")}
        />

        <StatCard
          label={
            period === "today"
              ? "Leave Today"
              : period === "last_7_days"
              ? "Leaves (7 Days)"
              : period === "all"
              ? "Total Leaves"
              : "Leaves (This Month)"
          }
          value={
            !hrms && isInitialLoading
              ? "…"
              : formatNumber(
                  period === "today"
                    ? hrms?.leaves.onLeaveTodayCount ?? 0
                    : hrms?.leaves.approvedPeriodCount ?? hrms?.leaves.onLeaveTodayCount ?? 0
                )
          }
          subtext={
            <span>
              {hrms?.leaves.onLeaveTodayCount ?? 0} today • {hrms?.leaves.pendingCount ?? 0} pending
            </span>
          }
          icon={CalendarOff}
          color="amber"
          onClick={() => navigate("/leaves")}
        />

        <StatCard
          label={
            period === "today"
              ? "Tasks (Today)"
              : period === "last_7_days"
              ? "Tasks (7 Days)"
              : period === "all"
              ? "Total Tasks"
              : "Tasks (This Month)"
          }
          value={
            !hrms && isInitialLoading
              ? "…"
              : formatNumber(tasksSummary?.total ?? tasks.length)
          }
          subtext={
            <span>
              {activeTasksCount} active • {tasksSummary?.completed ?? 0} done
              {(tasksSummary?.overdue ?? 0) > 0 ? ` • ${tasksSummary?.overdue} overdue` : ""}
            </span>
          }
          icon={CheckSquare}
          color="indigo"
          onClick={() => navigate("/tasks")}
        />

        <StatCard
          label={
            period === "today"
              ? "Present Today"
              : period === "last_7_days"
              ? "Attendance (7 Days)"
              : period === "all"
              ? "Attendance (All Time)"
              : "Attendance (This Month)"
          }
          value={
            !hrms && isInitialLoading
              ? "…"
              : period === "today"
              ? `${presentTodayTotal} / ${attendanceToday?.totalActiveEmployees ?? 0}`
              : `${attendancePeriod?.attendanceRate ?? attendanceToday?.attendanceRate ?? 0}%`
          }
          subtext={
            period === "today" ? (
              <span>
                {attendanceToday?.attendanceRate ?? 0}% rate • {attendanceToday?.late ?? 0} late
              </span>
            ) : (
              <span>
                {(attendancePeriod?.present ?? 0) + (attendancePeriod?.halfDay ?? 0)} present •{" "}
                {attendancePeriod?.absent ?? 0} absent
              </span>
            )
          }
          icon={CalendarCheck2}
          color="emerald"
          onClick={() => navigate("/attendance")}
        />
      </div>

      {/* EMPLOYMENT TYPE BREAKDOWN (HIGHLIGHTED GLOBAL STAT CARDS) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Employees by Employment Type
          </span>
          <Link
            to="/employees"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1d61e7] hover:underline"
          >
            View Directory ({formatNumber(hrms?.workforce.totalEmployees ?? 0)})
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {(
            [
              { key: "FULL_TIME", label: "Full Time", color: "blue" },
              { key: "PART_TIME", label: "Part Time", color: "sky" },
              { key: "CONTRACT", label: "Contract", color: "amber" },
              { key: "INTERN", label: "Intern", color: "emerald" },
            ] as const
          ).map((item) => {
            const count = hrms?.workforce.employmentTypeBreakdown?.[item.key] ?? 0;
            const totalEmp = hrms?.workforce.totalEmployees ?? 0;
            const pct = totalEmp > 0 ? Math.round((count / totalEmp) * 100) : 0;

            return (
              <StatCard
                key={item.key}
                label={item.label}
                value={!hrms && isInitialLoading ? "…" : formatNumber(count)}
                subtext={
                  <span>
                    {pct}% of workforce ({count} employee{count !== 1 ? "s" : ""})
                  </span>
                }
                color={item.color}
                isActive={count > 0}
                onClick={() => navigate("/employees")}
              />
            );
          })}
        </div>
      </div>

      {/* TIER 2: MAIN 12-COL WORKSPACE */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT COLUMN (8 COLS) */}
        <div className="min-w-0 space-y-6 xl:col-span-8">
          {/* 1. BEST PERFORMER SPOTLIGHT */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 border border-amber-200/80">
                  <Trophy className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Best Performer ({hrms?.performance.periodLabel ?? "This Month"})
                  </h2>
                  <p className="text-xs text-slate-500">
                    100-point score across attendance, task execution &amp; engagement
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowScoringRubric((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Info className="h-3.5 w-3.5 text-[#1d61e7]" />
                <span>{showScoringRubric ? "Hide Formula" : "How It's Decided"}</span>
              </button>
            </div>

            {showScoringRubric && hrms?.performance.rubric && (
              <div className="mb-4 grid grid-cols-1 gap-2.5 rounded-xl border border-blue-100 bg-blue-50/40 p-3.5 sm:grid-cols-2">
                {hrms.performance.rubric.map((r) => (
                  <div
                    key={r.key}
                    className="rounded-lg border border-blue-100/80 bg-white p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{r.label}</span>
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#1d61e7]">
                        {r.maxPoints} pts
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{r.description}</p>
                  </div>
                ))}
              </div>
            )}

            {!bestPerformer ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center">
                <Trophy className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-600">
                  No scored employee activity yet for {hrms?.performance.periodLabel ?? "this period"}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Attendance, completed tasks, and meetings populate this automatically.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
                {/* Winner Highlight */}
                <div className="lg:col-span-6 rounded-xl border border-amber-200/80 bg-linear-to-br from-amber-50/60 via-white to-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        name={bestPerformer.name}
                        seed={bestPerformer.userId}
                        src={bestPerformer.avatarPath}
                        size={48}
                      />
                      <div className="min-w-0">
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          #1 Top Performer
                        </span>
                        <Link
                          to={`/employees/${bestPerformer.userId}`}
                          className="mt-1 block truncate text-base font-bold text-slate-900 hover:text-[#1d61e7]"
                        >
                          {bestPerformer.name}
                        </Link>
                        <p className="truncate text-xs text-slate-500">
                          {bestPerformer.designationTitle ||
                            (bestPerformer.roleName ? roleLabel(bestPerformer.roleName) : "Employee")}
                          {bestPerformer.departmentName ? ` • ${bestPerformer.departmentName}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 rounded-xl bg-slate-900 px-3 py-2 text-center text-white">
                      <span className="block text-lg font-bold leading-none">
                        {bestPerformer.totalScore}
                      </span>
                      <span className="text-[10px] text-slate-300">/ 100 pts</span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
                      <span className="text-[11px] text-slate-500 block">Attendance</span>
                      <span className="text-xs font-bold text-emerald-700">
                        {bestPerformer.breakdown.attendanceScore} / 45 pts
                      </span>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
                      <span className="text-[11px] text-slate-500 block">Tasks</span>
                      <span className="text-xs font-bold text-[#1d61e7]">
                        {bestPerformer.breakdown.taskScore} / 40 pts
                      </span>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
                      <span className="text-[11px] text-slate-500 block">Engagement</span>
                      <span className="text-xs font-bold text-purple-700">
                        {bestPerformer.breakdown.engagementScore} / 15 pts
                      </span>
                    </div>
                  </div>
                </div>

                {/* Leaderboard */}
                <div className="lg:col-span-6 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Leaderboard
                  </p>
                  {topPerformers.slice(0, 4).map((perf, idx) => (
                    <Link
                      key={perf.userId}
                      to={`/employees/${perf.userId}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 px-3 py-2.5 transition hover:border-blue-200 hover:bg-slate-50/70"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            idx === 0
                              ? "bg-amber-500 text-white"
                              : idx === 1
                              ? "bg-slate-200 text-slate-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <Avatar
                          name={perf.name}
                          seed={perf.userId}
                          src={perf.avatarPath}
                          size={30}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {perf.name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {perf.departmentName ||
                              perf.designationTitle ||
                              (perf.roleName ? roleLabel(perf.roleName) : "Employee")}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                        {perf.totalScore} pts
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. ATTENDANCE PULSE */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {period === "today"
                    ? "Today's Attendance"
                    : period === "last_7_days"
                    ? "7-Day Attendance"
                    : "14-Day Attendance"}
                </h3>
                <p className="text-xs text-slate-500">Present, late &amp; absent overview</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  Present:{" "}
                  {period === "today"
                    ? attendanceToday?.present ?? 0
                    : attendancePeriod?.present ?? attendanceToday?.present ?? 0}
                </span>
                <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                  Late:{" "}
                  {period === "today"
                    ? attendanceToday?.late ?? 0
                    : attendancePeriod?.late ?? attendanceToday?.late ?? 0}
                </span>
                <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                  Absent:{" "}
                  {period === "today"
                    ? (attendanceToday?.absent ?? 0) + (attendanceToday?.leave ?? 0)
                    : attendancePeriod?.absent ??
                      (attendanceToday?.absent ?? 0) + (attendanceToday?.leave ?? 0)}
                </span>
                <Link
                  to="/attendance"
                  className="ml-1 inline-flex items-center gap-1 text-xs font-semibold text-[#1d61e7] hover:underline"
                >
                  Register
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="h-48 w-full">
              {attendanceTrendData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={attendanceTrendData}
                    margin={{ top: 6, right: 6, left: -22, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#64748b", fontSize: 11 }}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#64748b", fontSize: 11 }}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "10px",
                        border: "1px solid #e2e8f0",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="present" name="Present" stackId="att" fill="#10b981" />
                    <Bar dataKey="late" name="Late" stackId="att" fill="#f59e0b" />
                    <Bar
                      dataKey="absentDisplay"
                      name="Absent"
                      stackId="att"
                      fill="#f43f5e"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                  No attendance records for this period
                </div>
              )}
            </div>
          </div>

          {/* 3. UNIFIED WORKFORCE HUB (EMPLOYEES / LEAVES / TASKS / PAYROLL & DOCS) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
                {(
                  [
                    {
                      id: "EMPLOYEES",
                      label: `Employees (${hrms?.workforce.totalEmployees ?? 0})`,
                    },
                    {
                      id: "LEAVES",
                      label: `Leaves (${(hrms?.leaves.onLeaveTodayCount ?? 0) + (hrms?.leaves.pendingCount ?? 0)})`,
                    },
                    {
                      id: "TASKS",
                      label: `Tasks (${activeTasksCount})`,
                    },
                    {
                      id: "PAYROLL",
                      label: "Payroll & Docs",
                    },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setHubTab(t.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      hubTab === t.id
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <Link
                to={
                  hubTab === "EMPLOYEES"
                    ? "/employees"
                    : hubTab === "LEAVES"
                    ? "/leaves"
                    : hubTab === "TASKS"
                    ? "/tasks"
                    : "/salary-slips"
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1d61e7] hover:underline"
              >
                {hubTab === "EMPLOYEES"
                  ? "View All Employees"
                  : hubTab === "LEAVES"
                  ? "Manage Leaves"
                  : hubTab === "TASKS"
                  ? "Open Tasks"
                  : "Open Payroll"}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {/* TAB: EMPLOYEES */}
            {hubTab === "EMPLOYEES" && (
              !hrms || hrms.workforce.recentEmployees.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center">
                  <Users className="mx-auto h-7 w-7 text-slate-300" />
                  <p className="mt-2 text-sm font-medium text-slate-600">No employees found</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        <th className="py-2.5 px-3">Employee</th>
                        <th className="py-2.5 px-3">Department &amp; Role</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Joined</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {hrms.workforce.recentEmployees.slice(0, 6).map((emp) => {
                        const statusCls =
                          EMP_STATUS_BADGES[emp.employmentStatus] ||
                          "bg-slate-100 text-slate-700 border-slate-200";
                        return (
                          <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-3">
                              <Link
                                to={`/employees/${emp.id}`}
                                className="flex items-center gap-3 group"
                              >
                                <Avatar
                                  name={emp.name}
                                  seed={emp.id}
                                  src={emp.avatarPath}
                                  size={34}
                                />
                                <div className="min-w-0">
                                  <span className="text-sm font-semibold text-slate-900 group-hover:text-[#1d61e7] block truncate">
                                    {emp.name}
                                  </span>
                                  <span className="text-xs text-slate-500 block truncate max-w-[200px]">
                                    {emp.email}
                                  </span>
                                </div>
                              </Link>
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-medium text-slate-800">
                                {emp.departmentName || "Unassigned"}
                              </p>
                              <p className="text-xs text-slate-500">
                                {emp.designationTitle ||
                                  (emp.roleName ? roleLabel(emp.roleName) : "Staff")}
                              </p>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusCls}`}
                              >
                                {formatEnumLabel(emp.employmentStatus)}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right text-slate-500 whitespace-nowrap">
                              {formatShortDate(emp.joiningDate)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            )}

            {/* TAB: LEAVES */}
            {hubTab === "LEAVES" && (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    On Leave Today ({hrms?.leaves.onLeaveTodayCount ?? 0})
                  </p>
                  {!hrms || hrms.leaves.onLeaveToday.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
                      <UserCheck className="mx-auto h-6 w-6 text-emerald-500" />
                      <p className="mt-1.5 text-xs font-medium text-slate-600">
                        Everyone is working today
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {hrms.leaves.onLeaveToday.map((lv) => (
                        <div
                          key={lv.id}
                          className="flex items-center justify-between gap-2.5 rounded-xl border border-sky-200 bg-sky-50/40 p-3 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar
                              name={lv.userName}
                              seed={lv.userId}
                              src={lv.avatarPath}
                              size={32}
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">{lv.userName}</p>
                              <p className="text-slate-500 truncate">{lv.policyName}</p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                            Until {formatShortDate(lv.endDate)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Pending Approvals ({hrms?.leaves.pendingCount ?? 0})
                  </p>
                  {!hrms || hrms.leaves.pendingRequests.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
                      <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-500" />
                      <p className="mt-1.5 text-xs font-medium text-slate-600">
                        All leave requests reviewed
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {hrms.leaves.pendingRequests.slice(0, 5).map((lv) => (
                        <Link
                          key={lv.id}
                          to="/leaves"
                          className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 p-3 text-xs hover:border-amber-300 hover:bg-amber-50/30 transition"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar
                              name={lv.userName}
                              seed={lv.userId}
                              src={lv.avatarPath}
                              size={32}
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">{lv.userName}</p>
                              <p className="text-slate-500 truncate">
                                {lv.policyName} • {formatShortDate(lv.startDate)}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                            {lv.totalDays}d
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB: TASKS */}
            {hubTab === "TASKS" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                    <span className="text-xs text-slate-500 block">Open</span>
                    <span className="text-lg font-bold text-slate-900">
                      {tasksSummary?.open ?? 0}
                    </span>
                  </div>
                  <div className="rounded-xl bg-blue-50/60 border border-blue-200/80 p-3">
                    <span className="text-xs text-blue-700 block">In Progress</span>
                    <span className="text-lg font-bold text-blue-700">
                      {tasksSummary?.inProgress ?? 0}
                    </span>
                  </div>
                  <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/80 p-3">
                    <span className="text-xs text-emerald-700 block">Completed</span>
                    <span className="text-lg font-bold text-emerald-700">
                      {tasksSummary?.completed ?? 0}
                    </span>
                  </div>
                  <div className="rounded-xl bg-rose-50/60 border border-rose-200/80 p-3">
                    <span className="text-xs text-rose-700 block">Overdue</span>
                    <span className="text-lg font-bold text-rose-700">
                      {tasksSummary?.overdue ?? 0}
                    </span>
                  </div>
                </div>

                {!tasksSummary || tasksSummary.upcomingOpenTasks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                    No active tasks pending in this period
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                    {tasksSummary.upcomingOpenTasks.slice(0, 6).map((t) => (
                      <Link
                        key={t.id}
                        to="/tasks"
                        className="flex items-center justify-between gap-3 p-3 text-xs hover:bg-slate-50 transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar
                            name={t.assignedToName}
                            seed={t.assignedToId}
                            src={t.assignedToAvatar}
                            size={30}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {t.title}
                            </p>
                            <p className="text-xs text-slate-500">
                              {t.assignedToName} • Due {formatShortDate(t.dueAt)}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            t.isOverdue
                              ? "bg-rose-100 text-rose-700"
                              : t.priority === "URGENT" || t.priority === "HIGH"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {t.isOverdue ? "Overdue" : t.priority}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: PAYROLL & DOCS */}
            {hubTab === "PAYROLL" && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                    <span className="text-xs text-slate-500 block">
                      {period === "all"
                        ? "Net Payroll (All Time)"
                        : `Net (${hrms ? formatMonthYear(hrms.payMonth, hrms.payYear) : "Month"})`}
                    </span>
                    <span className="mt-0.5 text-base font-bold text-slate-900 block">
                      {formatCurrency(
                        (hrms?.payroll.totalNetPay ?? 0) > 0
                          ? hrms!.payroll.totalNetPay
                          : hrms?.payroll.totalConfiguredMonthlyPayroll ?? 0
                      )}
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                    <span className="text-xs text-slate-500 block">Slips Paid / Total</span>
                    <span className="mt-0.5 text-base font-bold text-purple-700 block">
                      {hrms?.payroll.paid ?? 0} / {hrms?.payroll.slipCount ?? 0}
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                    <span className="text-xs text-slate-500 block">Docs Verified</span>
                    <span className="mt-0.5 text-base font-bold text-emerald-700 block">
                      {hrms?.documents.verified ?? 0} / {docTotal}
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                    <span className="text-xs text-slate-500 block">Offer Letters</span>
                    <span className="mt-0.5 text-base font-bold text-blue-700 block">
                      {hrms?.offerLetters.accepted ?? 0} accepted / {hrms?.offerLetters.total ?? 0}
                    </span>
                  </div>
                </div>

                <div className="h-44 w-full">
                  {hrms && hrms.payroll.trend.some((p) => p.totalNetPay > 0 || p.slipCount > 0) ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={hrms.payroll.trend}
                        margin={{ top: 8, right: 8, left: -5, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                          dataKey="monthLabel"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#64748b", fontSize: 11 }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#64748b", fontSize: 11 }}
                          tickFormatter={(val) =>
                            val >= 1000 ? `₹${Math.round(val / 1000)}k` : `₹${val}`
                          }
                        />
                        <Tooltip
                          formatter={(val, _name, item) => [
                            `${formatCurrency(Number(val || 0))} (${item.payload.slipCount} slips)`,
                            "Net Payroll",
                          ]}
                          contentStyle={{
                            borderRadius: "10px",
                            border: "1px solid #e2e8f0",
                            fontSize: "12px",
                          }}
                        />
                        <Bar
                          dataKey="totalNetPay"
                          name="Net Pay"
                          fill="#7c3aed"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                      <p>No salary slips generated in the last 6 months yet.</p>
                      <Link
                        to="/salary-slips"
                        className="mt-1.5 font-semibold text-[#1d61e7] hover:underline"
                      >
                        Generate Monthly Payroll →
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 4. COMPACT SALES SNAPSHOT */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-indigo-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Sales Snapshot</h3>
                  <p className="text-xs text-slate-500">
                    Pipeline, closed revenue &amp; leads ({hrms?.periodLabel ?? "This Month"})
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs font-semibold">
                <Link to="/leads" className="text-[#1d61e7] hover:underline">
                  Leads
                </Link>
                <Link to="/deals" className="text-[#1d61e7] hover:underline">
                  Deals
                </Link>
                <Link
                  to="/reports"
                  className="inline-flex items-center gap-1 text-[#1d61e7] hover:underline"
                >
                  Reports
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
                <span className="text-xs text-slate-500 block">Open Pipeline</span>
                <span className="mt-0.5 text-sm font-bold text-slate-900 block">
                  {formatCurrency(salesStats.pipelineValue)}
                </span>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
                <span className="text-xs text-slate-500 block">Won Revenue</span>
                <span className="mt-0.5 text-sm font-bold text-emerald-700 block">
                  {formatCurrency(salesStats.wonRevenue)}
                </span>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
                <span className="text-xs text-slate-500 block">Win Rate</span>
                <span className="mt-0.5 text-sm font-bold text-indigo-700 block">
                  {salesStats.winRate}%
                </span>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
                <span className="text-xs text-slate-500 block">Active Leads</span>
                <span className="mt-0.5 text-sm font-bold text-slate-900 block">
                  {formatNumber(salesStats.totalLeads)}
                </span>
              </div>
            </div>

            <div className="mb-3 flex gap-1.5 rounded-xl bg-slate-100 p-1 w-fit">
              {(
                [
                  { id: "TREND", label: "Revenue Trend" },
                  { id: "LEADS", label: `Recent Leads (${leads.length})` },
                  { id: "REPS", label: `Sales Reps (${reps.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSalesTab(t.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    salesTab === t.id
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {salesTab === "TREND" && (
              <div className="h-44 w-full">
                {salesChartTrends.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={salesChartTrends}
                      margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="salesCleanGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.2} />
                          <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="month"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "#64748b", fontSize: 11 }}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "#64748b", fontSize: 11 }}
                        tickFormatter={(val) =>
                          val >= 1000 ? `₹${Math.round(val / 1000)}k` : `₹${val}`
                        }
                      />
                      <Tooltip
                        formatter={(val) => [formatCurrency(Number(val || 0)), "Won Revenue"]}
                        contentStyle={{
                          borderRadius: "10px",
                          border: "1px solid #e2e8f0",
                          fontSize: "12px",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="wonRevenue"
                        stroke="#4f46e5"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#salesCleanGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                    No revenue trend recorded yet
                  </div>
                )}
              </div>
            )}

            {salesTab === "LEADS" &&
              (leads.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
                  No recent leads found
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                  {leads.map((l) => (
                    <Link
                      key={l.id}
                      to={`/leads?leadId=${l.id}`}
                      className="flex items-center justify-between gap-3 p-3 text-xs hover:bg-slate-50 transition"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {`${l.firstName} ${l.lastName}`.trim()}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {l.company || "No company"} • Owner: {l.owner || "Unassigned"}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {l.status}
                      </span>
                    </Link>
                  ))}
                </div>
              ))}

            {salesTab === "REPS" &&
              (reps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
                  No sales representative quota data available
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {reps.slice(0, 4).map((rep) => {
                    const attainment = rep.targetAttainment || 0;
                    return (
                      <div
                        key={rep.userId}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="font-semibold text-slate-900 truncate">{rep.name}</span>
                          <span className="font-bold text-indigo-700">
                            {formatCurrency(rep.revenueAchieved)} ({attainment}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              attainment >= 100 ? "bg-emerald-500" : "bg-indigo-600"
                            }`}
                            style={{ width: `${Math.min(attainment, 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
          </div>
        </div>

        {/* RIGHT COLUMN (4 COLS): CALENDAR, CELEBRATIONS & QUICK HR LINKS */}
        <div className="min-w-0 space-y-6 xl:col-span-4">
          {/* CALENDAR */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-[#1d61e7]" />
                <h3 className="text-sm font-bold text-slate-900">
                  {currentCalendarMonth.toLocaleDateString("en-US", {
                    month: "long",
                    year: "numeric",
                  })}
                </h3>
              </div>

              <div className="flex items-center gap-1.5">
                <Link
                  to="/calendar"
                  className="mr-1 text-xs font-semibold text-[#1d61e7] hover:underline"
                >
                  Full View
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    const prev = new Date(currentCalendarMonth);
                    prev.setMonth(prev.getMonth() - 1);
                    setCurrentCalendarMonth(prev);
                  }}
                  className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 cursor-pointer"
                  title="Previous month"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = new Date(currentCalendarMonth);
                    next.setMonth(next.getMonth() + 1);
                    setCurrentCalendarMonth(next);
                  }}
                  className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 cursor-pointer"
                  title="Next month"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
                <div key={d} className="py-1 text-[11px] font-semibold text-slate-400">
                  {d}
                </div>
              ))}

              {calendarDays.map((cDay, idx) => (
                <button
                  key={`${cDay.date}-${idx}`}
                  type="button"
                  onClick={() => setSelectedDate(cDay.date)}
                  className={`relative flex h-8 flex-col items-center justify-center rounded-lg text-xs font-semibold transition cursor-pointer ${
                    cDay.isSelected
                      ? "bg-[#1d61e7] text-white shadow-2xs"
                      : cDay.isToday
                      ? "bg-blue-50 text-[#1d61e7] font-bold ring-1 ring-[#1d61e7]/30"
                      : cDay.hasHoliday && cDay.isCurrentMonth
                      ? "bg-emerald-50 text-emerald-800 font-bold"
                      : cDay.hasBirthday && cDay.isCurrentMonth
                      ? "bg-rose-50 text-rose-800 font-bold"
                      : cDay.hasAnniversary && cDay.isCurrentMonth
                      ? "bg-amber-50 text-amber-800 font-bold"
                      : cDay.hasLeave && cDay.isCurrentMonth
                      ? "bg-sky-50 text-sky-800"
                      : cDay.isCurrentMonth
                      ? "text-slate-700 hover:bg-slate-100"
                      : "text-slate-300"
                  }`}
                >
                  <span>{cDay.dayNum}</span>
                  <div className="absolute bottom-1 flex items-center gap-0.5">
                    {(cDay.hasBirthday || cDay.hasAnniversary) && (
                      <span
                        className={`h-1 w-1 rounded-full ${
                          cDay.isSelected ? "bg-white" : cDay.hasBirthday ? "bg-pink-500" : "bg-amber-500"
                        }`}
                      />
                    )}
                    {cDay.hasHoliday && (
                      <span
                        className={`h-1 w-1 rounded-full ${
                          cDay.isSelected ? "bg-white" : "bg-rose-500"
                        }`}
                      />
                    )}
                    {cDay.hasLeave && (
                      <span
                        className={`h-1 w-1 rounded-full ${
                          cDay.isSelected ? "bg-white" : "bg-sky-500"
                        }`}
                      />
                    )}
                    {cDay.hasMeeting && (
                      <span
                        className={`h-1 w-1 rounded-full ${
                          cDay.isSelected ? "bg-white" : "bg-emerald-500"
                        }`}
                      />
                    )}
                    {cDay.hasTask && (
                      <span
                        className={`h-1 w-1 rounded-full ${
                          cDay.isSelected ? "bg-white" : "bg-amber-500"
                        }`}
                      />
                    )}
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {formattedSelectedDate}
                </span>
                <div className="flex gap-1">
                  {(["ALL", "HOLIDAYS", "MEETINGS", "TASKS"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setAgendaTab(tab)}
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                        agendaTab === tab
                          ? "bg-slate-900 text-white"
                          : "text-slate-500 hover:bg-slate-100"
                      }`}
                    >
                      {tab === "HOLIDAYS" ? "HOLIDAY" : tab}
                    </button>
                  ))}
                </div>
              </div>

              {agendaItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center">
                  <CalendarClock className="mx-auto h-5 w-5 text-slate-300" />
                  <p className="mt-1 text-xs text-slate-500">Nothing scheduled for this day</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {agendaItems.map((item) =>
                    item.type === "CELEBRATION" ? (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedCelebration(item.celebration)}
                        className={`w-full text-left flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition cursor-pointer ${
                          item.celebration.type === "BIRTHDAY"
                            ? "border-rose-200 bg-rose-50/60 hover:bg-rose-50"
                            : "border-amber-200 bg-amber-50/60 hover:bg-amber-50"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{item.title}</p>
                          <p className="text-[11px] text-slate-600 truncate">
                            {item.time} • {item.subtitle}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold text-white ${
                            item.celebration.type === "BIRTHDAY" ? "bg-rose-600" : "bg-amber-600"
                          }`}
                        >
                          Wish
                        </span>
                      </button>
                    ) : (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 p-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{item.title}</p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {item.time} • {item.subtitle}
                          </p>
                        </div>
                        <Link
                          to={
                            item.type === "HOLIDAY"
                              ? "/calendar"
                              : item.type === "LEAVE"
                              ? "/leaves"
                              : item.type === "MEETING"
                              ? "/meetings"
                              : "/tasks"
                          }
                          className="shrink-0 text-slate-400 hover:text-slate-700"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    )
                  )}
                </div>
              )}

              {upcomingHolidays.length > 0 && (
                <div className="mt-3.5 border-t border-slate-100 pt-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                      <CalendarHeart className="h-3.5 w-3.5" />
                      Upcoming Holidays
                    </span>
                    <Link
                      to="/calendar"
                      className="text-xs font-semibold text-[#1d61e7] hover:underline"
                    >
                      All
                    </Link>
                  </div>
                  <div className="space-y-1.5">
                    {upcomingHolidays.slice(0, 3).map((h) => (
                      <div
                        key={`dash-hol-${h.id}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
                      >
                        <span className="font-medium text-slate-800 truncate">{h.title}</span>
                        <span className="shrink-0 font-mono text-[11px] font-semibold text-emerald-700">
                          {formatCalendarDateLabel(h.date)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* CELEBRATIONS */}
          <CelebrationsCard
            celebrations={upcomingCelebrations}
            variant="dashboard"
            maxItems={5}
            viewAllTo="/calendar"
            onSelectCelebration={(item) => setSelectedCelebration(item)}
            onGenerateCard={(item) =>
              navigate("/greetings", { state: item ? { celebration: item } : undefined })
            }
          />

          {/* QUICK HR LINKS & DOC COMPLIANCE */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                  <FileCheck2 className="h-4 w-4 text-emerald-600" />
                  Document Verification
                </span>
                <span className="font-bold text-emerald-700">{docVerifiedPct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${docVerifiedPct}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {hrms?.documents.verified ?? 0} verified • {hrms?.documents.pending ?? 0} pending
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <Link
                to="/attendance"
                className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-200 hover:bg-blue-50/40 transition"
              >
                <CalendarCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                Attendance
              </Link>
              <Link
                to="/leaves"
                className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-200 hover:bg-blue-50/40 transition"
              >
                <CalendarOff className="h-3.5 w-3.5 text-amber-600" />
                Leaves
              </Link>
              <Link
                to="/salary-slips"
                className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-200 hover:bg-blue-50/40 transition"
              >
                <Banknote className="h-3.5 w-3.5 text-purple-600" />
                Payroll
              </Link>
              <Link
                to="/offer-letters"
                className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-200 hover:bg-blue-50/40 transition"
              >
                <ScrollText className="h-3.5 w-3.5 text-[#1d61e7]" />
                Offer Letters
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* RECENT AUDIT LOGS (ADMIN ONLY) */}
      {isAdmin && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#1d61e7]" />
              <h3 className="text-sm font-bold text-slate-900">Recent System Activity</h3>
            </div>
            <Link
              to="/audit-logs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1d61e7] hover:underline"
            >
              View All
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {auditLogs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
              <History className="mx-auto h-5 w-5 text-slate-400 mb-1" />
              No activity recorded yet
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 px-3">Time</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">Entity</th>
                    <th className="py-2.5 px-3">User</th>
                    <th className="py-2.5 px-3">Summary</th>
                    <th className="py-2.5 px-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {auditLogs.map((log) => {
                    const actorName =
                      log.actor?.name || (log.actorId ? `User #${log.actorId}` : "System");
                    return (
                      <tr
                        key={log.id}
                        onClick={() => setSelectedAuditLog(log)}
                        className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                      >
                        <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-slate-500">
                          {new Date(log.createdAt).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })}{" "}
                          {new Date(log.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${getActionBadgeClass(
                              log.action
                            )}`}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          {log.entityType} #{log.entityId}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{actorName}</td>
                        <td className="py-2.5 px-3 text-slate-600">{formatAuditSummary(log)}</td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedAuditLog(log);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Eye size={12} />
                            View
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <CelebrationWishModal
        celebration={selectedCelebration}
        onClose={() => setSelectedCelebration(null)}
        onJumpToDate={(dateStr) => {
          setSelectedDate(dateStr.slice(0, 10));
          const [y, m] = dateStr.slice(0, 10).split("-").map(Number);
          if (y && m) setCurrentCalendarMonth(new Date(y, m - 1, 1));
          setSelectedCelebration(null);
        }}
        onCreateWishCard={(item) => {
          setSelectedCelebration(null);
          navigate("/greetings", { state: { celebration: item } });
        }}
      />

      {selectedAuditLog && (
        <AuditLogDetailDialog
          log={selectedAuditLog}
          onClose={() => setSelectedAuditLog(null)}
        />
      )}
    </div>
  );
}
