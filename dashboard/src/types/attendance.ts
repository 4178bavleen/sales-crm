export const ATTENDANCE_STATUSES = [
  "PRESENT",
  "ABSENT",
  "LATE",
  "HALF_DAY",
  "LEAVE",
  "WEEKEND",
  "HOLIDAY",
] as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_WORK_MODES = ["OFFICE", "WFH", "FIELD_VISIT"] as const;
export type AttendanceWorkMode = (typeof ATTENDANCE_WORK_MODES)[number];

export const ATTENDANCE_SESSION_STATES = [
  "NOT_CHECKED_IN",
  "WORKING",
  "ON_BREAK",
  "CHECKED_OUT",
] as const;
export type AttendanceSessionState = (typeof ATTENDANCE_SESSION_STATES)[number];

export type AttendanceLogEventType =
  | "CHECK_IN"
  | "BREAK_START"
  | "BREAK_END"
  | "CHECK_OUT";

export type AttendanceLogItem = {
  id: number;
  attendanceId: number;
  userId: number;
  eventType: AttendanceLogEventType;
  eventAt: string;
  workMode: AttendanceWorkMode;
  latitude?: string | number | null;
  longitude?: string | number | null;
  address?: string | null;
  ipAddress?: string | null;
  deviceInfo?: string | null;
  notes?: string | null;
};

export type AttendanceDepartmentOption = {
  id: number;
  name: string;
};

export type AttendanceUser = {
  id: number;
  name: string;
  email: string;
  role: { name: string };
  employeeProfile?: {
    employeeCode: string | null;
    avatarPath?: string | null;
    designationTitle?: string | null;
    shiftStart?: string | null;
    shiftEnd?: string | null;
    department?: AttendanceDepartmentOption | null;
  } | null;
};

export type AttendanceRecord = {
  id: number;
  userId: number;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  status: AttendanceStatus;
  workingMinutes: number;
  breakMinutes?: number;
  sessionState?: AttendanceSessionState;
  workMode?: AttendanceWorkMode;
  activeSessionAt?: string | null;
  activeBreakAt?: string | null;
  checkInLat?: string | number | null;
  checkInLng?: string | number | null;
  checkInAddress?: string | null;
  checkInIp?: string | null;
  checkOutLat?: string | number | null;
  checkOutLng?: string | number | null;
  checkOutAddress?: string | null;
  checkOutIp?: string | null;
  notes: string | null;
  logs?: AttendanceLogItem[];
  createdAt: string;
  updatedAt: string;
  user: AttendanceUser;
};

export type AttendanceEmployeeOption = AttendanceUser;

export type AttendanceSummary = Record<AttendanceStatus, number> & {
  total: number;
};

export type AttendanceFilters = {
  page?: number;
  limit?: number;
  search?: string;
  userId?: number;
  departmentId?: number;
  status?: AttendanceStatus;
  workMode?: AttendanceWorkMode;
  date?: string;
  from?: string;
  to?: string;
};

export type MonthlyAttendanceFilters = {
  month: string;
  userId?: number;
  departmentId?: number;
  search?: string;
};

export type MonthlyAttendanceResponse = {
  month: string;
  daysInMonth: number;
  from: string;
  to: string;
  employees: AttendanceEmployeeOption[];
  records: AttendanceRecord[];
};

export type AttendancePagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type AttendanceListResponse = {
  records: AttendanceRecord[];
  pagination: AttendancePagination;
  summary: AttendanceSummary;
};

export type AttendanceOptionsResponse = {
  employees: AttendanceEmployeeOption[];
  departments: AttendanceDepartmentOption[];
};

export type SelfPunchInput = {
  date?: string;
  time?: string;
  workMode?: AttendanceWorkMode;
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
};

export type SelfBreakInput = {
  date?: string;
  workMode?: AttendanceWorkMode;
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
};

export type SelfTodayResponse = {
  date: string;
  serverNow: string;
  shiftStart: string | null;
  shiftEnd: string | null;
  record: AttendanceRecord | null;
};

export type AttendanceTrackingFilters = {
  date?: string;
  userId?: number;
  departmentId?: number;
  workMode?: AttendanceWorkMode;
  sessionState?: AttendanceSessionState;
  search?: string;
};

export type AttendanceTrackingItem = {
  user: AttendanceUser;
  sessionState: AttendanceSessionState;
  isLeaveOrAbsent: boolean;
  liveWorkingMinutes: number;
  liveBreakMinutes: number;
  attendance: AttendanceRecord | null;
};

export type AttendanceTrackingSummary = {
  totalEmployees: number;
  workingNow: number;
  onBreak: number;
  checkedOut: number;
  notCheckedIn: number;
  onLeaveOrAbsent: number;
  byWorkMode: Record<AttendanceWorkMode, number>;
};

export type AttendanceTrackingResponse = {
  date: string;
  serverNow: string;
  summary: AttendanceTrackingSummary;
  departments: AttendanceDepartmentOption[];
  items: AttendanceTrackingItem[];
};

export type AttendanceFormValues = {
  userId: number;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  status: AttendanceStatus;
  notes: string;
};

export type CreateAttendanceInput = AttendanceFormValues;

export type UpdateAttendanceInput = Partial<AttendanceFormValues>;

export type RegisterStatus = AttendanceStatus | "";

export type RegisterEntry = {
  userId: number;
  status: RegisterStatus;
  checkIn: string;
  checkOut: string;
  notes: string;
  recordId?: number;
};

export type BulkAttendanceEntry = {
  userId: number;
  status: AttendanceStatus;
  checkIn: string | null;
  checkOut: string | null;
  notes: string | null;
};

export type BulkAttendanceInput = {
  date: string;
  records: BulkAttendanceEntry[];
  clearUserIds: number[];
};

export type BulkAttendanceResponse = {
  records: AttendanceRecord[];
  count: number;
  cleared: number;
};
