export type CalendarEventType =
  | "PUBLIC_HOLIDAY"
  | "COMPANY_HOLIDAY"
  | "OPTIONAL_HOLIDAY"
  | "COMPANY_EVENT";

export interface CalendarHolidayEvent {
  id: number;
  title: string;
  date: string;
  endDate: string | null;
  type: CalendarEventType;
  isPaidHoliday: boolean;
  isOptional: boolean;
  description: string | null;
  color: string | null;
  createdById: number | null;
  createdBy?: { id: number; name: string; email: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarMyLeave {
  id: number;
  leaveType: string;
  policyName: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  isLwp: boolean;
  reason: string | null;
}

export interface CalendarEventsListResponse {
  events: CalendarHolidayEvent[];
  summary: {
    total: number;
    publicHolidays: number;
    companyHolidays: number;
    optionalHolidays: number;
    companyEvents: number;
    upcomingCount: number;
  };
}

export type CelebrationType = "BIRTHDAY" | "WORK_ANNIVERSARY";

export interface CalendarCelebrationItem {
  id: string;
  userId: number;
  name: string;
  type: CelebrationType;
  date: string;
  daysUntil: number;
  yearsCompleted: number | null;
  avatarPath: string | null;
  designation: string | null;
  department: string | null;
  roleName: string | null;
}

export interface CalendarOverviewResponse {
  year: number;
  month: number | null;
  events: CalendarHolidayEvent[];
  monthEvents: CalendarHolidayEvent[];
  upcomingHolidays: CalendarHolidayEvent[];
  myApprovedLeaves: CalendarMyLeave[];
  upcomingCelebrations?: CalendarCelebrationItem[];
  yearCelebrations?: CalendarCelebrationItem[];
}

export interface SaveCalendarEventPayload {
  title: string;
  date: string;
  endDate?: string | null;
  type: CalendarEventType;
  isPaidHoliday: boolean;
  isOptional: boolean;
  description?: string | null;
}
