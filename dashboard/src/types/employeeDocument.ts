export type EmployeeDocumentVerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";

export interface EmployeeDocumentRequirementItem {
  id: number;
  name: string;
  code: string;
  description: string | null;
  isMandatory: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface EmployeeDocumentEmployeeOption {
  id: number;
  name: string;
  email: string;
  isActive: boolean;
  roleName: string | null;
  employeeCode: string | null;
  designationTitle: string | null;
  departmentName: string | null;
}

export interface EmployeeDocumentOptionsResponse {
  canManageAll: boolean;
  canVerify: boolean;
  requirements: EmployeeDocumentRequirementItem[];
  allRequirements: EmployeeDocumentRequirementItem[];
  documentTypes: string[];
  mandatoryTypes: string[];
  employees: EmployeeDocumentEmployeeOption[];
}

export interface EmployeeDocumentSummary {
  total: number;
  pending: number;
  verified: number;
  rejected: number;
  expired: number;
  totalEmployees: number;
  employeesComplete: number;
  employeesWithPending: number;
}

export interface EmployeeChecklistSlot {
  documentId: number;
  name: string;
  fileName: string | null;
  verificationStatus: EmployeeDocumentVerificationStatus;
  rejectionReason?: string | null;
  updatedAt: string;
}

export interface EmployeeChecklistRow {
  employeeId: number;
  name: string;
  email: string;
  isActive: boolean;
  roleName: string | null;
  employeeCode: string | null;
  designationTitle: string | null;
  departmentName: string | null;
  totalDocuments: number;
  mandatoryCompleted: number;
  mandatoryVerified: number;
  mandatoryTotal: number;
  checklist: Record<string, EmployeeChecklistSlot | null>;
}

export interface EmployeeDocumentItem {
  id: number;
  userId: number;
  type: string;
  name: string;
  documentNumber: string;
  filePath: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  hasFile: boolean;
  issuedAt: string | null;
  expiresAt: string | null;
  verificationStatus: EmployeeDocumentVerificationStatus;
  verifiedById: number | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  notes: string;
  uploadedById: number | null;
  createdAt: string;
  updatedAt: string;
  user: {
    id: number;
    name: string;
    email: string;
    roleName: string | null;
    employeeCode: string | null;
    designationTitle: string | null;
    departmentName: string | null;
  } | null;
  verifiedBy: {
    id: number;
    name: string;
    email: string;
  } | null;
  uploadedBy: {
    id: number;
    name: string;
    email: string;
  } | null;
}
