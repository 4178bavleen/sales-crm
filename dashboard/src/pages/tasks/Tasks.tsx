import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import * as XLSX from "xlsx";
import {
  Search,
  Plus,
  Filter,
  Download,
  RotateCw,
  MoreHorizontal,
  FileSpreadsheet,
  ChevronDown,
  CheckSquare,
  Circle,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  CalendarClock,
  User,
  Flag,
  Check,
  LayoutGrid,
  List,
  Kanban,
  X,
  Bell,
  MessageSquarePlus,
} from "lucide-react";
import type { Priority, Task, TaskFormValues, TaskStatus } from "../../types/task";
import type { TaskQuickCreateInput, TaskQuickPatch } from "../../types/taskUi";
import { TASK_CANCEL_REASONS } from "../../types/task";
import {
  dueBucket,
  dueLabel,
  dueStyles,
  priorityLabels,
  priorityStyles,
  taskColumns,
  taskColumnOptions,
  taskCsvFields,
  taskStatusLabels,
  taskStatusStyles,
} from "./taskColumns";
import TaskForm from "../../components/ui/TaskForm";
import TaskBoard from "../../components/ui/TaskBoard";
import Avatar from "../../components/ui/Avatar";
import DataTable, { TablePagination } from "../../components/ui/DataTable";
import TableSettings from "../../components/ui/TableSettings";
import TaskDetailDialog from "../../components/ui/TaskDetailDialog";
import StatCard from "../../components/ui/StatCard";
import { request, ApiError } from "../../lib/api";
import { ENDPOINTS } from "../../lib/endpoints";
import { getSession } from "../../lib/auth";
import { useSession } from "../../lib/useSession";

type ApiTask = {
  id: number;
  title: string;
  description: string | null;
  dueAt: string;
  priority: Task["priority"];
  status: Task["status"];
  assignedToId: number;
  createdById: number;
  assignedTo?: {
    id: number;
    name: string;
    email: string;
    employeeProfile?: {
      avatarPath?: string | null;
      designationTitle?: string | null;
    } | null;
  } | null;
  createdBy?: {
    id: number;
    name: string;
    email: string;
    employeeProfile?: { avatarPath?: string | null } | null;
  } | null;
  completedBy?: {
    id: number;
    name: string;
    employeeProfile?: { avatarPath?: string | null } | null;
  } | null;
  completedAt: string | null;
  completionNote: string | null;
  cancelReason?: { id: number; name: string } | null;
  rescheduleCount: number;
  lead?: { id: number; contactName: string; companyName: string | null } | null;
  deal?: { id: number; name: string } | null;
  customer?: { id: number; companyId: number | null } | null;
  company?: { id: number; name: string } | null;
  meeting?: { id: number; title: string; startsAt: string } | null;
  createdAt: string;
  updatedAt: string;
};

function mapApiTask(item: ApiTask): Task {
  return {
    id: item.id,
    title: item.title,
    description: item.description ?? "",
    assignedTo: item.assignedTo?.name ?? "",
    assignedToId: item.assignedToId,
    assignedToAvatar: item.assignedTo?.employeeProfile?.avatarPath ?? null,
    assignedToDesignation: item.assignedTo?.employeeProfile?.designationTitle ?? null,
    createdBy: item.createdBy?.name ?? "",
    createdById: item.createdById,
    createdByAvatar: item.createdBy?.employeeProfile?.avatarPath ?? null,
    dueAt: item.dueAt ? item.dueAt.slice(0, 10) : "",
    priority: item.priority,
    status: item.status,
    completedAt: item.completedAt ? item.completedAt.slice(0, 10) : "",
    completedBy: item.completedBy?.name ?? "",
    completedByAvatar: item.completedBy?.employeeProfile?.avatarPath ?? null,
    completionNote: item.completionNote ?? "",
    cancelReason: item.cancelReason?.name ?? "",
    rescheduleCount: item.rescheduleCount ?? 0,
    lead: item.lead?.contactName ?? "",
    leadId: item.lead?.id ?? null,
    deal: item.deal?.name ?? "",
    dealId: item.deal?.id ?? null,
    customer: item.customer ? `Customer #${item.customer.id}` : "",
    customerId: item.customer?.id ?? null,
    company: item.company?.name ?? "",
    companyId: item.company?.id ?? null,
    meeting: item.meeting?.title ?? "",
    meetingId: item.meeting?.id ?? null,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function toFormValues(task: Task): TaskFormValues {
  return {
    title: task.title,
    description: task.description,
    assignedTo: task.assignedTo,
    assignedToId: task.assignedToId,
    dueAt: task.dueAt ? task.dueAt.slice(0, 10) : "",
    priority: task.priority,
    status: task.status,
    completedAt: task.completedAt ? task.completedAt.slice(0, 10) : "",
    completedBy: task.completedBy,
    completionNote: task.completionNote,
    cancelReason: task.cancelReason,
    lead: task.lead,
    leadId: task.leadId ?? null,
    deal: task.deal,
    dealId: task.dealId ?? null,
    customer: task.customer,
    customerId: task.customerId ?? null,
    company: task.company,
    companyId: task.companyId ?? null,
    meeting: task.meeting,
    meetingId: task.meetingId ?? null,
  };
}

export default function Tasks() {
  const session = useSession();
  const currentUser = session?.user;
  const isAdmin = currentUser?.role?.toUpperCase() === "ADMIN";
  const currentUserName = currentUser?.name?.trim() || "";

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get("search") || "");
  const [statusFilter, setStatusFilter] = useState<TaskStatus[]>([]);
  const [priorityFilter, setPriorityFilter] = useState<Priority[]>([]);
  const [selectedAssignee, setSelectedAssignee] = useState<string>("");
  const [dueFilter, setDueFilter] = useState<string>("All Time");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [cancellingTask, setCancellingTask] = useState<Task | null>(null);
  const [cancelReasonPreset, setCancelReasonPreset] = useState<string>(TASK_CANCEL_REASONS[0]);
  const [customCancelReason, setCustomCancelReason] = useState<string>("");
  const [isCancelling, setIsCancelling] = useState(false);
  const [remindingTask, setRemindingTask] = useState<Task | null>(null);
  const [remindCustomNote, setRemindCustomNote] = useState<string>("");
  const [isSendingReminder, setIsSendingReminder] = useState(false);
  const [updatingTask, setUpdatingTask] = useState<Task | null>(null);
  const [taskUpdateNote, setTaskUpdateNote] = useState("");
  const [isPostingUpdate, setIsPostingUpdate] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [view, setView] = useState<"board" | "list" | "grid">("board");
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  // Backend options
  const [backendStatuses, setBackendStatuses] = useState<TaskStatus[]>([]);
  const [backendPriorities, setBackendPriorities] = useState<Priority[]>([]);
  const [backendUsers, setBackendUsers] = useState<
    { id: number; name: string; avatarPath?: string | null; designationTitle?: string | null }[]
  >([]);

  // Dropdown toggles
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const refreshTasks = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const token = getSession()?.token;
      if (!token) {
        setApiError("Your session has expired. Please sign in again.");
        return;
      }
      const result = await request<{ items: ApiTask[] }>(
        `${ENDPOINTS.tasks.list}?limit=100`,
        { token },
      );
      setTasks(result.items.map(mapApiTask));
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Failed to load tasks");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshTasks();
    const token = getSession()?.token;
    if (token) {
      request<{
        users?: {
          id: number;
          name: string;
          avatarPath?: string | null;
          designationTitle?: string | null;
        }[];
        priorities?: Priority[];
        statuses?: TaskStatus[];
      }>(ENDPOINTS.tasks.options, { token })
        .then(data => {
          if (data.statuses) setBackendStatuses(data.statuses);
          if (data.priorities) setBackendPriorities(data.priorities);
          if (data.users) setBackendUsers(data.users);
        })
        .catch(() => {});
    }
  }, [refreshTasks]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setActiveDropdown(null);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setShowMoreMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Sync search param when changed externally via Topbar
  useEffect(() => {
    const q = searchParams.get("search");
    if (q !== null && q !== search) {
      setSearch(q);
    }
  }, [searchParams]);

  const urlTaskId = searchParams.get("taskId") || searchParams.get("id");

  const closeDetailTask = useCallback(() => {
    setDetailTask(null);
    if (searchParams.has("taskId") || searchParams.has("id")) {
      const next = new URLSearchParams(searchParams);
      next.delete("taskId");
      next.delete("id");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Esc closes detail dialog
  useEffect(() => {
    if (!detailTask) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") closeDetailTask();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [detailTask, closeDetailTask]);

  // Deep-link: automatically open task detail when taskId is present in searchParams
  useEffect(() => {
    if (!urlTaskId) return;
    const targetId = Number(urlTaskId);
    if (!Number.isSafeInteger(targetId) || targetId <= 0) return;

    const found = tasks.find(t => t.id === targetId);
    if (found) {
      setDetailTask(found);
      return;
    }

    const token = getSession()?.token;
    if (token) {
      request<{ task: ApiTask }>(ENDPOINTS.tasks.byId(targetId), { token })
        .then(res => {
          if (res?.task) {
            setDetailTask(mapApiTask(res.task));
          }
        })
        .catch(() => {});
    }
  }, [urlTaskId, tasks]);

  // Compute KPI metrics
  const metrics = useMemo(() => {
    const total = tasks.length;
    const openTasks = tasks.filter(t => t.status === "OPEN").length;
    const inProgress = tasks.filter(t => t.status === "IN_PROGRESS").length;
    const completed = tasks.filter(t => t.status === "COMPLETED").length;
    const today = new Date().toISOString().slice(0, 10);
    const overdue = tasks.filter(
      t => t.dueAt && t.dueAt < today && t.status !== "COMPLETED" && t.status !== "CANCELLED",
    ).length;

    return {
      total,
      openTasks,
      inProgress,
      completed,
      overdue,
      totalPercent: "100%",
      openPercent: total > 0 ? `${Math.round((openTasks / total) * 100)}%` : "0%",
      inProgressPercent: total > 0 ? `${Math.round((inProgress / total) * 100)}%` : "0%",
      completedPercent: total > 0 ? `${Math.round((completed / total) * 100)}%` : "0%",
      overduePercent: total > 0 ? `${Math.round((overdue / total) * 100)}%` : "0%",
    };
  }, [tasks]);

  // Compute dynamic sparkline trends from real task data
  const sparklineTrends = useMemo(() => {
    const days = 7;
    const now = new Date();
    const dayBuckets = Array.from({ length: days }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (days - 1 - i));
      return d.toISOString().slice(0, 10);
    });

    const totalTrend = new Array(days).fill(0);
    const openTrend = new Array(days).fill(0);
    const inProgressTrend = new Array(days).fill(0);
    const completedTrend = new Array(days).fill(0);
    const overdueTrend = new Array(days).fill(0);

    const todayStr = now.toISOString().slice(0, 10);

    tasks.forEach((t) => {
      const dateKey = t.dueAt ? t.dueAt.slice(0, 10) : todayStr;
      let idx = dayBuckets.indexOf(dateKey);
      if (idx === -1) {
        if (dateKey < dayBuckets[0]) idx = 0;
        else if (dateKey > dayBuckets[days - 1]) idx = days - 1;
        else idx = Math.floor(days / 2);
      }

      totalTrend[idx]++;
      if (t.status === "OPEN") openTrend[idx]++;
      else if (t.status === "IN_PROGRESS") inProgressTrend[idx]++;
      else if (t.status === "COMPLETED") completedTrend[idx]++;

      if (t.dueAt && t.dueAt < todayStr && t.status !== "COMPLETED" && t.status !== "CANCELLED") {
        overdueTrend[idx]++;
      }
    });

    return {
      total: totalTrend,
      open: openTrend,
      inProgress: inProgressTrend,
      completed: completedTrend,
      overdue: overdueTrend,
    };
  }, [tasks]);

  // Clear any invalid assignee selection if a non-admin user is logged in
  useEffect(() => {
    if (!isAdmin && selectedAssignee && selectedAssignee !== currentUserName) {
      setSelectedAssignee("");
    }
  }, [isAdmin, selectedAssignee, currentUserName]);

  // Available assignees list - never show other users to non-admin users
  const availableAssignees = useMemo(() => {
    if (!isAdmin) {
      return currentUserName ? ["All Assignees", currentUserName] : ["All Assignees"];
    }
    const set = new Set<string>(backendUsers.map(u => u.name));
    for (const task of tasks) {
      if (task.assignedTo && task.assignedTo !== "Unassigned") set.add(task.assignedTo);
    }
    return ["All Assignees", ...Array.from(set).sort()];
  }, [isAdmin, currentUserName, tasks, backendUsers]);

  const assigneeMembers = useMemo(() => {
    const byName = new Map<
      string,
      { id: number; name: string; avatarPath?: string | null; designationTitle?: string | null }
    >();
    if (isAdmin) {
      for (const u of backendUsers) {
        if (u.name) byName.set(u.name, u);
      }
      for (const t of tasks) {
        if (t.assignedTo && t.assignedTo !== "Unassigned" && !byName.has(t.assignedTo)) {
          byName.set(t.assignedTo, {
            id: t.assignedToId ?? t.id,
            name: t.assignedTo,
            avatarPath: t.assignedToAvatar,
            designationTitle: t.assignedToDesignation,
          });
        }
      }
    } else if (currentUserName && currentUser?.id) {
      byName.set(currentUserName, {
        id: currentUser.id,
        name: currentUserName,
        avatarPath: currentUser.avatarPath ?? null,
      });
    }
    return Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [isAdmin, backendUsers, tasks, currentUserName, currentUser]);

  const availableStatuses = useMemo(() => {
    const set = new Set<TaskStatus>(backendStatuses);
    for (const task of tasks) {
      if (task.status) set.add(task.status);
    }
    return Array.from(set);
  }, [tasks, backendStatuses]);

  const availablePriorities = useMemo(() => {
    const set = new Set<Priority>(backendPriorities);
    for (const task of tasks) {
      if (task.priority) set.add(task.priority);
    }
    return Array.from(set);
  }, [tasks, backendPriorities]);

  // Filter tasks
  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();

    return tasks.filter(task => {
      // Search
      const matchesSearch =
        !query ||
        [
          task.title,
          task.description,
          task.assignedTo,
          task.priority,
          task.status,
          task.lead,
          task.deal,
          task.company,
          task.customer,
        ].some(val => val.toLowerCase().includes(query));

      if (!matchesSearch) return false;

      // Status filter
      if (statusFilter.length > 0 && !statusFilter.includes(task.status)) {
        return false;
      }

      // Priority filter
      if (priorityFilter.length > 0 && !priorityFilter.includes(task.priority)) {
        return false;
      }

      // Assignee filter
      if (selectedAssignee && task.assignedTo !== selectedAssignee) {
        return false;
      }

      // Due date filter
      if (dueFilter !== "All Time") {
        const bucket = dueBucket(task);
        if (dueFilter === "Overdue" && bucket !== "overdue") return false;
        if (dueFilter === "Due Today" && bucket !== "today") return false;
        if (dueFilter === "Upcoming" && bucket !== "upcoming") return false;
      }

      return true;
    });
  }, [tasks, search, statusFilter, priorityFilter, selectedAssignee, dueFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const pageTasks = filteredTasks.slice(startIndex, startIndex + pageSize);

  const visibleColumns = useMemo(
    () => taskColumns.filter(column => !hiddenColumns.includes(column.key)),
    [hiddenColumns],
  );

  const paginatedColumns = useMemo(() => {
    const snoCol = {
      key: "sno",
      header: "S.No",
      className: "w-12 text-center text-xs font-bold text-slate-900 whitespace-nowrap",
      headerClassName: "w-12 text-center whitespace-nowrap",
      cell: (_task: Task, index?: number) => (
        <span className="text-slate-900 font-bold">
          {startIndex + (index ?? 0) + 1}
        </span>
      ),
    };

    return [snoCol, ...visibleColumns];
  }, [visibleColumns, startIndex]);

  const hasActiveFilters =
    search !== "" ||
    statusFilter.length > 0 ||
    priorityFilter.length > 0 ||
    selectedAssignee !== "" ||
    dueFilter !== "All Time";

  function resetFilters() {
    setSearch("");
    setStatusFilter([]);
    setPriorityFilter([]);
    setSelectedAssignee("");
    setDueFilter("All Time");
    setPage(1);
  }

  async function handleSaveTask(values: TaskFormValues) {
    const token = getSession()?.token;
    if (!token) {
      setApiError("Your session has expired. Please sign in again.");
      return;
    }

    try {
      setApiError(null);

      if (editingTask) {
        const updatePayload: Record<string, unknown> = {
          title: values.title,
          description: values.description || null,
          dueAt: new Date(values.dueAt).toISOString(),
          priority: values.priority,
          status: values.status,
        };

        if (values.assignedToId) {
          updatePayload.assignedToId = values.assignedToId;
        }
        if (values.leadId !== undefined) {
          updatePayload.leadId = values.leadId;
        }
        if (values.dealId !== undefined) {
          updatePayload.dealId = values.dealId;
        }

        await request(ENDPOINTS.tasks.update(editingTask.id), {
          method: "PATCH",
          token,
          body: updatePayload,
        });
      } else {
        let assignedToId = values.assignedToId;

        if (!assignedToId) {
          const opts = await request<{ users: { id: number; name: string }[] }>(
            ENDPOINTS.tasks.options,
            { token },
          );
          const found = opts.users.find((u) => u.name === values.assignedTo);
          if (found) assignedToId = found.id;
        }

        if (!assignedToId) {
          setApiError("Please select a valid assignee.");
          return;
        }

        const payload = {
          title: values.title,
          description: values.description || null,
          dueAt: new Date(values.dueAt).toISOString(),
          priority: values.priority,
          status: values.status,
          assignedToId,
          leadId: values.leadId ?? null,
          dealId: values.dealId ?? null,
        };

        await request(ENDPOINTS.tasks.create, {
          method: "POST",
          token,
          body: payload,
        });
      }

      setShowCreateModal(false);
      setEditingTask(null);
      await refreshTasks();
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Failed to save task");
      throw err;
    }
  }

  async function updateTaskStatus(id: number, status: TaskStatus, cancelReason?: string) {
    const token = getSession()?.token;
    if (!token) return false;

    try {
      const updated = await request<ApiTask>(ENDPOINTS.tasks.updateStatus(id), {
        method: "PATCH",
        token,
        body: {
          status,
          ...(status === "CANCELLED" && cancelReason ? { cancelReason } : {}),
        },
      });
      const mapped = mapApiTask(updated);
      setTasks(prev => prev.map(t => (t.id === id ? mapped : t)));
      if (detailTask?.id === id) setDetailTask(mapped);
      return true;
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Failed to update status");
      return false;
    }
  }

  async function handleMoveTask(taskId: number, targetStatus: TaskStatus) {
    const target = tasks.find((t) => t.id === taskId);
    if (!target || target.status === targetStatus) return;

    if (targetStatus === "CANCELLED") {
      setCancellingTask(target);
      setCancelReasonPreset(TASK_CANCEL_REASONS[0]);
      setCustomCancelReason("");
      return;
    }

    const previous = target;
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: targetStatus } : t))
    );
    const ok = await updateTaskStatus(taskId, targetStatus);
    if (!ok) {
      setTasks((prev) => prev.map((t) => (t.id === taskId ? previous : t)));
    }
  }

  async function handleQuickCreate(input: TaskQuickCreateInput) {
    const token = getSession()?.token;
    if (!token) {
      setApiError("Your session has expired. Please sign in again.");
      return;
    }

    try {
      setApiError(null);
      const created = await request<ApiTask>(ENDPOINTS.tasks.create, {
        method: "POST",
        token,
        body: {
          title: input.title,
          dueAt: new Date(`${input.dueAt}T12:00:00`).toISOString(),
          priority: input.priority,
          status: input.status,
          assignedToId: input.assignedToId,
        },
      });
      const mapped = mapApiTask(created);
      setTasks((prev) => [mapped, ...prev]);
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Failed to create task");
      throw err;
    }
  }

  async function handleQuickUpdate(taskId: number, patch: TaskQuickPatch) {
    const token = getSession()?.token;
    if (!token) {
      setApiError("Your session has expired. Please sign in again.");
      return;
    }

    if (patch.status && Object.keys(patch).length === 1) {
      await updateTaskStatus(taskId, patch.status);
      return;
    }

    const body: Record<string, unknown> = { ...patch };
    if (patch.dueAt) {
      body.dueAt = new Date(`${patch.dueAt}T12:00:00`).toISOString();
    }

    const updated = await request<ApiTask>(ENDPOINTS.tasks.update(taskId), {
      method: "PATCH",
      token,
      body,
    });
    const mapped = mapApiTask(updated);
    setTasks((prev) => prev.map((t) => (t.id === taskId ? mapped : t)));
    if (detailTask?.id === taskId) setDetailTask(mapped);
  }

  async function toggleComplete(task: Task) {
    const nextStatus = task.status === "COMPLETED" ? "OPEN" : "COMPLETED";
    await updateTaskStatus(task.id, nextStatus);
  }

  async function deleteTask(id: number) {
    if (!window.confirm("Delete this task?")) return;
    const token = getSession()?.token;
    if (!token) return;

    try {
      await request(ENDPOINTS.tasks.delete(id), {
        method: "DELETE",
        token,
      });
      setTasks(prev => prev.filter(t => t.id !== id));
      if (detailTask?.id === id) setDetailTask(null);
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Failed to delete task");
    }
  }

  const userPermissions = getSession()?.user?.permissions || [];
  const canCreateTasks =
    isAdmin ||
    userPermissions.length === 0 ||
    userPermissions.includes("tasks.create");
  const canManageTasks =
    isAdmin ||
    userPermissions.length === 0 ||
    userPermissions.includes("tasks.edit") ||
    userPermissions.includes("tasks.manage");
  const canDeleteTasks =
    isAdmin ||
    userPermissions.length === 0 ||
    userPermissions.includes("tasks.delete");
  const canReassignTasks =
    isAdmin || (currentUser?.role ?? "").toUpperCase() === "SALES_MANAGER";

  async function handleSendManualReminder() {
    if (!remindingTask) return;
    const token = getSession()?.token;
    if (!token) {
      setApiError("Your session has expired. Please sign in again.");
      return;
    }

    try {
      setIsSendingReminder(true);
      setApiError(null);
      await request(ENDPOINTS.tasks.remind(remindingTask.id), {
        method: "POST",
        token,
        body: {
          customNote: remindCustomNote.trim() || undefined,
        },
      });

      setSuccessMessage(
        `Reminder successfully sent to ${remindingTask.assignedTo || "assignee"} via in-app, email & WhatsApp!`
      );
      setTimeout(() => setSuccessMessage(null), 5000);
      setRemindingTask(null);
      setRemindCustomNote("");
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Failed to send task reminder");
    } finally {
      setIsSendingReminder(false);
    }
  }

  async function handlePostTaskUpdate() {
    if (!updatingTask) return;
    const token = getSession()?.token;
    const notes = taskUpdateNote.trim();
    if (!token) {
      setApiError("Your session has expired. Please sign in again.");
      return;
    }
    if (!notes) return;

    try {
      setIsPostingUpdate(true);
      setApiError(null);
      await request(ENDPOINTS.activities.create, {
        method: "POST",
        token,
        body: { type: "OTHER", taskId: updatingTask.id, notes, outcome: "TASK_UPDATE" },
      });
      setSuccessMessage(`Update posted for "${updatingTask.title}".`);
      setTimeout(() => setSuccessMessage(null), 4000);
      setUpdatingTask(null);
      setTaskUpdateNote("");
    } catch (err) {
      setApiError(err instanceof ApiError ? err.message : "Failed to post task update");
    } finally {
      setIsPostingUpdate(false);
    }
  }

  function exportCsv() {
    const escapeCsv = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const csv = [
      taskCsvFields.map(field => field.label),
      ...filteredTasks.map(task => taskCsvFields.map(field => field.get(task))),
    ]
      .map(row => row.map(escapeCsv).join(","))
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "sales-crm-tasks.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportExcel() {
    const data = filteredTasks.map(task => ({
      Title: task.title,
      Description: task.description || "",
      Assignee: task.assignedTo || "",
      "Due Date": task.dueAt || "",
      Priority: task.priority,
      Status: task.status,
      "Related To": task.lead || task.deal || task.customer || task.company || "",
      "Created At": task.createdAt,
    }));
    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Tasks");
    XLSX.writeFile(workbook, "sales-crm-tasks.xlsx");
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Tasks
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Manage and track all your tasks, assignments, and due dates
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 transition cursor-pointer"
          >
            <Plus size={15} />
            Create Task
          </button>

          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setShowMoreMenu(prev => !prev)}
              title="More options"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-2xs hover:bg-slate-50 transition cursor-pointer"
            >
              <MoreHorizontal size={16} />
            </button>

            {showMoreMenu && (
              <div className="absolute right-0 top-9 z-50 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Export Options
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    exportCsv();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download size={14} className="text-slate-400" />
                  Export as CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    exportExcel();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <FileSpreadsheet size={14} className="text-emerald-600" />
                  Export as Excel (.xlsx)
                </button>

                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    void refreshTasks();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCw size={14} className="text-slate-400" />
                  Refresh Tasks
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* KPI Cards Row (5 Cards - clickable quick filters) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard
          label="Total Tasks"
          value={metrics.total}
          subtext="All active"
          icon={CheckSquare}
          color="blue"
          sparklineData={sparklineTrends.total}
          sparklineId="task-stat-dyn-total"
          isActive={statusFilter.length === 0 && dueFilter === "All Time"}
          onClick={() => {
            setStatusFilter([]);
            setDueFilter("All Time");
            setPage(1);
          }}
        />

        <StatCard
          label="Open Tasks"
          value={metrics.openTasks}
          subtext={<span>↑ {metrics.openPercent}</span>}
          icon={Circle}
          color="sky"
          sparklineData={sparklineTrends.open}
          sparklineId="task-stat-dyn-open"
          isActive={statusFilter.length === 1 && statusFilter[0] === "OPEN"}
          onClick={() => {
            setStatusFilter((prev) =>
              prev.length === 1 && prev[0] === "OPEN" ? [] : ["OPEN"]
            );
            setPage(1);
          }}
        />

        <StatCard
          label="In Progress"
          value={metrics.inProgress}
          subtext={<span>↑ {metrics.inProgressPercent}</span>}
          icon={RotateCcw}
          color="amber"
          sparklineData={sparklineTrends.inProgress}
          sparklineId="task-stat-dyn-progress"
          isActive={statusFilter.length === 1 && statusFilter[0] === "IN_PROGRESS"}
          onClick={() => {
            setStatusFilter((prev) =>
              prev.length === 1 && prev[0] === "IN_PROGRESS" ? [] : ["IN_PROGRESS"]
            );
            setPage(1);
          }}
        />

        <StatCard
          label="Completed"
          value={metrics.completed}
          subtext={<span>↑ {metrics.completedPercent}</span>}
          icon={CheckCircle2}
          color="emerald"
          sparklineData={sparklineTrends.completed}
          sparklineId="task-stat-dyn-completed"
          isActive={statusFilter.length === 1 && statusFilter[0] === "COMPLETED"}
          onClick={() => {
            setStatusFilter((prev) =>
              prev.length === 1 && prev[0] === "COMPLETED" ? [] : ["COMPLETED"]
            );
            setPage(1);
          }}
        />

        <StatCard
          label="Overdue"
          value={metrics.overdue}
          subtext={<span>↑ {metrics.overduePercent}</span>}
          icon={AlertTriangle}
          color="rose"
          sparklineData={sparklineTrends.overdue}
          sparklineId="task-stat-dyn-overdue"
          isActive={dueFilter === "Overdue"}
          onClick={() => {
            setDueFilter((prev) => (prev === "Overdue" ? "All Time" : "Overdue"));
            setPage(1);
          }}
        />
      </div>

      {/* Search and Filters Bar */}
      <div
        ref={dropdownRef}
        className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex flex-1 flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Search tasks */}
          <div className="relative w-full sm:w-56 md:w-64">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={e => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search tasks..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-xs text-slate-700 outline-none placeholder:text-slate-400 focus:border-blue-500"
            />
          </div>

          {/* Task Status Filter */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setActiveDropdown(activeDropdown === "status" ? null : "status")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                statusFilter.length > 0
                  ? "border-blue-600 bg-blue-50/50 text-blue-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Filter size={13} className="text-slate-400" />
              Task Status
              {statusFilter.length > 0 && ` (${statusFilter.length})`}
              <ChevronDown size={13} className="text-slate-400 ml-0.5" />
            </button>

            {activeDropdown === "status" && (
              <div className="absolute left-0 top-9 z-30 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Select Status
                </p>
                <div className="space-y-1 mt-1">
                  {availableStatuses.map(status => {
                    const checked = statusFilter.includes(status);
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => {
                          setStatusFilter(prev =>
                            prev.includes(status)
                              ? prev.filter(s => s !== status)
                              : [...prev, status],
                          );
                          setPage(1);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-50 text-slate-700 text-left cursor-pointer"
                      >
                        <span>{taskStatusLabels[status] ?? status}</span>
                        {checked && <Check size={14} className="text-blue-600" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Priority Filter */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setActiveDropdown(activeDropdown === "priority" ? null : "priority")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                priorityFilter.length > 0
                  ? "border-blue-600 bg-blue-50/50 text-blue-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Flag size={13} className="text-slate-400" />
              Priority
              {priorityFilter.length > 0 && ` (${priorityFilter.length})`}
              <ChevronDown size={13} className="text-slate-400 ml-0.5" />
            </button>

            {activeDropdown === "priority" && (
              <div className="absolute left-0 top-9 z-30 w-44 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Select Priority
                </p>
                <div className="space-y-1 mt-1">
                  {availablePriorities.map(priority => {
                    const checked = priorityFilter.includes(priority);
                    return (
                      <button
                        key={priority}
                        type="button"
                        onClick={() => {
                          setPriorityFilter(prev =>
                            prev.includes(priority)
                              ? prev.filter(p => p !== priority)
                              : [...prev, priority],
                          );
                          setPage(1);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-50 text-slate-700 text-left cursor-pointer"
                      >
                        <span>{priorityLabels[priority] ?? priority}</span>
                        {checked && <Check size={14} className="text-blue-600" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Trello Member Avatar Quick-Filter Stack + Assignee Filter */}
          <div className="relative flex items-center gap-2">
            {assigneeMembers.length > 0 && (
              <div className="hidden md:flex items-center -space-x-1.5 pr-0.5">
                {assigneeMembers.slice(0, 6).map((member) => {
                  const isActive = selectedAssignee === member.name;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => {
                        setSelectedAssignee((prev) =>
                          prev === member.name ? "" : member.name
                        );
                        setPage(1);
                      }}
                      title={
                        isActive
                          ? `Showing ${member.name}'s tasks (click to clear)`
                          : `Filter by ${member.name}`
                      }
                      className={`relative rounded-full transition-transform hover:z-10 hover:scale-110 focus:outline-none cursor-pointer ${
                        isActive ? "z-10 scale-105" : ""
                      }`}
                    >
                      <Avatar
                        name={member.name}
                        seed={member.id}
                        src={member.avatarPath}
                        size={28}
                        className={
                          isActive
                            ? "ring-2 ring-[#1d61e7] ring-offset-1 shadow-sm"
                            : "ring-2 ring-white shadow-2xs"
                        }
                      />
                    </button>
                  );
                })}
                {assigneeMembers.length > 6 && (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveDropdown(activeDropdown === "assignee" ? null : "assignee")
                    }
                    title={`View all ${assigneeMembers.length} members`}
                    className="relative flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600 ring-2 ring-white hover:bg-slate-200 transition cursor-pointer"
                  >
                    +{assigneeMembers.length - 6}
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setActiveDropdown(activeDropdown === "assignee" ? null : "assignee")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                selectedAssignee
                  ? "border-blue-600 bg-blue-50/50 text-blue-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <User size={13} className="text-slate-400" />
              Assigned To {selectedAssignee ? `(${selectedAssignee.split(" ")[0]})` : ""}
              <ChevronDown size={13} className="text-slate-400 ml-0.5" />
            </button>

            {activeDropdown === "assignee" && (
              <div className="absolute left-0 top-9 z-30 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  {availableAssignees.map(user => {
                    const member = assigneeMembers.find(m => m.name === user);
                    return (
                      <button
                        key={user}
                        type="button"
                        onClick={() => {
                          setSelectedAssignee(user === "All Assignees" ? "" : user);
                          setActiveDropdown(null);
                          setPage(1);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50 text-slate-700 text-left cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          {member ? (
                            <Avatar
                              name={member.name}
                              seed={member.id}
                              src={member.avatarPath}
                              size={20}
                            />
                          ) : (
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                              <User size={11} />
                            </span>
                          )}
                          <span className="truncate">{user}</span>
                        </span>
                        {(user === "All Assignees" && !selectedAssignee) || selectedAssignee === user ? (
                          <Check size={14} className="shrink-0 text-blue-600" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Due Date Filter */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setActiveDropdown(activeDropdown === "due" ? null : "due")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                dueFilter !== "All Time"
                  ? "border-blue-600 bg-blue-50/50 text-blue-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <CalendarClock size={13} className="text-slate-400" />
              Due Date {dueFilter !== "All Time" ? `(${dueFilter})` : ""}
              <ChevronDown size={13} className="text-slate-400 ml-0.5" />
            </button>

            {activeDropdown === "due" && (
              <div className="absolute left-0 top-9 z-30 w-44 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                <div className="space-y-1">
                  {["All Time", "Overdue", "Due Today", "Upcoming"].map(range => (
                    <button
                      key={range}
                      type="button"
                      onClick={() => {
                        setDueFilter(range);
                        setActiveDropdown(null);
                        setPage(1);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-50 text-slate-700 text-left cursor-pointer"
                    >
                      <span>{range}</span>
                      {dueFilter === range && <Check size={14} className="text-blue-600" />}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right side: View switch, columns, clear filters */}
        <div className="flex items-center justify-between sm:justify-end gap-2.5 w-full sm:w-auto pt-2 sm:pt-0 border-t border-slate-100 sm:border-0">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-blue-600 hover:underline cursor-pointer mr-1"
            >
              Clear Filters
            </button>
          )}

          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setView("board")}
              title="Board view (Trello)"
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition cursor-pointer ${
                view === "board"
                  ? "bg-white text-blue-600 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Kanban size={14} />
              <span className="hidden sm:inline">Board</span>
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              title="List view"
              className={`rounded-md p-1.5 transition cursor-pointer ${
                view === "list"
                  ? "bg-white text-blue-600 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <List size={14} />
            </button>
            <button
              type="button"
              onClick={() => setView("grid")}
              title="Grid view"
              className={`rounded-md p-1.5 transition cursor-pointer ${
                view === "grid"
                  ? "bg-white text-blue-600 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <LayoutGrid size={14} />
            </button>
          </div>

          {view === "list" && (
            <TableSettings
              columns={taskColumnOptions}
              hidden={hiddenColumns}
              onChange={setHiddenColumns}
            />
          )}
        </div>
      </div>

      {successMessage && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <span className="font-medium">{successMessage}</span>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="font-semibold underline hover:no-underline cursor-pointer text-emerald-700"
          >
            Dismiss
          </button>
        </div>
      )}

      {apiError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <span>{apiError}</span>
          <button
            type="button"
            onClick={() => setApiError(null)}
            className="font-semibold underline hover:no-underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Tasks Board / Table / Grid Card */}
      <div
        className={`rounded-2xl border border-slate-200 shadow-2xs overflow-hidden ${
          view === "board" ? "bg-[#eef3fb]" : "bg-white"
        }`}
      >
        {view === "board" && (
          loading && tasks.length === 0 ? (
            <div className="py-16 text-center text-slate-500">
              <p className="text-sm font-medium">Loading task board...</p>
            </div>
          ) : (
            <TaskBoard
              tasks={filteredTasks}
              users={
                backendUsers.length > 0
                  ? backendUsers
                  : currentUser?.id && currentUserName
                  ? [{ id: currentUser.id, name: currentUserName, avatarPath: currentUser.avatarPath ?? null }]
                  : []
              }
              defaultAssigneeId={currentUser?.id}
              canCreate={canCreateTasks}
              canEdit={canManageTasks}
              canDelete={canDeleteTasks}
              canRemind={canManageTasks}
              canReassign={canReassignTasks}
              onCardClick={(task) => setDetailTask(task)}
              onMoveTask={(taskId, targetStatus) => void handleMoveTask(taskId, targetStatus)}
              onQuickCreate={handleQuickCreate}
              onQuickReassign={(taskId, assignedToId) => handleQuickUpdate(taskId, { assignedToId })}
              onToggleComplete={(task) => void toggleComplete(task)}
              onEditTask={(task) => setEditingTask(task)}
              onAddUpdate={(task) => {
                setUpdatingTask(task);
                setTaskUpdateNote("");
              }}
              onSendReminder={(task) => {
                setRemindingTask(task);
                setRemindCustomNote("");
              }}
              onDeleteTask={(taskId) => void deleteTask(taskId)}
            />
          )
        )}

        {view === "list" && (
          <DataTable<Task>
            columns={paginatedColumns}
            rows={pageTasks}
            getRowId={task => task.id}
            onRowClick={task => setDetailTask(task)}
            getRowLabel={task => task.title}
            renderRowMenu={task => (
              <>
                <button
                  type="button"
                  onClick={() => setDetailTask(task)}
                  className="w-full rounded px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  View details
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUpdatingTask(task);
                    setTaskUpdateNote("");
                  }}
                  className="w-full rounded px-3 py-2 text-left text-xs font-medium text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer"
                >
                  <MessageSquarePlus size={13} className="text-emerald-600 shrink-0" />
                  Add update
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTask(task)}
                  className="w-full rounded px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  Edit task
                </button>
                {canManageTasks && task.status !== "COMPLETED" && task.status !== "CANCELLED" && (
                  <button
                    type="button"
                    onClick={() => {
                      setRemindingTask(task);
                      setRemindCustomNote("");
                    }}
                    className="w-full rounded px-3 py-2 text-left text-xs font-semibold text-blue-600 hover:bg-blue-50 flex items-center gap-2 cursor-pointer"
                  >
                    <Bell size={13} className="text-blue-600 shrink-0" />
                    Send reminder
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleComplete(task)}
                  className="w-full rounded px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {task.status === "COMPLETED" ? "Mark as open" : "Mark as completed"}
                </button>
                <div className="my-1 border-t border-slate-100" />
                <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Update status
                </p>
                {availableStatuses.map(status => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => {
                      if (status === "CANCELLED") {
                        setCancellingTask(task);
                        setCancelReasonPreset(TASK_CANCEL_REASONS[0]);
                        setCustomCancelReason("");
                      } else {
                        updateTaskStatus(task.id, status);
                      }
                    }}
                    className="w-full rounded px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {taskStatusLabels[status] ?? status}
                  </button>
                ))}
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={() => deleteTask(task.id)}
                  className="w-full rounded px-3 py-2 text-left text-xs text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  Delete task
                </button>
              </>
            )}
            empty={
              loading ? (
                <div className="py-12 text-center text-slate-500">
                  <p className="text-sm font-medium">Loading tasks...</p>
                </div>
              ) : (
                <div className="py-12 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
                    <Search size={20} className="text-slate-400" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-slate-700">
                    No tasks found
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Try changing your search or filters.
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="mt-3 text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              )
            }
          />
        )}

        {view === "grid" && (
          <div className="p-4">
            {loading ? (
              <div className="py-12 text-center text-slate-500">
                <p className="text-sm font-medium">Loading tasks...</p>
              </div>
            ) : pageTasks.length === 0 ? (
              <div className="py-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
                  <Search size={20} className="text-slate-400" />
                </div>
                <p className="mt-3 text-sm font-medium text-slate-700">
                  No tasks found
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Try changing your search or filters.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-3 text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {pageTasks.map(task => (
                  <div
                    key={task.id}
                    onClick={() => setDetailTask(task)}
                    className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-blue-300 hover:shadow-xs cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p
                          className={`truncate text-sm font-semibold ${
                            task.status === "COMPLETED"
                              ? "text-slate-400 line-through"
                              : "text-slate-900"
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {task.assignedTo ? `Assigned to ${task.assignedTo}` : "Unassigned"}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-medium ${
                          taskStatusStyles[task.status] ?? taskStatusStyles.OPEN
                        }`}
                      >
                        {taskStatusLabels[task.status] ?? task.status}
                      </span>
                    </div>

                    {task.description && (
                      <p className="mt-2 line-clamp-2 text-xs text-slate-500">
                        {task.description}
                      </p>
                    )}

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                            priorityStyles[task.priority] ?? priorityStyles.MEDIUM
                          }`}
                        >
                          {priorityLabels[task.priority] ?? task.priority}
                        </span>

                        <span className={`flex items-center gap-1 text-xs ${dueStyles(task)}`}>
                          <CalendarClock size={12} className="shrink-0" />
                          {dueLabel(task)}
                        </span>
                      </div>

                      <Avatar
                        name={task.assignedTo || "?"}
                        seed={task.assignedToId ?? task.id}
                        src={task.assignedToAvatar}
                        size={26}
                        title={`Assigned to ${task.assignedTo || "Unassigned"}`}
                        className="ring-2 ring-white shadow-2xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Pagination bar (List & Grid views) */}
        {view !== "board" && (
          <TablePagination
            total={filteredTasks.length}
            page={currentPage}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        )}
      </div>

      {/* Interactive Trello-style Task Card Modal */}
      {detailTask && (
        <TaskDetailDialog
          task={detailTask}
          onClose={closeDetailTask}
          users={
            backendUsers.length > 0
              ? backendUsers
              : currentUser?.id && currentUserName
              ? [{ id: currentUser.id, name: currentUserName, avatarPath: currentUser.avatarPath ?? null }]
              : []
          }
          canEdit={canManageTasks}
          canDelete={canDeleteTasks}
          canRemind={canManageTasks}
          canReassign={canReassignTasks}
          onQuickUpdate={handleQuickUpdate}
          onRequestCancel={(task) => {
            setCancellingTask(task);
            setCancelReasonPreset(TASK_CANCEL_REASONS[0]);
            setCustomCancelReason("");
          }}
          onEditFull={(task) => {
            closeDetailTask();
            setEditingTask(task);
          }}
          onRemind={(task) => {
            setRemindingTask(task);
            setRemindCustomNote("");
          }}
          onDelete={deleteTask}
        />
      )}

      {/* Cancel Task Modal */}
      {cancellingTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => !isCancelling && setCancellingTask(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-150"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                  <AlertTriangle size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">Cancel Task</h3>
                  <p className="text-xs text-slate-500">Provide a reason for cancelling</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => setCancellingTask(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
                <p className="text-xs text-slate-500 font-medium">Task</p>
                <p className="text-sm font-medium text-slate-800 mt-0.5 truncate">{cancellingTask.title}</p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Cancellation Reason <span className="text-rose-500">*</span>
                </label>
                <div className="space-y-2">
                  {TASK_CANCEL_REASONS.map(reason => (
                    <label
                      key={reason}
                      className={`flex items-center gap-2.5 rounded-lg border p-2.5 text-xs cursor-pointer transition ${
                        cancelReasonPreset === reason
                          ? "border-[#1d61e7] bg-blue-50/30 text-slate-800 font-medium"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="cancelReasonPreset"
                        value={reason}
                        checked={cancelReasonPreset === reason}
                        onChange={() => setCancelReasonPreset(reason)}
                        className="text-[#1d61e7] focus:ring-0"
                      />
                      <span>{reason}</span>
                    </label>
                  ))}
                  <label
                    className={`flex items-center gap-2.5 rounded-lg border p-2.5 text-xs cursor-pointer transition ${
                      cancelReasonPreset === "Other"
                        ? "border-[#1d61e7] bg-blue-50/30 text-slate-800 font-medium"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="cancelReasonPreset"
                      value="Other"
                      checked={cancelReasonPreset === "Other"}
                      onChange={() => setCancelReasonPreset("Other")}
                      className="text-[#1d61e7] focus:ring-0"
                    />
                    <span>Other reason...</span>
                  </label>
                </div>
              </div>

              {cancelReasonPreset === "Other" && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Custom Reason
                  </label>
                  <textarea
                    rows={2}
                    value={customCancelReason}
                    onChange={e => setCustomCancelReason(e.target.value)}
                    placeholder="Enter custom cancellation reason..."
                    className="w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-800 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-500/10 placeholder:text-slate-400"
                    autoFocus
                  />
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => setCancellingTask(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Keep Task
              </button>
              <button
                type="button"
                disabled={isCancelling || (cancelReasonPreset === "Other" && !customCancelReason.trim())}
                onClick={async () => {
                  if (!cancellingTask) return;
                  const finalReason =
                    cancelReasonPreset === "Other"
                      ? customCancelReason.trim()
                      : cancelReasonPreset;
                  try {
                    setIsCancelling(true);
                    await updateTaskStatus(cancellingTask.id, "CANCELLED", finalReason);
                    setCancellingTask(null);
                  } finally {
                    setIsCancelling(false);
                  }
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 transition disabled:opacity-50 cursor-pointer"
              >
                {isCancelling ? "Cancelling..." : "Confirm Cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Task Update Modal */}
      {updatingTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => !isPostingUpdate && setUpdatingTask(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-150"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <MessageSquarePlus size={18} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Add Task Update</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Post progress update for this task.</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isPostingUpdate}
                onClick={() => setUpdatingTask(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Task:</span>
                  <span className="font-semibold text-slate-800 truncate max-w-[220px]">{updatingTask.title}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Assignee:</span>
                  <span className="font-semibold text-slate-900">{updatingTask.assignedTo || "Unassigned"}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Update <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  value={taskUpdateNote}
                  onChange={e => setTaskUpdateNote(e.target.value)}
                  placeholder="e.g., Called client, waiting for documents..."
                  className="w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-800 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-500/10 placeholder:text-slate-400"
                  autoFocus
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={isPostingUpdate}
                onClick={() => setUpdatingTask(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPostingUpdate || !taskUpdateNote.trim()}
                onClick={handlePostTaskUpdate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition disabled:opacity-50 cursor-pointer shadow-xs"
              >
                <MessageSquarePlus size={13} />
                {isPostingUpdate ? "Posting..." : "Post Update"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send Manual Reminder Modal */}
      {remindingTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => !isSendingReminder && setRemindingTask(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-150"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-[#1d61e7]">
                  <Bell size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">Send Task Reminder</h3>
                  <p className="text-xs text-slate-500">Nudge assignee with an instant alert</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSendingReminder}
                onClick={() => setRemindingTask(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Task:</span>
                  <span className="font-semibold text-slate-800 truncate max-w-[200px]">{remindingTask.title}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Assignee:</span>
                  <span className="font-semibold text-slate-900">{remindingTask.assignedTo || "Unassigned"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Due Date:</span>
                  <span className={`font-semibold ${dueStyles(remindingTask)}`}>{dueLabel(remindingTask)}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Custom Note <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <textarea
                  rows={3}
                  value={remindCustomNote}
                  onChange={e => setRemindCustomNote(e.target.value)}
                  placeholder="e.g., Please complete this before today's 4 PM client sync..."
                  className="w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-800 outline-none transition focus:border-[#1d61e7] focus:ring-2 focus:ring-blue-500/10 placeholder:text-slate-400"
                  autoFocus
                />
                <p className="mt-1.5 text-[11px] text-slate-500 flex items-center gap-1.5">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  Dispatches in-app bell notification, plus Email & WhatsApp (if configured).
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={isSendingReminder}
                onClick={() => setRemindingTask(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSendingReminder}
                onClick={handleSendManualReminder}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition disabled:opacity-50 cursor-pointer shadow-xs"
              >
                <Bell size={13} />
                {isSendingReminder ? "Sending..." : "Send Reminder Now"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Quick Create / Edit Task Modal (renders over the board) */}
      {(showCreateModal || editingTask) && (
        <TaskForm
          mode={editingTask ? "edit" : "create"}
          values={editingTask ? toFormValues(editingTask) : undefined}
          onClose={() => {
            setShowCreateModal(false);
            setEditingTask(null);
          }}
          onSubmit={handleSaveTask}
        />
      )}
    </div>
  );
}
