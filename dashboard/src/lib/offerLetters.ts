import { request } from "./api";
import { getSession } from "./auth";
import { ENDPOINTS } from "./endpoints";
import { fetchUsers, roleLabel, roleNames } from "./users";
import { fetchAttendanceOptions } from "./attendance";
import { fetchRoles } from "./permissions";
import type {
  EmployeeOption,
  EmploymentWorkType,
  OfferLetterCategory,
  OfferLetterClause,
  OfferLetterData,
  OfferLetterStatus,
} from "../types/offerLetter";

const STORAGE_KEY = "vis_hrms_offer_letters_prototype_v3";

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
  let maxSeq = 0;
  for (const item of existing) {
    const match = item.referenceNumber.match(/(\d+)\s*$/);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  const nextSeq = String(maxSeq + 1).padStart(3, "0");
  return `VIS/${typePrefix}/${year}/${nextSeq}`;
}

export function createDefaultOfferLetter(
  existing: OfferLetterData[] = [],
  signatoryName = "Auth. Signatory",
  letterType: OfferLetterCategory = "EMPLOYEE",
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
    id: createUid("ol"),
    letterType,
    referenceNumber: nextOfferReferenceNumber(existing, letterType),
    duration: isIntern ? "3 Months" : "Permanent",
    issueDate: todayIsoDate(),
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

    linkedEmployeeId: null,
    candidateName: "",
    candidateEmail: "",
    candidatePhone: "",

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
): OfferLetterData {
  const base = createDefaultOfferLetter(existing, signatoryName, letterType);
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

export function loadSavedOfferLetters(): OfferLetterData[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfferLetterData[]) : [];
  } catch {
    return [];
  }
}

export function getOfferLetterById(id: string): OfferLetterData | undefined {
  return loadSavedOfferLetters().find((item) => item.id === id);
}

export function persistOfferLetters(list: OfferLetterData[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota failures in prototype mode
  }
}

export function saveOfferLetterRecord(letter: OfferLetterData): OfferLetterData[] {
  const list = loadSavedOfferLetters();
  const now = new Date().toISOString();
  const updatedRecord: OfferLetterData = { ...letter, updatedAt: now };
  const idx = list.findIndex((item) => item.id === letter.id);
  const next =
    idx >= 0
      ? list.map((item, i) => (i === idx ? updatedRecord : item))
      : [updatedRecord, ...list];
  persistOfferLetters(next);
  return next;
}

export function deleteOfferLetterRecord(id: string): OfferLetterData[] {
  const list = loadSavedOfferLetters().filter((item) => item.id !== id);
  persistOfferLetters(list);
  return list;
}

/**
 * Fetch all active employees from CRM for Reporting Manager & Candidate selectors.
 */
export async function fetchAllEmployeesForOfferLetter(
  isAdmin: boolean,
): Promise<EmployeeOption[]> {
  const token = getSession()?.token;
  if (!token) return [];

  if (isAdmin) {
    try {
      const res = await fetchUsers({ page: 1, limit: 200 });
      const active = res.users
        .filter((u) => u.isActive)
        .map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          roleName: u.role?.name,
          joiningDate: u.joiningDate,
        }));
      if (active.length > 0) return active;
    } catch {
      // fall through
    }
  }

  try {
    const att = await fetchAttendanceOptions();
    if (att.employees.length > 1) {
      return att.employees.map((e) => ({
        id: e.id,
        name: e.name,
        email: e.email,
        roleName: e.role?.name,
      }));
    }
  } catch {
    // fall through
  }

  try {
    const tasksOpts = await request<{
      users?: Array<{ id: number; name: string; email: string }>;
    }>(ENDPOINTS.tasks.options, { token });
    if (tasksOpts.users && tasksOpts.users.length > 0) {
      return tasksOpts.users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
      }));
    }
  } catch {
    // fall through
  }

  try {
    const leadOpts = await request<{
      owners?: Array<{ id: number; name: string; email: string }>;
    }>(ENDPOINTS.leads.options, { token });
    if (leadOpts.owners && leadOpts.owners.length > 0) {
      return leadOpts.owners.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
      }));
    }
  } catch {
    // ignore
  }

  try {
    const att = await fetchAttendanceOptions();
    return att.employees.map((e) => ({
      id: e.id,
      name: e.name,
      email: e.email,
      roleName: e.role?.name,
    }));
  } catch {
    return [];
  }
}

/**
 * Fetch designation options from system Roles (`/permissions/roles`),
 * falling back to standard CRM roles if `permissions.view` is restricted.
 */
export async function fetchDesignationRoles(
  fallbackEmployees: EmployeeOption[] = [],
): Promise<string[]> {
  const seen = new Set<string>();
  const labels: string[] = [];

  const addRoleName = (raw?: string | null) => {
    if (!raw?.trim()) return;
    const formatted = roleLabel(raw.trim());
    if (formatted && !seen.has(formatted)) {
      seen.add(formatted);
      labels.push(formatted);
    }
  };

  try {
    const roles = await fetchRoles();
    for (const r of roles) {
      addRoleName(r.name);
    }
    if (labels.length > 0) return labels;
  } catch {
    // Fallback below when user lacks permissions.view
  }

  for (const emp of fallbackEmployees) {
    addRoleName(emp.roleName);
  }
  for (const name of roleNames) {
    addRoleName(name);
  }
  return labels;
}
