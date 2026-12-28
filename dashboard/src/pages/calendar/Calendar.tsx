import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Video,
  MapPin,
  RotateCw,
  CheckSquare,
  CalendarDays,
  X,
  AlertCircle,
  AlertTriangle,
  Loader2,
  ExternalLink,
  Clock,
  User,
  Sparkles,
  CalendarHeart,
  Plane,
  Edit3,
  Trash2,
  Cake,
  Award,
  Send,
} from "lucide-react";
import Avatar from "../../components/ui/Avatar";
import CelebrationsCard from "../../components/ui/CelebrationsCard";
import CelebrationWishModal from "../../components/ui/CelebrationWishModal";
import { fetchMeetings } from "../../lib/meetings";
import { request } from "../../lib/api";
import { ENDPOINTS } from "../../lib/endpoints";
import { getSession } from "../../lib/auth";
import { hasPermission } from "../../components/auth/ProtectedRoute";
import {
  CALENDAR_EVENT_TYPE_CONFIG,
  createCalendarEventApi,
  deleteCalendarEventApi,
  expandEventDates,
  fetchCalendarOverview,
  formatAnniversaryMilestone,
  formatCalendarDateLabel,
  seedStandardHolidaysApi,
  updateCalendarEventApi,
} from "../../lib/calendar";
import type { MeetingItem } from "../../types/meeting";
import type {
  CalendarCelebrationItem,
  CalendarEventType,
  CalendarHolidayEvent,
  CalendarMyLeave,
  SaveCalendarEventPayload,
} from "../../types/calendar";

type CalendarViewMode = "month" | "agenda" | "holidays";
type FilterEventType =
  | "all"
  | "holidays"
  | "leaves"
  | "celebrations"
  | "meetings"
  | "tasks"
  | "overdue";

interface CalendarTask {
  id: number;
  title: string;
  dueAt: string;
  priority: string;
  status: string;
  description?: string | null;
  assignedTo?: { id: number; name: string; email?: string } | null;
  lead?: { id: number; contactName: string; companyName?: string | null } | null;
  deal?: { id: number; name: string } | null;
  company?: { id: number; name: string } | null;
}

function getTodayString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function isTaskOverdue(
  task: CalendarTask,
  todayStr: string = getTodayString()
): boolean {
  if (!task.dueAt) return false;
  const normalizedStatus = (task.status || "").toUpperCase();
  if (normalizedStatus === "COMPLETED" || normalizedStatus === "CANCELLED") return false;
  const taskDate = task.dueAt.split("T")[0];
  return taskDate < todayStr;
}

export function getMeetingWith(m: MeetingItem): {
  name: string;
  detail?: string;
  type: "contact" | "lead" | "deal" | "company" | "user" | "none";
} {
  const contactPart = m.participants?.find((p) => p.contact?.fullName);
  if (contactPart?.contact) {
    return {
      name: contactPart.contact.fullName,
      detail: contactPart.contact.email || contactPart.contact.phone || undefined,
      type: "contact",
    };
  }

  if (m.lead?.contactName) {
    return {
      name: m.lead.contactName,
      detail: m.lead.companyName ? `Lead • ${m.lead.companyName}` : "Lead",
      type: "lead",
    };
  }

  if (m.customer?.primaryContact?.fullName) {
    return {
      name: m.customer.primaryContact.fullName,
      detail: m.customer.company?.name || "Customer",
      type: "contact",
    };
  }

  if (m.company?.name) {
    return {
      name: m.company.name,
      detail: "Company Account",
      type: "company",
    };
  }

  if (m.deal?.name) {
    return {
      name: m.deal.name,
      detail: "Deal Discussion",
      type: "deal",
    };
  }

  const userPart = m.participants?.find((p) => p.user && p.user.id !== m.organizerId);
  if (userPart?.user) {
    return {
      name: userPart.user.name,
      detail: "Team Member",
      type: "user",
    };
  }

  return {
    name: "Not specified",
    type: "none",
  };
}

function formatTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
}

function formatEndTime(isoString: string, durationMinutes: number = 30): string {
  try {
    const start = new Date(isoString);
    if (isNaN(start.getTime())) return "";
    const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
    return end.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function Calendar() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const session = getSession();
  const currentUserId = session?.user?.id;

  const canManageCalendar = hasPermission("calendar.manage");
  const canViewMeetings = hasPermission("meetings.view");
  const canViewTasks = hasPermission("tasks.view");
  const canSendMessage = hasPermission("messages.send");

  // Current view date (year & month)
  const initialDateParam = searchParams.get("date");
  const [currentDate, setCurrentDate] = useState(() => {
    if (initialDateParam && /^\d{4}-\d{2}-\d{2}$/.test(initialDateParam)) {
      const [y, m] = initialDateParam.split("-").map(Number);
      if (y && m) return new Date(y, m - 1, 1);
    }
    return new Date();
  });
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    if (initialDateParam && /^\d{4}-\d{2}-\d{2}$/.test(initialDateParam)) {
      const [y, m, d] = initialDateParam.split("-").map(Number);
      if (y && m && d) return new Date(y, m - 1, d);
    }
    return new Date();
  });
  const [viewMode, setViewMode] = useState<CalendarViewMode>("month");
  const [eventTypeFilter, setEventTypeFilter] = useState<FilterEventType>("all");

  // Data states
  const [holidays, setHolidays] = useState<CalendarHolidayEvent[]>([]);
  const [upcomingHolidays, setUpcomingHolidays] = useState<CalendarHolidayEvent[]>([]);
  const [upcomingCelebrations, setUpcomingCelebrations] = useState<CalendarCelebrationItem[]>([]);
  const [yearCelebrations, setYearCelebrations] = useState<CalendarCelebrationItem[]>([]);
  const [myLeaves, setMyLeaves] = useState<CalendarMyLeave[]>([]);
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [tasks, setTasks] = useState<CalendarTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Preview dialogs
  const [previewMeeting, setPreviewMeeting] = useState<MeetingItem | null>(null);
  const [previewTask, setPreviewTask] = useState<CalendarTask | null>(null);
  const [previewHoliday, setPreviewHoliday] = useState<CalendarHolidayEvent | null>(null);
  const [previewCelebration, setPreviewCelebration] =
    useState<CalendarCelebrationItem | null>(null);

  // Admin Create/Edit Holiday Modal
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<number | null>(null);
  const [savingEvent, setSavingEvent] = useState(false);
  const [seedingDefaults, setSeedingDefaults] = useState(false);
  const [formState, setFormState] = useState<SaveCalendarEventPayload>({
    title: "",
    date: getTodayString(),
    endDate: "",
    type: "PUBLIC_HOLIDAY",
    isPaidHoliday: true,
    isOptional: false,
    description: "",
  });

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const loadData = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const token = getSession()?.token;
        const [calendarRes, meetingsRes, tasksRes] = await Promise.allSettled([
          fetchCalendarOverview({ year, month: month + 1 }),
          canViewMeetings ? fetchMeetings({ limit: 100 }) : Promise.resolve({ meetings: [] }),
          canViewTasks
            ? request<{ items: CalendarTask[] }>(ENDPOINTS.tasks.list + "?limit=100", { token })
            : Promise.resolve({ items: [] }),
        ]);

        if (calendarRes.status === "fulfilled") {
          setHolidays(calendarRes.value.events || []);
          setUpcomingHolidays(calendarRes.value.upcomingHolidays || []);
          setUpcomingCelebrations(calendarRes.value.upcomingCelebrations || []);
          setYearCelebrations(calendarRes.value.yearCelebrations || []);
          setMyLeaves(calendarRes.value.myApprovedLeaves || []);
        } else {
          console.warn("Could not load company calendar:", calendarRes.reason);
        }

        if (meetingsRes.status === "fulfilled") {
          setMeetings(meetingsRes.value.meetings || []);
        } else {
          console.warn("Could not load meetings:", meetingsRes.reason);
        }

        if (tasksRes.status === "fulfilled") {
          const res = tasksRes.value as any;
          const items = Array.isArray(res)
            ? res
            : Array.isArray(res?.items)
            ? res.items
            : Array.isArray(res?.data?.items)
            ? res.data.items
            : [];
          setTasks(items);
        } else {
          console.warn("Could not load tasks:", tasksRes.reason);
        }
      } catch (err: any) {
        setError(err?.message || "Failed to load calendar events");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [year, month, canViewMeetings, canViewTasks]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Navigation handlers
  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleToday = () => {
    const today = new Date();
    setCurrentDate(today);
    setSelectedDate(today);
  };

  const handleJumpToDate = useCallback((dateStr: string) => {
    const parts = dateStr.slice(0, 10).split("-");
    if (parts.length !== 3) return;
    const y = Number(parts[0]);
    const m = Number(parts[1]);
    const d = Number(parts[2]);
    if (!y || !m || !d) return;
    setCurrentDate(new Date(y, m - 1, 1));
    setSelectedDate(new Date(y, m - 1, d));
    setViewMode("month");
  }, []);

  const handleOpenWishStudio = useCallback(
    (item?: CalendarCelebrationItem) => {
      navigate("/greetings", {
        state: item ? { celebration: item } : undefined,
      });
    },
    [navigate]
  );

  const monthTitle = useMemo(() => {
    return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(
      currentDate
    );
  }, [currentDate]);

  const todayString = useMemo(() => getTodayString(), []);
  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;

  // Selected date key
  const selectedDateKey = useMemo(() => {
    return `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(selectedDate.getDate()).padStart(2, "0")}`;
  }, [selectedDate]);

  const openCreateModal = (defaultDate?: string) => {
    setEditingEventId(null);
    setFormState({
      title: "",
      date: defaultDate || selectedDateKey || todayString,
      endDate: "",
      type: "PUBLIC_HOLIDAY",
      isPaidHoliday: true,
      isOptional: false,
      description: "",
    });
    setEventModalOpen(true);
  };

  const openEditModal = (ev: CalendarHolidayEvent) => {
    setEditingEventId(ev.id);
    setFormState({
      title: ev.title,
      date: ev.date,
      endDate: ev.endDate || "",
      type: ev.type,
      isPaidHoliday: ev.isPaidHoliday,
      isOptional: ev.isOptional,
      description: ev.description || "",
    });
    setPreviewHoliday(null);
    setEventModalOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.title.trim()) {
      showToast("error", "Title is required.");
      return;
    }
    setSavingEvent(true);
    try {
      const payload: SaveCalendarEventPayload = {
        ...formState,
        title: formState.title.trim(),
        endDate: formState.endDate?.trim() ? formState.endDate.trim() : null,
        description: formState.description?.trim() ? formState.description.trim() : null,
      };
      if (editingEventId) {
        await updateCalendarEventApi(editingEventId, payload);
        showToast("success", "Calendar event updated.");
      } else {
        await createCalendarEventApi(payload);
        showToast("success", "Holiday / calendar event added.");
      }
      setEventModalOpen(false);
      await loadData(true);
    } catch (err: any) {
      showToast("error", err?.message || "Failed to save calendar event.");
    } finally {
      setSavingEvent(false);
    }
  };

  const handleDeleteEvent = async (ev: CalendarHolidayEvent) => {
    if (!window.confirm(`Delete "${ev.title}" (${formatCalendarDateLabel(ev.date)})?`)) return;
    try {
      await deleteCalendarEventApi(ev.id);
      setPreviewHoliday(null);
      showToast("success", `Deleted "${ev.title}".`);
      await loadData(true);
    } catch (err: any) {
      showToast("error", err?.message || "Failed to delete event.");
    }
  };

  const handleSeedDefaults = async () => {
    if (
      !window.confirm(
        `Add standard national public holidays for ${year}? Existing dates will be skipped.`
      )
    ) {
      return;
    }
    setSeedingDefaults(true);
    try {
      const res = await seedStandardHolidaysApi(year);
      showToast(
        "success",
        res.createdCount > 0
          ? `Added ${res.createdCount} standard holiday(s) for ${year}.`
          : `Standard holidays for ${year} are already present.`
      );
      await loadData(true);
    } catch (err: any) {
      showToast("error", err?.message || "Failed to seed standard holidays.");
    } finally {
      setSeedingDefaults(false);
    }
  };

  // Deduplicated celebrations list combining year & upcoming
  const allCelebrations = useMemo(() => {
    const seen = new Set<string>();
    const merged: CalendarCelebrationItem[] = [];
    [...upcomingCelebrations, ...yearCelebrations].forEach((c) => {
      const key = `${c.type}:${c.userId}:${c.date}`;
      if (seen.has(key)) return;
      seen.add(key);
      merged.push(c);
    });
    return merged;
  }, [upcomingCelebrations, yearCelebrations]);

  // Days grid construction (Monday-first: Monday to Sunday)
  const calendarDays = useMemo(() => {
    const rawFirstDay = new Date(year, month, 1).getDay();
    const firstDayIndex = (rawFirstDay + 6) % 7;
    const lastDayCurrentMonth = new Date(year, month + 1, 0).getDate();
    const lastDayPrevMonth = new Date(year, month, 0).getDate();

    const days: {
      date: Date;
      dateString: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      isWeekend: boolean;
    }[] = [];

    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, lastDayPrevMonth - i);
      const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      const dayOfWeek = d.getDay();
      days.push({
        date: d,
        dateString: ds,
        dayNumber: lastDayPrevMonth - i,
        isCurrentMonth: false,
        isToday: ds === todayString,
        isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
      });
    }

    for (let i = 1; i <= lastDayCurrentMonth; i++) {
      const d = new Date(year, month, i);
      const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(i).padStart(2, "0")}`;
      const dayOfWeek = d.getDay();
      days.push({
        date: d,
        dateString: ds,
        dayNumber: i,
        isCurrentMonth: true,
        isToday: ds === todayString,
        isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
      });
    }

    const totalCells = days.length <= 35 ? 35 : 42;
    const remainingDays = totalCells - days.length;
    for (let i = 1; i <= remainingDays; i++) {
      const d = new Date(year, month + 1, i);
      const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      const dayOfWeek = d.getDay();
      days.push({
        date: d,
        dateString: ds,
        dayNumber: i,
        isCurrentMonth: false,
        isToday: ds === todayString,
        isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
      });
    }

    return days;
  }, [year, month, todayString]);

  // Index events by "YYYY-MM-DD"
  const eventsByDate = useMemo(() => {
    const map = new Map<
      string,
      {
        holidays: CalendarHolidayEvent[];
        leaves: CalendarMyLeave[];
        meetings: MeetingItem[];
        tasks: CalendarTask[];
        celebrations: CalendarCelebrationItem[];
      }
    >();

    const getEntry = (key: string) => {
      let entry = map.get(key);
      if (!entry) {
        entry = { holidays: [], leaves: [], meetings: [], tasks: [], celebrations: [] };
        map.set(key, entry);
      }
      return entry;
    };

    holidays.forEach((h) => {
      expandEventDates(h.date, h.endDate).forEach((dKey) => {
        getEntry(dKey).holidays.push(h);
      });
    });

    myLeaves.forEach((lv) => {
      expandEventDates(lv.startDate, lv.endDate).forEach((dKey) => {
        getEntry(dKey).leaves.push(lv);
      });
    });

    meetings.forEach((m) => {
      if (!m.startsAt) return;
      const key = m.startsAt.split("T")[0];
      getEntry(key).meetings.push(m);
    });

    tasks.forEach((t) => {
      if (!t.dueAt) return;
      const key = t.dueAt.split("T")[0];
      getEntry(key).tasks.push(t);
    });

    allCelebrations.forEach((c) => {
      getEntry(c.date).celebrations.push(c);
    });

    return map;
  }, [holidays, myLeaves, meetings, tasks, allCelebrations]);

  // Events on selected day
  const selectedDayEvents = useMemo(() => {
    return (
      eventsByDate.get(selectedDateKey) || {
        holidays: [],
        leaves: [],
        meetings: [],
        tasks: [],
        celebrations: [],
      }
    );
  }, [eventsByDate, selectedDateKey]);

  // Month summary stats
  const currentMonthStats = useMemo(() => {
    let holidayCount = 0;
    let leaveCount = 0;
    let meetingCount = 0;
    let taskCount = 0;
    let overdueCount = 0;
    let celebrationCount = 0;

    holidays.forEach((h) => {
      const dates = expandEventDates(h.date, h.endDate);
      if (dates.some((d) => d.startsWith(monthPrefix))) {
        holidayCount++;
      }
    });

    myLeaves.forEach((lv) => {
      const dates = expandEventDates(lv.startDate, lv.endDate);
      if (dates.some((d) => d.startsWith(monthPrefix))) {
        leaveCount++;
      }
    });

    meetings.forEach((m) => {
      if (m.startsAt && m.startsAt.startsWith(monthPrefix)) {
        meetingCount++;
      }
    });

    tasks.forEach((t) => {
      if (t.dueAt && t.dueAt.startsWith(monthPrefix)) {
        taskCount++;
      }
      if (isTaskOverdue(t, todayString)) {
        overdueCount++;
      }
    });

    allCelebrations.forEach((c) => {
      if (c.date.startsWith(monthPrefix)) {
        celebrationCount++;
      }
    });

    return {
      holidays: holidayCount,
      leaves: leaveCount,
      celebrations: celebrationCount,
      meetings: meetingCount,
      tasks: taskCount,
      overdue: overdueCount,
      total: holidayCount + leaveCount + celebrationCount + meetingCount + taskCount,
    };
  }, [holidays, myLeaves, meetings, tasks, allCelebrations, monthPrefix, todayString]);

  // Chronological Agenda List
  const agendaList = useMemo(() => {
    const list: Array<
      | { type: "holiday"; dateString: string; item: CalendarHolidayEvent }
      | { type: "leave"; dateString: string; item: CalendarMyLeave }
      | { type: "celebration"; dateString: string; item: CalendarCelebrationItem }
      | { type: "meeting"; dateString: string; item: MeetingItem }
      | { type: "task"; dateString: string; item: CalendarTask }
    > = [];

    if (eventTypeFilter === "all" || eventTypeFilter === "holidays") {
      holidays.forEach((h) => {
        list.push({ type: "holiday", dateString: h.date, item: h });
      });
    }

    if (eventTypeFilter === "all" || eventTypeFilter === "leaves") {
      myLeaves.forEach((lv) => {
        list.push({ type: "leave", dateString: lv.startDate, item: lv });
      });
    }

    if (eventTypeFilter === "all" || eventTypeFilter === "celebrations") {
      allCelebrations
        .filter((c) => c.date.startsWith(monthPrefix))
        .forEach((c) => {
          list.push({ type: "celebration", dateString: c.date, item: c });
        });
    }

    if (canViewMeetings && (eventTypeFilter === "all" || eventTypeFilter === "meetings")) {
      meetings.forEach((m) => {
        if (m.startsAt) {
          list.push({ type: "meeting", dateString: m.startsAt.split("T")[0], item: m });
        }
      });
    }

    if (canViewTasks && (eventTypeFilter === "all" || eventTypeFilter === "tasks")) {
      tasks.forEach((t) => {
        if (t.dueAt) {
          list.push({ type: "task", dateString: t.dueAt.split("T")[0], item: t });
        }
      });
    }

    if (canViewTasks && eventTypeFilter === "overdue") {
      tasks
        .filter((t) => isTaskOverdue(t, todayString))
        .forEach((t) => {
          if (t.dueAt) {
            list.push({ type: "task", dateString: t.dueAt.split("T")[0], item: t });
          }
        });
    }

    return list.sort((a, b) => a.dateString.localeCompare(b.dateString));
  }, [
    holidays,
    myLeaves,
    allCelebrations,
    monthPrefix,
    meetings,
    tasks,
    eventTypeFilter,
    todayString,
    canViewMeetings,
    canViewTasks,
  ]);

  const weekDayLabels = [
    { short: "Mon", full: "Monday", isWeekend: false },
    { short: "Tue", full: "Tuesday", isWeekend: false },
    { short: "Wed", full: "Wednesday", isWeekend: false },
    { short: "Thu", full: "Thursday", isWeekend: false },
    { short: "Fri", full: "Friday", isWeekend: false },
    { short: "Sat", full: "Saturday", isWeekend: true },
    { short: "Sun", full: "Sunday", isWeekend: true },
  ];

  const nextUpcomingHoliday = upcomingHolidays[0] ?? null;

  const toggleLegendFilter = (target: FilterEventType) => {
    setEventTypeFilter((prev) => (prev === target ? "all" : target));
  };

  return (
    <div className="space-y-4">
      {/* 1. Polished Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
            <CalendarDays size={21} />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Company Calendar
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Holidays, leaves, birthdays &amp; work anniversaries
              {canViewMeetings || canViewTasks ? ", meetings & tasks" : ""} in one view.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData(true)}
            disabled={refreshing}
            title="Sync calendar"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            <RotateCw
              size={14}
              className={refreshing ? "animate-spin text-blue-600" : "text-slate-500"}
            />
            <span>Sync</span>
          </button>

          {canManageCalendar && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 transition cursor-pointer"
            >
              <Plus size={15} />
              <span>Add Event</span>
            </button>
          )}
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-xs ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-current opacity-60 hover:opacity-100 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50/80 p-4 text-xs font-semibold text-red-700 shadow-2xs">
          <AlertCircle size={17} className="shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Upcoming Birthdays & Work Anniversaries (Horizontal above Calendar) */}
      <CelebrationsCard
        celebrations={upcomingCelebrations}
        variant="calendar"
        layout="horizontal"
        maxItems={3}
        onSelectCelebration={setPreviewCelebration}
        onBrowseAll={() => navigate("/greetings")}
      />

      {loading && !refreshing && (
        <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-14 text-slate-500 shadow-xs">
          <Loader2 size={20} className="animate-spin text-blue-600" />
          <span className="text-sm font-semibold text-slate-700">Loading calendar...</span>
        </div>
      )}

      {/* 2. Single-Row Navigation & View Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center rounded-xl border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              title="Previous Month"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="border-x border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              title="Next Month"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
            {monthTitle}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(viewMode === "month" || viewMode === "agenda") && (
            <select
              aria-label="Filter calendar event type"
              value={eventTypeFilter}
              onChange={(e) => setEventTypeFilter(e.target.value as FilterEventType)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="all">All ({currentMonthStats.total})</option>
              <option value="holidays">Holidays ({currentMonthStats.holidays})</option>
              <option value="leaves">My Leaves ({currentMonthStats.leaves})</option>
              <option value="celebrations">
                Birthdays &amp; Anniversaries ({currentMonthStats.celebrations})
              </option>
              {canViewMeetings && (
                <option value="meetings">Meetings ({currentMonthStats.meetings})</option>
              )}
              {canViewTasks && (
                <option value="tasks">Tasks ({currentMonthStats.tasks})</option>
              )}
              {canViewTasks && currentMonthStats.overdue > 0 && (
                <option value="overdue">Overdue ({currentMonthStats.overdue})</option>
              )}
            </select>
          )}

          <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("month")}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                viewMode === "month"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Month
            </button>
            <button
              type="button"
              onClick={() => setViewMode("agenda")}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                viewMode === "agenda"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Agenda
            </button>
            <button
              type="button"
              onClick={() => setViewMode("holidays")}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                viewMode === "holidays"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Holidays ({holidays.length})
            </button>
          </div>
        </div>
      </div>

      {/* 3. Main Workspace Area */}
      {viewMode === "month" ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Month Calendar Grid (8 cols on xl) */}
          <div className="xl:col-span-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs overflow-hidden flex flex-col justify-between">
            {/* Days of week header */}
            <div className="grid grid-cols-7 gap-px bg-slate-200/80 rounded-t-xl overflow-hidden border border-b-0 border-slate-200">
              {weekDayLabels.map((day) => (
                <div
                  key={day.short}
                  className={`py-2.5 text-center text-[11px] font-bold uppercase tracking-wider ${
                    day.isWeekend
                      ? "text-slate-400 bg-slate-50"
                      : "text-slate-600 bg-white"
                  }`}
                >
                  <span className="hidden sm:inline">{day.full}</span>
                  <span className="sm:hidden">{day.short}</span>
                </div>
              ))}
            </div>

            {/* Calendar Cells Grid */}
            <div className="grid grid-cols-7 gap-px bg-slate-200/80 rounded-b-xl overflow-hidden border border-slate-200">
              {calendarDays.map((cell) => {
                const dayEvents = eventsByDate.get(cell.dateString);

                const showHolidays =
                  eventTypeFilter === "all" || eventTypeFilter === "holidays";
                const showLeaves =
                  eventTypeFilter === "all" || eventTypeFilter === "leaves";
                const showCelebrations =
                  eventTypeFilter === "all" || eventTypeFilter === "celebrations";
                const showMeetings =
                  canViewMeetings &&
                  (eventTypeFilter === "all" || eventTypeFilter === "meetings");
                const showTasks =
                  canViewTasks &&
                  (eventTypeFilter === "all" ||
                    eventTypeFilter === "tasks" ||
                    eventTypeFilter === "overdue");

                const dayHolidays = showHolidays ? dayEvents?.holidays || [] : [];
                const dayLeaves = showLeaves ? dayEvents?.leaves || [] : [];
                const dayCelebrations = showCelebrations
                  ? dayEvents?.celebrations || []
                  : [];
                const dayMeetings = showMeetings ? dayEvents?.meetings || [] : [];
                const dayTasks = showTasks
                  ? eventTypeFilter === "overdue"
                    ? (dayEvents?.tasks || []).filter((t) =>
                        isTaskOverdue(t, todayString)
                      )
                    : dayEvents?.tasks || []
                  : [];

                const hasHoliday = dayHolidays.some((h) => h.type !== "COMPANY_EVENT");
                const hasBirthday = dayCelebrations.some((c) => c.type === "BIRTHDAY");
                const hasAnniversary = dayCelebrations.some(
                  (c) => c.type === "WORK_ANNIVERSARY"
                );
                const isSelected = cell.dateString === selectedDateKey;

                const boxBgStyle = !cell.isCurrentMonth
                  ? "bg-slate-50/75 text-slate-400 hover:bg-slate-100/60"
                  : hasHoliday
                  ? "bg-emerald-50/40 text-slate-800 hover:bg-emerald-50/70"
                  : cell.isToday
                  ? "bg-blue-50/35 text-slate-900 hover:bg-blue-50/55"
                  : hasBirthday
                  ? "bg-rose-50/45 text-slate-900 hover:bg-rose-50/75"
                  : hasAnniversary
                  ? "bg-amber-50/45 text-slate-900 hover:bg-amber-50/75"
                  : cell.isWeekend
                  ? "bg-slate-50/45 text-slate-700 hover:bg-slate-100/60"
                  : "bg-white text-slate-800 hover:bg-slate-50/80";

                const selectionRing = isSelected
                  ? "ring-2 ring-blue-600 ring-inset bg-blue-50/20"
                  : "";

                const datePillStyle = cell.isToday
                  ? "bg-blue-600 text-white font-bold shadow-xs"
                  : cell.isCurrentMonth
                  ? "text-slate-800 font-semibold"
                  : "text-slate-400 font-medium";

                const totalCellItems =
                  dayHolidays.length +
                  dayLeaves.length +
                  dayCelebrations.length +
                  dayMeetings.length +
                  dayTasks.length;

                const celebrationChipLimit =
                  eventTypeFilter === "celebrations"
                    ? 3
                    : dayHolidays.length + dayLeaves.length === 0
                    ? 2
                    : 1;

                const shownCelebrations = dayCelebrations.slice(0, celebrationChipLimit);
                const shownHolidays = dayHolidays.slice(0, 2);
                const shownLeaves = dayLeaves.slice(
                  0,
                  dayHolidays.length > 0 ? 1 : 2
                );
                const remainingSlotBudget = Math.max(
                  0,
                  3 - shownHolidays.length - shownLeaves.length - shownCelebrations.length
                );
                const shownMeetings = dayMeetings.slice(
                  0,
                  remainingSlotBudget > 0 ? 1 : 0
                );
                const shownTasks = dayTasks.slice(
                  0,
                  remainingSlotBudget - shownMeetings.length > 0 ? 1 : 0
                );
                const visibleCount =
                  shownHolidays.length +
                  shownLeaves.length +
                  shownCelebrations.length +
                  shownMeetings.length +
                  shownTasks.length;

                return (
                  <div
                    key={cell.dateString}
                    onClick={() => setSelectedDate(cell.date)}
                    className={`min-h-[104px] sm:min-h-[116px] p-1.5 sm:p-2 transition flex flex-col justify-between cursor-pointer ${boxBgStyle} ${selectionRing}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${datePillStyle}`}
                      >
                        {cell.dayNumber}
                      </span>

                      <div className="flex items-center gap-1">
                        {dayCelebrations.length > 0 && (
                          <span
                            title={`${dayCelebrations.length} celebration(s) on this date`}
                            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                              hasBirthday
                                ? "bg-rose-100/90 text-rose-700"
                                : "bg-amber-100/90 text-amber-800"
                            }`}
                          >
                            {hasBirthday ? <Cake size={9} /> : null}
                            {hasAnniversary ? <Award size={9} /> : null}
                          </span>
                        )}
                        {totalCellItems > 0 && (
                          <span className="text-[10px] font-semibold text-slate-400">
                            {totalCellItems}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Chips List */}
                    <div className="mt-1.5 flex-1 space-y-1 overflow-hidden">
                      {shownHolidays.map((h) => {
                        const cfg = CALENDAR_EVENT_TYPE_CONFIG[h.type];
                        return (
                          <div
                            key={`h-${h.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewHoliday(h);
                            }}
                            title={`${h.title} (${cfg.label})`}
                            className={`flex items-center gap-1.5 truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold border transition cursor-pointer ${cfg.badgeClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full shrink-0 ${cfg.dotClass}`}
                            />
                            <span className="truncate">{h.title}</span>
                          </div>
                        );
                      })}

                      {shownLeaves.map((lv) => (
                        <div
                          key={`lv-${lv.id}`}
                          title={`Approved Leave: ${lv.policyName}`}
                          className="flex items-center gap-1.5 truncate rounded-md bg-sky-100/90 text-sky-900 border border-sky-300/80 px-1.5 py-0.5 text-[10px] font-semibold"
                        >
                          <Plane size={9} className="shrink-0 text-sky-600" />
                          <span className="truncate">{lv.policyName}</span>
                        </div>
                      ))}

                      {shownCelebrations.map((c) => {
                        const isBirthday = c.type === "BIRTHDAY";
                        return (
                          <div
                            key={c.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewCelebration(c);
                            }}
                            title={`${c.name} — ${
                              isBirthday
                                ? "Birthday (click to wish)"
                                : formatAnniversaryMilestone(c.yearsCompleted)
                            }`}
                            className={`flex items-center gap-1.5 truncate rounded-md px-1.5 py-0.5 text-[10px] font-bold border shadow-2xs transition cursor-pointer ${
                              isBirthday
                                ? "bg-gradient-to-r from-rose-100 to-pink-100 text-rose-900 border-rose-300 hover:from-rose-200/80 hover:to-pink-200/80"
                                : "bg-gradient-to-r from-amber-100 to-yellow-100 text-amber-900 border-amber-300 hover:from-amber-200/80 hover:to-yellow-200/80"
                            }`}
                          >
                            {isBirthday ? (
                              <Cake size={10} className="shrink-0 text-rose-600" />
                            ) : (
                              <Award size={10} className="shrink-0 text-amber-600" />
                            )}
                            <span className="truncate">{c.name}</span>
                          </div>
                        );
                      })}

                      {shownMeetings.map((m) => {
                        const isDone = m.status === "COMPLETED";
                        const isCancelled = m.status === "CANCELLED";
                        const chipColor = isDone
                          ? "bg-emerald-100/90 text-emerald-900 border border-emerald-300/80"
                          : isCancelled
                          ? "bg-rose-100/90 text-rose-900 border border-rose-300/80"
                          : "bg-blue-100/90 text-blue-900 border border-blue-300/80";
                        const dotColor = isDone
                          ? "bg-emerald-600"
                          : isCancelled
                          ? "bg-rose-600"
                          : "bg-blue-600";

                        return (
                          <div
                            key={`m-${m.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewMeeting(m);
                            }}
                            className={`flex items-center gap-1.5 truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium cursor-pointer ${chipColor}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotColor}`}
                            />
                            <span className="truncate">{m.title}</span>
                          </div>
                        );
                      })}

                      {shownTasks.map((t) => {
                        const isOverdue = isTaskOverdue(t, todayString);
                        return (
                          <div
                            key={`t-${t.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewTask(t);
                            }}
                            className={`flex items-center gap-1.5 truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium cursor-pointer ${
                              isOverdue
                                ? "bg-red-100 text-red-900 border border-red-300 font-semibold"
                                : "bg-amber-100/90 text-amber-900 border border-amber-300/80"
                            }`}
                          >
                            {isOverdue ? (
                              <AlertTriangle size={10} className="shrink-0 text-red-600" />
                            ) : (
                              <CheckSquare size={10} className="shrink-0 text-amber-700" />
                            )}
                            <span className="truncate">{t.title}</span>
                          </div>
                        );
                      })}

                      {totalCellItems > visibleCount && (
                        <div className="text-[9.5px] font-bold text-slate-500 pl-1">
                          +{totalCellItems - visibleCount} more
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Interactive Legend + Next Holiday Bar */}
            <div className="mt-3 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="mr-1 font-semibold text-slate-400">Legend:</span>
                <button
                  type="button"
                  onClick={() => toggleLegendFilter("holidays")}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold transition cursor-pointer ${
                    eventTypeFilter === "holidays"
                      ? "border-emerald-400 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span>Holidays</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleLegendFilter("leaves")}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold transition cursor-pointer ${
                    eventTypeFilter === "leaves"
                      ? "border-sky-400 bg-sky-50 text-sky-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span className="h-2 w-2 rounded-full bg-sky-500" />
                  <span>My Leaves</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleLegendFilter("celebrations")}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold transition cursor-pointer ${
                    eventTypeFilter === "celebrations"
                      ? "border-rose-400 bg-rose-50 text-rose-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Cake size={11} className="text-rose-500" />
                  <span>Birthdays</span>
                  <span className="text-slate-300">/</span>
                  <Award size={11} className="text-amber-500" />
                  <span>Anniversaries</span>
                </button>
                {canViewMeetings && (
                  <button
                    type="button"
                    onClick={() => toggleLegendFilter("meetings")}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold transition cursor-pointer ${
                      eventTypeFilter === "meetings"
                        ? "border-blue-400 bg-blue-50 text-blue-800"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full bg-blue-600" />
                    <span>Meetings</span>
                  </button>
                )}
                {canViewTasks && (
                  <button
                    type="button"
                    onClick={() => toggleLegendFilter("tasks")}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold transition cursor-pointer ${
                      eventTypeFilter === "tasks"
                        ? "border-amber-400 bg-amber-50 text-amber-800"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full bg-amber-500" />
                    <span>Tasks</span>
                  </button>
                )}
              </div>

              {nextUpcomingHoliday && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/45 px-3 py-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setPreviewHoliday(nextUpcomingHoliday)}
                    className="flex min-w-0 items-center gap-2 text-left hover:underline cursor-pointer"
                  >
                    <CalendarHeart size={14} className="shrink-0 text-emerald-600" />
                    <span className="font-semibold text-slate-700 truncate">
                      Next Holiday:{" "}
                      <strong className="text-slate-900">
                        {nextUpcomingHoliday.title}
                      </strong>{" "}
                      ({formatCalendarDateLabel(nextUpcomingHoliday.date)})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("holidays")}
                    className="shrink-0 font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    View all →
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 4. Right Column: Day Agenda */}
          <div className="xl:col-span-4 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-600">
                      Day Agenda
                    </span>
                    <h3 className="text-base font-bold text-slate-900">
                      {new Intl.DateTimeFormat("en-US", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      }).format(selectedDate)}
                    </h3>
                  </div>

                  {canManageCalendar ? (
                    <button
                      type="button"
                      onClick={() => openCreateModal(selectedDateKey)}
                      title="Add Holiday / Event on this date"
                      className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition active:scale-95 cursor-pointer shadow-2xs"
                    >
                      <Plus size={16} />
                    </button>
                  ) : canViewMeetings ? (
                    <button
                      type="button"
                      onClick={() => navigate("/meetings")}
                      title="Schedule meeting"
                      className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 transition active:scale-95 cursor-pointer shadow-2xs"
                    >
                      <Plus size={16} />
                    </button>
                  ) : null}
                </div>

                {/* Items on selected date */}
                <div className="space-y-3 overflow-y-auto max-h-[540px] pr-0.5">
                  {selectedDayEvents.holidays.length === 0 &&
                  selectedDayEvents.leaves.length === 0 &&
                  selectedDayEvents.meetings.length === 0 &&
                  selectedDayEvents.tasks.length === 0 &&
                  selectedDayEvents.celebrations.length === 0 ? (
                    <div className="py-10 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-slate-300 ring-1 ring-slate-100">
                        <CalendarDays size={22} />
                      </div>
                      <p className="mt-3 text-xs font-bold text-slate-700">
                        No events on this day
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400 max-w-[200px] mx-auto">
                        {canManageCalendar
                          ? "Add a company holiday or event for this date."
                          : "Regular working day with no scheduled holidays or events."}
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Birthdays & Work Anniversaries on this date */}
                      {selectedDayEvents.celebrations.map((c) => {
                        const isBirthday = c.type === "BIRTHDAY";
                        const isSelf = c.userId === currentUserId;
                        return (
                          <div
                            key={c.id}
                            onClick={() => setPreviewCelebration(c)}
                            className={`rounded-2xl border p-3.5 shadow-2xs transition hover:shadow-md cursor-pointer ${
                              isBirthday
                                ? "border-rose-200/90 bg-gradient-to-r from-rose-50/80 to-pink-50/40"
                                : "border-amber-200/90 bg-gradient-to-r from-amber-50/80 to-yellow-50/40"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  isBirthday
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {isBirthday ? <Cake size={10} /> : <Award size={10} />}
                                {isBirthday
                                  ? "BIRTHDAY"
                                  : formatAnniversaryMilestone(c.yearsCompleted)}
                              </span>

                              {!isSelf && canSendMessage && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold text-white ${
                                    isBirthday ? "bg-rose-600" : "bg-amber-600"
                                  }`}
                                >
                                  <Send size={9} />
                                  Wish
                                </span>
                              )}
                            </div>

                            <div className="mt-2.5 flex items-center gap-2.5">
                              <Avatar
                                name={c.name}
                                seed={c.userId}
                                src={c.avatarPath}
                                size={36}
                                className={`ring-2 ${
                                  isBirthday ? "ring-rose-200" : "ring-amber-200"
                                }`}
                              />
                              <div className="min-w-0">
                                <h4 className="text-xs font-bold text-slate-900 truncate">
                                  {c.name}
                                </h4>
                                {(c.designation || c.department) && (
                                  <p className="mt-0.5 text-[11px] text-slate-600 truncate">
                                    {[c.designation, c.department].filter(Boolean).join(" • ")}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {/* Holidays & Company Events */}
                      {selectedDayEvents.holidays.map((h) => {
                        const cfg = CALENDAR_EVENT_TYPE_CONFIG[h.type];
                        return (
                          <div
                            key={`day-h-${h.id}`}
                            onClick={() => setPreviewHoliday(h)}
                            className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 shadow-2xs hover:shadow-md transition cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${cfg.badgeClass}`}
                              >
                                <CalendarHeart size={10} />
                                {cfg.label}
                              </span>
                              {h.type !== "COMPANY_EVENT" && (
                                <span className="text-[10px] font-semibold text-slate-500">
                                  {h.isPaidHoliday ? "Paid Holiday" : "Unpaid"}
                                </span>
                              )}
                            </div>
                            <h4 className="mt-2 text-xs font-bold text-slate-900">{h.title}</h4>
                            {h.description && (
                              <p className="mt-1 text-[11px] text-slate-600 line-clamp-2">
                                {h.description}
                              </p>
                            )}
                          </div>
                        );
                      })}

                      {/* My Approved Leaves */}
                      {selectedDayEvents.leaves.map((lv) => (
                        <div
                          key={`day-lv-${lv.id}`}
                          className="rounded-2xl border border-sky-200 bg-sky-50/50 p-3.5 shadow-2xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-800">
                              <Plane size={11} />
                              APPROVED LEAVE
                            </span>
                            <span className="text-[10px] font-semibold text-sky-700">
                              {lv.totalDays} day(s){lv.isLwp ? " • LWP" : ""}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs font-bold text-slate-900">
                            {lv.policyName}
                          </p>
                          {lv.reason && (
                            <p className="mt-0.5 text-[11px] text-slate-600 line-clamp-2">
                              {lv.reason}
                            </p>
                          )}
                        </div>
                      ))}

                      {/* Meetings */}
                      {canViewMeetings &&
                        selectedDayEvents.meetings.map((meeting) => (
                          <div
                            key={meeting.id}
                            onClick={() => setPreviewMeeting(meeting)}
                            className={`group rounded-2xl border p-3.5 shadow-2xs hover:shadow-md transition cursor-pointer ${
                              meeting.status === "COMPLETED"
                                ? "border-emerald-200/90 bg-emerald-50/30"
                                : meeting.status === "CANCELLED"
                                ? "border-rose-200/90 bg-rose-50/30"
                                : "border-slate-200 bg-white hover:border-blue-300"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                                <Clock size={10} />
                                {formatTime(meeting.startsAt)} ({meeting.durationMinutes}m)
                              </span>
                              <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                                {meeting.status}
                              </span>
                            </div>
                            <h4 className="mt-2 text-xs font-bold text-slate-900 group-hover:text-blue-600 transition">
                              {meeting.title}
                            </h4>
                          </div>
                        ))}

                      {/* Tasks */}
                      {canViewTasks &&
                        selectedDayEvents.tasks.map((task) => {
                          const isOverdue = isTaskOverdue(task, todayString);
                          return (
                            <div
                              key={task.id}
                              onClick={() => setPreviewTask(task)}
                              className={`rounded-2xl border p-3.5 shadow-2xs hover:shadow-md transition cursor-pointer ${
                                isOverdue
                                  ? "border-red-300 bg-red-50/70"
                                  : "border-amber-200/90 bg-amber-50/40"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span
                                  className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                                    isOverdue ? "text-red-800" : "text-amber-800"
                                  }`}
                                >
                                  {isOverdue ? (
                                    <AlertTriangle size={12} className="text-red-600" />
                                  ) : (
                                    <CheckSquare size={12} className="text-amber-600" />
                                  )}
                                  {isOverdue ? "OVERDUE TASK" : "TASK DUE"}
                                </span>
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                                  {task.priority || "NORMAL"}
                                </span>
                              </div>
                              <p className="mt-1.5 text-xs font-bold text-slate-900">
                                {task.title}
                              </p>
                            </div>
                          );
                        })}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : viewMode === "holidays" ? (
        /* Yearly Holiday Directory */
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {year} Holiday &amp; Company Events Directory
              </h3>
              <p className="text-xs text-slate-500">
                Official holidays, optional holidays, and company-wide dates visible to all employees.
              </p>
            </div>
            {canManageCalendar && (
              <div className="flex flex-wrap items-center gap-2 self-start">
                <button
                  type="button"
                  disabled={seedingDefaults}
                  onClick={() => void handleSeedDefaults()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer disabled:opacity-60"
                >
                  {seedingDefaults ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Sparkles size={14} />
                  )}
                  Load {year} Holidays
                </button>
                <button
                  type="button"
                  onClick={() => openCreateModal(`${year}-01-01`)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Plus size={14} />
                  Add Holiday / Event
                </button>
              </div>
            )}
          </div>

          {holidays.length === 0 ? (
            <div className="py-16 px-4 text-center space-y-3">
              <CalendarHeart size={36} className="mx-auto text-slate-300" />
              <p className="text-sm font-bold text-slate-700">
                No holidays configured for {year}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {canManageCalendar
                  ? `Click "Load ${year} Holidays" to add standard public holidays or create custom company holidays.`
                  : "HR/Admin has not published company holidays for this year yet."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Holiday / Event</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Pay Status</th>
                    <th className="py-3 px-4">Notes</th>
                    {canManageCalendar && <th className="py-3 px-4 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {holidays.map((h) => {
                    const cfg = CALENDAR_EVENT_TYPE_CONFIG[h.type];
                    const isPast = (h.endDate ?? h.date) < todayString;
                    return (
                      <tr
                        key={h.id}
                        className={`hover:bg-slate-50/70 transition ${isPast ? "opacity-70" : ""}`}
                      >
                        <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                          {formatCalendarDateLabel(h.date)}
                          {h.endDate && h.endDate !== h.date && (
                            <span className="text-slate-500">
                              {" "}
                              – {formatCalendarDateLabel(h.endDate)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">{h.title}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cfg.badgeClass}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
                            {cfg.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                          {h.type === "COMPANY_EVENT"
                            ? "Working Event"
                            : h.isPaidHoliday
                            ? "Paid Holiday"
                            : "Unpaid"}
                        </td>
                        <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                          {h.description || "—"}
                        </td>
                        {canManageCalendar && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(h)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                                title="Edit"
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteEvent(h)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Agenda / Timeline View */
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Chronological Timeline</h3>
              <p className="text-xs text-slate-500">
                Holidays, leaves, celebrations
                {canViewMeetings || canViewTasks ? ", meetings, and tasks" : ""} organized by date
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {agendaList.length} items
            </span>
          </div>

          {agendaList.length === 0 ? (
            <div className="py-16 text-center">
              <CalendarDays size={32} className="mx-auto text-slate-300" />
              <p className="mt-3.5 text-sm font-bold text-slate-700">No activities found</p>
              <p className="mt-1 text-xs text-slate-400">
                Try switching the filter or adding a holiday/event.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {agendaList.map((entry, idx) => {
                if (entry.type === "holiday") {
                  const h = entry.item;
                  const cfg = CALENDAR_EVENT_TYPE_CONFIG[h.type];
                  return (
                    <div
                      key={`agenda-h-${h.id}-${idx}`}
                      onClick={() => setPreviewHoliday(h)}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 hover:bg-emerald-50/40 px-3.5 rounded-2xl transition cursor-pointer"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                          <CalendarHeart size={18} />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 sm:text-sm">{h.title}</h4>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-bold text-slate-800">
                              {formatCalendarDateLabel(h.date)}
                            </span>
                            {h.description && (
                              <>
                                <span>•</span>
                                <span className="truncate max-w-md">{h.description}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-bold self-end sm:self-center ${cfg.badgeClass}`}
                      >
                        {cfg.label}
                      </span>
                    </div>
                  );
                }

                if (entry.type === "leave") {
                  const lv = entry.item;
                  return (
                    <div
                      key={`agenda-lv-${lv.id}-${idx}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 hover:bg-sky-50/40 px-3.5 rounded-2xl transition"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                          <Plane size={18} />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                            {lv.policyName} (Approved Leave)
                          </h4>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-bold text-slate-800">
                              {formatCalendarDateLabel(lv.startDate)}
                              {lv.endDate !== lv.startDate
                                ? ` – ${formatCalendarDateLabel(lv.endDate)}`
                                : ""}
                            </span>
                            <span>•</span>
                            <span>{lv.totalDays} day(s)</span>
                          </div>
                        </div>
                      </div>
                      <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-sky-700 self-end sm:self-center">
                        APPROVED
                      </span>
                    </div>
                  );
                }

                if (entry.type === "celebration") {
                  const c = entry.item;
                  const isBirthday = c.type === "BIRTHDAY";
                  return (
                    <div
                      key={`agenda-c-${c.id}-${idx}`}
                      onClick={() => setPreviewCelebration(c)}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 px-3.5 rounded-2xl transition cursor-pointer ${
                        isBirthday ? "hover:bg-rose-50/50" : "hover:bg-amber-50/50"
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <Avatar
                          name={c.name}
                          seed={c.userId}
                          src={c.avatarPath}
                          size={40}
                          className={`ring-2 ${
                            isBirthday ? "ring-rose-200" : "ring-amber-200"
                          }`}
                        />
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                            {c.name}
                          </h4>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-bold text-slate-800">
                              {formatCalendarDateLabel(c.date)}
                            </span>
                            {(c.designation || c.department) && (
                              <>
                                <span>•</span>
                                <span>
                                  {[c.designation, c.department].filter(Boolean).join(" • ")}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold self-end sm:self-center ${
                          isBirthday
                            ? "border-rose-200 bg-rose-50 text-rose-700"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {isBirthday ? <Cake size={11} /> : <Award size={11} />}
                        {isBirthday
                          ? "Birthday"
                          : formatAnniversaryMilestone(c.yearsCompleted)}
                      </span>
                    </div>
                  );
                }

                if (entry.type === "meeting") {
                  const m = entry.item;
                  const withWho = getMeetingWith(m);
                  return (
                    <div
                      key={`agenda-m-${m.id}-${idx}`}
                      onClick={() => setPreviewMeeting(m)}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 hover:bg-slate-50 px-3.5 rounded-2xl transition cursor-pointer"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                          <Video size={18} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                              {m.title}
                            </h4>
                            {withWho.type !== "none" && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 border border-blue-200/60 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                                <User size={11} className="text-blue-600 shrink-0" />
                                <span>With: {withWho.name}</span>
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-bold text-slate-800">{entry.dateString}</span>
                            <span>•</span>
                            <span>
                              {formatTime(m.startsAt)} -{" "}
                              {formatEndTime(m.startsAt, m.durationMinutes)}
                            </span>
                          </div>
                        </div>
                      </div>
                      <span className="rounded px-2.5 py-0.5 text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 self-end sm:self-center">
                        {m.status}
                      </span>
                    </div>
                  );
                }

                const t = entry.item;
                const isOverdue = isTaskOverdue(t, todayString);
                return (
                  <div
                    key={`agenda-t-${t.id}-${idx}`}
                    onClick={() => setPreviewTask(t)}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 px-3.5 rounded-2xl transition cursor-pointer ${
                      isOverdue ? "bg-red-50/50 hover:bg-red-50" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${
                          isOverdue
                            ? "bg-red-100 text-red-600 ring-red-200"
                            : "bg-amber-50 text-amber-600 ring-amber-100"
                        }`}
                      >
                        {isOverdue ? <AlertTriangle size={18} /> : <CheckSquare size={18} />}
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 sm:text-sm">{t.title}</h4>
                        <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                          <span className="font-bold text-slate-800">{entry.dateString}</span>
                          <span>•</span>
                          <span className="uppercase text-[10px] font-bold text-amber-700">
                            Task Due ({t.priority})
                          </span>
                        </div>
                      </div>
                    </div>
                    <span
                      className={`rounded px-2.5 py-0.5 text-xs font-bold self-end sm:self-center ${
                        isOverdue ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {isOverdue ? "OVERDUE" : t.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Celebration Quick-Wish & Details Modal */}
      <CelebrationWishModal
        celebration={previewCelebration}
        onClose={() => setPreviewCelebration(null)}
        onJumpToDate={handleJumpToDate}
        onWishSent={(c) => showToast("success", `Wish sent to ${c.name}!`)}
        onCreateWishCard={canManageCalendar ? handleOpenWishStudio : undefined}
      />

      {/* Holiday / Event Preview Modal */}
      {previewHoliday && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                  <CalendarHeart size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{previewHoliday.title}</h3>
                  <p className="text-xs text-slate-500">
                    {formatCalendarDateLabel(previewHoliday.date)}
                    {previewHoliday.endDate && previewHoliday.endDate !== previewHoliday.date
                      ? ` to ${formatCalendarDateLabel(previewHoliday.endDate)}`
                      : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewHoliday(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Type</span>
                  <p className="mt-0.5 font-bold text-slate-800">
                    {CALENDAR_EVENT_TYPE_CONFIG[previewHoliday.type].label}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Pay Status
                  </span>
                  <p className="mt-0.5 font-bold text-slate-800">
                    {previewHoliday.type === "COMPANY_EVENT"
                      ? "Working Event"
                      : previewHoliday.isPaidHoliday
                      ? "Paid Holiday"
                      : "Unpaid"}
                  </p>
                </div>
              </div>

              {previewHoliday.description && (
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Description
                  </span>
                  <p className="mt-1 text-slate-700 whitespace-pre-wrap">
                    {previewHoliday.description}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              {canManageCalendar && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleDeleteEvent(previewHoliday)}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(previewHoliday)}
                    className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                  >
                    Edit
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setPreviewHoliday(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Holiday & Event Modal (Admin / HR) */}
      {eventModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <form
            onSubmit={(e) => void handleSaveEvent(e)}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingEventId
                    ? "Edit Holiday / Calendar Event"
                    : "Add Holiday / Calendar Event"}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Visible on the Dashboard &amp; Calendar to all employees and admins.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEventModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formState.title}
                  onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                  placeholder="e.g. Diwali Holiday / Annual Townhall"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Start Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formState.date}
                    onChange={(e) => setFormState((s) => ({ ...s, date: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    End Date (optional)
                  </label>
                  <input
                    type="date"
                    value={formState.endDate || ""}
                    min={formState.date}
                    onChange={(e) => setFormState((s) => ({ ...s, endDate: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={formState.type}
                    onChange={(e) => {
                      const nextType = e.target.value as CalendarEventType;
                      setFormState((s) => ({
                        ...s,
                        type: nextType,
                        isPaidHoliday: nextType === "COMPANY_EVENT" ? false : true,
                        isOptional: nextType === "OPTIONAL_HOLIDAY",
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none focus:border-blue-500"
                  >
                    <option value="PUBLIC_HOLIDAY">Public Holiday</option>
                    <option value="COMPANY_HOLIDAY">Company Holiday</option>
                    <option value="OPTIONAL_HOLIDAY">Optional Holiday</option>
                    <option value="COMPANY_EVENT">Company Event</option>
                  </select>
                </div>

                {formState.type !== "COMPANY_EVENT" && (
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formState.isPaidHoliday}
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, isPaidHoliday: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      Paid Holiday (No LOP)
                    </label>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description / Notes
                </label>
                <textarea
                  rows={3}
                  value={formState.description || ""}
                  onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
                  placeholder="Optional note for employees..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setEventModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEvent}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {savingEvent && <Loader2 size={14} className="animate-spin" />}
                {editingEventId ? "Save Changes" : "Create Event"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Meeting Details Modal */}
      {previewMeeting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                  <Video size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{previewMeeting.title}</h3>
                  <p className="text-xs text-slate-500">
                    {previewMeeting.startsAt ? previewMeeting.startsAt.split("T")[0] : ""} •{" "}
                    {formatTime(previewMeeting.startsAt)} -{" "}
                    {formatEndTime(previewMeeting.startsAt, previewMeeting.durationMinutes)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewMeeting(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Status</span>
                  <p className="mt-0.5 font-bold text-slate-800">{previewMeeting.status}</p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Organizer
                  </span>
                  <p className="mt-0.5 font-bold text-slate-800">
                    {previewMeeting.organizer?.name || "Unassigned"}
                  </p>
                </div>
              </div>

              {previewMeeting.location && (
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Location
                  </span>
                  <p className="mt-0.5 text-slate-800 flex items-center gap-1.5 break-all">
                    <MapPin size={13} className="shrink-0 text-slate-400" />
                    {previewMeeting.location}
                  </p>
                </div>
              )}

              {previewMeeting.meetingLink && (
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Meeting Link
                  </span>
                  <a
                    href={previewMeeting.meetingLink}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 text-blue-600 hover:underline flex items-center gap-1.5 break-all"
                  >
                    <ExternalLink size={13} className="shrink-0" />
                    {previewMeeting.meetingLink}
                  </a>
                </div>
              )}

              {previewMeeting.notes && (
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Notes</span>
                  <p className="mt-1 text-slate-700 whitespace-pre-wrap">
                    {previewMeeting.notes}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setPreviewMeeting(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewMeeting(null);
                  navigate("/meetings");
                }}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                Manage in Meetings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Task Details Modal */}
      {previewTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-100">
                  <CheckSquare size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{previewTask.title}</h3>
                  <p className="text-xs text-slate-500">
                    Due: {previewTask.dueAt ? previewTask.dueAt.split("T")[0] : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTask(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Status</span>
                  <p className="mt-0.5 font-bold text-slate-800">{previewTask.status}</p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Priority
                  </span>
                  <p className="mt-0.5 font-bold text-amber-800 uppercase">
                    {previewTask.priority}
                  </p>
                </div>
              </div>
              {previewTask.description && (
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Description
                  </span>
                  <p className="mt-1 text-slate-700 whitespace-pre-wrap">
                    {previewTask.description}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setPreviewTask(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewTask(null);
                  navigate("/tasks");
                }}
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
              >
                Manage in Tasks
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
