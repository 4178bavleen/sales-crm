import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  FileSpreadsheet,
  Kanban,
  Loader2,
  RotateCw,
  Search,
  Table2,
  Users,
} from "lucide-react";
import Avatar from "../../components/ui/Avatar";
import TaskDetailDialog from "../../components/ui/TaskDetailDialog";
import { ApiError, request } from "../../lib/api";
import { getSession } from "../../lib/auth";
import { ENDPOINTS } from "../../lib/endpoints";
import { useSession } from "../../lib/useSession";
import { hasPermission } from "../../components/auth/ProtectedRoute";
import type { Priority, Task, TaskStatus } from "../../types/task";
import type { TaskQuickPatch } from "../../types/taskUi";
import type {
  TaskProgressPeriod,
  TaskProgressResponse,
  TaskTrackerItem,
} from "../../types/taskProgress";
import { formatTaskDate } from "./taskColumns";
import TaskTrackerSheet from "./TaskTrackerSheet";

type WorkbookSheetTab = "tasks" | "team";

const PERIOD_OPTIONS: { value: TaskProgressPeriod; label: string }[] = [
  { value: "all", label: "All Time" },
  { value: "7d", label: "7 Days" },
  { value: "30d", label: "30 Days" },
  { value: "90d", label: "90 Days" },
];

function formatRelativeTime(iso: string | null): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  const diffMin = Math.floor((Date.now() - dt.getTime()) / 60_000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatTaskDate(iso);
}

function formatDurationHours(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return "—";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

function mapTrackerItemToTask(item: TaskTrackerItem): Task {
  return {
    id: item.id,
    title: item.title,
    description: item.description ?? "",
    assignedTo: item.assignedTo.name,
    assignedToId: item.assignedTo.id,
    assignedToAvatar: item.assignedTo.avatarPath,
    createdBy: item.createdByName,
    dueAt: item.dueAt.slice(0, 10),
    priority: item.priority,
    status: item.status,
    completedAt: item.completedAt ? item.completedAt.slice(0, 10) : "",
    completedBy: item.completedByName ?? "",
    completionNote: item.completionNote ?? "",
    cancelReason: item.cancelReason ?? "",
    rescheduleCount: item.rescheduleCount,
    lead: item.lead?.name ?? "",
    leadId: item.lead?.id ?? null,
    deal: item.deal?.name ?? "",
    dealId: item.deal?.id ?? null,
    customer: item.customerId ? `Customer #${item.customerId}` : "",
    customerId: item.customerId ?? null,
    company: item.company?.name ?? "",
    companyId: item.company?.id ?? null,
    meeting: item.meeting?.title ?? "",
    meetingId: item.meeting?.id ?? null,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export default function TasksProgress() {
  const session = useSession();
  const token = session?.token;
  const isAdmin = session?.user?.role?.toUpperCase() === "ADMIN";
  const canEditTasks = hasPermission("tasks.edit");
  const canRemind = canEditTasks;
  const canReassign =
    isAdmin || (session?.user?.role ?? "").toUpperCase() === "SALES_MANAGER";

  const [activeSheet, setActiveSheet] = useState<WorkbookSheetTab>("tasks");
  const [period, setPeriod] = useState<TaskProgressPeriod>("all");
  const [departmentId, setDepartmentId] = useState<string>("");
  const [assignedToId, setAssignedToId] = useState<string>("");
  const [priority, setPriority] = useState<Priority | "">("");
  const [empSearch, setEmpSearch] = useState("");

  const [data, setData] = useState<TaskProgressResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remindingId, setRemindingId] = useState<number | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  const loadProgress = useCallback(
    async (isRefresh = false) => {
      const authToken = token || getSession()?.token;
      if (!authToken) {
        setError("Your session has expired. Please sign in again.");
        setLoading(false);
        return;
      }

      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams();
        params.set("period", period);
        if (departmentId) params.set("departmentId", departmentId);
        if (assignedToId) params.set("assignedToId", assignedToId);
        if (priority) params.set("priority", priority);

        const res = await request<TaskProgressResponse>(
          `${ENDPOINTS.tasks.progress}?${params.toString()}`,
          { token: authToken },
        );
        setData(res);
        setError(null);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load task progress");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, period, departmentId, assignedToId, priority],
  );

  useEffect(() => {
    const authToken = token || getSession()?.token;
    if (!authToken) return;

    let cancelled = false;
    const params = new URLSearchParams();
    params.set("period", period);
    if (departmentId) params.set("departmentId", departmentId);
    if (assignedToId) params.set("assignedToId", assignedToId);
    if (priority) params.set("priority", priority);

    request<TaskProgressResponse>(
      `${ENDPOINTS.tasks.progress}?${params.toString()}`,
      { token: authToken },
    )
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : "Failed to load task progress");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, period, departmentId, assignedToId, priority]);

  const handleQuickRemind = async (taskId: number, assigneeName: string) => {
    const authToken = token || getSession()?.token;
    if (!authToken || remindingId === taskId) return;
    setRemindingId(taskId);
    try {
      await request(ENDPOINTS.tasks.remind(taskId), {
        method: "POST",
        token: authToken,
        body: {},
      });
      setToastMsg(`Reminder sent to ${assigneeName}`);
      window.setTimeout(() => setToastMsg(null), 3500);
      void loadProgress(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to send reminder");
    } finally {
      setRemindingId(null);
    }
  };

  const handleQuickStatusChange = async (taskId: number, status: TaskStatus) => {
    const authToken = token || getSession()?.token;
    if (!authToken) return;
    await request(ENDPOINTS.tasks.updateStatus(taskId), {
      method: "PATCH",
      token: authToken,
      body: { status },
    });
    await loadProgress(true);
  };

  const handleDialogQuickUpdate = async (taskId: number, patch: TaskQuickPatch) => {
    const authToken = token || getSession()?.token;
    if (!authToken) return;

    if (patch.status && Object.keys(patch).length === 1) {
      await handleQuickStatusChange(taskId, patch.status);
    } else {
      const body: Record<string, unknown> = { ...patch };
      if (patch.dueAt) {
        body.dueAt = new Date(`${patch.dueAt}T12:00:00`).toISOString();
      }
      await request(ENDPOINTS.tasks.update(taskId), {
        method: "PATCH",
        token: authToken,
        body,
      });
      await loadProgress(true);
    }

    setSelectedTask((prev) => {
      if (!prev || prev.id !== taskId) return prev;
      const nextAssignee = patch.assignedToId
        ? data?.employees.find((e) => e.id === patch.assignedToId)?.name ?? prev.assignedTo
        : prev.assignedTo;
      return {
        ...prev,
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.description !== undefined ? { description: patch.description ?? "" } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
        ...(patch.dueAt !== undefined ? { dueAt: patch.dueAt } : {}),
        ...(patch.assignedToId !== undefined
          ? { assignedToId: patch.assignedToId, assignedTo: nextAssignee }
          : {}),
      };
    });
  };

  const summary = data?.summary;
  const filteredEmployees = useMemo(() => {
    const list = data?.employeeProgress ?? [];
    const q = empSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        (e.departmentName ?? "").toLowerCase().includes(q) ||
        (e.designationTitle ?? "").toLowerCase().includes(q),
    );
  }, [data?.employeeProgress, empSearch]);

  const teamTotals = useMemo(() => {
    return filteredEmployees.reduce(
      (acc, e) => ({
        total: acc.total + e.total,
        open: acc.open + e.open,
        inProgress: acc.inProgress + e.inProgress,
        overdue: acc.overdue + e.overdue,
        completed: acc.completed + e.completed,
        cancelled: acc.cancelled + e.cancelled,
        rescheduledCount: acc.rescheduledCount + e.rescheduledCount,
      }),
      {
        total: 0,
        open: 0,
        inProgress: 0,
        overdue: 0,
        completed: 0,
        cancelled: 0,
        rescheduledCount: 0,
      },
    );
  }, [filteredEmployees]);

  const totalCompletionRate = useMemo(() => {
    const denom = Math.max(0, teamTotals.total - teamTotals.cancelled);
    return denom > 0 ? Math.round((teamTotals.completed / denom) * 100) : 0;
  }, [teamTotals]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Tasks Progress
          </h1>
          <p className="text-xs text-slate-500">
            Tabular tracker &amp; executive summary of team tasks, deadlines, and updates
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/tasks"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <Kanban className="h-3.5 w-3.5 text-[#1d61e7]" />
            <span>Kanban Board</span>
            <ArrowUpRight className="h-3 w-3 text-slate-400" />
          </Link>

          <button
            type="button"
            onClick={() => void loadProgress(true)}
            disabled={refreshing}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1d61e7] px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition cursor-pointer"
          >
            <RotateCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Compact Excel-Style Summary Strip (single border-collapsed metric bar) */}
      <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white shadow-2xs">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              <th className="border-r border-slate-200 px-3.5 py-2">Total Tasks</th>
              <th className="border-r border-slate-200 px-3.5 py-2">To Do</th>
              <th className="border-r border-slate-200 px-3.5 py-2">Doing</th>
              <th className="border-r border-slate-200 px-3.5 py-2">Overdue</th>
              <th className="border-r border-slate-200 px-3.5 py-2">Done</th>
              <th className="border-r border-slate-200 px-3.5 py-2">Completion %</th>
              <th className="border-r border-slate-200 px-3.5 py-2">On-Time %</th>
              <th className="border-r border-slate-200 px-3.5 py-2">Avg Turnaround</th>
              <th className="px-3.5 py-2">Rescheduled</th>
            </tr>
          </thead>
          <tbody>
            <tr className="font-bold text-slate-900 tabular-nums">
              <td className="border-r border-slate-200 px-3.5 py-2.5 text-sm">
                {summary?.total ?? 0}
              </td>
              <td className="border-r border-slate-200 px-3.5 py-2.5 text-sm text-slate-700">
                {summary?.open ?? 0}
              </td>
              <td className="border-r border-slate-200 px-3.5 py-2.5 text-sm text-[#1d61e7]">
                {summary?.inProgress ?? 0}
              </td>
              <td className="border-r border-slate-200 px-3.5 py-2.5 text-sm text-rose-600 bg-rose-50/40">
                {summary?.overdue ?? 0}
              </td>
              <td className="border-r border-slate-200 px-3.5 py-2.5 text-sm text-emerald-700">
                {summary?.completed ?? 0}
              </td>
              <td className="border-r border-slate-200 px-3.5 py-2.5 text-sm text-emerald-700">
                {summary?.completionRate ?? 0}%
              </td>
              <td className="border-r border-slate-200 px-3.5 py-2.5 text-sm text-slate-800">
                {summary?.onTimeRate ?? 0}%
              </td>
              <td className="border-r border-slate-200 px-3.5 py-2.5 text-sm text-slate-700">
                {formatDurationHours(summary?.avgCompletionHours ?? null)}
              </td>
              <td className="px-3.5 py-2.5 text-sm text-amber-700">
                {summary?.rescheduledTasks ?? 0}
                <span className="ml-1 text-[11px] font-normal text-slate-400">
                  ({summary?.totalReschedules ?? 0} shifts)
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Workbook Controls + Sheet Tabs */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 lg:flex-row lg:items-center lg:justify-between">
        {/* Excel-style Sheet Tabs */}
        <div className="inline-flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveSheet("tasks")}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeSheet === "tasks"
                ? "border-slate-300 bg-white text-[#1d61e7] shadow-2xs"
                : "border-transparent text-slate-600 hover:bg-slate-200/60"
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Tasks Sheet</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet("team")}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeSheet === "team"
                ? "border-slate-300 bg-white text-[#1d61e7] shadow-2xs"
                : "border-transparent text-slate-600 hover:bg-slate-200/60"
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            <span>Team Summary Sheet</span>
          </button>
        </div>

        {/* Global Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded border border-slate-300 bg-white p-0.5 text-[11px]">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPeriod(opt.value)}
                className={`rounded px-2 py-0.5 font-semibold transition cursor-pointer ${
                  period === opt.value
                    ? "bg-[#1d61e7] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            aria-label="Filter by department"
            className="h-7 rounded border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 outline-none focus:border-[#1d61e7]"
          >
            <option value="">All Departments</option>
            {(data?.departments ?? []).map((d) => (
              <option key={d.id} value={String(d.id)}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={assignedToId}
            onChange={(e) => setAssignedToId(e.target.value)}
            aria-label="Filter by employee"
            className="h-7 rounded border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 outline-none focus:border-[#1d61e7]"
          >
            <option value="">All Employees</option>
            {(data?.employees ?? []).map((emp) => (
              <option key={emp.id} value={String(emp.id)}>
                {emp.name}
              </option>
            ))}
          </select>

          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority | "")}
            aria-label="Filter by priority"
            className="h-7 rounded border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 outline-none focus:border-[#1d61e7]"
          >
            <option value="">All Priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          {(departmentId || assignedToId || priority || period !== "all") && (
            <button
              type="button"
              onClick={() => {
                setPeriod("all");
                setDepartmentId("");
                setAssignedToId("");
                setPriority("");
              }}
              className="h-7 rounded border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {toastMsg && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="underline hover:no-underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-300 bg-white py-20 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-[#1d61e7]" />
          <span className="ml-2 text-xs font-medium">Loading tasks workbook...</span>
        </div>
      ) : (
        <>
          {/* TAB 1: EXCEL-STYLE TASKS SHEET */}
          {activeSheet === "tasks" && (
            <TaskTrackerSheet
              tasks={data?.trackerTasks ?? []}
              canEdit={canEditTasks}
              canRemind={canRemind}
              remindingId={remindingId}
              onOpenTask={(item) => setSelectedTask(mapTrackerItemToTask(item))}
              onQuickStatusChange={handleQuickStatusChange}
              onQuickRemind={(taskId, assigneeName) =>
                void handleQuickRemind(taskId, assigneeName)
              }
            />
          )}

          {/* TAB 2: EXCEL-STYLE TEAM SUMMARY SHEET */}
          {activeSheet === "team" && (
            <section className="rounded-xl border border-slate-300 bg-white shadow-2xs overflow-hidden">
              <div className="flex flex-col gap-2 border-b border-slate-300 bg-slate-50 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#1d61e7]" />
                  <span className="text-xs font-bold text-slate-800">
                    Team Summary Sheet ({filteredEmployees.length} employees)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    • Click any row to filter Tasks Sheet to that employee
                  </span>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={empSearch}
                    onChange={(e) => setEmpSearch(e.target.value)}
                    placeholder="Filter employee..."
                    className="h-7 w-52 rounded border border-slate-300 bg-white pl-7 pr-2.5 text-xs text-slate-800 outline-none focus:border-[#1d61e7]"
                  />
                </div>
              </div>

              {filteredEmployees.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No employees match the current filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        <th className="w-10 border-b border-r border-slate-300 px-2 py-2 text-center text-slate-500">
                          #
                        </th>
                        <th className="border-b border-r border-slate-300 px-3 py-2">
                          Employee
                        </th>
                        <th className="border-b border-r border-slate-300 px-3 py-2">
                          Department
                        </th>
                        <th className="border-b border-r border-slate-300 px-3 py-2 text-right">
                          Total
                        </th>
                        <th className="border-b border-r border-slate-300 px-3 py-2 text-right">
                          To Do
                        </th>
                        <th className="border-b border-r border-slate-300 px-3 py-2 text-right">
                          Doing
                        </th>
                        <th className="border-b border-r border-slate-300 px-3 py-2 text-right">
                          Overdue
                        </th>
                        <th className="border-b border-r border-slate-300 px-3 py-2 text-right">
                          Done
                        </th>
                        <th className="border-b border-r border-slate-300 px-3 py-2 text-right">
                          Cancelled
                        </th>
                        <th className="border-b border-r border-slate-300 px-3 py-2 text-right">
                          Completion %
                        </th>
                        <th className="border-b border-r border-slate-300 px-3 py-2 text-right">
                          Reschedules
                        </th>
                        <th className="border-b border-slate-300 px-3 py-2 text-right">
                          Last Activity
                        </th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {filteredEmployees.map((emp, idx) => {
                        const isFilteredUser = assignedToId === String(emp.userId);
                        return (
                          <tr
                            key={emp.userId}
                            onClick={() => {
                              setAssignedToId((prev) =>
                                prev === String(emp.userId) ? "" : String(emp.userId),
                              );
                              setActiveSheet("tasks");
                            }}
                            className={`cursor-pointer transition-colors ${
                              isFilteredUser
                                ? "bg-blue-50"
                                : "bg-white even:bg-slate-50/50 hover:bg-blue-50/50"
                            }`}
                          >
                            <td className="border-b border-r border-slate-200 bg-slate-50 px-2 py-2 text-center font-mono text-[11px] text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="border-b border-r border-slate-200 px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <Avatar
                                  name={emp.name}
                                  seed={emp.userId}
                                  src={emp.avatarPath}
                                  size={22}
                                  title={emp.name}
                                  className="ring-1 ring-slate-200"
                                />
                                <span>{emp.name}</span>
                              </div>
                            </td>
                            <td className="border-b border-r border-slate-200 px-3 py-2 text-slate-500 whitespace-nowrap">
                              {emp.departmentName || emp.designationTitle || "—"}
                            </td>
                            <td className="border-b border-r border-slate-200 px-3 py-2 text-right font-bold text-slate-900">
                              {emp.total}
                            </td>
                            <td className="border-b border-r border-slate-200 px-3 py-2 text-right text-slate-700">
                              {emp.open}
                            </td>
                            <td className="border-b border-r border-slate-200 px-3 py-2 text-right font-semibold text-[#1d61e7]">
                              {emp.inProgress}
                            </td>
                            <td
                              className={`border-b border-r border-slate-200 px-3 py-2 text-right font-bold ${
                                emp.overdue > 0
                                  ? "text-rose-700 bg-rose-50/40"
                                  : "text-slate-400"
                              }`}
                            >
                              {emp.overdue}
                            </td>
                            <td className="border-b border-r border-slate-200 px-3 py-2 text-right font-semibold text-emerald-700">
                              {emp.completed}
                            </td>
                            <td className="border-b border-r border-slate-200 px-3 py-2 text-right text-slate-500">
                              {emp.cancelled}
                            </td>
                            <td className="border-b border-r border-slate-200 px-3 py-2 text-right font-bold text-slate-900">
                              {emp.completionRate}%
                            </td>
                            <td className="border-b border-r border-slate-200 px-3 py-2 text-right text-slate-600">
                              {emp.rescheduledCount}
                            </td>
                            <td className="border-b border-slate-200 px-3 py-2 text-right text-[11px] text-slate-500 whitespace-nowrap">
                              {formatRelativeTime(emp.lastActivityAt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 font-bold text-slate-900 tabular-nums">
                        <td className="border-t-2 border-r border-slate-300 px-2 py-2 text-center text-[11px]">
                          Σ
                        </td>
                        <td className="border-t-2 border-r border-slate-300 px-3 py-2">
                          TOTAL ({filteredEmployees.length})
                        </td>
                        <td className="border-t-2 border-r border-slate-300 px-3 py-2 text-slate-400">
                          —
                        </td>
                        <td className="border-t-2 border-r border-slate-300 px-3 py-2 text-right">
                          {teamTotals.total}
                        </td>
                        <td className="border-t-2 border-r border-slate-300 px-3 py-2 text-right">
                          {teamTotals.open}
                        </td>
                        <td className="border-t-2 border-r border-slate-300 px-3 py-2 text-right text-[#1d61e7]">
                          {teamTotals.inProgress}
                        </td>
                        <td className="border-t-2 border-r border-slate-300 px-3 py-2 text-right text-rose-700">
                          {teamTotals.overdue}
                        </td>
                        <td className="border-t-2 border-r border-slate-300 px-3 py-2 text-right text-emerald-700">
                          {teamTotals.completed}
                        </td>
                        <td className="border-t-2 border-r border-slate-300 px-3 py-2 text-right">
                          {teamTotals.cancelled}
                        </td>
                        <td className="border-t-2 border-r border-slate-300 px-3 py-2 text-right">
                          {totalCompletionRate}%
                        </td>
                        <td className="border-t-2 border-r border-slate-300 px-3 py-2 text-right">
                          {teamTotals.rescheduledCount}
                        </td>
                        <td className="border-t-2 border-slate-300 px-3 py-2 text-right text-slate-400">
                          —
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {selectedTask && (
        <TaskDetailDialog
          task={selectedTask}
          onClose={() => setSelectedTask(null)}
          users={data?.employees ?? []}
          canEdit={canEditTasks}
          canRemind={canRemind}
          canReassign={canReassign}
          onQuickUpdate={handleDialogQuickUpdate}
          onRemind={(t) => void handleQuickRemind(t.id, t.assignedTo)}
        />
      )}
    </div>
  );
}
