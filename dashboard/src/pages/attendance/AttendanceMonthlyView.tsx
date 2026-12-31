import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import type {
  AttendanceDepartmentOption,
  AttendanceEmployeeOption,
  AttendanceRecord,
  AttendanceStatus,
} from "../../types/attendance";
import {
  attendanceStatusLabel,
  currentMonthInputValue,
  fetchMonthlyAttendance,
  formatAttendanceTime,
  formatWorkingTime,
} from "../../lib/attendance";

const STATUS_BADGE: Record<
  AttendanceStatus,
  { short: string; badge: string }
> = {
  PRESENT: {
    short: "P",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  ABSENT: {
    short: "A",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
  },
  LATE: {
    short: "L",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
  },
  HALF_DAY: {
    short: "HD",
    badge: "bg-orange-100 text-orange-800 border-orange-200",
  },
  LEAVE: {
    short: "LV",
    badge: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  WEEKEND: {
    short: "W",
    badge: "bg-slate-200 text-slate-700 border-slate-300",
  },
  HOLIDAY: {
    short: "H",
    badge: "bg-sky-100 text-sky-800 border-sky-200",
  },
};

function shiftMonth(month: string, delta: number): string {
  const [yearStr, monthStr] = month.split("-");
  const date = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function dayOfWeekLetter(month: string, day: number): string {
  const [yearStr, monthStr] = month.split("-");
  const date = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, day));
  return ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][date.getUTCDay()];
}

type AttendanceMonthlyViewProps = {
  employees: AttendanceEmployeeOption[];
  departments: AttendanceDepartmentOption[];
  canViewAll?: boolean;
};

export default function AttendanceMonthlyView({
  employees: employeeOptions,
  departments,
  canViewAll = true,
}: AttendanceMonthlyViewProps) {
  const [month, setMonth] = useState(currentMonthInputValue());
  const [userId, setUserId] = useState<number | undefined>(undefined);
  const [departmentId, setDepartmentId] = useState<number | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [employees, setEmployees] = useState<AttendanceEmployeeOption[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [daysInMonth, setDaysInMonth] = useState(30);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const loadMonth = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const response = await fetchMonthlyAttendance({
        month,
        userId: canViewAll ? userId : undefined,
        departmentId: canViewAll ? departmentId : undefined,
        search: canViewAll ? search.trim() || undefined : undefined,
      });
      setEmployees(response.employees);
      setRecords(response.records);
      setDaysInMonth(response.daysInMonth);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : "Unable to load monthly attendance matrix",
      );
    } finally {
      setLoading(false);
    }
  }, [month, userId, departmentId, search, canViewAll]);

  useEffect(() => {
    void loadMonth();
  }, [loadMonth]);

  const recordMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const record of records) {
      const day = Number(record.date.slice(8, 10));
      map.set(`${record.userId}-${day}`, record);
    }
    return map;
  }, [records]);

  const days = useMemo(
    () => Array.from({ length: daysInMonth }, (_, idx) => idx + 1),
    [daysInMonth],
  );

  function exportMonthlyCsv() {
    const escapeCsv = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const headers = [
      "Employee",
      "Code",
      "Department",
      ...days.map((d) => `${month}-${String(d).padStart(2, "0")}`),
      "Present",
      "Absent",
      "Late",
      "Half Day",
      "Leave",
      "Working Time",
    ];
    const rows = employees.map((emp) => {
      let present = 0;
      let absent = 0;
      let late = 0;
      let halfDay = 0;
      let leave = 0;
      let totalMinutes = 0;

      const dayCells = days.map((day) => {
        const rec = recordMap.get(`${emp.id}-${day}`);
        if (!rec) return "";
        totalMinutes += rec.workingMinutes || 0;
        if (rec.status === "PRESENT") present += 1;
        else if (rec.status === "ABSENT") absent += 1;
        else if (rec.status === "LATE") late += 1;
        else if (rec.status === "HALF_DAY") halfDay += 1;
        else if (rec.status === "LEAVE") leave += 1;
        return STATUS_BADGE[rec.status].short;
      });

      return [
        emp.name,
        emp.employeeProfile?.employeeCode ?? "",
        emp.employeeProfile?.department?.name ?? "",
        ...dayCells,
        String(present),
        String(absent),
        String(late),
        String(halfDay),
        String(leave),
        formatWorkingTime(totalMinutes),
      ];
    });

    const csv = [headers, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `attendance-monthly-${month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMonth((prev) => shiftMonth(prev, -1))}
              className="rounded-xl border border-slate-200 p-2.5 text-slate-500 transition hover:bg-slate-50"
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <input
              type="month"
              value={month}
              onChange={(event) => event.target.value && setMonth(event.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100 sm:text-sm"
              aria-label="Select month"
            />
            <button
              type="button"
              onClick={() => setMonth((prev) => shiftMonth(prev, 1))}
              className="rounded-xl border border-slate-200 p-2.5 text-slate-500 transition hover:bg-slate-50"
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => setMonth(currentMonthInputValue())}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              This Month
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canViewAll && (
              <>
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search employee..."
                    className="w-44 rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs text-slate-800 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                {employeeOptions.length > 0 && (
                  <select
                    value={userId ?? ""}
                    onChange={(event) =>
                      setUserId(event.target.value ? Number(event.target.value) : undefined)
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100"
                    aria-label="Filter by employee"
                  >
                    <option value="">All employees</option>
                    {employeeOptions.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                )}

                {departments.length > 0 && (
                  <select
                    value={departmentId ?? ""}
                    onChange={(event) =>
                      setDepartmentId(event.target.value ? Number(event.target.value) : undefined)
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100"
                    aria-label="Filter by department"
                  >
                    <option value="">All departments</option>
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                )}

                {(search || userId || departmentId) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setUserId(undefined);
                      setDepartmentId(undefined);
                    }}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                  >
                    Reset
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => void loadMonth()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>

            <button
              type="button"
              onClick={exportMonthlyCsv}
              disabled={!employees.length}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <Download size={14} />
              Export CSV
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {(Object.entries(STATUS_BADGE) as Array<[AttendanceStatus, { short: string; badge: string }]>).map(
            ([status, meta]) => (
              <span
                key={status}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600"
              >
                <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${meta.badge}`}>
                  {meta.short}
                </span>
                {attendanceStatusLabel(status)}
              </span>
            ),
          )}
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

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex min-h-[260px] items-center justify-center gap-2 text-xs font-semibold text-slate-500">
            <Loader2 size={18} className="animate-spin text-[#1d61e7]" />
            Loading monthly matrix...
          </div>
        ) : employees.length === 0 ? (
          <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 text-center">
            <CalendarDays size={28} className="text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">No employees found</p>
            <p className="text-xs text-slate-400">Adjust your search or department filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  <th className="sticky left-0 z-10 min-w-[180px] border-r border-slate-200 bg-slate-50 px-3 py-2.5">
                    Employee
                  </th>
                  {days.map((day) => {
                    const dow = dayOfWeekLetter(month, day);
                    const isWeekend = dow === "Sa" || dow === "Su";
                    return (
                      <th
                        key={day}
                        className={`min-w-[34px] px-1 py-2 text-center ${
                          isWeekend ? "bg-slate-100/70 text-slate-400" : ""
                        }`}
                      >
                        <div>{day}</div>
                        <div className="text-[9px] font-medium">{dow}</div>
                      </th>
                    );
                  })}
                  <th className="border-l border-slate-200 px-2 py-2 text-center text-emerald-700">P</th>
                  <th className="px-2 py-2 text-center text-rose-700">A</th>
                  <th className="px-2 py-2 text-center text-amber-700">L</th>
                  <th className="px-2 py-2 text-center text-orange-700">HD</th>
                  <th className="px-2 py-2 text-center text-indigo-700">LV</th>
                  <th className="px-2.5 py-2 text-right text-slate-700">Hours</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((emp) => {
                  let present = 0;
                  let absent = 0;
                  let late = 0;
                  let halfDay = 0;
                  let leave = 0;
                  let totalMinutes = 0;

                  return (
                    <tr
                      key={emp.id}
                      className="border-b border-slate-100 transition hover:bg-slate-50/60"
                    >
                      <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2">
                        <span className="block truncate text-xs font-semibold text-slate-800 max-w-[170px]">
                          {emp.name}
                        </span>
                        <span className="block truncate text-[10px] text-slate-400 max-w-[170px]">
                          {emp.employeeProfile?.department?.name ??
                            emp.employeeProfile?.employeeCode ??
                            emp.email}
                        </span>
                      </td>
                      {days.map((day) => {
                        const rec = recordMap.get(`${emp.id}-${day}`);
                        if (rec) {
                          totalMinutes += rec.workingMinutes || 0;
                          if (rec.status === "PRESENT") present += 1;
                          else if (rec.status === "ABSENT") absent += 1;
                          else if (rec.status === "LATE") late += 1;
                          else if (rec.status === "HALF_DAY") halfDay += 1;
                          else if (rec.status === "LEAVE") leave += 1;
                        }
                        const badge = rec ? STATUS_BADGE[rec.status] : null;
                        const tooltip = rec
                          ? `${attendanceStatusLabel(rec.status)}${
                              rec.checkIn ? ` | In: ${formatAttendanceTime(rec.checkIn)}` : ""
                            }${
                              rec.checkOut ? ` | Out: ${formatAttendanceTime(rec.checkOut)}` : ""
                            }${rec.notes ? ` | ${rec.notes}` : ""}`
                          : "Unmarked";

                        return (
                          <td key={day} className="px-1 py-1.5 text-center" title={tooltip}>
                            {badge ? (
                              <span
                                className={`inline-flex h-6 w-7 items-center justify-center rounded border text-[10px] font-bold ${badge.badge}`}
                              >
                                {badge.short}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-300">-</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="border-l border-slate-200 px-2 py-2 text-center text-xs font-semibold text-emerald-700">
                        {present}
                      </td>
                      <td className="px-2 py-2 text-center text-xs font-semibold text-rose-700">
                        {absent}
                      </td>
                      <td className="px-2 py-2 text-center text-xs font-semibold text-amber-700">
                        {late}
                      </td>
                      <td className="px-2 py-2 text-center text-xs font-semibold text-orange-700">
                        {halfDay}
                      </td>
                      <td className="px-2 py-2 text-center text-xs font-semibold text-indigo-700">
                        {leave}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-right text-xs font-semibold text-slate-700">
                        {formatWorkingTime(totalMinutes)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
