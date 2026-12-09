export type OfferLetterCategory =
  | "EMPLOYEE"
  | "INTERN"
  | "PROMOTION"
  | "SALARY_REVISION";

export type OfferLetterStatus =
  | "DRAFT"
  | "ISSUED"
  | "ACCEPTED"
  | "DECLINED"
  | "REVOKED"
  | "EXPIRED";

export type EmploymentWorkType = "ON_SITE" | "WORK_FROM_HOME" | "REMOTE";

export interface OfferLetterClause {
  id: number | string;
  sortOrder?: number;
  title: string;
  enabled: boolean;
  content: string;
  bullets?: string[];
}

export interface OfferLetterStatusHistoryItem {
  id: number;
  fromStatus: OfferLetterStatus | null;
  toStatus: OfferLetterStatus;
  note?: string | null;
  changedAt: string;
  changedBy?: {
    id: number;
    name: string;
    email: string;
  } | null;
}

export interface OfferLetterData {
  id: number | string;
  letterType: OfferLetterCategory;
  referenceNumber: string;
  duration: string;
  issueDate: string; // Letter Generation Date (YYYY-MM-DD)
  validUntil?: string | null;
  status: OfferLetterStatus;

  // Company letterhead details (Vibrantick exact defaults)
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

  // Candidate details
  employeeId?: number | null;
  linkedEmployeeId: number | null;
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;

  // Role & Employment terms
  departmentId?: number | null;
  designationId?: number | null;
  designation: string;
  employmentType: EmploymentWorkType;
  reportingManagerId: number | null;
  reportingManager: string;
  joiningDate: string;
  workingHours: string;

  // Salary & Incentive
  currency: string;
  salaryPeriod: "ANNUAL" | "MONTHLY";
  salaryAmount: number;
  incentiveNote: string;

  // Editable Template Copy & Clauses
  introParagraph: string;
  employeeSubIntro: string;
  termsHeading: string;
  clauses: OfferLetterClause[];
  stipendSectionTitle: string;
  stipendClauses: string[];
  acceptanceNote: string;
  closingSalutation: string;
  closingDepartment: string;

  // Signatory & Uploaded Signature
  signatoryName: string;
  signatoryDesignation: string;
  signatureDataUrl: string | null;

  // Audit & Lifecycle
  issuedAt?: string | null;
  acceptedAt?: string | null;
  declinedAt?: string | null;
  revokedAt?: string | null;
  statusReason?: string | null;
  statusHistory?: OfferLetterStatusHistoryItem[];
  createdBy?: { id: number; name: string; email: string } | null;
  updatedBy?: { id: number; name: string; email: string } | null;

  createdAt: string;
  updatedAt: string;
}

export interface EmployeeOption {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  roleName?: string | null;
  joiningDate?: string | null;
  employeeCode?: string | null;
  designationTitle?: string | null;
  departmentId?: number | null;
  departmentName?: string | null;
  designationId?: number | null;
  managerId?: number | null;
  managerName?: string | null;
  salary?: number | null;
  shiftStart?: string | null;
  shiftEnd?: string | null;
  workLocation?: string | null;
}

export interface OfferLetterStats {
  total: number;
  employeeOffers: number;
  internOffers: number;
  promotions: number;
  salaryRevisions: number;
  drafts: number;
  issued: number;
  accepted: number;
  declined: number;
  revoked: number;
  expired: number;
}

export interface OfferLetterOptionsResponse {
  employees: EmployeeOption[];
  departments: Array<{ id: number; name: string }>;
  designations: Array<{ id: number; name: string; departmentId: number | null }>;
  roles: Array<{ id: number; name: string }>;
  nextReferenceNumbers: Record<OfferLetterCategory, string>;
}
