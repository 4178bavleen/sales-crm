import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  ArrowUpDown,
  Bell,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Loader2,
  Search,
} from "lucide-react";
import Avatar from "../../components/ui/Avatar";
import type { Priority, TaskStatus } from "../../types/task";
import type { TaskTrackerItem } from "../../types/taskProgress";
import { dueBucket, formatTaskDate } from "./taskColumns";

export type TrackerGroupBy = "none" | "assignee" | "status" | "priority";
export type TrackerSortBy = "dueAt" | "priority" | "updatedAt" | "assignee";
export type TrackerStatusFilter =
  | "ALL"
  | "ACTIVE"
  | "OVERDUE"
  | TaskStatus;

type TaskTrackerSheetProps = {
  tasks: TaskTrackerItem[];
  canEdit?: boolean;
  canRemind?: boolean;
  remindingId?: number | null;
  onOpenTask: (task: TaskTrackerItem) => void;
  onQuickStatusChange?: (taskId: number, status: TaskStatus) => Promise<void>;
  onQuickRemind?: (taskId: number, assigneeName: string) => void;
};

const STATUS_META: Record<
  TaskStatus,
  { label: string; cls: string }
> = {
  OPEN: {
    label: "To Do",
    cls: "bg-slate-100 text-slate-800 border-slate-300",
  },
  IN_PROGRESS: {
    label: "Doing",
    cls: "bg-blue-50 text-blue-800 border-blue-200",
  },
  COMPLETED: {
    label: "Done",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  CANCELLED: {
    label: "Cancelled",
    cls: "bg-slate-100 text-slate-500 border-slate-300",
  },
};

const PRIORITY_META: Record<
  Priority,
  { label: string; cls: string }
> = {
  URGENT: {
    label: "Urgent",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
  },
  HIGH: {
    label: "High",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
  },
  MEDIUM: {
    label: "Medium",
    cls: "bg-sky-50 text-sky-700 border-sky-200",
  },
  LOW: {
    label: "Low",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

const PRIORITY_RANK: Record<Priority, number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

const STATUS_RANK: Record<TaskStatus, number> = {
  IN_PROGRESS: 0,
  OPEN: 1,
  COMPLETED: 2,
  CANCELLED: 3,
};

export default function TaskTrackerSheet({
  tasks,
  canEdit = false,
  canRemind = false,
  remindingId = null,
  onOpenTask,
  onQuickStatusChange,
  onQuickRemind,
}: TaskTrackerSheetProps) {
  const [groupBy, setGroupBy] = useState<TrackerGroupBy>("none");
  const [sortBy, setSortBy] = useState<TrackerSortBy>("dueAt");
  const [statusFilter, setStatusFilter] = useState<TrackerStatusFilter>("ALL");
  const [query, setQuery] = useState("");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [updatingTaskId, setUpdatingTaskId] = useState<number | null>(null);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (statusFilter === "ACTIVE") {
        if (t.status !== "OPEN" && t.status !== "IN_PROGRESS") return false;
      } else if (statusFilter === "OVERDUE") {
        if (t.daysOverdue <= 0) return false;
      } else if (statusFilter !== "ALL") {
        if (t.status !== statusFilter) return false;
      }

      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.assignedTo.name.toLowerCase().includes(q) ||
        (t.assignedTo.departmentName ?? "").toLowerCase().includes(q) ||
        (t.latestNote ?? "").toLowerCase().includes(q) ||
        (t.relatedTo?.label ?? "").toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "priority") {
        const diff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (diff !== 0) return diff;
        return a.dueAt.localeCompare(b.dueAt);
      }
      if (sortBy === "updatedAt") {
        return b.updatedAt.localeCompare(a.updatedAt);
      }
      if (sortBy === "assignee") {
        const cmp = a.assignedTo.name.localeCompare(b.assignedTo.name);
        if (cmp !== 0) return cmp;
        return a.dueAt.localeCompare(b.dueAt);
      }
      const aDone = a.status === "COMPLETED" || a.status === "CANCELLED";
      const bDone = b.status === "COMPLETED" || b.status === "CANCELLED";
      if (aDone !== bDone) return aDone ? 1 : -1;
      return a.dueAt.localeCompare(b.dueAt);
    });
  }, [tasks, statusFilter, query, sortBy]);

  const groups = useMemo(() => {
    if (groupBy === "none") {
      return [
        {
          key: "all",
          label: "All Tasks",
          badgeCls: "bg-slate-100 text-slate-700 border-slate-300",
          sublabel: null as string | null,
          items: filteredAndSorted,
        },
      ];
    }

    const map = new Map<
      string,
      {
        key: string;
        label: string;
        badgeCls: string;
        sublabel: string | null;
        items: TaskTrackerItem[];
      }
    >();

    for (const task of filteredAndSorted) {
      let key = "";
      let label = "";
      let badgeCls = "bg-slate-100 text-slate-800 border-slate-300";
      let sublabel: string | null = null;

      if (groupBy === "assignee") {
        key = `user-${task.assignedTo.id}`;
        label = task.assignedTo.name;
        sublabel = task.assignedTo.departmentName;
      } else if (groupBy === "status") {
        key = `status-${task.status}`;
        label = STATUS_META[task.status].label;
        badgeCls = STATUS_META[task.status].cls;
      } else {
        key = `priority-${task.priority}`;
        label = PRIORITY_META[task.priority].label;
        badgeCls = PRIORITY_META[task.priority].cls;
      }

      if (!map.has(key)) {
        map.set(key, { key, label, badgeCls, sublabel, items: [] });
      }
      map.get(key)!.items.push(task);
    }

    const arr = Array.from(map.values());
    if (groupBy === "status") {
      arr.sort(
        (a, b) =>
          STATUS_RANK[a.items[0].status] - STATUS_RANK[b.items[0].status],
      );
    } else if (groupBy === "priority") {
      arr.sort(
        (a, b) =>
          PRIORITY_RANK[a.items[0].priority] - PRIORITY_RANK[b.items[0].priority],
      );
    } else {
      arr.sort((a, b) => a.label.localeCompare(b.label));
    }
    return arr;
  }, [filteredAndSorted, groupBy]);

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleStatusChange = async (taskId: number, nextStatus: TaskStatus) => {
    if (!onQuickStatusChange || updatingTaskId === taskId) return;
    setUpdatingTaskId(taskId);
    try {
      await onQuickStatusChange(taskId, nextStatus);
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const exportExcel = () => {
    const rows = filteredAndSorted.map((t, index) => ({
      "#": index + 1,
      Status: STATUS_META[t.status].label,
      Task: t.title,
      Assignee: t.assignedTo.name,
      Department: t.assignedTo.departmentName ?? "",
      Priority: PRIORITY_META[t.priority].label,
      "Due Date": t.dueAt.slice(0, 10),
      "Overdue (Days)": t.daysOverdue,
      Reschedules: t.rescheduleCount,
      "Latest Notes": t.latestNote
        ? t.latestNoteBy
          ? `${t.latestNoteBy}: ${t.latestNote}`
          : t.latestNote
        : "",
      Relation: t.relatedTo ? `${t.relatedTo.kind}: ${t.relatedTo.label}` : "",
      "Last Updated": t.updatedAt.slice(0, 10),
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Tasks Progress");
    XLSX.writeFile(wb, `tasks-progress-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const exportCsv = () => {
    const headers = [
      "#",
      "Status",
      "Task",
      "Assignee",
      "Department",
      "Priority",
      "Due Date",
      "Overdue (Days)",
      "Reschedules",
      "Latest Notes",
      "Relation",
      "Last Updated",
    ];
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [
      headers.map(esc).join(","),
      ...filteredAndSorted.map((t, idx) =>
        [
          idx + 1,
          STATUS_META[t.status].label,
          t.title,
          t.assignedTo.name,
          t.assignedTo.departmentName ?? "",
          PRIORITY_META[t.priority].label,
          t.dueAt.slice(0, 10),
          t.daysOverdue,
          t.rescheduleCount,
          t.latestNote ?? "",
          t.relatedTo ? `${t.relatedTo.kind}: ${t.relatedTo.label}` : "",
          t.updatedAt.slice(0, 10),
        ]
          .map(esc)
          .join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tasks-progress-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-xl border border-slate-300 bg-white shadow-2xs overflow-hidden">
      {/* Spreadsheet Toolbar */}
      <div className="flex flex-col gap-2.5 border-b border-slate-300 bg-slate-50 px-3.5 py-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Tasks Sheet</span>
            <span className="ml-0.5 rounded bg-white px-1.5 text-[10px] font-bold text-emerald-700 border border-emerald-200 tabular-nums">
              {filteredAndSorted.length} rows
            </span>
          </div>

          <div className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs">
            <span className="text-[11px] font-medium text-slate-500">Group:</span>
            <select
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as TrackerGroupBy)}
              aria-label="Group tasks by"
              className="bg-transparent text-xs font-semibold text-slate-800 outline-none cursor-pointer"
            >
              <option value="none">Flat Table (Excel)</option>
              <option value="assignee">By Assignee</option>
              <option value="status">By Status</option>
              <option value="priority">By Priority</option>
            </select>
          </div>

          <div className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs">
            <ArrowUpDown className="h-3 w-3 text-slate-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as TrackerSortBy)}
              aria-label="Sort tasks by"
              className="bg-transparent text-xs font-semibold text-slate-800 outline-none cursor-pointer"
            >
              <option value="dueAt">Sort: Due Date</option>
              <option value="priority">Sort: Priority</option>
              <option value="assignee">Sort: Assignee</option>
              <option value="updatedAt">Sort: Last Updated</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded border border-slate-300 bg-white p-0.5 text-[11px]">
            {(
              [
                ["ALL", "All"],
                ["ACTIVE", "Active"],
                ["OVERDUE", "Overdue"],
                ["COMPLETED", "Done"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`rounded px-2.5 py-0.5 font-semibold transition cursor-pointer ${
                  statusFilter === val
                    ? "bg-[#1d61e7] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find in sheet..."
              className="h-7 w-48 rounded border border-slate-300 bg-white pl-7 pr-2.5 text-xs text-slate-800 outline-none focus:border-[#1d61e7]"
            />
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={exportExcel}
              title="Download Excel (.xlsx)"
              className="inline-flex h-7 items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
            >
              <FileSpreadsheet className="h-3 w-3" />
              <span>.xlsx</span>
            </button>
            <button
              type="button"
              onClick={exportCsv}
              title="Download CSV"
              className="inline-flex h-7 items-center gap-1 rounded border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <Download className="h-3 w-3" />
              <span>.csv</span>
            </button>
          </div>
        </div>
      </div>

      {filteredAndSorted.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">
          No rows match the current filter.
        </div>
      ) : (
        <div>
          {groups.map((group) => {
            const isCollapsed = Boolean(collapsedGroups[group.key]);
            const overdueInGroup = group.items.filter((i) => i.daysOverdue > 0).length;
            const doneInGroup = group.items.filter((i) => i.status === "COMPLETED").length;

            return (
              <div key={group.key}>
                {groupBy !== "none" && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    className="flex w-full items-center justify-between gap-3 border-b border-slate-300 bg-slate-100/80 px-3.5 py-2 text-left hover:bg-slate-200/60 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                      {isCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                      )}
                      <span
                        className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-bold ${group.badgeCls}`}
                      >
                        {group.label}
                      </span>
                      {group.sublabel && (
                        <span className="text-[11px] font-normal text-slate-500">
                          {group.sublabel}
                        </span>
                      )}
                      <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                        ({group.items.length})
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] tabular-nums">
                      {overdueInGroup > 0 && (
                        <span className="font-semibold text-rose-700">
                          {overdueInGroup} overdue
                        </span>
                      )}
                      <span className="font-semibold text-emerald-700">
                        {doneInGroup}/{group.items.length} done
                      </span>
                    </div>
                  </button>
                )}

                {!isCollapsed && (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          <th className="w-10 border-b border-r border-slate-300 bg-slate-100 px-2 py-2 text-center text-slate-500">
                            #
                          </th>
                          <th className="border-b border-r border-slate-300 px-3 py-2 whitespace-nowrap">
                            Status
                          </th>
                          <th className="border-b border-r border-slate-300 px-3 py-2 min-w-[220px]">
                            Task Title
                          </th>
                          <th className="border-b border-r border-slate-300 px-3 py-2 whitespace-nowrap">
                            Assignee
                          </th>
                          <th className="border-b border-r border-slate-300 px-3 py-2 whitespace-nowrap">
                            Department
                          </th>
                          <th className="border-b border-r border-slate-300 px-3 py-2 whitespace-nowrap">
                            Priority
                          </th>
                          <th className="border-b border-r border-slate-300 px-3 py-2 whitespace-nowrap">
                            Due Date
                          </th>
                          <th className="border-b border-r border-slate-300 px-3 py-2 text-center whitespace-nowrap">
                            Overdue
                          </th>
                          <th className="border-b border-r border-slate-300 px-3 py-2 min-w-[240px]">
                            Notes / Latest Update
                          </th>
                          <th className="border-b border-r border-slate-300 px-3 py-2 whitespace-nowrap">
                            Related To
                          </th>
                          <th className="border-b border-r border-slate-300 px-3 py-2 whitespace-nowrap">
                            Updated
                          </th>
                          {canRemind && (
                            <th className="w-20 border-b border-slate-300 px-2.5 py-2 text-center whitespace-nowrap">
                              Action
                            </th>
                          )}
                        </tr>
                      </thead>

                      <tbody>
                        {group.items.map((task, idx) => {
                          const statusMeta = STATUS_META[task.status];
                          const priorityMeta = PRIORITY_META[task.priority];
                          const dueIso = task.dueAt.slice(0, 10);
                          const bucket = dueBucket({
                            dueAt: dueIso,
                            status: task.status,
                          });

                          return (
                            <tr
                              key={task.id}
                              onClick={() => onOpenTask(task)}
                              className="cursor-pointer bg-white even:bg-slate-50/50 hover:bg-blue-50/50 transition-colors"
                            >
                              {/* Spreadsheet Row Number Cell */}
                              <td className="border-b border-r border-slate-200 bg-slate-50 px-2 py-2 text-center font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                                {idx + 1}
                              </td>

                              {/* Status Cell */}
                              <td
                                className="border-b border-r border-slate-200 px-2.5 py-1.5 whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {canEdit && onQuickStatusChange ? (
                                  updatingTaskId === task.id ? (
                                    <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-500">
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                      Saving
                                    </span>
                                  ) : (
                                    <select
                                      value={task.status}
                                      onChange={(e) =>
                                        void handleStatusChange(
                                          task.id,
                                          e.target.value as TaskStatus,
                                        )
                                      }
                                      aria-label={`Change status for ${task.title}`}
                                      className={`w-full rounded border px-2 py-0.5 text-[11px] font-semibold outline-none cursor-pointer ${statusMeta.cls}`}
                                    >
                                      <option value="OPEN">To Do</option>
                                      <option value="IN_PROGRESS">Doing</option>
                                      <option value="COMPLETED">Done</option>
                                      <option value="CANCELLED">Cancelled</option>
                                    </select>
                                  )
                                ) : (
                                  <span
                                    className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.cls}`}
                                  >
                                    {statusMeta.label}
                                  </span>
                                )}
                              </td>

                              {/* Task Title Cell */}
                              <td className="border-b border-r border-slate-200 px-3 py-2">
                                <span
                                  className={`font-semibold ${
                                    task.status === "COMPLETED"
                                      ? "text-slate-400 line-through"
                                      : "text-slate-900 hover:text-[#1d61e7]"
                                  }`}
                                >
                                  {task.title}
                                </span>
                              </td>

                              {/* Assignee Cell */}
                              <td className="border-b border-r border-slate-200 px-3 py-2 whitespace-nowrap font-medium text-slate-800">
                                <div className="inline-flex items-center gap-2">
                                  <Avatar
                                    name={task.assignedTo.name || "?"}
                                    seed={task.assignedTo.id}
                                    src={task.assignedTo.avatarPath}
                                    size={22}
                                    title={task.assignedTo.name}
                                    className="ring-1 ring-slate-200"
                                  />
                                  <span>{task.assignedTo.name}</span>
                                </div>
                              </td>

                              {/* Department Cell */}
                              <td className="border-b border-r border-slate-200 px-3 py-2 whitespace-nowrap text-slate-500">
                                {task.assignedTo.departmentName || "—"}
                              </td>

                              {/* Priority Cell */}
                              <td className="border-b border-r border-slate-200 px-3 py-2 whitespace-nowrap">
                                <span
                                  className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${priorityMeta.cls}`}
                                >
                                  {priorityMeta.label}
                                </span>
                              </td>

                              {/* Due Date Cell */}
                              <td
                                className={`border-b border-r border-slate-200 px-3 py-2 whitespace-nowrap tabular-nums ${
                                  bucket === "overdue"
                                    ? "font-semibold text-rose-700 bg-rose-50/40"
                                    : bucket === "today"
                                    ? "font-semibold text-amber-700 bg-amber-50/40"
                                    : "text-slate-700"
                                }`}
                              >
                                {formatTaskDate(dueIso)}
                              </td>

                              {/* Overdue Days Cell */}
                              <td className="border-b border-r border-slate-200 px-3 py-2 text-center tabular-nums whitespace-nowrap">
                                {task.daysOverdue > 0 ? (
                                  <span className="font-bold text-rose-600">
                                    {task.daysOverdue}d
                                  </span>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>

                              {/* Notes Cell */}
                              <td className="border-b border-r border-slate-200 px-3 py-2 max-w-[300px]">
                                {task.latestNote ? (
                                  <p
                                    title={task.latestNote}
                                    className="line-clamp-2 text-[11px] text-slate-700"
                                  >
                                    {task.latestNoteBy && (
                                      <span className="font-semibold text-slate-900">
                                        {task.latestNoteBy}:{" "}
                                      </span>
                                    )}
                                    {task.latestNote}
                                  </p>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>

                              {/* Relations Cell */}
                              <td className="border-b border-r border-slate-200 px-3 py-2 whitespace-nowrap">
                                {task.relatedTo ? (
                                  <span
                                    title={`${task.relatedTo.kind}: ${task.relatedTo.label}`}
                                    className="inline-flex max-w-[170px] items-center gap-1 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                                  >
                                    <span className="text-slate-400">
                                      {task.relatedTo.kind}:
                                    </span>
                                    <span className="truncate">{task.relatedTo.label}</span>
                                  </span>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>

                              {/* Last Updated Cell */}
                              <td className="border-b border-r border-slate-200 px-3 py-2 whitespace-nowrap text-[11px] text-slate-500 tabular-nums">
                                {formatTaskDate(task.updatedAt.slice(0, 10))}
                              </td>

                              {/* Action Cell */}
                              {canRemind && (
                                <td
                                  className="border-b border-slate-200 px-2.5 py-1.5 text-center whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {task.status !== "COMPLETED" &&
                                  task.status !== "CANCELLED" &&
                                  onQuickRemind ? (
                                    <button
                                      type="button"
                                      disabled={remindingId === task.id}
                                      onClick={() =>
                                        onQuickRemind(task.id, task.assignedTo.name)
                                      }
                                      title={`Send reminder to ${task.assignedTo.name}`}
                                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-[#1d61e7] disabled:opacity-60 transition cursor-pointer"
                                    >
                                      {remindingId === task.id ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <Bell className="h-3 w-3" />
                                      )}
                                      <span>Remind</span>
                                    </button>
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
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
            );
          })}
        </div>
      )}
    </section>
  );
}
