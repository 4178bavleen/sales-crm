import { getSession } from "./auth";
import { request } from "./api";
import { ENDPOINTS } from "./endpoints";
import {
  ATTENDANCE_STATUSES,
  type AttendanceSessionState,
  type AttendanceTrackingFilters,
  type AttendanceTrackingResponse,
  type AttendanceWorkMode,
  type BulkAttendanceInput,
  type BulkAttendanceResponse,
  type AttendanceFilters,
  type AttendanceFormValues,
  type AttendanceListResponse,
  type AttendanceOptionsResponse,
  type AttendanceRecord,
  type AttendanceStatus,
  type MonthlyAttendanceFilters,
  type MonthlyAttendanceResponse,
  type SelfBreakInput,
  type SelfPunchInput,
  type SelfTodayResponse,
} from "../types/attendance";

function authToken(): string {
  const token = getSession()?.token;
  if (!token) throw new Error("Not signed in");
  return token;
}

export function attendanceQuery(filters: AttendanceFilters): string {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.userId) params.set("userId", String(filters.userId));
  if (filters.departmentId) params.set("departmentId", String(filters.departmentId));
  if (filters.status) params.set("status", filters.status);
  if (filters.workMode) params.set("workMode", filters.workMode);
  if (filters.date) params.set("date", filters.date);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export async function fetchMonthlyAttendance(
  filters: MonthlyAttendanceFilters,
): Promise<MonthlyAttendanceResponse> {
  const params = new URLSearchParams({ month: filters.month });
  if (filters.userId) params.set("userId", String(filters.userId));
  if (filters.departmentId) params.set("departmentId", String(filters.departmentId));
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  return request<MonthlyAttendanceResponse>(
    `${ENDPOINTS.attendance.monthly}?${params.toString()}`,
    { token: authToken() },
  );
}

export const ATTENDANCE_PUNCH_UPDATED_EVENT = "salesflow:attendance-punch-updated";

export function dispatchAttendancePunchUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ATTENDANCE_PUNCH_UPDATED_EVENT));
  }
}

export async function fetchSelfTodayAttendance(date?: string): Promise<SelfTodayResponse> {
  const qs = date ? `?date=${encodeURIComponent(date)}` : "";
  return request<SelfTodayResponse>(`${ENDPOINTS.attendance.selfToday}${qs}`, {
    token: authToken(),
  });
}

export async function selfCheckIn(input: SelfPunchInput = {}): Promise<AttendanceRecord> {
  const record = await request<AttendanceRecord>(ENDPOINTS.attendance.selfCheckIn, {
    method: "POST",
    body: input,
    token: authToken(),
  });
  dispatchAttendancePunchUpdated();
  return record;
}

export async function selfBreakStart(input: SelfBreakInput = {}): Promise<AttendanceRecord> {
  const record = await request<AttendanceRecord>(ENDPOINTS.attendance.selfBreakStart, {
    method: "POST",
    body: input,
    token: authToken(),
  });
  dispatchAttendancePunchUpdated();
  return record;
}

export async function selfBreakEnd(input: SelfBreakInput = {}): Promise<AttendanceRecord> {
  const record = await request<AttendanceRecord>(ENDPOINTS.attendance.selfBreakEnd, {
    method: "POST",
    body: input,
    token: authToken(),
  });
  dispatchAttendancePunchUpdated();
  return record;
}

export async function selfCheckOut(input: SelfPunchInput = {}): Promise<AttendanceRecord> {
  const record = await request<AttendanceRecord>(ENDPOINTS.attendance.selfCheckOut, {
    method: "POST",
    body: input,
    token: authToken(),
  });
  dispatchAttendancePunchUpdated();
  return record;
}

export async function fetchAttendanceTracking(
  filters: AttendanceTrackingFilters = {},
): Promise<AttendanceTrackingResponse> {
  const params = new URLSearchParams();
  if (filters.date) params.set("date", filters.date);
  if (filters.userId) params.set("userId", String(filters.userId));
  if (filters.departmentId) params.set("departmentId", String(filters.departmentId));
  if (filters.workMode) params.set("workMode", filters.workMode);
  if (filters.sessionState) params.set("sessionState", filters.sessionState);
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  const qs = params.toString();
  return request<AttendanceTrackingResponse>(
    `${ENDPOINTS.attendance.tracking}${qs ? `?${qs}` : ""}`,
    { token: authToken() },
  );
}

/** Captures browser GPS coordinates when permitted; waits longer if user is responding to a prompt. */
export async function captureOptionalLocation(): Promise<{
  latitude: number;
  longitude: number;
} | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;

  let timeoutMs = 8000;
  try {
    if (navigator.permissions?.query) {
      const status = await navigator.permissions.query({ name: "geolocation" });
      if (status.state === "denied") return null;
      timeoutMs = status.state === "prompt" ? 12000 : 6000;
    }
  } catch {
    // Some browsers throw on permissions.query('geolocation'); fall back to 8s timeout
  }

  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs + 300);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve({
          latitude: Number(pos.coords.latitude.toFixed(7)),
          longitude: Number(pos.coords.longitude.toFixed(7)),
        });
      },
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}

export async function fetchAttendance(
  filters: AttendanceFilters = {},
): Promise<AttendanceListResponse> {
  return request<AttendanceListResponse>(
    `${ENDPOINTS.attendance.list}${attendanceQuery(filters)}`,
    { token: authToken() },
  );
}

export async function fetchAttendanceOptions(): Promise<AttendanceOptionsResponse> {
  return request<AttendanceOptionsResponse>(ENDPOINTS.attendance.options, {
    token: authToken(),
  });
}

export async function createAttendanceRecord(
  values: AttendanceFormValues,
): Promise<AttendanceRecord> {
  return request<AttendanceRecord>(ENDPOINTS.attendance.create, {
    method: "POST",
    body: values,
    token: authToken(),
  });
}

export async function updateAttendanceRecord(
  id: number,
  values: AttendanceFormValues,
): Promise<AttendanceRecord> {
  return request<AttendanceRecord>(ENDPOINTS.attendance.update(id), {
    method: "PATCH",
    body: values,
    token: authToken(),
  });
}

export async function saveBulkAttendance(
  input: BulkAttendanceInput,
): Promise<BulkAttendanceResponse> {
  return request<BulkAttendanceResponse>(ENDPOINTS.attendance.bulk, {
    method: "POST",
    body: input,
    token: authToken(),
  });
}

export async function deleteAttendanceRecord(id: number): Promise<void> {
  await request(ENDPOINTS.attendance.delete(id), {
    method: "DELETE",
    token: authToken(),
  });
}

export function attendanceStatusLabel(status: AttendanceStatus): string {
  return status
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export const attendanceStatusStyles: Record<AttendanceStatus, string> = {
  PRESENT: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ABSENT: "bg-rose-50 text-rose-700 border-rose-200",
  LATE: "bg-amber-50 text-amber-700 border-amber-200",
  HALF_DAY: "bg-orange-50 text-orange-700 border-orange-200",
  LEAVE: "bg-indigo-50 text-indigo-700 border-indigo-200",
  WEEKEND: "bg-slate-100 text-slate-600 border-slate-200",
  HOLIDAY: "bg-sky-50 text-sky-700 border-sky-200",
};

export function formatAttendanceDate(value: string): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatAttendanceTime(value: string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 5);
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function formatWorkingTime(minutes: number): string {
  if (!minutes) return "0m";
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (!hours) return `${remaining}m`;
  if (!remaining) return `${hours}h`;
  return `${hours}h ${remaining}m`;
}

export function todayInputValue(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function currentTimeInputValue(): string {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function currentMonthInputValue(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function parseShiftTimeToMinutes(shift: string | null | undefined): number | null {
  if (!shift) return null;
  const match = shift.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (minute < 0 || minute > 59) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    if (meridiem === "PM" && hour !== 12) hour += 12;
    if (meridiem === "AM" && hour === 12) hour = 0;
  } else if (hour < 0 || hour > 23) {
    return null;
  }
  return hour * 60 + minute;
}

export function attendanceFormValues(record: AttendanceRecord): AttendanceFormValues {
  return {
    userId: record.userId,
    date: formatAttendanceDateInput(record.date),
    checkIn: formatAttendanceTime(record.checkIn) === "-" ? "" : formatAttendanceTime(record.checkIn),
    checkOut: formatAttendanceTime(record.checkOut) === "-" ? "" : formatAttendanceTime(record.checkOut),
    status: record.status,
    notes: record.notes ?? "",
  };
}

export function formatAttendanceDateInput(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

export function exportAttendanceCsv(records: AttendanceRecord[]): void {
  const escapeCsv = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const headers = [
    "Date",
    "Employee",
    "Employee Code",
    "Check In",
    "Check Out",
    "Working Time",
    "Status",
    "Notes",
  ];
  const rows = records.map((record) => [
    formatAttendanceDate(record.date),
    record.user.name,
    record.user.employeeProfile?.employeeCode ?? "",
    formatAttendanceTime(record.checkIn),
    formatAttendanceTime(record.checkOut),
    formatWorkingTime(record.workingMinutes),
    attendanceStatusLabel(record.status),
    record.notes ?? "",
  ]);

  const csv = [headers, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `attendance-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export const WORK_MODE_LABELS: Record<AttendanceWorkMode, string> = {
  OFFICE: "Office",
  WFH: "Work From Home",
  FIELD_VISIT: "Field Visit",
};

export const WORK_MODE_BADGE_STYLES: Record<AttendanceWorkMode, string> = {
  OFFICE: "bg-blue-50 text-[#1d61e7] border-blue-200",
  WFH: "bg-indigo-50 text-indigo-700 border-indigo-200",
  FIELD_VISIT: "bg-amber-50 text-amber-800 border-amber-200",
};

export const SESSION_STATE_LABELS: Record<AttendanceSessionState, string> = {
  NOT_CHECKED_IN: "Not Checked In",
  WORKING: "Working",
  ON_BREAK: "On Break",
  CHECKED_OUT: "Checked Out",
};

export const SESSION_STATE_STYLES: Record<AttendanceSessionState, string> = {
  NOT_CHECKED_IN: "bg-slate-100 text-slate-600 border-slate-200",
  WORKING: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ON_BREAK: "bg-amber-50 text-amber-800 border-amber-200",
  CHECKED_OUT: "bg-slate-100 text-slate-700 border-slate-200",
};

export function formatElapsedHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
}

export function formatLogTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export { ATTENDANCE_STATUSES };
