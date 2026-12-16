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

export interface CalendarOverviewResponse {
  year: number;
  month: number | null;
  events: CalendarHolidayEvent[];
  monthEvents: CalendarHolidayEvent[];
  upcomingHolidays: CalendarHolidayEvent[];
  myApprovedLeaves: CalendarMyLeave[];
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
