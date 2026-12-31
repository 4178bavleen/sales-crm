import type { ComponentType, SVGProps } from "react";
import type { Priority, Task, TaskStatus } from "./task";
import type { DataTableColumn } from "./dataTable";

/** Icon component signature used by the tasks UI (lucide icons). */
export type TaskIcon = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

/** A read-only task field rendered in the detail dialog. */
export type TaskField = {
  label: string;
  Icon: TaskIcon;
  get: (task: Task) => string;
  /** When set, the field is only rendered for these statuses. */
  onlyFor?: string[];
};

/** Flat string fields used for the CSV export. */
export type TaskCsvField = {
  label: string;
  get: (task: Task) => string;
};

/**
 * Compact seed row:
 * [title, description, assignedTo, priority, status, dueAt, completedAt,
 *  completedBy, completionNote, cancelReason, lead, deal, customer, company,
 *  meeting, createdAt].
 */
export type TaskSeedRow = [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];

export type TaskColumn = DataTableColumn<Task>;

export type TaskAssigneeOption = {
  id: number;
  name: string;
  avatarPath?: string | null;
  designationTitle?: string | null;
};

export type TaskQuickPatch = {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: Priority;
  dueAt?: string;
  assignedToId?: number;
};

export type TaskQuickCreateInput = {
  title: string;
  status: TaskStatus;
  priority: Priority;
  dueAt: string;
  assignedToId: number;
};

export type TaskDetailDialogProps = {
  task: Task;
  onClose: () => void;
  users?: TaskAssigneeOption[];
  canEdit?: boolean;
  canDelete?: boolean;
  canRemind?: boolean;
  canReassign?: boolean;
  onQuickUpdate?: (taskId: number, patch: TaskQuickPatch) => Promise<void>;
  onRequestCancel?: (task: Task) => void;
  onEditFull?: (task: Task) => void;
  onRemind?: (task: Task) => void;
  onDelete?: (taskId: number) => Promise<void>;
};

export type TaskBoardProps = {
  tasks: Task[];
  users: TaskAssigneeOption[];
  defaultAssigneeId?: number;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canRemind?: boolean;
  canReassign?: boolean;
  onCardClick: (task: Task) => void;
  onMoveTask: (taskId: number, targetStatus: TaskStatus) => void;
  onQuickCreate: (input: TaskQuickCreateInput) => Promise<void>;
  onQuickReassign?: (taskId: number, assignedToId: number) => Promise<void>;
  onToggleComplete: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onAddUpdate: (task: Task) => void;
  onSendReminder: (task: Task) => void;
  onDeleteTask: (taskId: number) => void;
};
