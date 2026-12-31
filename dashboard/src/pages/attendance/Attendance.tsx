import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  Loader2,
  LogIn,
  LogOut,
  Printer,
  Save,
  Search,
} from "lucide-react";
import AttendanceReport from "./AttendanceReport";
import AttendanceMonthlyView from "./AttendanceMonthlyView";
import AttendanceTrackingView from "./AttendanceTrackingView";
import {
  type AttendanceDepartmentOption,
  type AttendanceEmployeeOption,
  type AttendanceRecord,
  type AttendanceSessionState,
  type AttendanceStatus,
  type AttendanceWorkMode,
  type RegisterEntry,
} from "../../types/attendance";
import {
  ATTENDANCE_PUNCH_UPDATED_EVENT,
  SESSION_STATE_LABELS,
  SESSION_STATE_STYLES,
  WORK_MODE_LABELS,
  attendanceStatusLabel,
  attendanceStatusStyles,
  captureOptionalLocation,
  currentTimeInputValue,
  fetchAttendance,
  fetchAttendanceOptions,
  fetchSelfTodayAttendance,
  formatAttendanceTime,
  formatElapsedHms,
  formatWorkingTime,
  parseShiftTimeToMinutes,
  saveBulkAttendance,
  selfCheckIn,
  selfCheckOut,
  todayInputValue,
} from "../../lib/attendance";
import { fetchMyPermissions } from "../../lib/permissions";
import { getSession } from "../../lib/auth";

const STATUS_BUTTONS = [
  {
    status: "PRESENT" as const,
    letter: "P",
    label: "Present",
    selected: "border-emerald-600 bg-emerald-600 text-white shadow-emerald-500/25",
  },
  {
    status: "ABSENT" as const,
    letter: "A",
    label: "Absent",
    selected: "border-rose-600 bg-rose-600 text-white shadow-rose-500/25",
  },
  {
    status: "LATE" as const,
    letter: "L",
    label: "Late",
    selected: "border-amber-600 bg-amber-600 text-white shadow-amber-500/25",
  },
  {
    status: "HALF_DAY" as const,
    letter: "HD",
    label: "Half Day",
    selected: "border-orange-600 bg-orange-600 text-white shadow-orange-500/25",
  },
  {
    status: "LEAVE" as const,
    letter: "LV",
    label: "Leave",
    selected: "border-indigo-600 bg-indigo-600 text-white shadow-indigo-500/25",
  },
  {
    status: "WEEKEND" as const,
    letter: "W",
    label: "Weekend",
    selected: "border-slate-600 bg-slate-600 text-white shadow-slate-500/25",
  },
  {
    status: "HOLIDAY" as const,
    letter: "H",
    label: "Holiday",
    selected: "border-sky-600 bg-sky-600 text-white shadow-sky-500/25",
  },
];

const NON_WORKING_STATUSES: AttendanceStatus[] = ["ABSENT", "LEAVE", "WEEKEND", "HOLIDAY"];
const LATE_GRACE_MINUTES = 15;

function inputTime(value: string | null): string {
  const formatted = formatAttendanceTime(value);
  return formatted === "-" ? "" : formatted;
}

function formatRole(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function buildEntries(
  employees: AttendanceEmployeeOption[],
  records: AttendanceRecord[],
): Record<number, RegisterEntry> {
  const byEmployee = new Map(records.map((record) => [record.userId, record]));
  const entries: Record<number, RegisterEntry> = {};

  for (const employee of employees) {
    const record = byEmployee.get(employee.id);
    entries[employee.id] = {
      userId: employee.id,
      status: record?.status ?? "",
      checkIn: inputTime(record?.checkIn ?? null),
      checkOut: inputTime(record?.checkOut ?? null),
      notes: record?.notes ?? "",
      recordId: record?.id,
    };
  }

  return entries;
}

async function fetchRegisterData(selectedDate: string) {
  const [options, attendance] = await Promise.all([
    fetchAttendanceOptions(),
    fetchAttendance({ date: selectedDate, limit: 500 }),
  ]);
  return {
    employees: options.employees,
    departments: options.departments ?? [],
    records: attendance.records,
  };
}

export default function Attendance() {
  const currentUserId = getSession()?.user.id;
  const [activeTab, setActiveTab] = useState<"register" | "tracking" | "monthly" | "report">("register");
  const [date, setDate] = useState(todayInputValue());
  const [employees, setEmployees] = useState<AttendanceEmployeeOption[]>([]);
  const [departments, setDepartments] = useState<AttendanceDepartmentOption[]>([]);
  const [entries, setEntries] = useState<Record<number, RegisterEntry>>({});
  const [initialEntries, setInitialEntries] = useState<Record<number, RegisterEntry>>({});
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [permsLoaded, setPermsLoaded] = useState(false);
  const [perms, setPerms] = useState({
    canView: false,
    canCreate: false,
    canEdit: false,
    canDelete: false,
    canManage: false,
    canViewAll: false,
    canTracking: false,
    canMonthly: false,
    canReport: false,
  });

  const [todaySelfRecord, setTodaySelfRecord] = useState<AttendanceRecord | null>(null);
  const [punchWorkMode, setPunchWorkMode] = useState<AttendanceWorkMode>("OFFICE");
  const [punchNote, setPunchNote] = useState("");
  const [punching, setPunching] = useState(false);
  const [punchError, setPunchError] = useState("");
  const [punchSuccess, setPunchSuccess] = useState("");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const canWriteAny = perms.canManage || perms.canCreate || perms.canEdit || perms.canDelete;
  const canViewAllEmployees = perms.canManage || perms.canViewAll || canWriteAny;
  const canViewRegister = perms.canView || canViewAllEmployees;
  const canViewTeamTracking = perms.canManage || perms.canTracking;
  const canViewMonthly = perms.canManage || perms.canMonthly;
  const canViewReport = perms.canManage || perms.canReport;

  const allowedTabs = useMemo(() => {
    const tabs: Array<"register" | "tracking" | "monthly" | "report"> = [];
    if (canViewRegister) tabs.push("register");
    if (canViewTeamTracking) tabs.push("tracking");
    if (canViewMonthly) tabs.push("monthly");
    if (canViewReport) tabs.push("report");
    return tabs;
  }, [canViewRegister, canViewTeamTracking, canViewMonthly, canViewReport]);

  const effectiveTab = allowedTabs.includes(activeTab)
    ? activeTab
    : allowedTabs[0] ?? "register";

  const canModifyRow = useCallback(
    (entry: RegisterEntry): boolean => {
      if (perms.canManage) return true;
      return entry.recordId ? perms.canEdit : perms.canCreate;
    },
    [perms],
  );

  const canClearRow = useCallback(
    (entry: RegisterEntry): boolean => {
      if (perms.canManage) return true;
      return entry.recordId ? perms.canDelete : perms.canCreate;
    },
    [perms],
  );

  const loadTodaySelf = useCallback(async () => {
    if (!currentUserId) return;
    try {
      const res = await fetchSelfTodayAttendance(todayInputValue());
      setTodaySelfRecord(res.record);
      if (res.record?.workMode) {
        setPunchWorkMode(res.record.workMode);
      }
      setNowMs(Date.now());
    } catch {
      // Ignore silent self status errors
    }
  }, [currentUserId]);

  useEffect(() => {
    let active = true;
    fetchMyPermissions()
      .then((res) => {
        if (!active) return;
        const isAdmin = res.role?.toUpperCase() === "ADMIN";
        const codes = new Set(res.permissions);
        setPerms({
          canView: isAdmin || codes.has("attendance.view"),
          canManage: isAdmin || codes.has("attendance.manage"),
          canCreate: isAdmin || codes.has("attendance.create"),
          canEdit: isAdmin || codes.has("attendance.edit"),
          canDelete: isAdmin || codes.has("attendance.delete"),
          canViewAll: isAdmin || codes.has("attendance.viewAll"),
          canTracking: isAdmin || codes.has("attendance.tracking"),
          canMonthly: isAdmin || codes.has("attendance.monthly"),
          canReport: isAdmin || codes.has("attendance.report"),
        });
        setPermsLoaded(true);
      })
      .catch(() => {
        if (active) {
          setPerms({
            canView: false,
            canCreate: false,
            canEdit: false,
            canDelete: false,
            canManage: false,
            canViewAll: false,
            canTracking: false,
            canMonthly: false,
            canReport: false,
          });
          setPermsLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!currentUserId) return;
    let active = true;
    fetchSelfTodayAttendance(todayInputValue())
      .then((res) => {
        if (!active) return;
        setTodaySelfRecord(res.record);
        if (res.record?.workMode === "OFFICE" || res.record?.workMode === "WFH") {
          setPunchWorkMode(res.record.workMode);
        }
        setNowMs(Date.now());
      })
      .catch(() => undefined);

    const handleSync = () => {
      void loadTodaySelf();
    };
    window.addEventListener(ATTENDANCE_PUNCH_UPDATED_EVENT, handleSync);
    return () => {
      active = false;
      window.removeEventListener(ATTENDANCE_PUNCH_UPDATED_EVENT, handleSync);
    };
  }, [currentUserId, loadTodaySelf]);

  const selfSessionState: AttendanceSessionState = useMemo(() => {
    if (!todaySelfRecord) return "NOT_CHECKED_IN";
    if (todaySelfRecord.sessionState && todaySelfRecord.sessionState !== "ON_BREAK") {
      return todaySelfRecord.sessionState;
    }
    if (todaySelfRecord.checkIn && !todaySelfRecord.checkOut) return "WORKING";
    if (todaySelfRecord.checkIn && todaySelfRecord.checkOut) return "CHECKED_OUT";
    return "NOT_CHECKED_IN";
  }, [todaySelfRecord]);

  useEffect(() => {
    if (selfSessionState !== "WORKING") return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [selfSessionState]);

  useEffect(() => {
    if (!permsLoaded) return;
    let active = true;
    if (canViewRegister) {
      fetchRegisterData(date)
        .then(({ employees: loadedEmployees, departments: loadedDepts, records }) => {
          if (!active) return;
          const built = buildEntries(loadedEmployees, records);
          setEmployees(loadedEmployees);
          setDepartments(loadedDepts);
          setEntries(built);
          setInitialEntries(built);
          setDirty(false);
          setLoading(false);
        })
        .catch((error: unknown) => {
          if (!active) return;
          setErrorMessage(error instanceof Error ? error.message : "Unable to load the register");
          setLoading(false);
        });
    } else if (canViewMonthly || canViewReport) {
      fetchAttendanceOptions()
        .then((opts) => {
          if (!active) return;
          setEmployees(opts.employees);
          setDepartments(opts.departments ?? []);
          setLoading(false);
        })
        .catch(() => {
          if (active) setLoading(false);
        });
    } else {
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [date, permsLoaded, canViewRegister, canViewMonthly, canViewReport]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((employee) => {
      if (departmentFilter && employee.employeeProfile?.department?.id !== departmentFilter) {
        return false;
      }
      if (q) {
        const matchesName = employee.name.toLowerCase().includes(q);
        const matchesEmail = employee.email.toLowerCase().includes(q);
        const matchesCode = (employee.employeeProfile?.employeeCode ?? "")
          .toLowerCase()
          .includes(q);
        if (!matchesName && !matchesEmail && !matchesCode) return false;
      }
      return true;
    });
  }, [employees, search, departmentFilter]);

  const selfEmployeeOption = useMemo(
    () => employees.find((e) => e.id === currentUserId),
    [employees, currentUserId],
  );

  const liveWorkSeconds = useMemo(() => {
    const base = (todaySelfRecord?.workingMinutes ?? 0) * 60;
    if (selfSessionState !== "WORKING" || !todaySelfRecord?.activeSessionAt) return base;
    const activeMs = nowMs - new Date(todaySelfRecord.activeSessionAt).getTime();
    return base + Math.max(0, Math.floor(activeMs / 1000));
  }, [todaySelfRecord, selfSessionState, nowMs]);

  async function refreshRegisterAfterPunch(today: string) {
    if (date === today) {
      const refreshed = await fetchRegisterData(date);
      const built = buildEntries(refreshed.employees, refreshed.records);
      setEmployees(refreshed.employees);
      setDepartments(refreshed.departments);
      setEntries(built);
      setInitialEntries(built);
      setDirty(false);
    }
  }

  async function handlePunchIn() {
    setPunching(true);
    setPunchError("");
    setPunchSuccess("");
    try {
      const today = todayInputValue();
      const time = currentTimeInputValue();
      const geo = await captureOptionalLocation();
      const updated = await selfCheckIn({
        date: today,
        time,
        workMode: punchWorkMode,
        notes: punchNote.trim() || undefined,
        latitude: geo?.latitude ?? null,
        longitude: geo?.longitude ?? null,
      });
      setTodaySelfRecord(updated);
      setPunchNote("");
      setNowMs(Date.now());
      setPunchSuccess(
        `Checked in (${WORK_MODE_LABELS[updated.workMode ?? punchWorkMode]}) at ${formatAttendanceTime(updated.checkIn)}.`,
      );
      await refreshRegisterAfterPunch(today);
    } catch (error: unknown) {
      setPunchError(error instanceof Error ? error.message : "Unable to check in");
    } finally {
      setPunching(false);
    }
  }

  async function handlePunchOut() {
    setPunching(true);
    setPunchError("");
    setPunchSuccess("");
    try {
      const today = todayInputValue();
      const time = currentTimeInputValue();
      const geo = await captureOptionalLocation();
      const updated = await selfCheckOut({
        date: today,
        time,
        workMode: punchWorkMode,
        notes: punchNote.trim() || undefined,
        latitude: geo?.latitude ?? null,
        longitude: geo?.longitude ?? null,
      });
      setTodaySelfRecord(updated);
      setPunchNote("");
      setNowMs(Date.now());
      setPunchSuccess(
        `Checked out at ${formatAttendanceTime(updated.checkOut)} (${formatWorkingTime(updated.workingMinutes)}).`,
      );
      await refreshRegisterAfterPunch(today);
    } catch (error: unknown) {
      setPunchError(error instanceof Error ? error.message : "Unable to check out");
    } finally {
      setPunching(false);
    }
  }

  function changeDate(value: string) {
    if (!value || value === date) return;
    setLoading(true);
    setErrorMessage("");
    setSuccessMessage("");
    setDate(value);
  }

  function shiftDate(days: number) {
    const value = new Date(`${date}T00:00:00.000Z`);
    value.setUTCDate(value.getUTCDate() + days);
    changeDate(value.toISOString().slice(0, 10));
  }

  function updateEntry(userId: number, patch: Partial<RegisterEntry>) {
    setEntries((previous) => {
      const current = previous[userId];
      if (!current) return previous;
      return {
        ...previous,
        [userId]: { ...current, ...patch },
      };
    });
    setDirty(true);
    setSuccessMessage("");
  }

  function handleCheckInChange(employee: AttendanceEmployeeOption, checkInValue: string) {
    const current = entries[employee.id];
    if (!current) return;
    const patch: Partial<RegisterEntry> = { checkIn: checkInValue };
    if (!current.status && checkInValue && canModifyRow(current)) {
      const checkInMins = parseShiftTimeToMinutes(checkInValue);
      const shiftStartMins = parseShiftTimeToMinutes(employee.employeeProfile?.shiftStart);
      patch.status =
        checkInMins !== null &&
        shiftStartMins !== null &&
        checkInMins > shiftStartMins + LATE_GRACE_MINUTES
          ? "LATE"
          : "PRESENT";
    }
    updateEntry(employee.id, patch);
  }

  function toggleStatus(userId: number, status: AttendanceStatus) {
    const current = entries[userId];
    if (!current) return;
    if (current.status === status) {
      if (!canClearRow(current)) return;
      updateEntry(userId, { status: "" });
    } else {
      if (!canModifyRow(current)) return;
      updateEntry(userId, { status });
    }
  }

  function markVisibleAll(status: AttendanceStatus) {
    const visibleIds = new Set(filteredEmployees.map((e) => e.id));
    setEntries((previous) =>
      Object.fromEntries(
        Object.entries(previous).map(([userId, entry]) => {
          if (!visibleIds.has(Number(userId)) || !canModifyRow(entry)) {
            return [userId, entry];
          }
          return [userId, { ...entry, status }];
        }),
      ),
    );
    setDirty(true);
    setSuccessMessage("");
  }

  function clearRegister() {
    const visibleIds = new Set(filteredEmployees.map((e) => e.id));
    setEntries((previous) =>
      Object.fromEntries(
        Object.entries(previous).map(([userId, entry]) => {
          if (!visibleIds.has(Number(userId)) || !canClearRow(entry)) {
            return [userId, entry];
          }
          return [userId, { ...entry, status: "" }];
        }),
      ),
    );
    setDirty(true);
    setSuccessMessage("");
  }

  function isEntryChanged(entry: RegisterEntry): boolean {
    const initial = initialEntries[entry.userId];
    if (!initial) return Boolean(entry.status);
    return (
      entry.status !== initial.status ||
      entry.checkIn !== initial.checkIn ||
      entry.checkOut !== initial.checkOut ||
      entry.notes !== initial.notes
    );
  }

  async function handleSave() {
    const values = Object.values(entries);
    const changed = values.filter(isEntryChanged);
    const marked = changed.filter(
      (entry): entry is RegisterEntry & { status: AttendanceStatus } =>
        Boolean(entry.status) && canModifyRow(entry),
    );
    const clearUserIds = changed
      .filter((entry) => !entry.status && entry.recordId && canClearRow(entry))
      .map((entry) => entry.userId);

    if (!marked.length && !clearUserIds.length) {
      setSuccessMessage("Nothing new to save.");
      return;
    }

    setSaving(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const result = await saveBulkAttendance({
        date,
        records: marked.map((entry) => ({
          userId: entry.userId,
          status: entry.status,
          checkIn: entry.checkIn || null,
          checkOut: entry.checkOut || null,
          notes: entry.notes.trim() || null,
        })),
        clearUserIds,
      });

      const refreshed = await fetchRegisterData(date);
      const built = buildEntries(refreshed.employees, refreshed.records);
      setEmployees(refreshed.employees);
      setDepartments(refreshed.departments);
      setEntries(built);
      setInitialEntries(built);
      setDirty(false);
      void loadTodaySelf();
      setSuccessMessage(
        `Register saved: ${result.count} marked${result.cleared ? `, ${result.cleared} cleared` : ""}.`,
      );
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to save the register");
    } finally {
      setSaving(false);
    }
  }

  const entryValues = Object.values(entries);
  const counts = {
    total: employees.length,
    present: entryValues.filter((entry) => entry.status === "PRESENT").length,
    absent: entryValues.filter((entry) => entry.status === "ABSENT").length,
    late: entryValues.filter((entry) => entry.status === "LATE").length,
    halfDay: entryValues.filter((entry) => entry.status === "HALF_DAY").length,
    leave: entryValues.filter((entry) => entry.status === "LEAVE").length,
    weekend: entryValues.filter((entry) => entry.status === "WEEKEND").length,
    holiday: entryValues.filter((entry) => entry.status === "HOLIDAY").length,
    unmarked: entryValues.filter((entry) => !entry.status).length,
  };

  const canCreateOrManage = perms.canManage || perms.canCreate;
  const canEditOrManage = perms.canManage || perms.canEdit;
  const canDeleteOrManage = perms.canManage || perms.canDelete;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Attendance</h1>
         
        </div>
        {effectiveTab === "register" && canViewRegister && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
            >
              <Printer size={15} />
              Print
            </button>
            {(canCreateOrManage || canEditOrManage) && (
              <>
                <button
                  type="button"
                  onClick={() => markVisibleAll("PRESENT")}
                  disabled={!filteredEmployees.length || saving}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
                >
                  <Check size={14} />
                  All Present
                </button>
                <button
                  type="button"
                  onClick={() => markVisibleAll("HOLIDAY")}
                  disabled={!filteredEmployees.length || saving}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-100 disabled:opacity-50"
                >
                  All Holiday
                </button>
                <button
                  type="button"
                  onClick={() => markVisibleAll("WEEKEND")}
                  disabled={!filteredEmployees.length || saving}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-50"
                >
                  All Weekend
                </button>
              </>
            )}
            {canWriteAny && (
              <button
                type="button"
                onClick={handleSave}
                disabled={!dirty || saving}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#1d61e7] px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-blue-600/25 transition hover:bg-blue-700 disabled:opacity-50 lg:flex-none"
              >
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                Save
              </button>
            )}
          </div>
        )}
      </div>

      {/* Self Check-In / Check-Out & Live Timer Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 print:hidden space-y-3.5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1d61e7]">
              <Clock size={20} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">Today&apos;s My Attendance</h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${SESSION_STATE_STYLES[selfSessionState]}`}
                >
                  {SESSION_STATE_LABELS[selfSessionState]}
                </span>
                {todaySelfRecord && (
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                      attendanceStatusStyles[todaySelfRecord.status]
                    }`}
                  >
                    {attendanceStatusLabel(todaySelfRecord.status)}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {todayInputValue()}
                {selfEmployeeOption?.employeeProfile?.shiftStart
                  ? ` • Shift: ${selfEmployeeOption.employeeProfile.shiftStart}${
                      selfEmployeeOption.employeeProfile.shiftEnd
                        ? ` - ${selfEmployeeOption.employeeProfile.shiftEnd}`
                        : ""
                    }`
                  : ""}
                {todaySelfRecord?.checkIn
                  ? ` • First In: ${formatAttendanceTime(todaySelfRecord.checkIn)}`
                  : " • Not checked in yet"}
                {todaySelfRecord?.checkOut
                  ? ` • Last Out: ${formatAttendanceTime(todaySelfRecord.checkOut)}`
                  : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Live Elapsed Work Timer */}
            <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1.5 text-xs">
              <span className="font-mono font-bold text-slate-900">
                {formatElapsedHms(liveWorkSeconds)}
              </span>
            </div>

            {(selfSessionState === "NOT_CHECKED_IN" || selfSessionState === "CHECKED_OUT") && (
              <select
                value={punchWorkMode}
                onChange={(e) => setPunchWorkMode(e.target.value as AttendanceWorkMode)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#1d61e7]"
              >
                <option value="OFFICE">Office</option>
                <option value="WFH">Work From Home</option>
              </select>
            )}

            <input
              type="text"
              value={punchNote}
              onChange={(e) => setPunchNote(e.target.value)}
              placeholder="Optional note..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 outline-none focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100 sm:w-44"
            />

            {(selfSessionState === "NOT_CHECKED_IN" || selfSessionState === "CHECKED_OUT") && (
              <button
                type="button"
                onClick={() => void handlePunchIn()}
                disabled={
                  punching ||
                  Boolean(
                    todaySelfRecord &&
                      !todaySelfRecord.checkIn &&
                      ["ABSENT", "LEAVE", "HOLIDAY", "WEEKEND"].includes(todaySelfRecord.status),
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {punching ? <Loader2 size={14} className="animate-spin" /> : <LogIn size={14} />}
                {selfSessionState === "CHECKED_OUT" ? "Check In Again" : "Check In"}
              </button>
            )}

            {selfSessionState === "WORKING" && (
              <button
                type="button"
                onClick={() => void handlePunchOut()}
                disabled={punching}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {punching ? <Loader2 size={14} className="animate-spin" /> : <LogOut size={14} />}
                Check Out
              </button>
            )}
          </div>
        </div>

        {punchError && (
          <p className="text-xs font-medium text-rose-600">{punchError}</p>
        )}
        {punchSuccess && (
          <p className="text-xs font-semibold text-emerald-700">{punchSuccess}</p>
        )}
      </section>

      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {canViewRegister && (
          <button
            type="button"
            onClick={() => setActiveTab("register")}
            className={`-mb-px border-b-2 px-4 py-2.5 text-xs font-semibold transition sm:text-sm cursor-pointer ${
              effectiveTab === "register"
                ? "border-[#1d61e7] text-[#1d61e7]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            Mark Attendance
          </button>
        )}
        {canViewTeamTracking && (
          <button
            type="button"
            onClick={() => setActiveTab("tracking")}
            className={`-mb-px border-b-2 px-4 py-2.5 text-xs font-semibold transition sm:text-sm cursor-pointer ${
              effectiveTab === "tracking"
                ? "border-[#1d61e7] text-[#1d61e7]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            Live Tracking
          </button>
        )}
        {canViewMonthly && (
          <button
            type="button"
            onClick={() => setActiveTab("monthly")}
            className={`-mb-px border-b-2 px-4 py-2.5 text-xs font-semibold transition sm:text-sm cursor-pointer ${
              effectiveTab === "monthly"
                ? "border-[#1d61e7] text-[#1d61e7]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            Monthly Matrix
          </button>
        )}
        {canViewReport && (
          <button
            type="button"
            onClick={() => setActiveTab("report")}
            className={`-mb-px border-b-2 px-4 py-2.5 text-xs font-semibold transition sm:text-sm cursor-pointer ${
              effectiveTab === "report"
                ? "border-[#1d61e7] text-[#1d61e7]"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            Attendance Report
          </button>
        )}
      </div>

      {effectiveTab === "register" && canViewRegister && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => shiftDate(-1)}
                  className="rounded-xl border border-slate-200 p-2.5 text-slate-500 transition hover:bg-slate-50"
                  aria-label="Previous day"
                >
                  <ChevronLeft size={16} />
                </button>
                <div className="relative">
                  <CalendarDays size={16} className="absolute left-3 top-3 text-slate-400" />
                  <input
                    type="date"
                    value={date}
                    onChange={(event) => changeDate(event.target.value)}
                    className="rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100 sm:text-sm"
                    aria-label="Register date"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => shiftDate(1)}
                  className="rounded-xl border border-slate-200 p-2.5 text-slate-500 transition hover:bg-slate-50"
                  aria-label="Next day"
                >
                  <ChevronRight size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => changeDate(todayInputValue())}
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  Today
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search employee or code..."
                    className="w-48 rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs text-slate-800 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                {departments.length > 0 && (
                  <select
                    value={departmentFilter ?? ""}
                    onChange={(event) =>
                      setDepartmentFilter(
                        event.target.value ? Number(event.target.value) : undefined,
                      )
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100"
                    aria-label="Filter register by department"
                  >
                    <option value="">All departments</option>
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-600">
                Total: {counts.total}
              </span>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
                Present: {counts.present}
              </span>
              <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-semibold text-rose-700">
                Absent: {counts.absent}
              </span>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-700">
                Late: {counts.late}
              </span>
              <span className="rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-[11px] font-semibold text-orange-700">
                Half Day: {counts.halfDay}
              </span>
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-700">
                Leave: {counts.leave}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-700">
                Weekend: {counts.weekend}
              </span>
              <span className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-semibold text-sky-700">
                Holiday: {counts.holiday}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-500">
                Unmarked: {counts.unmarked}
              </span>
            </div>
          </section>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs text-rose-800"
            >
              <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-600" />
              <span className="flex-1 font-medium">{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs font-semibold text-emerald-800">
              {successMessage}
            </div>
          )}

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm print:border-0 print:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-800">Employee Register</h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {STATUS_BUTTONS.map((button) => (
                    <span
                      key={button.status}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600"
                    >
                      <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-700 shadow-sm">
                        {button.letter}
                      </span>
                      {attendanceStatusLabel(button.status)}
                    </span>
                  ))}
                </div>
              </div>
              {canDeleteOrManage && (
                <button
                  type="button"
                  onClick={clearRegister}
                  disabled={!filteredEmployees.length || saving}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  <Eraser size={14} />
                  Clear Marks
                </button>
              )}
            </div>

            {loading ? (
              <div className="flex min-h-[260px] items-center justify-center gap-2 text-xs font-semibold text-slate-500">
                <Loader2 size={18} className="animate-spin text-[#1d61e7]" />
                Loading register...
              </div>
            ) : filteredEmployees.length === 0 ? (
              <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 text-center">
                <CalendarDays size={28} className="text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">No employees found</p>
                <p className="text-xs text-slate-400">
                  {employees.length
                    ? "Try clearing your search or department filter."
                    : "Add employees first to start a register."}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1080px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      <th className="w-12 px-3 py-3 text-center">#</th>
                      <th className="px-3 py-3">Employee</th>
                      <th className="px-3 py-3">Role / Dept</th>
                      <th className="px-1.5 py-3 text-center">P</th>
                      <th className="px-1.5 py-3 text-center">A</th>
                      <th className="px-1.5 py-3 text-center">L</th>
                      <th className="px-1.5 py-3 text-center">HD</th>
                      <th className="px-1.5 py-3 text-center">LV</th>
                      <th className="px-1.5 py-3 text-center">W</th>
                      <th className="px-1.5 py-3 text-center">H</th>
                      <th className="px-3 py-3">Check In</th>
                      <th className="px-3 py-3">Check Out</th>
                      <th className="px-3 py-3">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEmployees.map((employee, index) => {
                      const entry = entries[employee.id];
                      if (!entry) return null;
                      const rowEditable = canModifyRow(entry);
                      const timesDisabled =
                        !rowEditable ||
                        (entry.status !== "" && NON_WORKING_STATUSES.includes(entry.status));

                      return (
                        <tr
                          key={employee.id}
                          className="border-b border-slate-100 transition hover:bg-slate-50/60"
                        >
                          <td className="px-3 py-3 text-center text-[11px] font-semibold text-slate-400">
                            {index + 1}
                          </td>
                          <td className="px-3 py-3">
                            <span className="block text-xs font-semibold text-slate-800">
                              {employee.name}
                            </span>
                            <span className="block text-[11px] text-slate-400">
                              {employee.employeeProfile?.employeeCode ?? employee.email}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-[11px] font-medium text-slate-500">
                            <span className="block">{formatRole(employee.role?.name ?? "")}</span>
                            {employee.employeeProfile?.department?.name && (
                              <span className="block text-[10px] text-slate-400">
                                {employee.employeeProfile.department.name}
                              </span>
                            )}
                          </td>
                          {STATUS_BUTTONS.map((button) => {
                            const selected = entry.status === button.status;
                            const buttonDisabled = selected ? !canClearRow(entry) : !rowEditable;
                            return (
                              <td key={button.status} className="px-1.5 py-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => toggleStatus(employee.id, button.status)}
                                  disabled={buttonDisabled}
                                  title={button.label}
                                  aria-label={`${button.label} for ${employee.name}`}
                                  aria-pressed={selected}
                                  className={`h-8 w-8 rounded-lg border text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                                    selected
                                      ? `${button.selected} shadow-md`
                                      : "border-slate-200 bg-white text-slate-400 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-600"
                                  }`}
                                >
                                  {button.letter}
                                </button>
                              </td>
                            );
                          })}
                          <td className="px-3 py-3">
                            <input
                              type="time"
                              value={entry.checkIn}
                              disabled={timesDisabled}
                              onChange={(event) =>
                                handleCheckInChange(employee, event.target.value)
                              }
                              className="w-24 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] text-slate-700 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-300"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="time"
                              value={entry.checkOut}
                              disabled={timesDisabled}
                              onChange={(event) =>
                                updateEntry(employee.id, { checkOut: event.target.value })
                              }
                              className="w-24 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] text-slate-700 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-300"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="text"
                              value={entry.notes}
                              disabled={!rowEditable}
                              onChange={(event) =>
                                updateEntry(employee.id, { notes: event.target.value })
                              }
                              placeholder="Remarks"
                              className="w-40 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-700 outline-none transition placeholder:text-slate-300 focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-400"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
      {effectiveTab === "tracking" && canViewTeamTracking && (
        <AttendanceTrackingView canViewAll={canViewAllEmployees} />
      )}
      {effectiveTab === "monthly" && canViewMonthly && (
        <AttendanceMonthlyView
          employees={employees}
          departments={departments}
          canViewAll={canViewAllEmployees}
        />
      )}
      {effectiveTab === "report" && canViewReport && (
        <AttendanceReport
          employees={employees}
          departments={departments}
          canViewAll={canViewAllEmployees}
        />
      )}
    </div>
  );
}
