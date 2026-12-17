export type SalarySlipStatus = "DRAFT" | "ISSUED" | "PAID" | "CANCELLED";

export type SalarySlipItemType = "EARNING" | "DEDUCTION";

export type SalaryPaymentMethod =
  | "CASH"
  | "BANK_TRANSFER"
  | "UPI"
  | "CREDIT_CARD"
  | "DEBIT_CARD"
  | "CHEQUE"
  | "OTHER";

export interface SalarySlipItem {
  id: number | string;
  type: SalarySlipItemType;
  label: string;
  scale?: string;
  amount: number;
  sortOrder?: number;
}

export interface SalarySlipStatusHistoryItem {
  id: number;
  fromStatus: SalarySlipStatus | null;
  toStatus: SalarySlipStatus;
  note?: string | null;
  changedAt: string;
  changedBy?: {
    id: number;
    name: string;
    email: string;
  } | null;
}

export interface SalarySlipData {
  id: number | string;
  slipNumber: string;
  status: SalarySlipStatus;
  payMonth: number;
  payYear: number;
  periodStart: string;
  periodEnd: string;
  issueDate: string;
  paidAt?: string | null;
  paymentMethod: SalaryPaymentMethod;
  paymentReference: string;

  employeeId: number | null;
  employeeName: string;
  employeeEmail: string;
  employeeCode: string;
  fatherName: string;
  dateOfBirth: string;
  departmentId: number | null;
  departmentName: string;
  designationId: number | null;
  designation: string;
  joiningDate: string;
  panNumber: string;
  bankName: string;
  bankAccountNumber: string;
  bankIfscCode: string;

  totalDays: number;
  paidDays: number;
  lopDays: number;

  currency: string;
  grossEarnings: number;
  totalDeductions: number;
  netPay: number;

  companyName: string;
  companyAddressLine1: string;
  companyAddressLine2: string;
  companyEmail: string;
  companyPhone1: string;
  companyPhone2: string;
  companyWebsite: string;
  registrationNumber: string;
  companyLogo: string;
  showIsoBadge: boolean;

  notes: string;
  signatoryName: string;
  signatoryDesignation: string;
  signatureDataUrl: string | null;

  issuedAt?: string | null;
  cancelledAt?: string | null;
  statusReason?: string | null;
  statusHistory?: SalarySlipStatusHistoryItem[];
  createdBy?: { id: number; name: string; email: string } | null;
  updatedBy?: { id: number; name: string; email: string } | null;

  items: SalarySlipItem[];

  createdAt: string;
  updatedAt: string;
}

export interface SalarySlipEmployeeOption {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  roleName?: string | null;
  joiningDate?: string | null;
  employeeCode?: string | null;
  fatherName?: string | null;
  dateOfBirth?: string | null;
  designationTitle?: string | null;
  departmentId?: number | null;
  departmentName?: string | null;
  designationId?: number | null;
  panNumber?: string | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  salary?: number | null;
  payrollSummary?: {
    totalDays: number;
    paidDays: number;
    lopDays: number;
    lwpLeaveDays: number;
    absentDays: number;
    halfDays: number;
    perDayRate: number;
    lopDeduction: number;
    estimatedNetPay: number;
  };
}

export interface SalarySlipStats {
  total: number;
  drafts: number;
  issued: number;
  paid: number;
  cancelled: number;
  totalGrossEarnings: number;
  totalDeductions: number;
  totalNetPay: number;
}

export interface SalarySlipOptionsResponse {
  employees: SalarySlipEmployeeOption[];
  departments: Array<{ id: number; name: string }>;
  designations: Array<{ id: number; name: string; departmentId: number | null }>;
  roles: Array<{ id: number; name: string }>;
  nextSlipNumber: string;
}

export interface PayrollBreakdownEvent {
  date: string;
  endDate?: string;
  type: "LWP_LEAVE" | "PAID_LEAVE" | "ABSENT" | "HALF_DAY" | "PENDING_LWP";
  label: string;
  days: number;
  impactAmount: number;
}

export interface SalarySlipAttendanceSummary {
  totalDays: number;
  paidDays: number;
  lopDays: number;
  lwpLeaveDays?: number;
  paidLeaveDays?: number;
  absentDays?: number;
  halfDays?: number;
  presentDays?: number;
  monthlySalary?: number | null;
  perDayRate?: number;
  lopDeduction?: number;
  estimatedNetPay?: number;
  pendingLwpDays?: number;
  pendingLopDeduction?: number;
  netPayIfPendingApproved?: number;
  attendanceRecordsCount: number;
  breakdown?: PayrollBreakdownEvent[];
}

export interface MyPayrollTrackerResponse {
  payMonth: number;
  payYear: number;
  periodStart: string;
  periodEnd: string;
  employee: {
    id: number;
    name: string;
    email: string;
    employeeCode: string | null;
    departmentName: string | null;
    designation: string | null;
    joiningDate: string | null;
    bankName: string | null;
    bankAccountNumber: string | null;
    bankIfscCode: string | null;
    salary: number | null;
  };
  payroll: SalarySlipAttendanceSummary;
  leaveStats: import("./leave").LeaveStats;
  officialSlip: SalarySlipData | null;
}

export interface GenerateMonthlyPayrollResponse {
  createdCount: number;
  skippedCount: number;
  createdSlips: SalarySlipData[];
  skippedEmployees: Array<{ id: number; name: string; reason: string }>;
}


export type SalarySlipRequestStatus = "PENDING" | "FULFILLED" | "REJECTED" | "CANCELLED";

export interface SalarySlipRequest {
  id: number;
  employeeId: number;
  payMonth: number;
  payYear: number;
  message: string;
  status: SalarySlipRequestStatus;
  reviewedById: number | null;
  reviewedAt: string | null;
  reviewNote: string;
  fulfilledSlipId: number | null;
  createdAt: string;
  updatedAt: string;
  employee?: {
    id: number;
    name: string;
    email: string;
    employeeCode: string | null;
    departmentName: string | null;
    designation: string | null;
  } | null;
  reviewedBy?: { id: number; name: string; email: string } | null;
  fulfilledSlip?: {
    id: number;
    slipNumber: string;
    status: SalarySlipStatus;
    payMonth: number;
    payYear: number;
    netPay: number;
    currency: string;
    issueDate: string | null;
  } | null;
}
