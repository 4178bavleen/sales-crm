import { request } from "./api";
import { getSession } from "./auth";
import { ENDPOINTS } from "./endpoints";
import type {
  CalendarEventType,
  CalendarEventsListResponse,
  CalendarHolidayEvent,
  CalendarOverviewResponse,
  SaveCalendarEventPayload,
} from "../types/calendar";

export const CALENDAR_EVENT_TYPE_CONFIG: Record<
  CalendarEventType,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    dotClass: string;
    cellClass: string;
  }
> = {
  PUBLIC_HOLIDAY: {
    label: "Public Holiday",
    shortLabel: "Public Holiday",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
    cellClass: "bg-emerald-50/85 border-emerald-200/80 hover:bg-emerald-100/75",
  },
  COMPANY_HOLIDAY: {
    label: "Company Holiday",
    shortLabel: "Company Holiday",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200",
    dotClass: "bg-teal-500",
    cellClass: "bg-teal-50/85 border-teal-200/80 hover:bg-teal-100/75",
  },
  OPTIONAL_HOLIDAY: {
    label: "Optional Holiday",
    shortLabel: "Optional",
    badgeClass: "bg-violet-50 text-violet-700 border-violet-200",
    dotClass: "bg-violet-500",
    cellClass: "bg-violet-50/80 border-violet-200/80 hover:bg-violet-100/75",
  },
  COMPANY_EVENT: {
    label: "Company Event",
    shortLabel: "Event",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dotClass: "bg-indigo-500",
    cellClass: "bg-indigo-50/80 border-indigo-200/80 hover:bg-indigo-100/75",
  },
};

function getToken(): string | undefined {
  return getSession()?.token;
}

export function expandEventDates(startDate: string, endDate?: string | null): string[] {
  const start = new Date(`${startDate.slice(0, 10)}T00:00:00.000Z`);
  const end = endDate ? new Date(`${endDate.slice(0, 10)}T00:00:00.000Z`) : start;
  if (Number.isNaN(start.getTime())) return [];
  const safeEnd = Number.isNaN(end.getTime()) || end < start ? start : end;

  const dates: string[] = [];
  const cur = new Date(start);
  let guard = 0;
  while (cur <= safeEnd && guard < 366) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard += 1;
  }
  return dates;
}
export function formatCalendarDateLabel(dateStr: string): string {
  const clean = dateStr.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length !== 3) return dateStr;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return dateStr;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(dt);
}

export async function fetchCalendarEvents(params?: {
  year?: number;
  month?: number;
  type?: string;
  search?: string;
}): Promise<CalendarEventsListResponse> {
  const qs = new URLSearchParams();
  if (params?.year) qs.set("year", String(params.year));
  if (params?.month) qs.set("month", String(params.month));
  if (params?.type && params.type !== "ALL") qs.set("type", params.type);
  if (params?.search) qs.set("search", params.search);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";

  return request<CalendarEventsListResponse>(`${ENDPOINTS.calendar.list}${suffix}`, {
    token: getToken(),
  });
}

export async function fetchCalendarOverview(params?: {
  year?: number;
  month?: number;
}): Promise<CalendarOverviewResponse> {
  const qs = new URLSearchParams();
  if (params?.year) qs.set("year", String(params.year));
  if (params?.month) qs.set("month", String(params.month));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";

  return request<CalendarOverviewResponse>(`${ENDPOINTS.calendar.overview}${suffix}`, {
    token: getToken(),
  });
}

export async function createCalendarEventApi(
  payload: SaveCalendarEventPayload,
): Promise<CalendarHolidayEvent> {
  return request<CalendarHolidayEvent>(ENDPOINTS.calendar.create, {
    method: "POST",
    token: getToken(),
    body: payload,
  });
}

export async function updateCalendarEventApi(
  id: number,
  payload: Partial<SaveCalendarEventPayload>,
): Promise<CalendarHolidayEvent> {
  return request<CalendarHolidayEvent>(ENDPOINTS.calendar.update(id), {
    method: "PATCH",
    token: getToken(),
    body: payload,
  });
}

export async function deleteCalendarEventApi(id: number): Promise<{ id: number; deleted: boolean }> {
  return request<{ id: number; deleted: boolean }>(ENDPOINTS.calendar.delete(id), {
    method: "DELETE",
    token: getToken(),
  });
}

export async function seedStandardHolidaysApi(year: number): Promise<{
  year: number;
  createdCount: number;
  skippedCount: number;
  createdEvents: CalendarHolidayEvent[];
}> {
  return request(ENDPOINTS.calendar.seedDefaults, {
    method: "POST",
    token: getToken(),
    body: { year },
  });
}
