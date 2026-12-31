import { useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Download,
  Loader2,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";
import DataTable, { type DataTableColumn } from "../../components/ui/DataTable";
import StatCard from "../../components/ui/StatCard";
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_WORK_MODES,
  type AttendanceDepartmentOption,
  type AttendanceEmployeeOption,
  type AttendanceFilters,
  type AttendanceRecord,
  type AttendanceStatus,
  type AttendanceSummary,
  type AttendanceWorkMode,
} from "../../types/attendance";
import {
  WORK_MODE_LABELS,
  attendanceStatusLabel,
  attendanceStatusStyles,
  exportAttendanceCsv,
  fetchAttendance,
  formatAttendanceDate,
  formatAttendanceTime,
  formatWorkingTime,
} from "../../lib/attendance";

const EMPTY_SUMMARY: AttendanceSummary = {
  PRESENT: 0,
  ABSENT: 0,
  LATE: 0,
  HALF_DAY: 0,
  LEAVE: 0,
  WEEKEND: 0,
  HOLIDAY: 0,
  total: 0,
};

const initialFilters: AttendanceFilters = {
  page: 1,
  limit: 20,
};

type AttendanceReportProps = {
  employees: AttendanceEmployeeOption[];
  departments: AttendanceDepartmentOption[];
  canViewAll?: boolean;
};

export default function AttendanceReport({
  employees,
  departments,
  canViewAll = true,
}: AttendanceReportProps) {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [summary, setSummary] = useState<AttendanceSummary>(EMPTY_SUMMARY);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [filters, setFilters] = useState<AttendanceFilters>(initialFilters);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetchAttendance(initialFilters)
      .then((response) => {
        if (!active) return;
        setRecords(response.records);
        setSummary(response.summary);
        setPagination(response.pagination);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(error instanceof Error ? error.message : "Unable to load attendance report");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function loadReport(nextFilters: AttendanceFilters) {
    setLoading(true);
    setErrorMessage("");
    try {
      const response = await fetchAttendance(nextFilters);
      setRecords(response.records);
      setSummary(response.summary);
      setPagination(response.pagination);
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to load attendance report");
    } finally {
      setLoading(false);
    }
  }

  function applyFilters(nextFilters: AttendanceFilters) {
    setFilters(nextFilters);
    void loadReport(nextFilters);
  }

  function changeFilter<K extends keyof AttendanceFilters>(
    key: K,
    value: AttendanceFilters[K],
  ) {
    const nextFilters: AttendanceFilters = { ...filters, [key]: value };
    if (key !== "page") nextFilters.page = 1;
    applyFilters(nextFilters);
  }

  const columns: DataTableColumn<AttendanceRecord>[] = [
    {
      key: "date",
      header: "Date",
      cell: (record) => (
        <span className="whitespace-nowrap text-xs font-semibold text-slate-800">
          {formatAttendanceDate(record.date)}
        </span>
      ),
    },
    {
      key: "employee",
      header: "Employee",
      cell: (record) => (
        <div className="min-w-0">
          <span className="block truncate text-xs font-semibold text-slate-800">
            {record.user.name}
          </span>
          <span className="block truncate text-[11px] text-slate-400">
            {record.user.employeeProfile?.employeeCode ?? record.user.email}
          </span>
        </div>
      ),
    },
    {
      key: "checkIn",
      header: "Check In",
      cell: (record) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          {formatAttendanceTime(record.checkIn)}
        </span>
      ),
    },
    {
      key: "checkOut",
      header: "Check Out",
      cell: (record) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          {formatAttendanceTime(record.checkOut)}
        </span>
      ),
    },
    {
      key: "workingMinutes",
      header: "Working Time",
      cell: (record) => (
        <span className="whitespace-nowrap text-xs font-semibold text-slate-700">
          {formatWorkingTime(record.workingMinutes)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (record) => (
        <span
          className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            attendanceStatusStyles[record.status]
          }`}
        >
          {attendanceStatusLabel(record.status)}
        </span>
      ),
    },
    {
      key: "notes",
      header: "Remarks",
      cell: (record) => (
        <span className="line-clamp-2 max-w-[220px] text-[11px] text-slate-500">
          {record.notes ?? "-"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard
          label="Total Records"
          value={summary.total}
          subtext="All attendance"
          icon={CalendarDays}
          color="blue"
        />
        <StatCard
          label="Present"
          value={summary.PRESENT}
          subtext="Full day"
          icon={CheckCircle2}
          color="emerald"
        />
        <StatCard
          label="Absent"
          value={summary.ABSENT}
          subtext="No attendance"
          icon={XCircle}
          color="rose"
        />
        <StatCard
          label="Late"
          value={summary.LATE}
          subtext="Arrived late"
          icon={Clock3}
          color="amber"
        />
        <StatCard
          label="On Leave"
          value={summary.LEAVE}
          subtext="Approved leave"
          icon={CalendarDays}
          color="indigo"
        />
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-800">Attendance Report</h2>
            <p className="text-[11px] text-slate-400">Filter and review saved attendance records.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void loadReport(filters);
              }}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => exportAttendanceCsv(records)}
              disabled={!records.length}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <Download size={15} />
              Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 items-end">
          {canViewAll && (
            <>
              <div className="lg:col-span-3">
                <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                  Search Employee
                </label>
                <div className="relative">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={filters.search ?? ""}
                    onChange={(event) => changeFilter("search", event.target.value)}
                    placeholder="Name or email..."
                    className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100 sm:text-sm"
                  />
                </div>
              </div>

              <div className="lg:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                  Employee
                </label>
                <select
                  value={filters.userId ?? ""}
                  onChange={(event) =>
                    changeFilter("userId", event.target.value ? Number(event.target.value) : undefined)
                  }
                  className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100 sm:text-sm"
                >
                  <option value="">All employees</option>
                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.name}
                    </option>
                  ))}
                </select>
              </div>

              {departments.length > 0 && (
                <div className="lg:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                    Department
                  </label>
                  <select
                    value={filters.departmentId ?? ""}
                    onChange={(event) =>
                      changeFilter(
                        "departmentId",
                        event.target.value ? Number(event.target.value) : undefined,
                      )
                    }
                    className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100 sm:text-sm"
                  >
                    <option value="">All departments</option>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}

          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              Status
            </label>
            <select
              value={filters.status ?? ""}
              onChange={(event) =>
                changeFilter("status", (event.target.value || undefined) as AttendanceStatus | undefined)
              }
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100 sm:text-sm"
            >
              <option value="">All statuses</option>
              {ATTENDANCE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {attendanceStatusLabel(status)}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              Work Mode
            </label>
            <select
              value={filters.workMode ?? ""}
              onChange={(event) =>
                changeFilter(
                  "workMode",
                  (event.target.value || undefined) as AttendanceWorkMode | undefined,
                )
              }
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100 sm:text-sm"
            >
              <option value="">All modes</option>
              {ATTENDANCE_WORK_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {WORK_MODE_LABELS[mode]}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              From Date
            </label>
            <input
              type="date"
              value={filters.from ?? ""}
              max={filters.to || undefined}
              onChange={(event) => changeFilter("from", event.target.value || undefined)}
              aria-label="From date"
              className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100 sm:text-sm"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              To Date
            </label>
            <input
              type="date"
              value={filters.to ?? ""}
              min={filters.from || undefined}
              onChange={(event) => changeFilter("to", event.target.value || undefined)}
              aria-label="To date"
              className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-100 sm:text-sm"
            />
          </div>

          <div className="lg:col-span-1">
            <button
              type="button"
              onClick={() => applyFilters(initialFilters)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 sm:text-sm"
            >
              Reset
            </button>
          </div>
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
            Loading report...
          </div>
        ) : (
          <DataTable
            columns={columns}
            rows={records}
            getRowId={(record) => record.id}
            minWidth="860px"
            empty={
              <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
                <CalendarDays size={28} className="text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">No attendance records found</p>
                <p className="text-xs text-slate-400">Mark attendance first or adjust the filters.</p>
              </div>
            }
            pagination={{
              total: pagination.total,
              page: pagination.page,
              pageSize: pagination.limit,
              onPageChange: (page) => changeFilter("page", page),
              onPageSizeChange: (limit) => applyFilters({ ...filters, limit, page: 1 }),
              itemLabel: "records",
            }}
          />
        )}
      </section>
    </div>
  );
}
