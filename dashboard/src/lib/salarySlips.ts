import { request } from "./api";
import { getSession } from "./auth";
import { ENDPOINTS } from "./endpoints";
import { roleLabel, roleNames } from "./users";
import type {
  GenerateMonthlyPayrollResponse,
  MyPayrollTrackerResponse,
  SalaryPaymentMethod,
  SalarySlipAttendanceSummary,
  SalarySlipData,
  SalarySlipEmployeeOption,
  SalarySlipItem,
  SalarySlipOptionsResponse,
  SalarySlipStats,
  SalarySlipStatus,
  SalarySlipRequest,
} from "../types/salarySlip";

export const SALARY_SLIP_STATUS_CONFIG: Record<
  SalarySlipStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  DRAFT: {
    label: "Draft",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-400",
  },
  ISSUED: {
    label: "Issued",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-500",
  },
  PAID: {
    label: "Paid",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  CANCELLED: {
    label: "Cancelled",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    dotClass: "bg-rose-500",
  },
};

export const PAYMENT_METHOD_LABELS: Record<SalaryPaymentMethod, string> = {
  BANK_TRANSFER: "Bank Transfer (NEFT/IMPS)",
  UPI: "UPI",
  CASH: "Cash",
  CHEQUE: "Cheque",
  CREDIT_CARD: "Credit Card",
  DEBIT_CARD: "Debit Card",
  OTHER: "Other",
};

export const MONTH_OPTIONS = [
  { value: 1, label: "January", short: "Jan" },
  { value: 2, label: "February", short: "Feb" },
  { value: 3, label: "March", short: "Mar" },
  { value: 4, label: "April", short: "Apr" },
  { value: 5, label: "May", short: "May" },
  { value: 6, label: "June", short: "Jun" },
  { value: 7, label: "July", short: "Jul" },
  { value: 8, label: "August", short: "Aug" },
  { value: 9, label: "September", short: "Sep" },
  { value: 10, label: "October", short: "Oct" },
  { value: 11, label: "November", short: "Nov" },
  { value: 12, label: "December", short: "Dec" },
] as const;

export function createUid(prefix = "item"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function formatMonthYear(month: number, year: number): string {
  const m = MONTH_OPTIONS.find((item) => item.value === month);
  return `${m ? m.label : String(month).padStart(2, "0")} ${year}`;
}

export function formatSlipDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const clean = dateStr.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return dateStr;
}

export function formatSlipDateShortMonth(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const clean = dateStr.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length === 3 && parts[0].length === 4) {
    const mIdx = Number(parts[1]) - 1;
    const short = MONTH_OPTIONS[mIdx]?.short;
    if (short) return `${parts[2]}-${short}-${parts[0]}`;
  }
  return formatSlipDate(dateStr);
}

export function formatSalaryCurrency(amount: number, currency = "INR"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(safe);
  } catch {
    return `Rs. ${safe.toLocaleString("en-IN")}`;
  }
}

export function monthPeriodStrings(payMonth: number, payYear: number) {
  const days = new Date(Date.UTC(payYear, payMonth, 0)).getUTCDate();
  const mm = String(payMonth).padStart(2, "0");
  return {
    periodStart: `${payYear}-${mm}-01`,
    periodEnd: `${payYear}-${mm}-${String(days).padStart(2, "0")}`,
    daysInMonth: days,
  };
}

export function defaultItemsForSalary(monthlySalary = 0): SalarySlipItem[] {
  const safe = Math.max(0, Number(monthlySalary) || 0);

  return [
    {
      id: createUid("earn"),
      type: "EARNING",
      label: "BASIC SALARY",
      scale: String(safe),
      amount: safe,
      sortOrder: 0,
    },
    {
      id: createUid("ded"),
      type: "DEDUCTION",
      label: "PF",
      scale: "NA",
      amount: 0,
      sortOrder: 0,
    },
  ];
}

export function computeSlipTotals(items: SalarySlipItem[]) {
  let grossEarnings = 0;
  let totalDeductions = 0;
  for (const item of items) {
    const val = Math.max(0, Number(item.amount) || 0);
    if (item.type === "EARNING") grossEarnings += val;
    else totalDeductions += val;
  }
  grossEarnings = Math.round(grossEarnings * 100) / 100;
  totalDeductions = Math.round(totalDeductions * 100) / 100;
  const netPay = Math.max(0, Math.round((grossEarnings - totalDeductions) * 100) / 100);
  return { grossEarnings, totalDeductions, netPay };
}

export function amountInWordsINR(amount: number): string {
  const n = Math.round(Math.max(0, Number(amount) || 0));
  if (n === 0) return "Zero Rupees Only";

  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  const twoDigits = (num: number): string => {
    if (num < 20) return ones[num];
    const t = Math.floor(num / 10);
    const o = num % 10;
    return o ? `${tens[t]} ${ones[o]}` : tens[t];
  };

  const threeDigits = (num: number): string => {
    const h = Math.floor(num / 100);
    const rem = num % 100;
    if (h && rem) return `${ones[h]} Hundred ${twoDigits(rem)}`;
    if (h) return `${ones[h]} Hundred`;
    return twoDigits(rem);
  };

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  const parts: string[] = [];
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));

  return `${parts.join(" ")} Rupees Only`;
}

export function createDefaultSalarySlip(
  signatoryName = "Auth. Signatory",
  suggestedSlipNumber?: string,
  month?: number,
  year?: number,
): SalarySlipData {
  const now = new Date();
  const payMonth = month ?? now.getMonth() + 1;
  const payYear = year ?? now.getFullYear();
  const { periodStart, periodEnd, daysInMonth } = monthPeriodStrings(payMonth, payYear);
  const items = defaultItemsForSalary(0);
  const totals = computeSlipTotals(items);

  return {
    id: "",
    slipNumber:
      suggestedSlipNumber ||
      `VIS/PAY/${payYear}/${String(payMonth).padStart(2, "0")}/001`,
    status: "DRAFT",
    payMonth,
    payYear,
    periodStart,
    periodEnd,
    issueDate: now.toISOString().slice(0, 10),
    paidAt: null,
    paymentMethod: "BANK_TRANSFER",
    paymentReference: "",

    employeeId: null,
    employeeName: "",
    employeeEmail: "",
    employeeCode: "",
    fatherName: "",
    dateOfBirth: "",
    departmentId: null,
    departmentName: "",
    designationId: null,
    designation: "",
    joiningDate: "",
    panNumber: "",
    bankName: "",
    bankAccountNumber: "",
    bankIfscCode: "",

    totalDays: daysInMonth,
    paidDays: daysInMonth,
    lopDays: 0,

    currency: "INR",
    grossEarnings: totals.grossEarnings,
    totalDeductions: totals.totalDeductions,
    netPay: totals.netPay,

    companyName: "Vibrantick Infotech Solutions",
    companyAddressLine1: "Office No. 36, Second Floor, D-185, Phase 8B,",
    companyAddressLine2:
      "Industrial Area, Sector 74, Sahibzada Ajit Singh Nagar (Mohali), Punjab-160055",
    companyEmail: "info@vibrantick.com",
    companyPhone1: "+91 98704-43528",
    companyPhone2: "+91 93045-73965",
    companyWebsite: "www.vibrantick.com",
    registrationNumber: "PB-10-0061345",
    companyLogo: "/logo/vis-logo.png",
    showIsoBadge: true,

    notes: "This is a computer-generated sheet and does not require a signature.",
    signatoryName,
    signatoryDesignation: "Auth. Signatory",
    signatureDataUrl: null,

    items,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

export function createSampleSalarySlip(
  signatoryName = "Auth. Signatory",
  suggestedSlipNumber?: string,
  month?: number,
  year?: number,
): SalarySlipData {
  const base = createDefaultSalarySlip(signatoryName, suggestedSlipNumber, month, year);
  const items: SalarySlipItem[] = [
    { id: createUid("earn"), type: "EARNING", label: "BASIC SALARY", scale: "10000", amount: 10000, sortOrder: 0 },
    { id: createUid("ded"), type: "DEDUCTION", label: "PF", scale: "NA", amount: 0, sortOrder: 0 },
  ];
  const totals = computeSlipTotals(items);

  return {
    ...base,
    employeeName: "Aabhas Jena",
    employeeEmail: "aabhas.jena@vibrantick.com",
    employeeCode: "VIS0038",
    fatherName: "Byomakesh Jena",
    dateOfBirth: "2003-09-15",
    departmentName: "Engineering",
    designation: "Node JS Developer",
    joiningDate: "2025-06-24",
    bankName: "Punjab National Bank",
    bankAccountNumber: "7854001500000660",
    totalDays: 28,
    paidDays: 28,
    lopDays: 0,
    items,
    grossEarnings: totals.grossEarnings,
    totalDeductions: totals.totalDeductions,
    netPay: totals.netPay,
  };
}

function getAuthToken(): string {
  const token = getSession()?.token;
  if (!token) {
    throw new Error("Your session has expired. Please sign in again.");
  }
  return token;
}

function toApiPayload(slip: SalarySlipData) {
  return {
    slipNumber: slip.slipNumber.trim() || undefined,
    status: slip.status,
    payMonth: slip.payMonth,
    payYear: slip.payYear,
    periodStart: slip.periodStart,
    periodEnd: slip.periodEnd,
    issueDate: slip.issueDate,
    paymentMethod: slip.paymentMethod,
    paymentReference: slip.paymentReference.trim() || null,

    employeeId: slip.employeeId ?? null,
    employeeName: slip.employeeName.trim(),
    employeeEmail: slip.employeeEmail.trim() || null,
    employeeCode: slip.employeeCode.trim() || null,
    fatherName: slip.fatherName.trim() || null,
    dateOfBirth: slip.dateOfBirth.trim() || null,
    departmentId: slip.departmentId ?? null,
    departmentName: slip.departmentName.trim() || null,
    designationId: slip.designationId ?? null,
    designation: slip.designation.trim(),
    joiningDate: slip.joiningDate.trim() || null,
    panNumber: slip.panNumber.trim() || null,
    bankName: slip.bankName.trim() || null,
    bankAccountNumber: slip.bankAccountNumber.trim() || null,
    bankIfscCode: slip.bankIfscCode.trim() || null,

    totalDays: Number(slip.totalDays) || 0,
    paidDays: Number(slip.paidDays) || 0,
    lopDays: Number(slip.lopDays) || 0,

    currency: slip.currency || "INR",

    companyName: slip.companyName.trim() || "Vibrantick Infotech Solutions",
    companyAddressLine1: slip.companyAddressLine1.trim() || null,
    companyAddressLine2: slip.companyAddressLine2.trim() || null,
    companyEmail: slip.companyEmail.trim() || null,
    companyPhone1: slip.companyPhone1.trim() || null,
    companyPhone2: slip.companyPhone2.trim() || null,
    companyWebsite: slip.companyWebsite.trim() || null,
    registrationNumber: slip.registrationNumber.trim() || null,
    companyLogo: slip.companyLogo.trim() || "/logo/vis-logo.png",
    showIsoBadge: Boolean(slip.showIsoBadge),

    notes: slip.notes.trim() || null,
    signatoryName: slip.signatoryName.trim() || "Auth. Signatory",
    signatoryDesignation: slip.signatoryDesignation.trim() || "Auth. Signatory",
    signatureDataUrl: slip.signatureDataUrl || null,

    items: (slip.items ?? [])
      .filter((i) => i.label.trim())
      .map((item, idx) => ({
        type: item.type,
        label: item.label.trim(),
        scale: item.scale?.trim() || null,
        amount: Math.max(0, Number(item.amount) || 0),
        sortOrder: idx,
      })),
  };
}

export async function fetchSalarySlips(params?: {
  search?: string;
  status?: string;
  payMonth?: number;
  payYear?: number;
  employeeId?: number;
  page?: number;
  limit?: number;
}): Promise<{
  data: SalarySlipData[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const token = getAuthToken();
  const qs = new URLSearchParams();
  if (params?.search) qs.set("search", params.search);
  if (params?.status && params.status !== "ALL") qs.set("status", params.status);
  if (params?.payMonth) qs.set("payMonth", String(params.payMonth));
  if (params?.payYear) qs.set("payYear", String(params.payYear));
  if (params?.employeeId) qs.set("employeeId", String(params.employeeId));
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));

  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const res = await request<
    | SalarySlipData[]
    | {
        data?: SalarySlipData[];
        pagination?: { page: number; limit: number; total: number; totalPages: number };
      }
  >(`${ENDPOINTS.salarySlips.list}${suffix}`, { token });

  if (Array.isArray(res)) {
    return {
      data: res,
      pagination: { page: 1, limit: res.length || 50, total: res.length, totalPages: 1 },
    };
  }

  return {
    data: res?.data ?? [],
    pagination: res?.pagination ?? { page: 1, limit: 50, total: 0, totalPages: 1 },
  };
}

export async function fetchSalarySlipById(id: number): Promise<SalarySlipData> {
  const token = getAuthToken();
  return request<SalarySlipData>(ENDPOINTS.salarySlips.byId(id), { token });
}

export async function fetchSalarySlipOptions(
  payMonth?: number,
  payYear?: number,
): Promise<SalarySlipOptionsResponse> {
  const token = getAuthToken();
  const qs = new URLSearchParams();
  if (payMonth) qs.set("payMonth", String(payMonth));
  if (payYear) qs.set("payYear", String(payYear));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";

  return request<SalarySlipOptionsResponse>(
    `${ENDPOINTS.salarySlips.options}${suffix}`,
    { token },
  );
}

export async function fetchEmployeeAttendanceSummaryForSlip(
  employeeId: number,
  payMonth: number,
  payYear: number,
): Promise<SalarySlipAttendanceSummary> {
  const token = getAuthToken();
  const qs = new URLSearchParams({
    employeeId: String(employeeId),
    payMonth: String(payMonth),
    payYear: String(payYear),
  });
  return request<SalarySlipAttendanceSummary>(
    `${ENDPOINTS.salarySlips.attendanceSummary}?${qs.toString()}`,
    { token },
  );
}

export async function fetchSalarySlipStats(
  payMonth?: number,
  payYear?: number,
): Promise<SalarySlipStats> {
  const token = getAuthToken();
  const qs = new URLSearchParams();
  if (payMonth) qs.set("payMonth", String(payMonth));
  if (payYear) qs.set("payYear", String(payYear));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";

  return request<SalarySlipStats>(
    `${ENDPOINTS.salarySlips.stats}${suffix}`,
    { token },
  );
}

export async function createSalarySlipApi(slip: SalarySlipData): Promise<SalarySlipData> {
  const token = getAuthToken();
  return request<SalarySlipData>(ENDPOINTS.salarySlips.create, {
    method: "POST",
    token,
    body: toApiPayload(slip),
  });
}

export async function updateSalarySlipApi(
  id: number,
  slip: SalarySlipData,
): Promise<SalarySlipData> {
  const token = getAuthToken();
  return request<SalarySlipData>(ENDPOINTS.salarySlips.update(id), {
    method: "PATCH",
    token,
    body: toApiPayload(slip),
  });
}

export async function updateSalarySlipStatusApi(
  id: number,
  status: SalarySlipStatus,
  reason?: string,
  paymentReference?: string,
): Promise<SalarySlipData> {
  const token = getAuthToken();
  return request<SalarySlipData>(ENDPOINTS.salarySlips.status(id), {
    method: "PATCH",
    token,
    body: { status, reason, paymentReference },
  });
}

export async function duplicateSalarySlipApi(id: number): Promise<SalarySlipData> {
  const token = getAuthToken();
  return request<SalarySlipData>(ENDPOINTS.salarySlips.duplicate(id), {
    method: "POST",
    token,
  });
}

export async function deleteSalarySlipApi(id: number): Promise<void> {
  const token = getAuthToken();
  await request<{ success: boolean }>(ENDPOINTS.salarySlips.delete(id), {
    method: "DELETE",
    token,
  });
}

export async function generateMonthlyPayrollApi(payload: {
  payMonth: number;
  payYear: number;
  status?: "DRAFT" | "ISSUED";
  issueDate?: string;
  employeeIds?: number[];
}): Promise<GenerateMonthlyPayrollResponse> {
  const token = getAuthToken();
  return request<GenerateMonthlyPayrollResponse>(ENDPOINTS.salarySlips.generateMonthly, {
    method: "POST",
    token,
    body: payload,
  });
}

export async function syncSalarySlipLopApi(id: number): Promise<SalarySlipData> {
  const token = getAuthToken();
  return request<SalarySlipData>(ENDPOINTS.salarySlips.syncLop(id), {
    method: "POST",
    token,
  });
}

export async function fetchMyPayrollTracker(
  payMonth?: number,
  payYear?: number,
): Promise<MyPayrollTrackerResponse> {
  const token = getAuthToken();
  const qs = new URLSearchParams();
  if (payMonth) qs.set("payMonth", String(payMonth));
  if (payYear) qs.set("payYear", String(payYear));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<MyPayrollTrackerResponse>(
    `${ENDPOINTS.salarySlips.myTracker}${suffix}`,
    { token },
  );
}

export async function fetchEmployeePayrollTracker(
  employeeId: number,
  payMonth: number,
  payYear: number,
): Promise<MyPayrollTrackerResponse> {
  const token = getAuthToken();
  const qs = new URLSearchParams({
    employeeId: String(employeeId),
    payMonth: String(payMonth),
    payYear: String(payYear),
  });
  return request<MyPayrollTrackerResponse>(
    `${ENDPOINTS.salarySlips.employeeTracker}?${qs.toString()}`,
    { token },
  );
}

export async function fetchMySalarySlips(): Promise<SalarySlipData[]> {
  const token = getAuthToken();
  return request<SalarySlipData[]>(ENDPOINTS.salarySlips.my, { token });
}

export async function fetchMySalarySlipById(id: number): Promise<SalarySlipData> {
  const token = getAuthToken();
  return request<SalarySlipData>(ENDPOINTS.salarySlips.myById(id), { token });
}

export function applyLopDeductionToItems(
  items: SalarySlipItem[],
  lopDays: number,
  lopDeduction: number,
): SalarySlipItem[] {
  const isLopLabel = (label: string) => /loss of pay|\blwp\b|\blop\b/i.test(label);
  const filtered = items.filter((item) => !(item.type === "DEDUCTION" && isLopLabel(item.label)));

  if (lopDays <= 0 || lopDeduction <= 0) {
    return filtered;
  }

  const earnings = filtered.filter((i) => i.type === "EARNING");
  const otherDeductions = filtered.filter((i) => i.type === "DEDUCTION");
  const lopItem: SalarySlipItem = {
    id: createUid("ded-lop"),
    type: "DEDUCTION",
    label: "Loss of Pay (LWP)",
    scale: `${lopDays} day(s)`,
    amount: Math.round(lopDeduction * 100) / 100,
    sortOrder: 0,
  };

  return [...earnings, lopItem, ...otherDeductions];
}

export function extractSalaryDesignationLabels(
  options?: SalarySlipOptionsResponse | null,
  fallbackEmployees: SalarySlipEmployeeOption[] = [],
): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];

  const add = (raw?: string | null) => {
    if (!raw?.trim()) return;
    if (!seen.has(raw.trim())) {
      seen.add(raw.trim());
      labels.push(raw.trim());
    }
  };

  if (options?.designations) {
    for (const d of options.designations) add(d.name);
  }
  if (options?.roles) {
    for (const r of options.roles) add(roleLabel(r.name));
  }
  for (const emp of fallbackEmployees) {
    if (emp.designationTitle) add(emp.designationTitle);
    if (emp.roleName) add(roleLabel(emp.roleName));
  }
  if (labels.length === 0) {
    for (const name of roleNames) add(roleLabel(name));
  }
  return labels;
}

export async function fetchMySalarySlipRequests(): Promise<SalarySlipRequest[]> {
  return request<SalarySlipRequest[]>(ENDPOINTS.salarySlips.myRequests, { token: getAuthToken() });
}

export async function createMySalarySlipRequest(payload: { payMonth: number; payYear: number; message?: string }): Promise<SalarySlipRequest> {
  return request<SalarySlipRequest>(ENDPOINTS.salarySlips.myRequests, {
    method: "POST",
    token: getAuthToken(),
    body: payload,
  });
}

export async function cancelMySalarySlipRequest(id: number): Promise<SalarySlipRequest> {
  return request<SalarySlipRequest>(ENDPOINTS.salarySlips.cancelMyRequest(id), {
    method: "POST",
    token: getAuthToken(),
  });
}

export async function fetchSalarySlipRequests(filters: { status?: string; employeeId?: number; payMonth?: number; payYear?: number; page?: number; limit?: number } = {}): Promise<{ data: SalarySlipRequest[]; pagination: any }> {
  const params = new URLSearchParams();
  if (filters.status && filters.status !== "ALL") params.set("status", filters.status);
  if (filters.employeeId) params.set("employeeId", String(filters.employeeId));
  if (filters.payMonth) params.set("payMonth", String(filters.payMonth));
  if (filters.payYear) params.set("payYear", String(filters.payYear));
  if (filters.page) params.set("page", String(filters.page));
  if (filters.limit) params.set("limit", String(filters.limit));
  const query = params.toString();
  const endpoint = query ? `${ENDPOINTS.salarySlips.requests}?${query}` : ENDPOINTS.salarySlips.requests;
  return request<{ data: SalarySlipRequest[]; pagination: any }>(endpoint, { token: getAuthToken() });
}

export async function reviewSalarySlipRequestApi(id: number, payload: { status: "FULFILLED" | "REJECTED"; reviewNote?: string; fulfilledSlipId?: number | null }): Promise<SalarySlipRequest> {
  return request<SalarySlipRequest>(ENDPOINTS.salarySlips.reviewRequest(id), {
    method: "PATCH",
    token: getAuthToken(),
    body: payload,
  });
}
