import { request } from "./api";
import { getSession } from "./auth";
import { ENDPOINTS } from "./endpoints";
import type { HrmsDashboardOverview } from "../types/dashboard";
import type { ReportPeriod } from "../types/reports";

function authToken(): string {
  const token = getSession()?.token;
  if (!token) throw new Error("Not signed in");
  return token;
}

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function fetchHrmsDashboardOverview(params?: {
  period?: ReportPeriod;
  date?: string;
  month?: number;
  year?: number;
}): Promise<HrmsDashboardOverview> {
  const qs = new URLSearchParams();
  if (params?.period) qs.set("period", params.period);
  qs.set("date", params?.date ?? getLocalTodayIso());
  if (params?.month) qs.set("month", String(params.month));
  if (params?.year) qs.set("year", String(params.year));

  return request<HrmsDashboardOverview>(
    `${ENDPOINTS.dashboard.overview}?${qs.toString()}`,
    { token: authToken() },
  );
}
