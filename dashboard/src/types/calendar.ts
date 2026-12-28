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

export type CelebrationTemplateType = "BIRTHDAY" | "WORK_ANNIVERSARY";
export type PhotoShape = "CIRCLE" | "ROUNDED" | "SQUARE";

export interface CelebrationTemplate {
  id: number;
  name: string;
  type: CelebrationTemplateType;
  milestoneYear: number | null;
  imagePath: string;
  imageMimeType: string | null;
  photoX: number;
  photoY: number;
  photoSize: number;
  photoShape: PhotoShape;
  photoBorderColor: string;
  photoBorderWidth: number;
  nameX: number;
  nameY: number;
  nameColor: string;
  nameFontSize: number;
  messageX: number;
  messageY: number;
  messageColor: string;
  messageFontSize: number;
  defaultMessage: string | null;
  isDefault: boolean;
  isActive: boolean;
  createdById: number | null;
  createdBy?: { id: number; name: string; email: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface SaveWishTemplatePayload {
  name: string;
  type: CelebrationTemplateType;
  milestoneYear?: number | null;
  photoX: number;
  photoY: number;
  photoSize: number;
  photoShape: PhotoShape;
  photoBorderColor: string;
  photoBorderWidth: number;
  nameX: number;
  nameY: number;
  nameColor: string;
  nameFontSize: number;
  messageX: number;
  messageY: number;
  messageColor: string;
  messageFontSize: number;
  defaultMessage?: string | null;
  isDefault: boolean;
  isActive: boolean;
}

export interface WishTemplateEmployee {
  id: number;
  name: string;
  email: string;
  avatarPath: string | null;
  designation: string | null;
  department: string | null;
  roleName: string | null;
  dateOfBirth: string | null;
  joiningDate: string | null;
  yearsCompleted: number | null;
}
