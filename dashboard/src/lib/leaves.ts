import { getSession } from "./auth";
import { request, ApiError } from "./api";
import { ENDPOINTS, apiUrl } from "./endpoints";
import type {
  LeaveRecord,
  LeaveStats,
  LeavePreviewResponse,
  ApplyLeavePayload,
  ReviewLeavePayload,
  LeaveFilters,
  LeaveListResponse,
  LeaveStatus,
  LeavePolicy,
  CreateLeavePolicyPayload,
  UpdateLeavePolicyPayload,
  HandoverEmployeeOption,
} from "../types/leave";

function authToken(): string {
  const token = getSession()?.token;
  if (!token) throw new Error("Not signed in");
  return token;
}

export function leaveQuery(filters: LeaveFilters): string {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.userId) params.set("userId", String(filters.userId));
  if (filters.status) params.set("status", filters.status);
  if (filters.leaveType) params.set("leaveType", filters.leaveType);
  if (filters.startDate) params.set("startDate", filters.startDate);
  if (filters.endDate) params.set("endDate", filters.endDate);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export async function fetchMyLeaves(
  filters: LeaveFilters = {},
): Promise<LeaveListResponse> {
  return request<LeaveListResponse>(
    `${ENDPOINTS.leaves.my}${leaveQuery(filters)}`,
    { token: authToken() },
  );
}

export async function fetchMyLeaveStats(
  year?: number,
  month?: number,
): Promise<LeaveStats> {
  const params = new URLSearchParams();
  if (year) params.set("year", String(year));
  if (month) params.set("month", String(month));
  const query = params.toString() ? `?${params.toString()}` : "";
  return request<LeaveStats>(`${ENDPOINTS.leaves.myStats}${query}`, {
    token: authToken(),
  });
}

export async function fetchLeavePreview(
  leaveType: string,
  startDate: string,
  endDate: string,
): Promise<LeavePreviewResponse> {
  const params = new URLSearchParams({
    leaveType,
    startDate,
    endDate,
  });
  return request<LeavePreviewResponse>(
    `${ENDPOINTS.leaves.myPreview}?${params.toString()}`,
    { token: authToken() },
  );
}

export async function fetchHandoverEmployees(): Promise<HandoverEmployeeOption[]> {
  const res = await request<{ employees: HandoverEmployeeOption[] }>(
    ENDPOINTS.leaves.handoverOptions,
    { token: authToken() },
  );
  return res.employees || [];
}

export async function applyLeave(payload: ApplyLeavePayload): Promise<LeaveRecord> {
  if (payload.document) {
    const formData = new FormData();
    formData.append("leaveType", payload.leaveType);
    formData.append("startDate", payload.startDate);
    formData.append("endDate", payload.endDate);
    formData.append("reason", payload.reason);
    formData.append("handoverEmployeeId", String(payload.handoverEmployeeId));
    formData.append("handoverNotes", payload.handoverNotes);
    formData.append("document", payload.document);

    const token = authToken();
    const res = await fetch(apiUrl(ENDPOINTS.leaves.apply), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    const text = await res.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }

    if (!res.ok) {
      const msg = body?.message || "Failed to submit leave application";
      throw new ApiError(msg, res.status);
    }

    return body?.data?.leave || body?.leave || body;
  }

  const res = await request<{ leave: LeaveRecord }>(ENDPOINTS.leaves.apply, {
    method: "POST",
    body: {
      leaveType: payload.leaveType,
      startDate: payload.startDate,
      endDate: payload.endDate,
      reason: payload.reason,
      handoverEmployeeId: payload.handoverEmployeeId,
      handoverNotes: payload.handoverNotes,
    },
    token: authToken(),
  });
  return res.leave;
}

export function getLeaveDocumentEndpoint(id: number): string {
  return apiUrl(ENDPOINTS.leaves.document(id));
}

export async function fetchLeaveDocumentBlob(
  id: number
): Promise<{ blob: Blob; url: string; mimeType: string }> {
  const token = authToken();
  const res = await fetch(apiUrl(ENDPOINTS.leaves.document(id)), {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    throw new ApiError("Failed to fetch attached leave document", res.status);
  }

  const mimeType = res.headers.get("content-type") || "application/octet-stream";
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  return { blob, url, mimeType };
}

export async function cancelMyLeave(id: number): Promise<LeaveRecord> {
  const res = await request<{ leave: LeaveRecord }>(ENDPOINTS.leaves.cancel(id), {
    method: "POST",
    token: authToken(),
  });
  return res.leave;
}

export async function fetchAllLeaves(
  filters: LeaveFilters = {},
): Promise<LeaveListResponse> {
  return request<LeaveListResponse>(
    `${ENDPOINTS.leaves.list}${leaveQuery(filters)}`,
    { token: authToken() },
  );
}

export async function reviewLeave(
  id: number,
  payload: ReviewLeavePayload,
): Promise<LeaveRecord> {
  const res = await request<{ leave: LeaveRecord }>(ENDPOINTS.leaves.review(id), {
    method: "PATCH",
    body: payload,
    token: authToken(),
  });
  return res.leave;
}

export async function fetchLeavePolicies(): Promise<LeavePolicy[]> {
  return request<LeavePolicy[]>(ENDPOINTS.leaves.policies, {
    token: authToken(),
  });
}

export async function fetchActiveLeavePolicies(): Promise<LeavePolicy[]> {
  return request<LeavePolicy[]>(ENDPOINTS.leaves.activePolicies, {
    token: authToken(),
  });
}

export async function createLeavePolicy(
  payload: CreateLeavePolicyPayload
): Promise<LeavePolicy> {
  return request<LeavePolicy>(ENDPOINTS.leaves.policies, {
    method: "POST",
    body: payload,
    token: authToken(),
  });
}

export async function updateLeavePolicy(
  id: number,
  payload: UpdateLeavePolicyPayload
): Promise<LeavePolicy> {
  return request<LeavePolicy>(ENDPOINTS.leaves.policyById(id), {
    method: "PATCH",
    body: payload,
    token: authToken(),
  });
}

export async function deleteLeavePolicy(
  id: number
): Promise<{ success: boolean; softDeleted?: boolean; message?: string }> {
  return request<{ success: boolean; softDeleted?: boolean; message?: string }>(
    ENDPOINTS.leaves.policyById(id),
    {
      method: "DELETE",
      token: authToken(),
    }
  );
}

export function formatLeaveDate(dateStr: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function calculateDaysBetween(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 0;
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffTime = end.getTime() - start.getTime();
  if (diffTime < 0) return 0;
  return Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
}

export function getLeaveTypeDetails(type: string): {
  label: string;
  badgeClass: string;
} {
  const normalized = (type || "").toUpperCase().trim();
  switch (normalized) {
    case "CASUAL":
    case "CASUAL LEAVE":
      return {
        label: "Casual Leave",
        badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
      };
    case "SICK":
    case "SICK LEAVE":
      return {
        label: "Sick Leave",
        badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
      };
    case "EARNED":
    case "EARNED LEAVE":
    case "PRIVILEGE":
      return {
        label: "Earned / Privilege",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    case "UNPAID":
    case "UNPAID LEAVE":
    case "LWP":
      return {
        label: "Loss of Pay (LWP)",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
      };
    case "MATERNITY":
    case "MATERNITY LEAVE":
      return {
        label: "Maternity Leave",
        badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
      };
    case "PATERNITY":
    case "PATERNITY LEAVE":
      return {
        label: "Paternity Leave",
        badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
      };
    case "COMP_OFF":
    case "COMPENSATORY OFF":
      return {
        label: "Compensatory Off",
        badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
      };
    case "BEREAVEMENT":
    case "BEREAVEMENT LEAVE":
      return {
        label: "Bereavement Leave",
        badgeClass: "bg-neutral-100 text-neutral-800 border-neutral-300",
      };
    case "MARRIAGE":
    case "MARRIAGE LEAVE":
      return {
        label: "Marriage Leave",
        badgeClass: "bg-pink-50 text-pink-700 border-pink-200",
      };
    default:
      return {
        label: type
          ? type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
          : "Other Leave",
        badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
      };
  }
}

export function getLeaveStatusBadge(status: LeaveStatus): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case "PENDING":
      return {
        label: "Pending Review",
        badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
      };
    case "APPROVED":
      return {
        label: "Approved",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    case "REJECTED":
      return {
        label: "Rejected",
        badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
      };
    case "CANCELLED":
      return {
        label: "Cancelled",
        badgeClass: "bg-slate-100 text-slate-500 border-slate-200",
      };
  }
}
