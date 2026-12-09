import { request } from "./api";
import { getSession } from "./auth";
import { apiUrl, ENDPOINTS } from "./endpoints";
import type {
  EmployeeChecklistRow,
  EmployeeDocumentItem,
  EmployeeDocumentOptionsResponse,
  EmployeeDocumentRequirementItem,
  EmployeeDocumentSummary,
  EmployeeDocumentVerificationStatus,
} from "../types/employeeDocument";

export const EMPLOYEE_DOCUMENT_TYPE_LABELS: Record<string, string> = {
  AADHAR: "Aadhaar Card",
  PAN: "PAN Card",
  PASSPORT: "Passport",
  RESUME: "Resume / CV",
  DEGREE_CERTIFICATE: "Education / Degree",
  EXPERIENCE_LETTER: "Experience Letter",
  RELIEVING_LETTER: "Relieving Letter",
  BANK_PROOF: "Bank Proof / Cancelled Cheque",
  NDA_CONTRACT: "Signed NDA / Contract",
  ID_CARD: "Company ID Card",
  OTHER: "Other Document",
};

export const EMPLOYEE_DOC_STATUS_CONFIG: Record<
  EmployeeDocumentVerificationStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  PENDING: {
    label: "Pending Review",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    dotClass: "bg-amber-500",
  },
  VERIFIED: {
    label: "Verified",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  REJECTED: {
    label: "Rejected",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    dotClass: "bg-rose-500",
  },
};

export function documentTypeLabel(
  type: string,
  requirements?: EmployeeDocumentRequirementItem[],
): string {
  const upper = type.toUpperCase();
  const reqMatch = requirements?.find((r) => r.code.toUpperCase() === upper);
  if (reqMatch) return reqMatch.name;
  return EMPLOYEE_DOCUMENT_TYPE_LABELS[upper] || type.replace(/_/g, " ");
}

export function formatDocumentSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDocumentDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const clean = dateStr.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return dateStr;
}

function getAuthToken(): string {
  const token = getSession()?.token;
  if (!token) {
    throw new Error("Your session has expired. Please sign in again.");
  }
  return token;
}

async function parseError(res: Response, fallback: string): Promise<Error> {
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

export async function fetchEmployeeDocumentOptions(): Promise<EmployeeDocumentOptionsResponse> {
  const token = getAuthToken();
  return request<EmployeeDocumentOptionsResponse>(ENDPOINTS.employeeDocuments.options, {
    token,
  });
}

export async function fetchEmployeeDocumentSummary(): Promise<EmployeeDocumentSummary> {
  const token = getAuthToken();
  return request<EmployeeDocumentSummary>(ENDPOINTS.employeeDocuments.summary, {
    token,
  });
}

export async function fetchEmployeeDocumentChecklist(
  userId?: number,
): Promise<EmployeeChecklistRow[]> {
  const token = getAuthToken();
  const suffix = userId ? `?userId=${userId}` : "";
  return request<EmployeeChecklistRow[]>(
    `${ENDPOINTS.employeeDocuments.checklist}${suffix}`,
    { token },
  );
}

export async function createDocumentRequirementApi(payload: {
  name: string;
  code?: string;
  description?: string | null;
  isMandatory?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}): Promise<EmployeeDocumentRequirementItem> {
  const token = getAuthToken();
  return request<EmployeeDocumentRequirementItem>(
    ENDPOINTS.employeeDocuments.requirements,
    {
      method: "POST",
      token,
      body: payload,
    },
  );
}

export async function updateDocumentRequirementApi(
  id: number,
  payload: {
    name?: string;
    description?: string | null;
    isMandatory?: boolean;
    isActive?: boolean;
    sortOrder?: number;
  },
): Promise<EmployeeDocumentRequirementItem> {
  const token = getAuthToken();
  return request<EmployeeDocumentRequirementItem>(
    ENDPOINTS.employeeDocuments.requirementById(id),
    {
      method: "PATCH",
      token,
      body: payload,
    },
  );
}

export async function deleteDocumentRequirementApi(id: number): Promise<void> {
  const token = getAuthToken();
  await request<{ id: number; deleted: boolean }>(
    ENDPOINTS.employeeDocuments.requirementById(id),
    {
      method: "DELETE",
      token,
    },
  );
}

export async function fetchEmployeeDocuments(params?: {
  userId?: number;
  type?: string;
  verificationStatus?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{
  items: EmployeeDocumentItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const token = getAuthToken();
  const qs = new URLSearchParams();
  if (params?.userId) qs.set("userId", String(params.userId));
  if (params?.type && params.type !== "ALL") qs.set("type", params.type);
  if (params?.verificationStatus && params.verificationStatus !== "ALL") {
    qs.set("verificationStatus", params.verificationStatus);
  }
  if (params?.search?.trim()) qs.set("search", params.search.trim());
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));

  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<{
    items: EmployeeDocumentItem[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }>(`${ENDPOINTS.employeeDocuments.list}${suffix}`, { token });
}

export async function uploadEmployeeDocument(payload: {
  userId?: number;
  type: string;
  name: string;
  documentNumber?: string;
  issuedAt?: string;
  expiresAt?: string;
  notes?: string;
  file: File;
}): Promise<EmployeeDocumentItem> {
  const token = getAuthToken();
  const form = new FormData();
  if (payload.userId) form.append("userId", String(payload.userId));
  form.append("type", payload.type);
  form.append("name", payload.name);
  if (payload.documentNumber) form.append("documentNumber", payload.documentNumber);
  if (payload.issuedAt) form.append("issuedAt", payload.issuedAt);
  if (payload.expiresAt) form.append("expiresAt", payload.expiresAt);
  if (payload.notes) form.append("notes", payload.notes);
  form.append("file", payload.file);

  const res = await fetch(apiUrl(ENDPOINTS.employeeDocuments.create), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  if (!res.ok) {
    throw await parseError(res, "Failed to upload employee document.");
  }

  const json = (await res.json()) as { data: EmployeeDocumentItem };
  return json.data;
}

export async function updateEmployeeDocument(
  id: number,
  payload: {
    type?: string;
    name?: string;
    documentNumber?: string;
    issuedAt?: string;
    expiresAt?: string;
    notes?: string;
    file?: File | null;
  },
): Promise<EmployeeDocumentItem> {
  const token = getAuthToken();
  const form = new FormData();
  if (payload.type !== undefined) form.append("type", payload.type);
  if (payload.name !== undefined) form.append("name", payload.name);
  if (payload.documentNumber !== undefined) {
    form.append("documentNumber", payload.documentNumber);
  }
  if (payload.issuedAt !== undefined) form.append("issuedAt", payload.issuedAt);
  if (payload.expiresAt !== undefined) form.append("expiresAt", payload.expiresAt);
  if (payload.notes !== undefined) form.append("notes", payload.notes);
  if (payload.file) form.append("file", payload.file);

  const res = await fetch(apiUrl(ENDPOINTS.employeeDocuments.update(id)), {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  if (!res.ok) {
    throw await parseError(res, "Failed to update employee document.");
  }

  const json = (await res.json()) as { data: EmployeeDocumentItem };
  return json.data;
}

export async function verifyEmployeeDocumentApi(
  id: number,
  status: EmployeeDocumentVerificationStatus,
  rejectionReason?: string,
): Promise<EmployeeDocumentItem> {
  const token = getAuthToken();
  return request<EmployeeDocumentItem>(ENDPOINTS.employeeDocuments.verify(id), {
    method: "PATCH",
    token,
    body: { status, rejectionReason: rejectionReason?.trim() || null },
  });
}

export async function deleteEmployeeDocumentApi(id: number): Promise<void> {
  const token = getAuthToken();
  await request<{ id: number; deleted: boolean }>(
    ENDPOINTS.employeeDocuments.delete(id),
    { method: "DELETE", token },
  );
}

export async function fetchEmployeeDocumentPreviewBlob(
  id: number,
): Promise<{ url: string; mimeType: string; fileName: string }> {
  const token = getAuthToken();
  const res = await fetch(apiUrl(ENDPOINTS.employeeDocuments.file(id, true)), {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    throw await parseError(res, "Failed to load document preview.");
  }

  const blob = await res.blob();
  const mimeType = res.headers.get("Content-Type") || blob.type || "application/octet-stream";
  const disp = res.headers.get("Content-Disposition") || "";
  const match = disp.match(/filename="?([^";]+)"?/i);
  const fileName = match?.[1] || `document-${id}`;
  return {
    url: window.URL.createObjectURL(blob),
    mimeType,
    fileName,
  };
}

export async function downloadEmployeeDocumentFile(
  id: number,
  fallbackName?: string | null,
): Promise<void> {
  const token = getAuthToken();
  const res = await fetch(apiUrl(ENDPOINTS.employeeDocuments.file(id, false)), {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    throw await parseError(res, "Failed to download employee document.");
  }

  const disp = res.headers.get("Content-Disposition") || "";
  const match = disp.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] || fallbackName || `employee-document-${id}`;

  const blob = await res.blob();
  const blobUrl = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(blobUrl);
}
