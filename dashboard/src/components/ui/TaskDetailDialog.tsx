import { useEffect, useState } from "react";
import {
  Bell,
  CalendarClock,
  Check,
  CheckSquare,
  Edit,
  Flag,
  MessageSquare,
  Pencil,
  Send,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import Avatar from "./Avatar";
import type { TaskDetailDialogProps } from "../../types/taskUi";
import type { Priority, TaskStatus } from "../../types/task";
import {
  dueLabel,
  dueStyles,
  formatTaskDateTime,
  priorityLabels,
  priorityStyles,
  taskDetailFields,
  taskStatusLabels,
  taskStatusStyles,
} from "../../pages/tasks/taskColumns";
import { request, ApiError } from "../../lib/api";
import { ENDPOINTS } from "../../lib/endpoints";
import { getSession } from "../../lib/auth";

type TaskActivity = {
  id: number;
  type: string;
  notes: string | null;
  outcome: string | null;
  occurredAt: string;
  performedBy?: {
    id: number;
    name: string;
    employeeProfile?: { avatarPath?: string | null } | null;
  } | null;
};

/**
 * Interactive Trello-style card detail modal.
 * Supports inline status, priority, due date, assignee, title/description edits
 * when `onQuickUpdate` is provided, while staying read-only safe for other callers.
 */
export default function TaskDetailDialog({
  task,
  onClose,
  users = [],
  canEdit = false,
  canDelete = false,
  canRemind = false,
  canReassign = false,
  onQuickUpdate,
  onRequestCancel,
  onEditFull,
  onRemind,
  onDelete,
}: TaskDetailDialogProps) {
  const visibleFields = taskDetailFields.filter(
    (field) =>
      (!field.onlyFor || field.onlyFor.includes(task.status)) &&
      field.label !== "Description"
  );
  const [activities, setActivities] = useState<TaskActivity[]>([]);
  const [loadingUpdates, setLoadingUpdates] = useState(false);
  const [updateNote, setUpdateNote] = useState("");
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  // Inline card editing state
  const [editingHeader, setEditingHeader] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [draftDescription, setDraftDescription] = useState(task.description);
  const [savingPatch, setSavingPatch] = useState(false);

  const session = getSession();
  const role = (session?.user?.role ?? "").toUpperCase();
  const userId = Number(session?.user?.id);
  const canPostUpdate =
    role === "ADMIN" ||
    role === "SALES_MANAGER" ||
    task.assignedToId === userId ||
    task.createdById === userId;

  useEffect(() => {
    setDraftTitle(task.title);
    setDraftDescription(task.description);
    setEditingHeader(false);
  }, [task.id, task.title, task.description]);

  const loadUpdates = async () => {
    const token = session?.token;
    if (!token) return;
    setLoadingUpdates(true);
    try {
      const res = await request<{ items: TaskActivity[] }>(
        `${ENDPOINTS.activities.list}?taskId=${task.id}&limit=50`,
        { token }
      );
      setActivities(res?.items ?? []);
    } catch {
      // keep dialog usable if updates fail to load
    } finally {
      setLoadingUpdates(false);
    }
  };

  useEffect(() => {
    void loadUpdates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id]);

  const submitUpdate = async () => {
    const token = session?.token;
    const notes = updateNote.trim();
    if (!token || !notes || savingUpdate) return;
    setSavingUpdate(true);
    setUpdateError(null);
    try {
      await request(ENDPOINTS.activities.create, {
        method: "POST",
        token,
        body: { type: "OTHER", taskId: task.id, notes, outcome: "TASK_UPDATE" },
      });
      setUpdateNote("");
      await loadUpdates();
    } catch (err) {
      setUpdateError(err instanceof ApiError ? err.message : "Failed to post update");
    } finally {
      setSavingUpdate(false);
    }
  };

  const applyPatch = async (patch: Parameters<NonNullable<typeof onQuickUpdate>>[1]) => {
    if (!onQuickUpdate || savingPatch) return;
    setSavingPatch(true);
    setUpdateError(null);
    try {
      await onQuickUpdate(task.id, patch);
    } catch (err) {
      setUpdateError(err instanceof ApiError ? err.message : "Failed to update task");
    } finally {
      setSavingPatch(false);
    }
  };

  const saveHeaderEdits = async () => {
    const title = draftTitle.trim();
    if (!title) return;
    await applyPatch({
      title,
      description: draftDescription.trim() || null,
    });
    setEditingHeader(false);
  };

  return (
    <div
      className="dialog-overlay-in fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Task details"
        className="dialog-enter flex h-[min(88vh,700px,92vw)] w-[min(92vw,740px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#1d61e7]">
              <CheckSquare size={17} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-400">Task Card #{task.id}</p>
              <h2 className="truncate text-base font-bold text-slate-900">
                {task.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canRemind &&
              onRemind &&
              task.status !== "COMPLETED" &&
              task.status !== "CANCELLED" && (
                <button
                  type="button"
                  onClick={() => onRemind(task)}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition cursor-pointer"
                >
                  <Bell size={13} />
                  <span className="hidden sm:inline">Remind</span>
                </button>
              )}

            {canEdit && onEditFull && (
              <button
                type="button"
                onClick={() => onEditFull(task)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                <Edit size={13} />
                <span className="hidden sm:inline">Full Edit</span>
              </button>
            )}

            {canDelete && onDelete && (
              <button
                type="button"
                onClick={() => void onDelete(task.id)}
                title="Delete task"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
              >
                <Trash2 size={16} />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Close details"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto p-5 space-y-5">
          {/* Trello-style Members Strip */}
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <Avatar
                name={task.assignedTo || "?"}
                seed={task.assignedToId ?? task.id}
                src={task.assignedToAvatar}
                size={32}
                className="ring-2 ring-blue-100"
              />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Assigned To
                </p>
                <p className="text-xs font-bold text-slate-900">
                  {task.assignedTo || "Unassigned"}
                  {task.assignedToDesignation && (
                    <span className="ml-1.5 font-normal text-slate-500">
                      • {task.assignedToDesignation}
                    </span>
                  )}
                </p>
              </div>
            </div>

            {task.createdBy && task.createdById !== task.assignedToId && (
              <div className="flex items-center gap-2 border-l border-slate-200 pl-4">
                <Avatar
                  name={task.createdBy}
                  seed={task.createdById ?? task.id + 7}
                  src={task.createdByAvatar}
                  size={26}
                  className="ring-1 ring-slate-200"
                />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Assigned By
                  </p>
                  <p className="text-xs font-semibold text-slate-700">{task.createdBy}</p>
                </div>
              </div>
            )}
          </div>

          {/* Interactive Trello Quick-Controls Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
            {editingHeader ? (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-[#1d61e7]"
                  placeholder="Task title..."
                />
                <textarea
                  rows={3}
                  value={draftDescription}
                  onChange={(e) => setDraftDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-[#1d61e7]"
                  placeholder="Add a more detailed description..."
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTitle(task.title);
                      setDraftDescription(task.description);
                      setEditingHeader(false);
                    }}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!draftTitle.trim() || savingPatch}
                    onClick={() => void saveHeaderEdits()}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1d61e7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Check size={13} />
                    {savingPatch ? "Saving..." : "Save"}
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-start justify-between gap-2">
                  <p
                    className={`text-sm font-bold ${
                      task.status === "COMPLETED"
                        ? "text-slate-400 line-through"
                        : "text-slate-900"
                    }`}
                  >
                    {task.title}
                  </p>
                  {canEdit && onQuickUpdate && (
                    <button
                      type="button"
                      onClick={() => setEditingHeader(true)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-white hover:text-slate-800 transition cursor-pointer shrink-0"
                    >
                      <Pencil size={11} />
                      Edit
                    </button>
                  )}
                </div>
                <p className="mt-1.5 whitespace-pre-wrap break-words text-xs text-slate-600">
                  {task.description || "No description provided."}
                </p>
              </div>
            )}

            {/* Quick Inline Property Pickers */}
            {canEdit && onQuickUpdate ? (
              <div className="grid grid-cols-1 gap-2.5 pt-2 border-t border-slate-200/80 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    List / Status
                  </label>
                  <select
                    value={task.status}
                    disabled={savingPatch}
                    onChange={(e) => {
                      const next = e.target.value as TaskStatus;
                      if (next === "CANCELLED" && onRequestCancel) {
                        onRequestCancel(task);
                      } else {
                        void applyPatch({ status: next });
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#1d61e7]"
                  >
                    <option value="OPEN">To Do (Open)</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <Flag size={10} /> Priority
                  </label>
                  <select
                    value={task.priority}
                    disabled={savingPatch}
                    onChange={(e) =>
                      void applyPatch({ priority: e.target.value as Priority })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#1d61e7]"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <CalendarClock size={10} /> Due Date
                  </label>
                  <input
                    type="date"
                    value={task.dueAt ? task.dueAt.slice(0, 10) : ""}
                    disabled={savingPatch}
                    onChange={(e) => {
                      if (e.target.value) {
                        void applyPatch({ dueAt: e.target.value });
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#1d61e7]"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <UserRound size={10} /> Assignee
                  </label>
                  {canReassign && users.length > 0 ? (
                    <select
                      value={task.assignedToId ?? ""}
                      disabled={savingPatch}
                      onChange={(e) => {
                        const nextId = Number(e.target.value);
                        if (nextId > 0) {
                          void applyPatch({ assignedToId: nextId });
                        }
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#1d61e7]"
                    >
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="rounded-lg border border-slate-200 bg-slate-100/70 px-2.5 py-1.5 text-xs font-semibold text-slate-700 truncate">
                      {task.assignedTo || "Unassigned"}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80">
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                    taskStatusStyles[task.status] ?? taskStatusStyles.OPEN
                  }`}
                >
                  {taskStatusLabels[task.status] ?? task.status}
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                    priorityStyles[task.priority] ?? priorityStyles.MEDIUM
                  }`}
                >
                  {priorityLabels[task.priority] ?? task.priority}
                </span>
                <span className={`text-xs font-medium ${dueStyles(task)}`}>
                  {dueLabel(task)}
                </span>
              </div>
            )}
          </div>

          {updateError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {updateError}
            </p>
          )}

          {/* Metadata Fields */}
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Task information
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
              {visibleFields.map(({ label, Icon, get }) => (
                <div
                  key={label}
                  className="flex items-start gap-2.5 border-b border-slate-100 py-2.5"
                >
                  <Icon size={15} className="mt-0.5 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">{label}</p>
                    <p className="mt-0.5 break-words text-xs font-medium text-slate-700">
                      {get(task)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Activity / Updates Feed */}
          <div>
            <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              <MessageSquare size={14} /> Activity &amp; Updates
            </h3>
            {canPostUpdate && (
              <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Post an update
                </label>
                <textarea
                  value={updateNote}
                  onChange={(e) => setUpdateNote(e.target.value)}
                  rows={2}
                  placeholder="Share progress or an update on this task..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-blue-500"
                />
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => void submitUpdate()}
                    disabled={savingUpdate || !updateNote.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1d61e7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Send size={13} />
                    {savingUpdate ? "Posting..." : "Post update"}
                  </button>
                </div>
              </div>
            )}
            <div className="space-y-2.5">
              {loadingUpdates ? (
                <p className="text-xs text-slate-500">Loading updates...</p>
              ) : activities.length === 0 ? (
                <p className="text-xs text-slate-500">No updates yet.</p>
              ) : (
                activities.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-slate-100 bg-white p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Avatar
                          name={a.performedBy?.name ?? "User"}
                          seed={a.performedBy?.id ?? a.id}
                          src={a.performedBy?.employeeProfile?.avatarPath}
                          size={22}
                          className="ring-1 ring-slate-200"
                        />
                        <p className="text-xs font-semibold text-slate-800">
                          {a.performedBy?.name ?? "User"}
                        </p>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        {formatTaskDateTime(a.occurredAt)}
                      </p>
                    </div>
                    <p className="mt-1.5 pl-7.5 whitespace-pre-wrap break-words text-xs text-slate-700">
                      {a.notes || a.outcome || "—"}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
