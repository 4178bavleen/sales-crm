import { request } from "./api";
import { getSession } from "./auth";
import { apiUrl, ENDPOINTS } from "./endpoints";
import type {
  CalendarCelebrationItem,
  CalendarEventType,
  CalendarEventsListResponse,
  CalendarHolidayEvent,
  CalendarOverviewResponse,
  CelebrationTemplate,
  CelebrationTemplateType,
  SaveCalendarEventPayload,
  SaveWishTemplatePayload,
  WishTemplateEmployee,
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

export function formatCelebrationDate(dateStr: string, includeYear = false): string {
  const clean = dateStr.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length !== 3) return dateStr;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return dateStr;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    ...(includeYear ? { year: "numeric" } : {}),
  }).format(dt);
}

export function formatAnniversaryMilestone(years: number | null): string {
  if (!years || years < 1) return "Work Anniversary";
  return years === 1 ? "1st Work Anniversary" : `${years} Years Anniversary`;
}

export function getCelebrationCountdown(daysUntil: number): {
  label: string;
  badgeClass: string;
  isToday: boolean;
  isSoon: boolean;
} {
  if (daysUntil === 0) {
    return {
      label: "Today 🎉",
      badgeClass:
        "bg-gradient-to-r from-rose-500 to-amber-500 text-white shadow-xs",
      isToday: true,
      isSoon: true,
    };
  }
  if (daysUntil === 1) {
    return {
      label: "Tomorrow",
      badgeClass: "bg-amber-100 text-amber-800 border border-amber-200",
      isToday: false,
      isSoon: true,
    };
  }
  if (daysUntil > 1 && daysUntil <= 7) {
    return {
      label: `In ${daysUntil}d`,
      badgeClass: "bg-rose-50 text-rose-700 border border-rose-200",
      isToday: false,
      isSoon: true,
    };
  }
  if (daysUntil > 7) {
    return {
      label: `In ${daysUntil}d`,
      badgeClass: "bg-slate-100 text-slate-600 border border-slate-200/80",
      isToday: false,
      isSoon: false,
    };
  }
  const ago = Math.abs(daysUntil);
  return {
    label: ago === 1 ? "Yesterday" : `${ago}d ago`,
    badgeClass: "bg-slate-100 text-slate-500 border border-slate-200/80",
    isToday: false,
    isSoon: false,
  };
}

export function getQuickWishTemplates(item: CalendarCelebrationItem): string[] {
  const firstName = item.name.trim().split(/\s+/)[0] || item.name;
  if (item.type === "BIRTHDAY") {
    return [
      `Happy Birthday, ${firstName}! 🎂 Wishing you a wonderful year ahead filled with success and happiness!`,
      `Many happy returns of the day, ${firstName}! 🎉 Have a fantastic celebration!`,
      `Wishing you a very Happy Birthday, ${firstName}! ✨ May all your goals shine this year.`,
    ];
  }
  const yrText =
    item.yearsCompleted && item.yearsCompleted > 0
      ? item.yearsCompleted === 1
        ? "1st work anniversary"
        : `${item.yearsCompleted} years with the team`
      : "work anniversary";
  return [
    `Congratulations on your ${yrText}, ${firstName}! 🏆 Thank you for everything you bring to the team!`,
    `Happy Work Anniversary, ${firstName}! 🎉 Wishing you many more milestones and successes ahead.`,
    `Cheers to your ${yrText}, ${firstName}! ✨ Appreciate your dedication and great work.`,
  ];
}

export function formatOrdinal(n: number): string {
  const abs = Math.abs(Math.trunc(n));
  const mod100 = abs % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${abs}th`;
  switch (abs % 10) {
    case 1:
      return `${abs}st`;
    case 2:
      return `${abs}nd`;
    case 3:
      return `${abs}rd`;
    default:
      return `${abs}th`;
  }
}

export function resolveWishTemplateText(
  templateText: string | null | undefined,
  params: {
    name: string;
    type: CelebrationTemplateType;
    years?: number | null;
    department?: string | null;
    designation?: string | null;
  },
): string {
  const yrs = params.years && params.years > 0 ? params.years : 1;
  const ordinalYears = formatOrdinal(yrs);
  const fallback =
    params.type === "BIRTHDAY"
      ? `Wishing you a very Happy Birthday, ${params.name}!`
      : `Congratulations on your ${ordinalYears} Work Anniversary!`;

  const raw = templateText?.trim() ? templateText : fallback;
  return raw
    .replace(/\{\{\s*name\s*\}\}/gi, params.name)
    .replace(/\{\{\s*firstName\s*\}\}/gi, params.name.trim().split(/\s+/)[0] || params.name)
    .replace(/\{\{\s*years\s*\}\}/gi, String(yrs))
    .replace(/\{\{\s*ordinalYears\s*\}\}/gi, ordinalYears)
    .replace(/\{\{\s*department\s*\}\}/gi, params.department || "Team")
    .replace(/\{\{\s*designation\s*\}\}/gi, params.designation || "Team Member");
}

export function pickBestWishTemplate(
  templates: CelebrationTemplate[],
  type: CelebrationTemplateType,
  milestoneYear?: number | null,
): CelebrationTemplate | null {
  const active = templates.filter((t) => t.type === type && t.isActive);
  const pool = active.length > 0 ? active : templates.filter((t) => t.type === type);
  if (pool.length === 0) return null;

  if (type === "WORK_ANNIVERSARY" && milestoneYear && milestoneYear > 0) {
    const exact =
      pool.find((t) => t.milestoneYear === milestoneYear && t.isDefault) ||
      pool.find((t) => t.milestoneYear === milestoneYear);
    if (exact) return exact;
  }

  return (
    pool.find((t) => t.milestoneYear === null && t.isDefault) ||
    pool.find((t) => t.isDefault) ||
    pool.find((t) => t.milestoneYear === null) ||
    pool[0]
  );
}

async function parseMultipartError(res: Response, fallback: string): Promise<Error> {
  try {
    const body = (await res.json()) as {
      message?: string;
      errors?: Array<{ message?: string }>;
    };
    const msg = body?.errors?.[0]?.message || body?.message || fallback;
    return new Error(msg);
  } catch {
    return new Error(fallback);
  }
}

function buildWishTemplateFormData(
  payload: Partial<SaveWishTemplatePayload>,
  file?: File | null,
): FormData {
  const fd = new FormData();
  if (file) fd.append("file", file);
  if (payload.name !== undefined) fd.append("name", payload.name);
  if (payload.type !== undefined) fd.append("type", payload.type);
  if (payload.milestoneYear !== undefined) {
    fd.append("milestoneYear", payload.milestoneYear === null ? "" : String(payload.milestoneYear));
  }
  if (payload.photoX !== undefined) fd.append("photoX", String(payload.photoX));
  if (payload.photoY !== undefined) fd.append("photoY", String(payload.photoY));
  if (payload.photoSize !== undefined) fd.append("photoSize", String(payload.photoSize));
  if (payload.photoShape !== undefined) fd.append("photoShape", payload.photoShape);
  if (payload.photoBorderColor !== undefined) {
    fd.append("photoBorderColor", payload.photoBorderColor);
  }
  if (payload.photoBorderWidth !== undefined) {
    fd.append("photoBorderWidth", String(payload.photoBorderWidth));
  }
  if (payload.nameX !== undefined) fd.append("nameX", String(payload.nameX));
  if (payload.nameY !== undefined) fd.append("nameY", String(payload.nameY));
  if (payload.nameColor !== undefined) fd.append("nameColor", payload.nameColor);
  if (payload.nameFontSize !== undefined) fd.append("nameFontSize", String(payload.nameFontSize));
  if (payload.messageX !== undefined) fd.append("messageX", String(payload.messageX));
  if (payload.messageY !== undefined) fd.append("messageY", String(payload.messageY));
  if (payload.messageColor !== undefined) fd.append("messageColor", payload.messageColor);
  if (payload.messageFontSize !== undefined) {
    fd.append("messageFontSize", String(payload.messageFontSize));
  }
  if (payload.defaultMessage !== undefined) {
    fd.append("defaultMessage", payload.defaultMessage ?? "");
  }
  if (payload.isDefault !== undefined) fd.append("isDefault", String(payload.isDefault));
  if (payload.isActive !== undefined) fd.append("isActive", String(payload.isActive));
  return fd;
}

export async function fetchWishTemplates(params?: {
  type?: CelebrationTemplateType | "ALL";
  activeOnly?: boolean;
}): Promise<{ templates: CelebrationTemplate[] }> {
  const qs = new URLSearchParams();
  if (params?.type && params.type !== "ALL") qs.set("type", params.type);
  if (params?.activeOnly !== undefined) qs.set("activeOnly", String(params.activeOnly));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<{ templates: CelebrationTemplate[] }>(
    `${ENDPOINTS.calendar.wishTemplates.list}${suffix}`,
    { token: getToken() },
  );
}

export async function fetchWishTemplateEmployees(): Promise<{
  employees: WishTemplateEmployee[];
}> {
  return request<{ employees: WishTemplateEmployee[] }>(
    ENDPOINTS.calendar.wishTemplates.employees,
    { token: getToken() },
  );
}

export async function createWishTemplateApi(
  payload: SaveWishTemplatePayload,
  file: File,
): Promise<CelebrationTemplate> {
  const token = getToken();
  if (!token) throw new Error("Your session has expired. Please sign in again.");
  const res = await fetch(apiUrl(ENDPOINTS.calendar.wishTemplates.create), {
    method: "POST",
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    body: buildWishTemplateFormData(payload, file),
  });
  if (!res.ok) throw await parseMultipartError(res, "Failed to upload wish template");
  const json = (await res.json()) as { data: CelebrationTemplate };
  return json.data;
}

export async function updateWishTemplateApi(
  id: number,
  payload: Partial<SaveWishTemplatePayload>,
  file?: File | null,
): Promise<CelebrationTemplate> {
  const token = getToken();
  if (!token) throw new Error("Your session has expired. Please sign in again.");
  const res = await fetch(apiUrl(ENDPOINTS.calendar.wishTemplates.update(id)), {
    method: "PATCH",
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    body: buildWishTemplateFormData(payload, file),
  });
  if (!res.ok) throw await parseMultipartError(res, "Failed to update wish template");
  const json = (await res.json()) as { data: CelebrationTemplate };
  return json.data;
}

export async function deleteWishTemplateApi(
  id: number,
): Promise<{ id: number; deleted: boolean }> {
  return request<{ id: number; deleted: boolean }>(
    ENDPOINTS.calendar.wishTemplates.delete(id),
    {
      method: "DELETE",
      token: getToken(),
    },
  );
}

export async function uploadWishEmployeePhotoApi(
  userId: number,
  file: File,
): Promise<{ userId: number; avatarPath: string }> {
  const token = getToken();
  if (!token) throw new Error("Your session has expired. Please sign in again.");
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(apiUrl(ENDPOINTS.calendar.wishTemplates.employeePhoto(userId)), {
    method: "POST",
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    body: fd,
  });
  if (!res.ok) throw await parseMultipartError(res, "Failed to save employee photo");
  const json = (await res.json()) as { data: { userId: number; avatarPath: string } };
  return json.data;
}

/** Generate a clean 1080x1080 starter PNG template file so admins can test immediately. */
export async function generateStarterTemplateFile(
  type: CelebrationTemplateType,
  milestoneYear?: number | null,
): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");

  const isBirthday = type === "BIRTHDAY";
  const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
  if (isBirthday) {
    grad.addColorStop(0, "#fff1f2");
    grad.addColorStop(0.5, "#ffe4e6");
    grad.addColorStop(1, "#fef3c7");
  } else {
    grad.addColorStop(0, "#0f172a");
    grad.addColorStop(0.55, "#1e293b");
    grad.addColorStop(1, "#334155");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1080);

  // Decorative border frame
  ctx.strokeStyle = isBirthday ? "#fda4af" : "#f59e0b";
  ctx.lineWidth = 10;
  ctx.strokeRect(42, 42, 996, 996);

  ctx.strokeStyle = isBirthday ? "#fecdd3" : "rgba(251, 191, 36, 0.35)";
  ctx.lineWidth = 3;
  ctx.strokeRect(62, 62, 956, 956);

  // Top Header Text
  ctx.textAlign = "center";
  ctx.fillStyle = isBirthday ? "#be123c" : "#fbbf24";
  ctx.font = "700 28px Inter, system-ui, sans-serif";
  ctx.fillText(
    isBirthday ? "CELEBRATING WITH YOU" : "MILESTONE CELEBRATION",
    540,
    136,
  );

  ctx.fillStyle = isBirthday ? "#881337" : "#ffffff";
  ctx.font = "800 62px Inter, system-ui, sans-serif";
  const titleText = isBirthday
    ? "HAPPY BIRTHDAY!"
    : milestoneYear && milestoneYear > 0
      ? `HAPPY ${formatOrdinal(milestoneYear).toUpperCase()} ANNIVERSARY!`
      : "WORK ANNIVERSARY!";
  ctx.fillText(titleText, 540, 206);

  // Subtle decorative dots
  const dotColors = isBirthday
    ? ["#f43f5e", "#f59e0b", "#ec4899", "#fb7185"]
    : ["#fbbf24", "#f59e0b", "#38bdf8", "#fde68a"];
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = dotColors[i % dotColors.length];
    ctx.globalAlpha = 0.28;
    const x = 110 + ((i * 197) % 860);
    const y = 130 + ((i * 271) % 820);
    ctx.beginPath();
    ctx.arc(x, y, 6 + (i % 3) * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Footer ribbon
  ctx.fillStyle = isBirthday ? "#9f1239" : "#cbd5e1";
  ctx.font = "600 24px Inter, system-ui, sans-serif";
  ctx.fillText("Warm wishes from the entire team", 540, 960);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not generate starter PNG"))),
      "image/png",
    );
  });

  const slug = isBirthday
    ? "starter-birthday-template.png"
    : `starter-anniversary-${milestoneYear || "all"}.png`;
  return new File([blob], slug, { type: "image/png" });
}
