import type { Priority, TaskStatus } from "./task";

export type TaskProgressPeriod = "all" | "7d" | "30d" | "90d";

export type TaskProgressSummary = {
  total: number;
  open: number;
  inProgress: number;
  completed: number;
  cancelled: number;
  overdue: number;
  dueToday: number;
  upcoming: number;
  completionRate: number;
  onTimeRate: number;
  avgCompletionHours: number | null;
  rescheduledTasks: number;
  totalReschedules: number;
  urgentActive: number;
};

export type TaskPriorityBreakdownItem = {
  priority: Priority;
  total: number;
  active: number;
  completed: number;
  overdue: number;
};

export type TaskDailyVelocityItem = {
  date: string;
  label: string;
  created: number;
  completed: number;
};

export type EmployeeTaskProgressItem = {
  userId: number;
  name: string;
  email: string;
  avatarPath: string | null;
  departmentName: string | null;
  designationTitle: string | null;
  total: number;
  open: number;
  inProgress: number;
  completed: number;
  cancelled: number;
  overdue: number;
  dueToday: number;
  rescheduledCount: number;
  completionRate: number;
  lastActivityAt: string | null;
};

export type TaskAttentionItem = {
  id: number;
  title: string;
  status: TaskStatus;
  priority: Priority;
  dueAt: string;
  daysOverdue: number;
  rescheduleCount: number;
  assignedTo: {
    id: number;
    name: string;
    avatarPath: string | null;
  };
  relatedTo: {
    kind: string;
    label: string;
  } | null;
  latestUpdate: {
    notes: string | null;
    occurredAt: string;
    byName: string | null;
  } | null;
};

export type TaskProgressActivityItem = {
  id: string;
  kind: "UPDATE" | "REMINDER" | "RESCHEDULE" | "COMPLETED" | "CREATED";
  taskId: number;
  taskTitle: string;
  taskStatus: TaskStatus;
  actorName: string;
  assigneeName: string;
  message: string;
  timestamp: string;
};

export type TaskTrackerItem = {
  id: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  dueAt: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  completedByName: string | null;
  completionNote: string | null;
  cancelReason: string | null;
  rescheduleCount: number;
  daysOverdue: number;
  assignedTo: {
    id: number;
    name: string;
    avatarPath: string | null;
    departmentName: string | null;
  };
  createdByName: string;
  lead: { id: number; name: string } | null;
  deal: { id: number; name: string } | null;
  customerId: number | null;
  company: { id: number; name: string } | null;
  meeting: { id: number; title: string } | null;
  relatedTo: { kind: string; label: string } | null;
  latestNote: string | null;
  latestNoteBy: string | null;
  latestNoteAt: string | null;
};

export type TaskProgressResponse = {
  period: TaskProgressPeriod;
  generatedAt: string;
  summary: TaskProgressSummary;
  priorityBreakdown: TaskPriorityBreakdownItem[];
  dailyTrend: TaskDailyVelocityItem[];
  employeeProgress: EmployeeTaskProgressItem[];
  attentionTasks: TaskAttentionItem[];
  trackerTasks: TaskTrackerItem[];
  recentActivity: TaskProgressActivityItem[];
  departments: { id: number; name: string }[];
  employees: { id: number; name: string }[];
};
