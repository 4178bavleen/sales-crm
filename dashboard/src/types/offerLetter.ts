export type OfferLetterCategory =
  | "EMPLOYEE"
  | "INTERN"
  | "PROMOTION"
  | "SALARY_REVISION";

export type OfferLetterStatus = "DRAFT" | "ISSUED" | "ACCEPTED" | "DECLINED";

export type EmploymentWorkType = "ON_SITE" | "WORK_FROM_HOME" | "REMOTE";

export interface OfferLetterClause {
  id: string;
  title: string;
  enabled: boolean;
  content: string;
  bullets?: string[];
}

export interface OfferLetterData {
  id: string;
  letterType: OfferLetterCategory;
  referenceNumber: string;
  duration: string;
  issueDate: string; // Letter Generation Date (YYYY-MM-DD)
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
  linkedEmployeeId: number | null;
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;

  // Role & Employment terms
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

  createdAt: string;
  updatedAt: string;
}

export interface EmployeeOption {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  roleName?: string;
  joiningDate?: string | null;
}
