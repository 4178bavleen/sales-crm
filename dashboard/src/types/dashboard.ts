export interface DashboardDepartmentMember {
  id: number;
  name: string;
  avatarPath: string | null;
  designationTitle: string | null;
  roleName: string | null;
  isActive: boolean;
}

export interface DashboardDepartmentHeadcount {
  departmentId: number | null;
  name: string;
  total: number;
  active: number;
  members?: DashboardDepartmentMember[];
}

export interface DashboardEmployeeSummary {
  id: number;
  name: string;
  email: string;
  isActive: boolean;
  joiningDate: string | null;
  roleName: string | null;
  employeeCode: string | null;
  designationTitle: string | null;
  departmentName: string | null;
  employmentStatus: string;
  employmentType: string;
  workLocation: string | null;
  avatarPath: string | null;
}

export interface DashboardAttendanceCheckIn {
  id: number;
  userId: number;
  userName: string;
  employeeCode: string | null;
  departmentName: string | null;
  avatarPath: string | null;
  status: string;
  checkIn: string | null;
  checkOut: string | null;
  workingMinutes: number;
  notes: string | null;
}

export interface DashboardAttendanceTrendPoint {
  date: string;
  label: string;
  present: number;
  late: number;
  halfDay: number;
  absent: number;
  leave: number;
  holiday: number;
  weekend: number;
  totalMarked: number;
}

export interface DashboardPendingLeaveItem {
  id: number;
  userId: number;
  userName: string;
  employeeCode: string | null;
  departmentName: string | null;
  avatarPath: string | null;
  leaveType: string;
  policyName: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  isLwp: boolean;
  lwpDays: number;
  reason: string | null;
  createdAt: string;
}

export interface DashboardOnLeaveTodayItem {
  id: number;
  userId: number;
  userName: string;
  employeeCode: string | null;
  departmentName: string | null;
  avatarPath: string | null;
  leaveType: string;
  policyName: string;
  startDate: string;
  endDate: string;
  totalDays: number;
}

export interface DashboardTaskItem {
  id: number;
  title: string;
  dueAt: string;
  priority: string;
  status: string;
  assignedToId: number;
  assignedToName: string;
  assignedToAvatar: string | null;
  departmentName: string | null;
  isOverdue: boolean;
}

export interface DashboardPerformerRubricItem {
  key: string;
  label: string;
  maxPoints: number;
  description: string;
}

export interface DashboardPerformerItem {
  userId: number;
  name: string;
  employeeCode: string | null;
  departmentName: string | null;
  designationTitle: string | null;
  roleName: string | null;
  avatarPath: string | null;
  totalScore: number;
  breakdown: {
    attendanceScore: number;
    taskScore: number;
    engagementScore: number;
  };
  metrics: {
    presentDays: number;
    lateDays: number;
    absentDays: number;
    elapsedWorkingDays: number;
    completedTasks: number;
    onTimeTasks: number;
    overdueTasks: number;
    activitiesCount: number;
    meetingsCount: number;
  };
}

export interface DashboardPayrollMonthPoint {
  monthLabel: string;
  payMonth: number;
  payYear: number;
  slipCount: number;
  drafts: number;
  issued: number;
  paid: number;
  cancelled: number;
  totalGrossEarnings: number;
  totalDeductions: number;
  totalNetPay: number;
}

export interface DashboardPendingDocumentItem {
  id: number;
  userId: number;
  userName: string;
  employeeCode: string | null;
  departmentName: string | null;
  avatarPath: string | null;
  type: string;
  name: string | null;
  fileName: string | null;
  createdAt: string;
}

export interface HrmsDashboardOverview {
  period?: "today" | "last_7_days" | "this_month" | "all";
  periodLabel?: string;
  todayDate: string;
  payMonth: number;
  payYear: number;
  workforce: {
    totalEmployees: number;
    activeEmployees: number;
    inactiveEmployees: number;
    newJoinersThisMonth: number;
    departmentsCount: number;
    totalConfiguredMonthlyPayroll: number;
    employmentStatusBreakdown: Record<string, number>;
    employmentTypeBreakdown: Record<string, number>;
    departmentHeadcount: DashboardDepartmentHeadcount[];
    recentEmployees: DashboardEmployeeSummary[];
  };
  attendance: {
    today: {
      totalActiveEmployees: number;
      present: number;
      late: number;
      halfDay: number;
      absent: number;
      leave: number;
      holiday: number;
      weekend: number;
      markedCount: number;
      notMarked: number;
      attendanceRate: number;
    };
    periodSummary?: {
      present: number;
      late: number;
      halfDay: number;
      absent: number;
      markedCount: number;
      attendanceRate: number;
    };
    todayCheckIns: DashboardAttendanceCheckIn[];
    trend: DashboardAttendanceTrendPoint[];
  };
  leaves: {
    pendingCount: number;
    onLeaveTodayCount: number;
    approvedThisMonthDays: number;
    approvedPeriodCount?: number;
    lwpRequestsThisMonth: number;
    pendingRequests: DashboardPendingLeaveItem[];
    onLeaveToday: DashboardOnLeaveTodayItem[];
  };
  tasks: {
    total: number;
    open: number;
    inProgress: number;
    completed: number;
    cancelled: number;
    overdue: number;
    dueToday: number;
    completedThisMonth: number;
    upcomingOpenTasks: DashboardTaskItem[];
  };
  performance: {
    periodLabel: string;
    elapsedWorkingDays: number;
    excludesAdmin: boolean;
    rubric: DashboardPerformerRubricItem[];
    bestPerformer: DashboardPerformerItem | null;
    topPerformers: DashboardPerformerItem[];
  };
  payroll: DashboardPayrollMonthPoint & {
    pendingSlipRequests: number;
    totalConfiguredMonthlyPayroll: number;
    trend: DashboardPayrollMonthPoint[];
  };
  documents: {
    total: number;
    pending: number;
    verified: number;
    rejected: number;
    activeRequirements: number;
    pendingDocuments: DashboardPendingDocumentItem[];
  };
  offerLetters: {
    total: number;
    drafts: number;
    issued: number;
    accepted: number;
    declined: number;
    revoked: number;
    expired: number;
    employeeOffers: number;
    internOffers: number;
    promotions: number;
    salaryRevisions: number;
  };
}
