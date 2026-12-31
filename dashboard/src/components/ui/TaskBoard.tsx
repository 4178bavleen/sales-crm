import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlignLeft,
  Bell,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  Edit,
  Eye,
  Handshake,
  MessageSquarePlus,
  MoreHorizontal,
  Plus,
  Repeat,
  Trash2,
  Users,
  X,
} from "lucide-react";
import Avatar from "./Avatar";
import type { Priority, Task, TaskStatus } from "../../types/task";
import { TASK_LINK_LABELS } from "../../types/task";
import type { TaskBoardProps } from "../../types/taskUi";
import {
  dueBucket,
  formatTaskDate,
  priorityLabels,
  taskLink,
  taskStatusLabels,
} from "../../pages/tasks/taskColumns";

type ColumnConfig = {
  status: TaskStatus;
  title: string;
  dot: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  ring: string;
};

const BOARD_COLUMNS: ColumnConfig[] = [
  {
    status: "OPEN",
    title: "To Do",
    dot: "bg-sky-600",
    badgeBg: "bg-sky-100",
    badgeText: "text-sky-950 font-bold",
    badgeBorder: "border-sky-300",
    ring: "border-sky-400 bg-sky-50/40 ring-2 ring-sky-500/20",
  },
  {
    status: "IN_PROGRESS",
    title: "In Progress",
    dot: "bg-amber-500",
    badgeBg: "bg-amber-100",
    badgeText: "text-amber-950 font-bold",
    badgeBorder: "border-amber-300",
    ring: "border-amber-400 bg-amber-50/40 ring-2 ring-amber-500/20",
  },
  {
    status: "COMPLETED",
    title: "Completed",
    dot: "bg-emerald-600",
    badgeBg: "bg-emerald-100",
    badgeText: "text-emerald-950 font-bold",
    badgeBorder: "border-emerald-300",
    ring: "border-emerald-400 bg-emerald-50/40 ring-2 ring-emerald-500/20",
  },
  {
    status: "CANCELLED",
    title: "Cancelled",
    dot: "bg-slate-500",
    badgeBg: "bg-slate-200",
    badgeText: "text-slate-800 font-bold",
    badgeBorder: "border-slate-300",
    ring: "border-slate-400 bg-slate-100/70 ring-2 ring-slate-400/20",
  },
];

const PRIORITY_PILL: Record<Priority, string> = {
  URGENT: "bg-rose-100/90 text-rose-700",
  HIGH: "bg-amber-100/90 text-amber-800",
  MEDIUM: "bg-sky-100/90 text-sky-700",
  LOW: "bg-slate-100 text-slate-600",
};

function shortDueText(task: Task): string {
  const bucket = dueBucket(task);
  if (bucket === "today") return "Today";
  return formatTaskDate(task.dueAt);
}

function todayInputDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Trello-style Kanban board for tasks with drag-and-drop and inline card creation. */
export default function TaskBoard({
  tasks,
  users,
  defaultAssigneeId,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  canRemind = false,
  canReassign = false,
  onCardClick,
  onMoveTask,
  onQuickCreate,
  onQuickReassign,
  onToggleComplete,
  onEditTask,
  onAddUpdate,
  onSendReminder,
  onDeleteTask,
}: TaskBoardProps) {
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [overStatus, setOverStatus] = useState<TaskStatus | null>(null);

  // Inline "+ Add a card" composer state per column
  const [addingInStatus, setAddingInStatus] = useState<TaskStatus | null>(null);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickPriority, setQuickPriority] = useState<Priority>("MEDIUM");
  const [quickDueAt, setQuickDueAt] = useState(todayInputDate);
  const [quickAssigneeId, setQuickAssigneeId] = useState<number>(
    () => defaultAssigneeId || users[0]?.id || 0
  );
  const [creatingQuick, setCreatingQuick] = useState(false);

  // 3-dots card menu portal state
  const [cardMenu, setCardMenu] = useState<{
    task: Task;
    x: number;
    y: number;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Trello-style clickable member reassign popover state
  const [memberMenu, setMemberMenu] = useState<{
    task: Task;
    x: number;
    y: number;
  } | null>(null);
  const memberMenuRef = useRef<HTMLDivElement>(null);
  const [reassigningUserId, setReassigningUserId] = useState<number | null>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setCardMenu(null);
      }
      if (memberMenuRef.current && !memberMenuRef.current.contains(e.target as Node)) {
        setMemberMenu(null);
      }
    }
    if (cardMenu || memberMenu) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [cardMenu, memberMenu]);

  const openQuickComposer = (status: TaskStatus) => {
    setAddingInStatus(status);
    setQuickTitle("");
    setQuickPriority("MEDIUM");
    setQuickDueAt(todayInputDate());
    const fallbackAssignee = defaultAssigneeId || users[0]?.id || 0;
    setQuickAssigneeId((prev) => (prev && users.some((u) => u.id === prev) ? prev : fallbackAssignee));
  };

  const submitQuickCard = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const title = quickTitle.trim();
    if (!title || !addingInStatus || creatingQuick) return;
    const assignee = quickAssigneeId || defaultAssigneeId || users[0]?.id;
    if (!assignee) return;

    setCreatingQuick(true);
    try {
      await onQuickCreate({
        title,
        status: addingInStatus,
        priority: quickPriority,
        dueAt: quickDueAt || todayInputDate(),
        assignedToId: assignee,
      });
      setQuickTitle("");
      setAddingInStatus(null);
    } finally {
      setCreatingQuick(false);
    }
  };

  return (
    <div className="flex min-h-[480px] gap-3 overflow-x-auto p-3 pb-4 scrollbar-thin">
      {BOARD_COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => t.status === col.status);
        const isOver = overStatus === col.status;

        return (
          <div
            key={col.status}
            data-status={col.status}
            onDragOver={(e) => {
              if (!canEdit) return;
              e.preventDefault();
              if (overStatus !== col.status) setOverStatus(col.status);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setOverStatus((curr) => (curr === col.status ? null : curr));
              }
            }}
            onDrop={(e) => {
              if (!canEdit) return;
              e.preventDefault();
              const taskId = Number(e.dataTransfer.getData("text/task-id"));
              setOverStatus(null);
              setDraggingId(null);
              if (Number.isFinite(taskId) && taskId > 0) {
                onMoveTask(taskId, col.status);
              }
            }}
            className={`flex min-w-[250px] flex-1 shrink-0 flex-col rounded-xl border transition-all duration-150 ${
              isOver
                ? `${col.ring} shadow-md`
                : "border-slate-300/70 bg-slate-200/60"
            }`}
          >
            {/* Column Header */}
            <div className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-300/60 bg-slate-100/90 backdrop-blur-xs px-3 py-2 rounded-t-xl">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`h-2 w-2 rounded-full shrink-0 ${col.dot}`} />
                <h3 className="truncate text-xs font-bold text-slate-800">
                  {col.title}
                </h3>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] border ${col.badgeBorder} ${col.badgeBg} ${col.badgeText}`}
                >
                  {colTasks.length}
                </span>
              </div>

              {canCreate && (
                <button
                  type="button"
                  onClick={() => openQuickComposer(col.status)}
                  title={`Add card to ${col.title}`}
                  className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition cursor-pointer"
                >
                  <Plus size={14} />
                </button>
              )}
            </div>

            {/* Cards Stack */}
            <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2">
              {colTasks.map((task) => {
                const link = taskLink(task);
                const bucket = dueBucket(task);
                const isDone = task.status === "COMPLETED";
                const LinkIcon =
                  link?.kind === "lead"
                    ? Users
                    : link?.kind === "deal"
                    ? Handshake
                    : Building2;

                return (
                  <div
                    key={task.id}
                    role="button"
                    tabIndex={0}
                    draggable={canEdit}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/task-id", String(task.id));
                      e.dataTransfer.effectAllowed = "move";
                      setDraggingId(task.id);
                    }}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setOverStatus(null);
                    }}
                    onClick={() => onCardClick(task)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onCardClick(task);
                      }
                    }}
                    className={`group relative rounded-lg border border-slate-200/95 bg-white px-2.5 py-2 text-left shadow-xs transition-all hover:border-[#1d61e7] hover:shadow-sm ${
                      canEdit ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                    } ${draggingId === task.id ? "opacity-40 scale-[0.98]" : ""}`}
                  >
                    {/* Row 1: Title + Hover Quick Actions */}
                    <div className="flex items-start justify-between gap-1.5">
                      <p
                        className={`min-w-0 flex-1 line-clamp-2 text-xs font-semibold leading-snug break-words ${
                          isDone
                            ? "text-slate-400 line-through"
                            : "text-slate-800 group-hover:text-[#1d61e7] transition"
                        }`}
                      >
                        {task.title}
                      </p>

                      <div className="flex items-center gap-0.5 shrink-0 -mr-0.5 -mt-0.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleComplete(task);
                            }}
                            title={isDone ? "Reopen task" : "Mark completed"}
                            className={`rounded p-0.5 transition cursor-pointer ${
                              isDone
                                ? "text-emerald-600 hover:bg-emerald-50"
                                : "text-slate-300 hover:bg-emerald-50 hover:text-emerald-600 sm:opacity-0 sm:group-hover:opacity-100"
                            }`}
                          >
                            {isDone ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            setCardMenu({
                              task,
                              x: Math.min(rect.left, window.innerWidth - 190),
                              y: Math.min(rect.bottom + 4, window.innerHeight - 280),
                            });
                          }}
                          title="Card actions"
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                        >
                          <MoreHorizontal size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Row 2: Compact Meta (Priority + Due + Link/Notes) & Avatar */}
                    <div className="mt-1.5 flex items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1 min-w-0">
                        <span
                          className={`inline-flex items-center rounded px-1.5 py-0.2 text-[9px] font-semibold ${
                            PRIORITY_PILL[task.priority] ?? PRIORITY_PILL.MEDIUM
                          }`}
                        >
                          {priorityLabels[task.priority] ?? task.priority}
                        </span>

                        <span
                          className={`inline-flex items-center gap-0.5 rounded px-1 py-0.2 text-[10px] font-medium ${
                            bucket === "overdue"
                              ? "bg-rose-50 text-rose-600 font-semibold"
                              : bucket === "today"
                              ? "bg-amber-50 text-amber-700 font-semibold"
                              : "text-slate-400"
                          }`}
                        >
                          <CalendarClock size={10} className="shrink-0" />
                          <span>{shortDueText(task)}</span>
                        </span>

                        {link && (
                          <span
                            title={`${TASK_LINK_LABELS[link.kind]}: ${link.value}`}
                            className="inline-flex max-w-[90px] items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.2 text-[9px] font-medium text-slate-600"
                          >
                            <LinkIcon size={9} className="shrink-0 text-slate-400" />
                            <span className="truncate">{link.value}</span>
                          </span>
                        )}

                        {task.description && (
                          <span title={task.description} className="text-slate-400">
                            <AlignLeft size={10} />
                          </span>
                        )}

                        {task.rescheduleCount > 0 && (
                          <span
                            title={`Rescheduled ${task.rescheduleCount} time(s)`}
                            className="inline-flex items-center gap-0.5 text-[9px] font-medium text-slate-400"
                          >
                            <Repeat size={9} />
                            {task.rescheduleCount}
                          </span>
                        )}
                      </div>

                      <div className="shrink-0">
                        {canReassign && onQuickReassign && users.length > 0 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              setMemberMenu({
                                task,
                                x: Math.min(rect.right - 224, window.innerWidth - 236),
                                y: Math.min(rect.bottom + 6, window.innerHeight - 280),
                              });
                            }}
                            title={`Assigned to ${task.assignedTo || "Unassigned"}${
                              task.assignedToDesignation ? ` (${task.assignedToDesignation})` : ""
                            } — click to reassign`}
                            className="group/avatar relative inline-flex rounded-full transition-transform hover:scale-110 focus:outline-none cursor-pointer"
                          >
                            <Avatar
                              name={task.assignedTo || "?"}
                              seed={task.assignedToId ?? task.id}
                              src={task.assignedToAvatar}
                              size={26}
                              className="ring-2 ring-white shadow-2xs group-hover/avatar:ring-[#1d61e7]"
                            />
                          </button>
                        ) : (
                          <Avatar
                            name={task.assignedTo || "?"}
                            seed={task.assignedToId ?? task.id}
                            src={task.assignedToAvatar}
                            size={26}
                            title={`Assigned to ${task.assignedTo || "Unassigned"}${
                              task.assignedToDesignation ? ` (${task.assignedToDesignation})` : ""
                            }`}
                            className="ring-2 ring-white shadow-2xs"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {colTasks.length === 0 && addingInStatus !== col.status && (
                <div
                  className={`flex flex-col items-center justify-center rounded-xl border border-dashed py-8 px-3 text-center transition ${
                    isOver
                      ? "border-blue-400 bg-blue-50/60 text-blue-600"
                      : "border-slate-300/80 bg-white/40 text-slate-500"
                  }`}
                >
                  <p className="text-xs font-medium">
                    {isOver ? "Drop card here" : `No ${col.title.toLowerCase()} tasks`}
                  </p>
                  {canEdit && !isOver && (
                    <p className="mt-1 text-[10px] text-slate-400">
                      Drag cards here or click below
                    </p>
                  )}
                </div>
              )}

              {/* Inline Trello "+ Add a card" Composer */}
              {canCreate && addingInStatus === col.status && (
                <form
                  onSubmit={(e) => void submitQuickCard(e)}
                  className="rounded-xl border border-blue-300 bg-white p-3 shadow-sm space-y-2.5"
                >
                  <textarea
                    rows={2}
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void submitQuickCard();
                      } else if (e.key === "Escape") {
                        setAddingInStatus(null);
                      }
                    }}
                    placeholder="Enter a title for this card..."
                    autoFocus
                    className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1d61e7] focus:bg-white focus:outline-none"
                  />

                  <div className="grid grid-cols-2 gap-1.5">
                    {canReassign && users.length > 0 ? (
                      <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-0.5">
                        {(() => {
                          const pickedUser = users.find((u) => u.id === quickAssigneeId);
                          return (
                            <Avatar
                              name={pickedUser?.name || "?"}
                              seed={pickedUser?.id || 1}
                              src={pickedUser?.avatarPath}
                              size={20}
                            />
                          );
                        })()}
                        <select
                          value={quickAssigneeId}
                          onChange={(e) => setQuickAssigneeId(Number(e.target.value))}
                          aria-label="Assignee"
                          className="min-w-0 flex-1 bg-transparent py-0.5 text-[11px] font-medium text-slate-700 outline-none"
                        >
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 truncate rounded-lg border border-slate-100 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-500">
                        {(() => {
                          const selfUser = users.find((u) => u.id === (quickAssigneeId || defaultAssigneeId));
                          return (
                            <Avatar
                              name={selfUser?.name || "Me"}
                              seed={selfUser?.id || 1}
                              src={selfUser?.avatarPath}
                              size={18}
                            />
                          );
                        })()}
                        <span className="truncate">
                          {users.find((u) => u.id === (quickAssigneeId || defaultAssigneeId))?.name ||
                            "Me"}
                        </span>
                      </span>
                    )}

                    <select
                      value={quickPriority}
                      onChange={(e) => setQuickPriority(e.target.value as Priority)}
                      aria-label="Priority"
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 outline-none focus:border-[#1d61e7]"
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="URGENT">Urgent</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="date"
                      value={quickDueAt}
                      onChange={(e) => setQuickDueAt(e.target.value)}
                      aria-label="Due date"
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 outline-none focus:border-[#1d61e7]"
                    />

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setAddingInStatus(null)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                        title="Cancel"
                      >
                        <X size={14} />
                      </button>
                      <button
                        type="submit"
                        disabled={!quickTitle.trim() || creatingQuick}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1d61e7] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                      >
                        <Check size={12} />
                        {creatingQuick ? "Adding..." : "Add Card"}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>

            {/* Bottom "+ Add a card" button */}
            {canCreate && addingInStatus !== col.status && (
              <div className="shrink-0 p-2 pt-0">
                <button
                  type="button"
                  onClick={() => openQuickComposer(col.status)}
                  className="flex w-full items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-white hover:text-slate-800 hover:shadow-2xs transition cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Add a card</span>
                </button>
              </div>
            )}
          </div>
        );
      })}

      {/* Card Action Menu Portal */}
      {cardMenu &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: cardMenu.y, left: cardMenu.x }}
            className="fixed z-50 w-48 rounded-xl border border-slate-200 bg-white p-1 shadow-xl animate-in fade-in zoom-in-95 duration-100"
          >
            <button
              type="button"
              onClick={() => {
                onCardClick(cardMenu.task);
                setCardMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Eye size={13} className="text-slate-400" />
              Open card
            </button>
            <button
              type="button"
              onClick={() => {
                onAddUpdate(cardMenu.task);
                setCardMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs font-medium text-emerald-700 hover:bg-emerald-50 cursor-pointer"
            >
              <MessageSquarePlus size={13} className="text-emerald-600" />
              Add update
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  onEditTask(cardMenu.task);
                  setCardMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Edit size={13} className="text-slate-400" />
                Edit full details
              </button>
            )}
            {canRemind &&
              cardMenu.task.status !== "COMPLETED" &&
              cardMenu.task.status !== "CANCELLED" && (
                <button
                  type="button"
                  onClick={() => {
                    onSendReminder(cardMenu.task);
                    setCardMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer"
                >
                  <Bell size={13} className="text-blue-600" />
                  Send reminder
                </button>
              )}

            {canEdit && (
              <>
                <div className="my-1 border-t border-slate-100" />
                <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Move to
                </p>
                {BOARD_COLUMNS.filter((c) => c.status !== cardMenu.task.status).map((c) => (
                  <button
                    key={c.status}
                    type="button"
                    onClick={() => {
                      onMoveTask(cardMenu.task.id, c.status);
                      setCardMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <span className={`h-2 w-2 rounded-full ${c.dot}`} />
                    {taskStatusLabels[c.status] ?? c.title}
                  </button>
                ))}
              </>
            )}

            {canDelete && (
              <>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={() => {
                    onDeleteTask(cardMenu.task.id);
                    setCardMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 size={13} />
                  Delete task
                </button>
              </>
            )}
          </div>,
          document.body
        )}

      {/* Trello-Style Member Quick-Assign Popover */}
      {memberMenu &&
        createPortal(
          <div
            ref={memberMenuRef}
            style={{ top: memberMenu.y, left: Math.max(12, memberMenu.x) }}
            className="fixed z-50 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl animate-in fade-in zoom-in-95 duration-100"
          >
            <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-slate-100 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Assign Member
              </span>
              <button
                type="button"
                onClick={() => setMemberMenu(null)}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X size={12} />
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-0.5">
              {users.map((u) => {
                const isSelected = memberMenu.task.assignedToId === u.id;
                const isSaving = reassigningUserId === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    disabled={reassigningUserId !== null}
                    onClick={() => {
                      if (isSelected || !onQuickReassign) {
                        setMemberMenu(null);
                        return;
                      }
                      const taskId = memberMenu.task.id;
                      setReassigningUserId(u.id);
                      void onQuickReassign(taskId, u.id).finally(() => {
                        setReassigningUserId(null);
                        setMemberMenu(null);
                      });
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition cursor-pointer ${
                      isSelected ? "bg-blue-50 text-[#1d61e7]" : "hover:bg-slate-50 text-slate-800"
                    }`}
                  >
                    <Avatar
                      name={u.name}
                      seed={u.id}
                      src={u.avatarPath}
                      size={26}
                      className="ring-1 ring-slate-200"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">{u.name}</p>
                      {u.designationTitle && (
                        <p className="truncate text-[10px] text-slate-400">
                          {u.designationTitle}
                        </p>
                      )}
                    </div>
                    {isSaving ? (
                      <span className="text-[10px] text-slate-400">...</span>
                    ) : isSelected ? (
                      <Check size={14} className="shrink-0 text-[#1d61e7]" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
