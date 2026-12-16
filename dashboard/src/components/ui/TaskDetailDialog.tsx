import { useEffect, useState } from "react";
import { X, CheckSquare, Send, MessageSquare } from "lucide-react";
import type { TaskDetailDialogProps } from "../../types/taskUi";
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
  performedBy?: { id: number; name: string } | null;
};

/**
 * Centered modal showing a single task's details.
 * Tasks are read-only here; closing (Esc, backdrop, close button) is handled by
 * the parent.
 *
 * Completion fields (Completed At/By/Note) and the cancel reason are filtered
 * by `onlyFor`, matching the schema's rule that those columns are only set in
 * that status.
 */
export default function TaskDetailDialog({
  task,
  onClose,
}: TaskDetailDialogProps) {
  const visibleFields = taskDetailFields.filter(
    field => !field.onlyFor || field.onlyFor.includes(task.status),
  );
  const [activities, setActivities] = useState<TaskActivity[]>([]);
  const [loadingUpdates, setLoadingUpdates] = useState(false);
  const [updateNote, setUpdateNote] = useState("");
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const session = getSession();
  const role = (session?.user?.role ?? "").toUpperCase();
  const userId = Number(session?.user?.id);
  const canPostUpdate =
    role === "ADMIN" ||
    role === "SALES_MANAGER" ||
    task.assignedToId === userId ||
    task.createdById === userId;

  const loadUpdates = async () => {
    const token = session?.token;
    if (!token) return;
    setLoadingUpdates(true);
    try {
      const res = await request<{ items: TaskActivity[] }>(
        `${ENDPOINTS.activities.list}?taskId=${task.id}&limit=50`,
        { token },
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

  return (
    <div
      className="dialog-overlay-in fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Task details"
        className="dialog-enter flex h-[min(85vh,640px,90vw)] w-[min(85vh,640px,90vw)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={event => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Task details</p>
            <h2 className="mt-1 truncate text-lg font-semibold text-slate-800">
              {task.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-slate-400 hover:bg-slate-100"
            aria-label="Close details"
          >
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto p-5">
          {/* Identity + status + priority */}
          <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-500">
              <CheckSquare size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <p
                className={`truncate font-semibold ${
                  task.status === "COMPLETED"
                    ? "text-slate-400 line-through"
                    : "text-slate-800"
                }`}
              >
                {task.title}
              </p>
              <p className="mt-1 truncate text-xs text-slate-500">
                {task.assignedTo || "Unassigned"}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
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
            </div>
          </div>

          <h3 className="mb-4 mt-6 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Task information
          </h3>
          {visibleFields.map(({ label, Icon, get }) => (
            <div
              key={label}
              className="flex items-start gap-3 border-b border-slate-100 py-3"
            >
              <Icon size={16} className="mt-0.5 text-slate-400" />
              <div className="min-w-0">
                <p className="text-[11px] text-slate-400">{label}</p>
                <p className="mt-1 break-words text-sm text-slate-700">
                  {get(task)}
                </p>
              </div>
            </div>
          ))}

          <h3 className="mb-3 mt-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <MessageSquare size={14} /> Updates
          </h3>
          {canPostUpdate && (
            <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Post an update</label>
              <textarea
                value={updateNote}
                onChange={(e) => setUpdateNote(e.target.value)}
                rows={3}
                placeholder="Share progress or an update on this task..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
              />
              {updateError && <p className="mt-1 text-xs text-rose-600">{updateError}</p>}
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => void submitUpdate()}
                  disabled={savingUpdate || !updateNote.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1d61e7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Send size={13} />
                  {savingUpdate ? "Posting..." : "Post update"}
                </button>
              </div>
            </div>
          )}
          <div className="space-y-3">
            {loadingUpdates ? (
              <p className="text-xs text-slate-500">Loading updates...</p>
            ) : activities.length === 0 ? (
              <p className="text-xs text-slate-500">No updates yet.</p>
            ) : (
              activities.map((a) => (
                <div key={a.id} className="rounded-lg border border-slate-100 bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-800">{a.performedBy?.name ?? "User"}</p>
                    <p className="text-[10px] text-slate-500">{formatTaskDateTime(a.occurredAt)}</p>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">{a.notes || a.outcome || "—"}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
