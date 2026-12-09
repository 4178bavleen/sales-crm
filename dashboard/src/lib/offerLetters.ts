import { request } from "./api";
import { getSession } from "./auth";
import { apiUrl, ENDPOINTS } from "./endpoints";
import { roleLabel, roleNames } from "./users";
import type {
  EmployeeOption,
  EmploymentWorkType,
  OfferLetterCategory,
  OfferLetterClause,
  OfferLetterData,
  OfferLetterOptionsResponse,
  OfferLetterStats,
  OfferLetterStatus,
} from "../types/offerLetter";

export const OFFER_TYPE_CONFIG: Record<
  OfferLetterCategory,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  EMPLOYEE: {
    label: "Employee Offer Letter",
    shortLabel: "Employee",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  INTERN: {
    label: "Internship Offer Letter",
    shortLabel: "Internship",
    badgeClass: "bg-violet-50 text-violet-700 border-violet-200",
  },
  PROMOTION: {
    label: "Promotion Letter",
    shortLabel: "Promotion",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  SALARY_REVISION: {
    label: "Salary Revision Letter",
    shortLabel: "Salary Revision",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

export const OFFER_STATUS_CONFIG: Record<
  OfferLetterStatus,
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
  ACCEPTED: {
    label: "Accepted",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  DECLINED: {
    label: "Declined",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    dotClass: "bg-rose-500",
  },
  REVOKED: {
    label: "Revoked",
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
    dotClass: "bg-orange-500",
  },
  EXPIRED: {
    label: "Expired",
    badgeClass: "bg-zinc-100 text-zinc-600 border-zinc-200",
    dotClass: "bg-zinc-400",
  },
};

export const EMPLOYMENT_WORK_TYPE_LABELS: Record<EmploymentWorkType, string> = {
  ON_SITE: "On Site",
  WORK_FROM_HOME: "Work From Home",
  REMOTE: "Remote",
};

export function createUid(prefix = "id"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIsoDate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Format YYYY-MM-DD as DD-MM-YYYY matching Vibrantick PDF offer letters */
export function formatOfferDateNumeric(dateStr?: string | null): string {
  if (!dateStr) return "DD-MM-YYYY";
  const clean = dateStr.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  const dd = String(parsed.getDate()).padStart(2, "0");
  const mm = String(parsed.getMonth() + 1).padStart(2, "0");
  const yyyy = parsed.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export function formatOfferDate(dateStr?: string | null): string {
  return formatOfferDateNumeric(dateStr);
}

export function formatCurrencyAmount(amount: number, currency = "INR"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(Math.round(safe));
  } catch {
    return `Rs. ${Math.round(safe).toLocaleString("en-IN")}`;
  }
}

export function defaultClausesForType(letterType: OfferLetterCategory): OfferLetterClause[] {
  if (letterType === "PROMOTION") {
    return [
      {
        id: "promo-1",
        title: "1. Promoted Designation",
        enabled: true,
        content:
          "Effective {{joiningDate}}, your new designation will be {{designation}}, and you will continue to report to {{reportingManager}} under {{employmentType}} employment mode.",
      },
      {
        id: "promo-2",
        title: "2. Revised Compensation",
        enabled: true,
        content:
          "In line with your new responsibilities, your revised compensation will be Rs. {{salaryRaw}}/-{{incentiveSuffix}}.",
      },
      {
        id: "promo-3",
        title: "3. Roles & Responsibilities",
        enabled: true,
        content:
          "You will assume expanded ownership, leadership, and delivery responsibilities associated with the {{designation}} role while upholding Vibrantick Infotech Solutions' quality and performance standards.",
      },
      {
        id: "promo-4",
        title: "4. Continuity of Terms",
        enabled: true,
        content:
          "All other terms and conditions of your existing employment agreement, including confidentiality, working hours ({{workingHours}}), leave policy, and notice period, remain unchanged.",
      },
    ];
  }

  if (letterType === "SALARY_REVISION") {
    return [
      {
        id: "rev-1",
        title: "1. Revised Compensation",
        enabled: true,
        content:
          "Effective {{joiningDate}}, your revised compensation will be Rs. {{salaryRaw}}/-{{incentiveSuffix}}.",
      },
      {
        id: "rev-2",
        title: "2. Designation & Reporting",
        enabled: true,
        content:
          "You will continue in your role as {{designation}} ({{employmentType}}) and report to {{reportingManager}}.",
      },
      {
        id: "rev-3",
        title: "3. Confidentiality of Compensation",
        enabled: true,
        content:
          "Compensation details are strictly personal and confidential between you and the Company and must not be disclosed or discussed with other employees or third parties.",
      },
      {
        id: "rev-4",
        title: "4. Other Terms Unchanged",
        enabled: true,
        content:
          "All other terms and conditions of your employment, including working hours ({{workingHours}}), leave policy, notice period, and HR policies, remain unchanged.",
      },
    ];
  }

  if (letterType === "INTERN") {
    return [
      {
        id: "intern-1",
        title: "",
        enabled: true,
        content:
          "You are being hired as a {{designation}} and {{reportingManager}} will be your Reporting Manager during the internship. You will be responsible for completing tasks and responsibilities assigned by your mentor.",
      },
      {
        id: "intern-2",
        title: "",
        enabled: true,
        content:
          "Your internship will commence on {{joiningDate}} and will be for a duration of {{duration}}. During this period, you are expected to devote your time and efforts solely to work. You must inform your mentor in advance about any forthcoming events so that work can be planned accordingly. This internship will be {{employmentType}}, and regular catch-up meetings will be scheduled with your mentor to discuss work progress and overall experience.",
      },
      {
        id: "intern-3",
        title: "",
        enabled: true,
        content:
          "All work produced by you during or in relation to the organization shall be the intellectual property of Vibrantick Infotech Solutions. You are strictly prohibited from storing, copying, selling, sharing, or distributing any such work to third parties without authorization. You are also expected to refrain from discussing work on public platforms (online or offline) without prior approval from your mentor.",
      },
      {
        id: "intern-4",
        title: "",
        enabled: true,
        content:
          "You are responsible for maintaining the confidentiality of any data related to students, customers, clients, or companies that you may access during your internship. The organization follows a zero-tolerance policy regarding any breach of data security.",
      },
      {
        id: "intern-5",
        title: "",
        enabled: true,
        content:
          "Upon completion of the internship, you must hand over all work/data stored on your personal computer to your mentor and permanently delete the same from your device.",
      },
      {
        id: "intern-6",
        title: "",
        enabled: true,
        content:
          "Under normal circumstances, either the organization or you may terminate this association by providing a notice of 30 days without assigning any reason. However, the organization may terminate this agreement forthwith under situations of indisciplinary behavior.",
      },
    ];
  }

  return [
    {
      id: "emp-1",
      title: "1. Monthly Gross Salary",
      enabled: true,
      content:
        "You will be paid a monthly gross salary of {{salaryRaw}}/-{{incentiveSuffix}}.",
    },
    {
      id: "emp-2",
      title: "2. Working Hours",
      enabled: true,
      content:
        "Your working hours will be from {{workingHours}}, in accordance with the company's current policy.",
    },
    {
      id: "emp-3",
      title: "3. Date of Appointment",
      enabled: true,
      content:
        "Your date of appointment, as per company records, will be {{joiningDate}}.",
    },
    {
      id: "emp-4",
      title: "4. Salary Increase",
      enabled: true,
      content:
        "Your salary will be reviewed periodically as per company policy. Any increment will depend on your performance and contribution during the review period and will be subject to individual performance, overall business conditions, and final management approval.",
    },
    {
      id: "emp-5",
      title: "5. Probation Period",
      enabled: true,
      content:
        "You will be on probation for three (3) months from the date of joining. Upon satisfactory completion, you will be confirmed in service. If confirmation is not provided within six months, the probation period will automatically extend until further notice.",
    },
    {
      id: "emp-6",
      title: "6. Leave",
      enabled: true,
      content:
        "You will be governed by the company's current Leave Policy applicable to permanent employees.",
    },
    {
      id: "emp-7",
      title: "7. Responsibilities",
      enabled: true,
      content:
        "You are expected to fulfill all assigned responsibilities diligently and effectively. Your performance will be reviewed regularly as per the Company Performance Management System.",
    },
    {
      id: "emp-8",
      title: "8. Notice Period",
      enabled: true,
      content: "",
      bullets: [
        "During probation: Either party may terminate the appointment by providing seven (7) days' notice or seven days' salary in lieu of notice.",
        "Upon confirmation: The notice period will be one (1) month, or one month's salary in lieu of notice, by either party.",
        "In the case of resignation after confirmation, the company reserves the right to accept the resignation with immediate effect and pay one month's salary in lieu of notice, or accept the resignation effective on any day during the notice period and compensate for the remaining days, if applicable.",
      ],
    },
    {
      id: "emp-9",
      title: "9. Other Work",
      enabled: true,
      content:
        "You are required to devote your full working time and attention exclusively to the company. You may not undertake any other employment or consultancy work without prior written approval from the company.",
    },
    {
      id: "emp-10",
      title: "10. Conflict of Interest",
      enabled: true,
      content:
        "You shall not engage, directly or indirectly, in any business activity with competitors during your employment or for a period of six (6) months after cessation of employment.",
    },
    {
      id: "emp-11",
      title: "11. Confidential Information",
      enabled: true,
      content:
        "You must maintain strict confidentiality of all company-related information during and after your employment, unless disclosure is legally required.",
    },
    {
      id: "emp-12",
      title: "12. Disciplinary Action",
      enabled: true,
      content:
        "Violation of company policies may result in verbal or written warnings, suspension, or termination, depending on the severity of the misconduct.\n\nIf any company property (such as systems, mouse, keyboard, or other issued materials) is damaged or mishandled, action may be taken under the Information Technology Act (ITA), and recovery of damages may be pursued.",
    },
    {
      id: "emp-13",
      title: "13. On Termination",
      enabled: true,
      content:
        "Upon termination of employment, you must immediately return all company assets, documents, and materials in your possession and must not retain or reproduce any copies.",
    },
    {
      id: "emp-14",
      title: "14. Exit Policy",
      enabled: true,
      content:
        "Employees wishing to resign are required to serve a 30-day notice period from the date of resignation to ensure a smooth handover and proper knowledge transfer. A documented handover of responsibilities is mandatory. The full and final settlement will be processed within 40 days from the last working day, subject to the return of all company assets and completion of exit formalities. If all handover formalities are completed on time, the company will issue the experience letter, salary slips, and other required documents within 10 days from the last working day.",
    },
    {
      id: "emp-15",
      title: "15. Amendments",
      enabled: true,
      content:
        "These terms and conditions are governed by the company's current HR policies and may be amended or revised from time to time. Employees will be informed of such changes as applicable.",
    },
  ];
}

export function defaultStipendClauses(): string[] {
  return [
    "For all interns, 50% of the first month's stipend will be kept on hold and will be released at the time of successful completion of the internship. The full and final settlement will be cleared accordingly, subject to satisfactory performance and completion of all assigned responsibilities.",
    "You are expected to conduct yourself with the highest level of professionalism while interacting with your mentor, team members, colleagues, clients, and customers, and to treat everyone with respect.",
    "We appreciate individuals who go beyond the normal call of duty and think creatively. Surprise us with your passion, intelligence, creativity, and hard work and expect appreciation and rewards to follow. We look forward to a productive and enriching association with you.",
  ];
}

export function nextOfferReferenceNumber(
  existing: OfferLetterData[],
  letterType: OfferLetterCategory = "EMPLOYEE",
): string {
  const year = new Date().getFullYear();
  const typePrefixMap: Record<OfferLetterCategory, string> = {
    EMPLOYEE: "EMP",
    INTERN: "INT",
    PROMOTION: "PRM",
    SALARY_REVISION: "REV",
  };
  const typePrefix = typePrefixMap[letterType] || "EMP";
  const prefix = `VIS/${typePrefix}/${year}/`;
  let maxSeq = 0;
  for (const item of existing) {
    if (!item.referenceNumber.startsWith(prefix)) continue;
    const match = item.referenceNumber.match(/(\d+)\s*$/);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  const nextSeq = String(maxSeq + 1).padStart(3, "0");
  return `${prefix}${nextSeq}`;
}

export function createDefaultOfferLetter(
  existing: OfferLetterData[] = [],
  signatoryName = "Auth. Signatory",
  letterType: OfferLetterCategory = "EMPLOYEE",
  suggestedReferenceNumber?: string,
): OfferLetterData {
  const isIntern = letterType === "INTERN";
  const isPromotion = letterType === "PROMOTION";
  const isRevision = letterType === "SALARY_REVISION";

  const defaultTermsHeading = isIntern
    ? "You shall be governed by the following terms and conditions of service during your tenure with Vibrantick Infotech Solutions, as amended from time to time:"
    : isPromotion
      ? "The details of your promotion are outlined below:"
      : isRevision
        ? "The details of your salary revision are outlined below:"
        : "The following terms and conditions will govern your employment:";

  const defaultAcceptanceNote = isIntern
    ? "I have read and understood the above terms and conditions governing my internship with the Company, and the same are acceptable to me in totality. I hereby confirm my agreement to the terms of this letter."
    : isPromotion
      ? "Please sign and return a copy of this letter as an acknowledgment and acceptance of your promotion and revised terms."
      : isRevision
        ? "Please sign and return a copy of this letter as an acknowledgment of your revised compensation."
        : "Please confirm your acceptance of this appointment and the above terms by signing a copy of this letter and returning it to us.";

  return {
    id: "",
    letterType,
    referenceNumber:
      suggestedReferenceNumber || nextOfferReferenceNumber(existing, letterType),
    duration: isIntern ? "3 Months" : "Permanent",
    issueDate: todayIsoDate(),
    validUntil: null,
    status: "DRAFT",

    companyName: "Vibrantick Infotech Solutions",
    companyAddressLine1: "36, D-185, Sector 74",
    companyAddressLine2: "Phase 8B, Mohali (Pb.)",
    companyEmail: "info@vibrantick.com",
    companyPhone1: "+91 98704-43528",
    companyPhone2: "+91 93045-73965",
    companyWebsite: "www.vibrantick.com",
    registrationNumber: "PB-10-0061345",
    companyLogo: "/logo/vis-logo.png",
    showIsoBadge: true,

    employeeId: null,
    linkedEmployeeId: null,
    candidateName: "",
    candidateEmail: "",
    candidatePhone: "",

    departmentId: null,
    designationId: null,
    designation: "",
    employmentType: "ON_SITE",
    reportingManagerId: null,
    reportingManager: "",
    joiningDate: todayIsoDate(),
    workingHours: "10:00 AM to 6:30 PM, Monday to Friday",

    currency: "INR",
    salaryPeriod: "MONTHLY",
    salaryAmount: 10000,
    incentiveNote: "along with a 5% incentive on every sale generated directly by you",

    introParagraph:
      "We are pleased to inform you that you have been appointed to the position of {{designation}} at Vibrantick Infotech Solutions. We are delighted to extend this offer to you based on the terms and conditions outlined below:",
    employeeSubIntro:
      "This is with reference to your application and subsequent interview with Vibrantick Infotech Solutions. We are pleased to appoint you as {{designation}}.",
    termsHeading: defaultTermsHeading,
    clauses: defaultClausesForType(letterType),
    stipendSectionTitle: "Internship Stipend Clause:",
    stipendClauses: isIntern ? defaultStipendClauses() : [],
    acceptanceNote: defaultAcceptanceNote,
    closingSalutation: isIntern
      ? "Sincerely,"
      : isPromotion || isRevision
        ? "Congratulations and we wish you continued success with Vibrantick Infotech Solutions."
        : "We warmly welcome you to the Vibrantick family and look forward to a long, successful, and mutually rewarding association.",
    closingDepartment: isIntern ? "" : "HR Department",

    signatoryName,
    signatoryDesignation: "Auth. Signatory",
    signatureDataUrl: null,

    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function createSampleOfferLetter(
  existing: OfferLetterData[] = [],
  signatoryName = "Auth. Signatory",
  letterType: OfferLetterCategory = "EMPLOYEE",
  suggestedReferenceNumber?: string,
): OfferLetterData {
  const base = createDefaultOfferLetter(
    existing,
    signatoryName,
    letterType,
    suggestedReferenceNumber,
  );
  if (letterType === "INTERN") {
    return {
      ...base,
      candidateName: "Riya Mehta",
      candidateEmail: "riya.mehta@example.com",
      candidatePhone: "+91 98140 55210",
      designation: "Sales Executive Intern",
      duration: "3 Months",
      employmentType: "ON_SITE",
      salaryPeriod: "MONTHLY",
      salaryAmount: 10000,
    };
  }

  if (letterType === "PROMOTION") {
    return {
      ...base,
      candidateName: "Aarav Sharma",
      candidateEmail: "aarav.sharma@example.com",
      candidatePhone: "+91 98765 43210",
      designation: "Sales Manager",
      duration: "Permanent",
      employmentType: "ON_SITE",
      salaryPeriod: "MONTHLY",
      salaryAmount: 45000,
    };
  }

  if (letterType === "SALARY_REVISION") {
    return {
      ...base,
      candidateName: "Aarav Sharma",
      candidateEmail: "aarav.sharma@example.com",
      candidatePhone: "+91 98765 43210",
      designation: "Sales Employee",
      duration: "Permanent",
      employmentType: "ON_SITE",
      salaryPeriod: "MONTHLY",
      salaryAmount: 32000,
    };
  }

  return {
    ...base,
    candidateName: "Aarav Sharma",
    candidateEmail: "aarav.sharma@example.com",
    candidatePhone: "+91 98765 43210",
    designation: "Sales Executive",
    duration: "Permanent",
    employmentType: "ON_SITE",
    salaryPeriod: "MONTHLY",
    salaryAmount: 25000,
  };
}

export function interpolateOfferText(template: string, letter: OfferLetterData): string {
  const designation = letter.designation.trim() || "[Designation]";
  const reportingManager = letter.reportingManager.trim() || "[Reporting Manager]";
  const joiningDate = formatOfferDateNumeric(letter.joiningDate);
  const duration = letter.duration.trim() || "[Duration]";
  const employmentType = EMPLOYMENT_WORK_TYPE_LABELS[letter.employmentType] || "On Site";
  const salaryRaw = String(Math.round(letter.salaryAmount || 0));
  const workingHours =
    letter.workingHours.trim() || "10:00 AM to 6:30 PM, Monday to Friday";
  const incentiveSuffix = letter.incentiveNote.trim()
    ? `, ${letter.incentiveNote.trim()}`
    : "";

  return template
    .replaceAll("{{candidateName}}", letter.candidateName.trim() || "[Candidate]")
    .replaceAll("{{designation}}", designation)
    .replaceAll("{{reportingManager}}", reportingManager)
    .replaceAll("{{joiningDate}}", joiningDate)
    .replaceAll("{{duration}}", duration)
    .replaceAll("{{employmentType}}", employmentType)
    .replaceAll("{{salaryRaw}}", salaryRaw)
    .replaceAll("{{workingHours}}", workingHours)
    .replaceAll("{{incentiveSuffix}}", incentiveSuffix);
}

function getAuthToken(): string {
  const token = getSession()?.token;
  if (!token) {
    throw new Error("Your session has expired. Please sign in again.");
  }
  return token;
}

function toApiPayload(letter: OfferLetterData) {
  return {
    letterType: letter.letterType,
    referenceNumber: letter.referenceNumber.trim() || undefined,
    status: letter.status,
    issueDate: letter.issueDate,
    joiningDate: letter.joiningDate,
    validUntil: letter.validUntil || null,
    duration: letter.duration.trim(),

    employeeId: letter.linkedEmployeeId ?? letter.employeeId ?? null,
    candidateName: letter.candidateName.trim(),
    candidateEmail: letter.candidateEmail.trim() || null,
    candidatePhone: letter.candidatePhone.trim() || null,

    departmentId: letter.departmentId ?? null,
    designationId: letter.designationId ?? null,
    designation: letter.designation.trim(),
    employmentType: letter.employmentType,
    reportingManagerId: letter.reportingManagerId ?? null,
    reportingManager: letter.reportingManager.trim(),
    workingHours: letter.workingHours.trim() || "10:00 AM to 6:30 PM, Monday to Friday",

    currency: letter.currency || "INR",
    salaryPeriod: letter.salaryPeriod,
    salaryAmount: Number(letter.salaryAmount) || 0,
    incentiveNote: letter.incentiveNote.trim() || null,

    companyName: letter.companyName.trim() || "Vibrantick Infotech Solutions",
    companyAddressLine1: letter.companyAddressLine1.trim() || null,
    companyAddressLine2: letter.companyAddressLine2.trim() || null,
    companyEmail: letter.companyEmail.trim() || null,
    companyPhone1: letter.companyPhone1.trim() || null,
    companyPhone2: letter.companyPhone2.trim() || null,
    companyWebsite: letter.companyWebsite.trim() || null,
    registrationNumber: letter.registrationNumber.trim() || null,
    companyLogo: letter.companyLogo.trim() || "/logo/vis-logo.png",
    showIsoBadge: Boolean(letter.showIsoBadge),

    introParagraph: letter.introParagraph || null,
    employeeSubIntro: letter.employeeSubIntro || null,
    termsHeading: letter.termsHeading || null,
    stipendSectionTitle: letter.stipendSectionTitle || null,
    stipendClauses: letter.stipendClauses ?? [],
    acceptanceNote: letter.acceptanceNote || null,
    closingSalutation: letter.closingSalutation || null,
    closingDepartment: letter.closingDepartment || null,

    signatoryName: letter.signatoryName.trim() || "Auth. Signatory",
    signatoryDesignation: letter.signatoryDesignation.trim() || "Auth. Signatory",
    signatureDataUrl: letter.signatureDataUrl || null,

    clauses: (letter.clauses ?? []).map((c, idx) => ({
      sortOrder: idx,
      title: c.title ?? "",
      content: c.content ?? "",
      bullets: c.bullets ?? null,
      enabled: Boolean(c.enabled),
    })),
  };
}

export async function fetchOfferLetters(params?: {
  search?: string;
  letterType?: string;
  status?: string;
  employeeId?: number;
  page?: number;
  limit?: number;
}): Promise<{
  data: OfferLetterData[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const token = getAuthToken();
  const qs = new URLSearchParams();
  if (params?.search) qs.set("search", params.search);
  if (params?.letterType && params.letterType !== "ALL") qs.set("letterType", params.letterType);
  if (params?.status && params.status !== "ALL") qs.set("status", params.status);
  if (params?.employeeId) qs.set("employeeId", String(params.employeeId));
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));

  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const res = await request<
    | OfferLetterData[]
    | {
        data?: OfferLetterData[];
        pagination?: { page: number; limit: number; total: number; totalPages: number };
      }
  >(`${ENDPOINTS.offerLetters.list}${suffix}`, { token });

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

export async function fetchOfferLetterById(id: number): Promise<OfferLetterData> {
  const token = getAuthToken();
  return request<OfferLetterData>(ENDPOINTS.offerLetters.byId(id), { token });
}

export async function fetchOfferLetterOptions(): Promise<OfferLetterOptionsResponse> {
  const token = getAuthToken();
  return request<OfferLetterOptionsResponse>(ENDPOINTS.offerLetters.options, { token });
}

export async function fetchOfferLetterStats(): Promise<OfferLetterStats> {
  const token = getAuthToken();
  return request<OfferLetterStats>(ENDPOINTS.offerLetters.stats, { token });
}

export async function createOfferLetterApi(letter: OfferLetterData): Promise<OfferLetterData> {
  const token = getAuthToken();
  return request<OfferLetterData>(ENDPOINTS.offerLetters.create, {
    method: "POST",
    token,
    body: toApiPayload(letter),
  });
}

export async function updateOfferLetterApi(
  id: number,
  letter: OfferLetterData,
): Promise<OfferLetterData> {
  const token = getAuthToken();
  return request<OfferLetterData>(ENDPOINTS.offerLetters.update(id), {
    method: "PATCH",
    token,
    body: toApiPayload(letter),
  });
}

export async function updateOfferLetterStatusApi(
  id: number,
  status: OfferLetterStatus,
  reason?: string,
): Promise<OfferLetterData> {
  const token = getAuthToken();
  return request<OfferLetterData>(ENDPOINTS.offerLetters.status(id), {
    method: "PATCH",
    token,
    body: { status, reason },
  });
}

export async function duplicateOfferLetterApi(id: number): Promise<OfferLetterData> {
  const token = getAuthToken();
  return request<OfferLetterData>(ENDPOINTS.offerLetters.duplicate(id), {
    method: "POST",
    token,
  });
}

export async function deleteOfferLetterApi(id: number): Promise<void> {
  const token = getAuthToken();
  await request<{ success: boolean }>(ENDPOINTS.offerLetters.delete(id), {
    method: "DELETE",
    token,
  });
}

function buildFallbackPdfFilename(referenceNumber?: string, candidateName?: string): string {
  const ref = (referenceNumber || "Offer-Letter")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const candidate = (candidateName || "")
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `Offer-Letter-${ref}${candidate ? `-${candidate}` : ""}.pdf`.replace(/-+/g, "-");
}

export async function downloadOfferLetterPdf(
  id: number,
  referenceNumber?: string,
  candidateName?: string,
): Promise<void> {
  const token = getAuthToken();
  const response = await fetch(apiUrl(ENDPOINTS.offerLetters.pdf(id)), {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    let message = "Failed to download offer letter PDF.";
    try {
      const payload = (await response.json()) as { message?: string };
      if (payload?.message) message = payload.message;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(message);
  }

  const disposition = response.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] || buildFallbackPdfFilename(referenceNumber, candidateName);

  const blob = await response.blob();
  const blobUrl = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(blobUrl);
}

export function extractDesignationLabels(
  options?: OfferLetterOptionsResponse | null,
  fallbackEmployees: EmployeeOption[] = [],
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
