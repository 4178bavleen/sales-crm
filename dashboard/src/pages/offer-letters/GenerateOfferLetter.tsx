import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSignature,
  GraduationCap,
  IndianRupee,
  Loader2,
  Plus,
  Printer,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import OfferLetterPreview from "./OfferLetterPreview";
import { useSession } from "../../lib/useSession";
import { fetchEmployeeDetail } from "../../lib/employeeDetails";
import { roleLabel } from "../../lib/users";
import {
  EMPLOYMENT_WORK_TYPE_LABELS,
  OFFER_STATUS_CONFIG,
  OFFER_TYPE_CONFIG,
  createDefaultOfferLetter,
  createOfferLetterApi,
  createSampleOfferLetter,
  createUid,
  defaultClausesForType,
  defaultStipendClauses,
  extractDesignationLabels,
  fetchOfferLetterById,
  fetchOfferLetterOptions,
  updateOfferLetterApi,
} from "../../lib/offerLetters";
import type {
  EmployeeOption,
  EmploymentWorkType,
  OfferLetterCategory,
  OfferLetterClause,
  OfferLetterData,
  OfferLetterStatus,
} from "../../types/offerLetter";

const DURATION_PRESETS: Record<OfferLetterCategory, string[]> = {
  EMPLOYEE: ["Permanent", "1 Year", "6 Months"],
  INTERN: ["3 Months", "6 Months", "2 Months", "4 Months"],
  PROMOTION: ["Permanent", "1 Year"],
  SALARY_REVISION: ["Permanent", "1 Year"],
};

function parseTypeParam(raw: string | null): OfferLetterCategory {
  const upper = raw?.toUpperCase();
  if (upper === "INTERN") return "INTERN";
  if (upper === "PROMOTION") return "PROMOTION";
  if (upper === "SALARY_REVISION") return "SALARY_REVISION";
  return "EMPLOYEE";
}

export default function GenerateOfferLetter() {
  const navigate = useNavigate();
  const { id: routeId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const session = useSession();
  const isAdmin = session?.user?.role?.toUpperCase() === "ADMIN";

  const editId = routeId || searchParams.get("id");
  const employeeIdParam = searchParams.get("employeeId");
  const initialTypeParam = parseTypeParam(searchParams.get("type"));

  const [letter, setLetter] = useState<OfferLetterData>(() =>
    createDefaultOfferLetter([], "Auth. Signatory", initialTypeParam),
  );

  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [designationOptions, setDesignationOptions] = useState<string[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [nextRefNumbers, setNextRefNumbers] = useState<Record<
    OfferLetterCategory,
    string
  > | null>(null);
  const [loadingRecord, setLoadingRecord] = useState(Boolean(editId));
  const [saving, setSaving] = useState(false);
  const [customDesignationMode, setCustomDesignationMode] = useState(false);
  const [manualManagerMode, setManualManagerMode] = useState(false);
  const [loadingCandidateDetail, setLoadingCandidateDetail] = useState(false);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showLetterheadEdit, setShowLetterheadEdit] = useState(false);
  const [previewZoom, setPreviewZoom] = useState<85 | 95 | 100>(95);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadInitialData() {
      setEmployeesLoading(true);
      setRolesLoading(true);
      if (editId) setLoadingRecord(true);

      let empList: EmployeeOption[] = [];
      try {
        const [options, existingRecord] = await Promise.all([
          fetchOfferLetterOptions(),
          editId && Number.isFinite(Number(editId))
            ? fetchOfferLetterById(Number(editId))
            : Promise.resolve(null),
        ]);

        if (!active) return;
        empList = options.employees;
        setEmployees(empList);
        setNextRefNumbers(options.nextReferenceNumbers);
        setDesignationOptions(extractDesignationLabels(options, empList));

        if (existingRecord) {
          setLetter(existingRecord);
        } else if (options.nextReferenceNumbers?.[initialTypeParam]) {
          setLetter((prev) => ({
            ...prev,
            referenceNumber: options.nextReferenceNumbers[initialTypeParam],
          }));
        }
      } catch (err) {
        if (active) {
          showToast(
            "error",
            err instanceof Error ? err.message : "Failed to load offer letter data.",
          );
        }
      } finally {
        if (active) {
          setEmployeesLoading(false);
          setRolesLoading(false);
          setLoadingRecord(false);
        }
      }

      if (active && !editId && employeeIdParam) {
        const targetId = Number(employeeIdParam);
        const match = empList.find((e) => e.id === targetId);
        if (match) {
          setLetter((prev) => ({
            ...prev,
            linkedEmployeeId: match.id,
            candidateName: match.name,
            candidateEmail: match.email,
            candidatePhone: match.phone || prev.candidatePhone,
            designation:
              prev.designation ||
              match.designationTitle ||
              (match.roleName ? roleLabel(match.roleName) : ""),
            joiningDate: match.joiningDate
              ? match.joiningDate.slice(0, 10)
              : prev.joiningDate,
          }));
          if (isAdmin) {
            try {
              const detail = await fetchEmployeeDetail(targetId);
              if (!active) return;
              const profile = detail.employeeProfile;
              setLetter((prev) => ({
                ...prev,
                linkedEmployeeId: detail.id,
                candidateName: detail.name || prev.candidateName,
                candidateEmail:
                  profile?.officialMail || detail.email || prev.candidateEmail,
                candidatePhone: detail.phone || prev.candidatePhone,
                designation: profile?.designationTitle || prev.designation,
                joiningDate: detail.joiningDate
                  ? detail.joiningDate.slice(0, 10)
                  : prev.joiningDate,
              }));
            } catch {
              // Basic info already populated
            }
          }
        }
      }
    }
    void loadInitialData();
    return () => {
      active = false;
    };
  }, [isAdmin, editId, employeeIdParam, initialTypeParam, showToast]);

  const updateField = <K extends keyof OfferLetterData>(
    key: K,
    value: OfferLetterData[K],
  ) => {
    setLetter((prev) => ({ ...prev, [key]: value }));
  };

  const handleSwitchLetterType = (nextType: OfferLetterCategory) => {
    if (nextType === letter.letterType) return;
    const isIntern = nextType === "INTERN";
    const isPromotion = nextType === "PROMOTION";
    const isRevision = nextType === "SALARY_REVISION";

    setLetter((prev) => ({
      ...prev,
      letterType: nextType,
      referenceNumber:
        editId || prev.id
          ? prev.referenceNumber
          : nextRefNumbers?.[nextType] || prev.referenceNumber,
      duration: isIntern ? "3 Months" : "Permanent",
      termsHeading: isIntern
        ? "You shall be governed by the following terms and conditions of service during your tenure with Vibrantick Infotech Solutions, as amended from time to time:"
        : isPromotion
          ? "The details of your promotion are outlined below:"
          : isRevision
            ? "The details of your salary revision are outlined below:"
            : "The following terms and conditions will govern your employment:",
      clauses: defaultClausesForType(nextType),
      stipendClauses: isIntern ? defaultStipendClauses() : [],
      acceptanceNote: isIntern
        ? "I have read and understood the above terms and conditions governing my internship with the Company, and the same are acceptable to me in totality. I hereby confirm my agreement to the terms of this letter."
        : isPromotion
          ? "Please sign and return a copy of this letter as an acknowledgment and acceptance of your promotion and revised terms."
          : isRevision
            ? "Please sign and return a copy of this letter as an acknowledgment of your revised compensation."
            : "Please confirm your acceptance of this appointment and the above terms by signing a copy of this letter and returning it to us.",
      closingSalutation: isIntern
        ? "Sincerely,"
        : isPromotion || isRevision
          ? "Congratulations and we wish you continued success with Vibrantick Infotech Solutions."
          : "We warmly welcome you to the Vibrantick family and look forward to a long, successful, and mutually rewarding association.",
      closingDepartment: isIntern ? "" : "HR Department",
    }));
  };

  const handleSelectCandidateEmployee = async (employeeIdStr: string) => {
    if (!employeeIdStr) {
      updateField("linkedEmployeeId", null);
      return;
    }

    const employeeId = Number(employeeIdStr);
    const basic = employees.find((e) => e.id === employeeId);
    if (!basic) return;

    setLetter((prev) => ({
      ...prev,
      linkedEmployeeId: employeeId,
      departmentId: basic.departmentId ?? null,
      designationId: basic.designationId ?? null,
      candidateName: basic.name,
      candidateEmail: basic.email,
      candidatePhone: basic.phone || prev.candidatePhone,
      designation:
        prev.designation ||
        basic.designationTitle ||
        (basic.roleName ? roleLabel(basic.roleName) : ""),
      joiningDate: basic.joiningDate
        ? basic.joiningDate.slice(0, 10)
        : prev.joiningDate,
    }));

    if (isAdmin) {
      setLoadingCandidateDetail(true);
      try {
        const detail = await fetchEmployeeDetail(employeeId);
        const profile = detail.employeeProfile;
        setLetter((prev) => ({
          ...prev,
          linkedEmployeeId: detail.id,
          candidateName: detail.name || prev.candidateName,
          candidateEmail: profile?.officialMail || detail.email || prev.candidateEmail,
          candidatePhone: detail.phone || prev.candidatePhone,
          designation: profile?.designationTitle || prev.designation,
          joiningDate: detail.joiningDate
            ? detail.joiningDate.slice(0, 10)
            : prev.joiningDate,
        }));
      } catch {
        // Basic details already applied
      } finally {
        setLoadingCandidateDetail(false);
      }
    }
  };

  const handleSelectReportingManager = (employeeIdStr: string) => {
    if (employeeIdStr === "__MANUAL__") {
      setManualManagerMode(true);
      setLetter((prev) => ({ ...prev, reportingManagerId: null }));
      return;
    }
    if (!employeeIdStr) {
      setLetter((prev) => ({
        ...prev,
        reportingManagerId: null,
        reportingManager: "",
      }));
      return;
    }

    const id = Number(employeeIdStr);
    const emp = employees.find((e) => e.id === id);
    if (!emp) return;

    setManualManagerMode(false);
    setLetter((prev) => ({
      ...prev,
      reportingManagerId: emp.id,
      reportingManager: emp.name,
    }));
  };

  const handleClauseChange = (
    id: number | string,
    patch: Partial<Pick<OfferLetterClause, "enabled" | "title" | "content">>,
  ) => {
    setLetter((prev) => ({
      ...prev,
      clauses: prev.clauses.map((clause) =>
        clause.id === id ? { ...clause, ...patch } : clause,
      ),
    }));
  };

  const handleAddClause = () => {
    setLetter((prev) => ({
      ...prev,
      clauses: [
        ...prev.clauses,
        {
          id: createUid("clause"),
          title:
            prev.letterType === "INTERN"
              ? ""
              : `${prev.clauses.length + 1}. Additional Clause`,
          enabled: true,
          content: "",
        },
      ],
    }));
  };

  const handleRemoveClause = (id: number | string) => {
    setLetter((prev) => ({
      ...prev,
      clauses: prev.clauses.filter((c) => c.id !== id),
    }));
  };

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("error", "Please upload a PNG, JPG, WebP, or SVG image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast("error", "Signature image must be under 2 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        updateField("signatureDataUrl", reader.result);
        showToast("success", "Signature uploaded.");
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSave = async (targetStatus?: OfferLetterStatus, goToList = false) => {
    if (!letter.referenceNumber.trim()) {
      showToast("error", "Please enter a Reference No.");
      return;
    }
    if (!letter.candidateName.trim()) {
      showToast("error", "Please enter the Candidate name.");
      return;
    }
    if (!letter.designation.trim()) {
      showToast("error", "Please select or enter a Designation.");
      return;
    }

    const toSave: OfferLetterData = {
      ...letter,
      status: targetStatus ?? letter.status,
    };

    setSaving(true);
    try {
      const existingNumericId = Number(letter.id);
      const saved =
        letter.id && Number.isFinite(existingNumericId) && existingNumericId > 0
          ? await updateOfferLetterApi(existingNumericId, toSave)
          : await createOfferLetterApi(toSave);

      setLetter(saved);
      showToast("success", `Saved ${saved.referenceNumber} to database.`);

      if (goToList) {
        navigate("/offer-letters");
      } else if (!editId && saved.id) {
        navigate(`/offer-letters/${saved.id}/edit`, { replace: true });
      }
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to save offer letter.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLoadSample = () => {
    const sample = createSampleOfferLetter(
      [],
      "Auth. Signatory",
      letter.letterType,
      editId || letter.id ? letter.referenceNumber : nextRefNumbers?.[letter.letterType],
    );
    setLetter((prev) => ({
      ...sample,
      id: prev.id,
      signatureDataUrl: prev.signatureDataUrl,
      reportingManagerId: prev.reportingManagerId,
      reportingManager: prev.reportingManager || employees[0]?.name || "Megha Khosla",
    }));
    showToast("success", `Loaded sample ${OFFER_TYPE_CONFIG[letter.letterType].label}.`);
  };

  const isCustomDesignation =
    customDesignationMode ||
    (Boolean(letter.designation) &&
      !rolesLoading &&
      !designationOptions.includes(letter.designation));

  const isManualManager =
    manualManagerMode ||
    (Boolean(letter.reportingManager) &&
      !employeesLoading &&
      !letter.reportingManagerId &&
      !employees.some((e) => e.name === letter.reportingManager));

  return (
    <div className="space-y-5 page-enter">
      {/* Top Action Bar (Hidden on Print) */}
      <div className="print:hidden space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-2xl border border-slate-200 px-5 py-4 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate("/offer-letters")}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition cursor-pointer shrink-0"
              title="Back to Offer Letters"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900 tracking-tight truncate">
                  {editId ? "Edit Letter" : "Generate Letter"}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    OFFER_TYPE_CONFIG[letter.letterType].badgeClass
                  }`}
                >
                  {OFFER_TYPE_CONFIG[letter.letterType].label}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    OFFER_STATUS_CONFIG[letter.status].badgeClass
                  }`}
                >
                  {OFFER_STATUS_CONFIG[letter.status].label}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Official Vibrantick Infotech Solutions letterhead • live preview updates as you edit
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Sample
            </button>

            <button
              type="button"
              disabled={saving || loadingRecord}
              onClick={() => void handleSave("DRAFT")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" />
              ) : (
                <Save className="w-3.5 h-3.5 text-slate-500" />
              )}
              Save Draft
            </button>

            <button
              type="button"
              disabled={saving || loadingRecord}
              onClick={() => void handleSave("ISSUED", true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer shadow-xs disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              Save & Issue
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1752c8] transition cursor-pointer shadow-sm shadow-blue-600/20"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
          </div>
        </div>

        {/* Toast */}
        {toast && (
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium shadow-xs ${
              toast.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-current opacity-60 hover:opacity-100 cursor-pointer"
            >
              ×
            </button>
          </div>
        )}
      </div>

      {/* Main Split Workspace */}
      {loadingRecord ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-7 h-7 animate-spin text-[#1d61e7]" />
          <p className="text-xs font-semibold">Loading offer letter from database...</p>
        </div>
      ) : (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Clean Structured Form */}
        <div className="xl:col-span-5 space-y-4 print:hidden">
          {/* Card 1: Letter Type */}
          <SectionCard title="1. Letter Type" subtitle="Select the document format">
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  {
                    type: "EMPLOYEE" as const,
                    label: "Employee Offer",
                    desc: "Full-time appointment",
                    icon: Briefcase,
                    activeCls:
                      "border-[#1d61e7] bg-blue-50/70 text-[#1d61e7] ring-1 ring-[#1d61e7]/25",
                  },
                  {
                    type: "INTERN" as const,
                    label: "Internship Offer",
                    desc: "Fixed-term internship",
                    icon: GraduationCap,
                    activeCls:
                      "border-violet-600 bg-violet-50/70 text-violet-700 ring-1 ring-violet-600/25",
                  },
                  {
                    type: "PROMOTION" as const,
                    label: "Promotion Letter",
                    desc: "Role & grade upgrade",
                    icon: TrendingUp,
                    activeCls:
                      "border-amber-600 bg-amber-50/70 text-amber-700 ring-1 ring-amber-600/25",
                  },
                  {
                    type: "SALARY_REVISION" as const,
                    label: "Salary Revision",
                    desc: "Compensation update",
                    icon: IndianRupee,
                    activeCls:
                      "border-emerald-600 bg-emerald-50/70 text-emerald-700 ring-1 ring-emerald-600/25",
                  },
                ] as const
              ).map(({ type, label, desc, icon: Icon, activeCls }) => {
                const active = letter.letterType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleSwitchLetterType(type)}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition cursor-pointer ${
                      active
                        ? activeCls
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold leading-tight">{label}</p>
                      <p className="text-[10px] opacity-75 mt-0.5">{desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </SectionCard>

          {/* Card 2: Candidate, Role & Reporting */}
          <SectionCard
            title="2. Candidate & Role"
            subtitle="Recipient details, role designation & reporting manager"
            rightAction={
              employees.length > 0 ? (
                <select
                  value={letter.linkedEmployeeId ?? ""}
                  onChange={(e) => void handleSelectCandidateEmployee(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 outline-none focus:border-blue-500 max-w-[180px]"
                  title="Quick-fill from existing employee"
                >
                  <option value="">Load from employee...</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              ) : null
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className={labelCls}>Candidate Name *</label>
                <input
                  type="text"
                  value={letter.candidateName}
                  onChange={(e) => updateField("candidateName", e.target.value)}
                  placeholder="Enter candidate full name"
                  className={inputCls}
                />
                {loadingCandidateDetail && (
                  <p className="text-[11px] text-blue-600 mt-1">
                    Syncing employee profile...
                  </p>
                )}
              </div>

              <div>
                <label className={labelCls}>Email</label>
                <input
                  type="email"
                  value={letter.candidateEmail}
                  onChange={(e) => updateField("candidateEmail", e.target.value)}
                  placeholder="name@example.com"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Phone</label>
                <input
                  type="text"
                  value={letter.candidatePhone}
                  onChange={(e) => updateField("candidatePhone", e.target.value)}
                  placeholder="+91 98765 43210"
                  className={inputCls}
                />
              </div>

              {/* Designation from Roles */}
              <div className="sm:col-span-2 space-y-2">
                <label className={labelCls}>
                  Designation (from Roles) *
                </label>
                <select
                  value={isCustomDesignation ? "__CUSTOM__" : letter.designation}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "__CUSTOM__") {
                      setCustomDesignationMode(true);
                    } else {
                      setCustomDesignationMode(false);
                      updateField("designation", val);
                    }
                  }}
                  className={inputCls}
                >
                  <option value="">
                    {rolesLoading ? "Loading roles..." : "-- Select Designation --"}
                  </option>
                  {designationOptions.map((roleTitle) => (
                    <option key={roleTitle} value={roleTitle}>
                      {roleTitle}
                    </option>
                  ))}
                  <option value="__CUSTOM__">Other / Custom Designation...</option>
                </select>

                {isCustomDesignation && (
                  <input
                    type="text"
                    value={letter.designation}
                    onChange={(e) => updateField("designation", e.target.value)}
                    placeholder="Enter custom designation"
                    className={inputCls}
                  />
                )}
              </div>

              {/* Reporting Manager (All Employees) */}
              <div className="sm:col-span-2 space-y-2">
                <div className="flex items-center justify-between">
                  <label className={labelCls}>Reporting Manager *</label>
                  {isManualManager && (
                    <button
                      type="button"
                      onClick={() => setManualManagerMode(false)}
                      className="text-[11px] font-semibold text-[#1d61e7] hover:underline cursor-pointer"
                    >
                      Select from employees
                    </button>
                  )}
                </div>

                {!isManualManager ? (
                  <select
                    value={
                      letter.reportingManagerId ??
                      (employees.find((e) => e.name === letter.reportingManager)?.id ?? "")
                    }
                    onChange={(e) => handleSelectReportingManager(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">
                      {employeesLoading
                        ? "Fetching all employees..."
                        : `-- Select Reporting Manager (${employees.length}) --`}
                    </option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                        {emp.roleName ? ` — ${roleLabel(emp.roleName)}` : ""}
                      </option>
                    ))}
                    <option value="__MANUAL__">Type manager name manually...</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    value={letter.reportingManager}
                    onChange={(e) => {
                      setLetter((prev) => ({
                        ...prev,
                        reportingManagerId: null,
                        reportingManager: e.target.value,
                      }));
                    }}
                    placeholder="Enter reporting manager name"
                    className={inputCls}
                  />
                )}
              </div>
            </div>
          </SectionCard>

          {/* Card 3: Terms, Dates & Compensation */}
          <SectionCard
            title="3. Dates, Salary & Employment Type"
            subtitle="Reference number, timeline, compensation & work mode"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className={labelCls}>Reference No. *</label>
                <input
                  type="text"
                  value={letter.referenceNumber}
                  onChange={(e) => updateField("referenceNumber", e.target.value)}
                  className={`${inputCls} font-mono`}
                />
              </div>

              <div>
                <label className={labelCls}>Letter Generation Date *</label>
                <input
                  type="date"
                  value={letter.issueDate}
                  onChange={(e) => updateField("issueDate", e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>
                  {letter.letterType === "PROMOTION" ||
                  letter.letterType === "SALARY_REVISION"
                    ? "Effective Date *"
                    : "Joining Date *"}
                </label>
                <input
                  type="date"
                  value={letter.joiningDate}
                  onChange={(e) => updateField("joiningDate", e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Salary (Rs.) *</label>
                <div className="flex">
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={letter.salaryAmount}
                    onChange={(e) =>
                      updateField("salaryAmount", Math.max(0, Number(e.target.value) || 0))
                    }
                    className={`${inputCls} rounded-r-none border-r-0`}
                  />
                  <select
                    value={letter.salaryPeriod}
                    onChange={(e) =>
                      updateField("salaryPeriod", e.target.value as "ANNUAL" | "MONTHLY")
                    }
                    className="rounded-r-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] font-semibold text-slate-700 outline-none focus:border-blue-500 shrink-0"
                  >
                    <option value="MONTHLY">/ Month</option>
                    <option value="ANNUAL">/ Year</option>
                  </select>
                </div>
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-semibold text-slate-600">
                    Duration *
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {DURATION_PRESETS[letter.letterType].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => updateField("duration", preset)}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                          letter.duration === preset
                            ? "bg-blue-50 text-[#1d61e7] border border-blue-200"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200 border border-transparent"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={letter.duration}
                  onChange={(e) => updateField("duration", e.target.value)}
                  placeholder="e.g. 3 Months / 6 Months / Permanent"
                  className={inputCls}
                />
              </div>

              {/* Employment Type */}
              <div className="sm:col-span-2">
                <label className={labelCls}>Employment Type *</label>
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-1">
                  {(
                    ["ON_SITE", "WORK_FROM_HOME", "REMOTE"] as EmploymentWorkType[]
                  ).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updateField("employmentType", mode)}
                      className={`rounded-lg px-2 py-2 text-xs font-semibold transition cursor-pointer ${
                        letter.employmentType === mode
                          ? "bg-white text-[#1d61e7] shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {EMPLOYMENT_WORK_TYPE_LABELS[mode]}
                    </button>
                  ))}
                </div>
              </div>

              {letter.letterType !== "INTERN" && (
                <div className="sm:col-span-2">
                  <label className={labelCls}>Incentive / Bonus Note</label>
                  <input
                    type="text"
                    value={letter.incentiveNote}
                    onChange={(e) => updateField("incentiveNote", e.target.value)}
                    placeholder="e.g. along with a 5% incentive on every sale generated directly by you"
                    className={inputCls}
                  />
                </div>
              )}
            </div>
          </SectionCard>

          {/* Card 4: Signature Upload */}
          <SectionCard
            title="4. Authorized Signature"
            subtitle="Upload signature image or stamp for the bottom of the letter"
          >
            <div className="space-y-3">
              {letter.signatureDataUrl ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 shrink-0">
                      <img
                        src={letter.signatureDataUrl}
                        alt="Uploaded Signature"
                        className="h-10 max-w-[140px] object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800">
                        Signature Ready
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Rendered in signatory section
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <label className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                      Replace
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        onChange={handleSignatureUpload}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => updateField("signatureDataUrl", null)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Remove signature"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-5 text-center hover:border-blue-300 hover:bg-blue-50/30 transition cursor-pointer">
                  <div className="h-9 w-9 rounded-full bg-blue-50 text-[#1d61e7] flex items-center justify-center">
                    <Upload className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-semibold text-slate-700">
                    Click to upload signature image
                  </p>
                  <p className="text-[11px] text-slate-400">
                    PNG, JPG, WebP, or SVG (max 2 MB)
                  </p>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleSignatureUpload}
                    className="hidden"
                  />
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Signatory Name</label>
                  <input
                    type="text"
                    value={letter.signatoryName}
                    onChange={(e) => updateField("signatoryName", e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Signatory Designation</label>
                  <input
                    type="text"
                    value={letter.signatoryDesignation}
                    onChange={(e) =>
                      updateField("signatoryDesignation", e.target.value)
                    }
                    className={inputCls}
                  />
                </div>
              </div>
            </div>
          </SectionCard>

          {/* Optional Advanced Customization */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-slate-50/70 transition cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <SlidersHorizontal className="w-4 h-4 text-slate-500" />
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Customize Clauses & Letterhead
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Optional overrides for working hours, policy bullets & company header
                  </p>
                </div>
              </div>
              {showAdvanced ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {showAdvanced && (
              <div className="px-4 pb-4 pt-3 border-t border-slate-100 space-y-4">
                {letter.letterType !== "INTERN" && (
                  <div>
                    <label className={labelCls}>Working Hours</label>
                    <input
                      type="text"
                      value={letter.workingHours}
                      onChange={(e) => updateField("workingHours", e.target.value)}
                      className={inputCls}
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-slate-500">
                      Clauses ({letter.clauses.filter((c) => c.enabled).length} active)
                    </span>
                    <button
                      type="button"
                      onClick={handleAddClause}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1d61e7] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Clause
                    </button>
                  </div>

                  {letter.clauses.map((clause, index) => (
                    <div
                      key={clause.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={clause.enabled}
                            onChange={(e) =>
                              handleClauseChange(clause.id, {
                                enabled: e.target.checked,
                              })
                            }
                            className="rounded border-slate-300 text-[#1d61e7]"
                          />
                          {letter.letterType !== "INTERN" ? (
                            <input
                              type="text"
                              value={clause.title}
                              onChange={(e) =>
                                handleClauseChange(clause.id, { title: e.target.value })
                              }
                              className="w-full bg-transparent text-xs font-semibold text-slate-800 outline-none"
                            />
                          ) : (
                            <span className="text-xs font-semibold text-slate-700">
                              Bullet {index + 1}
                            </span>
                          )}
                        </label>
                        <button
                          type="button"
                          onClick={() => handleRemoveClause(clause.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {clause.enabled && clause.content !== undefined && (
                        <textarea
                          rows={2}
                          value={clause.content}
                          onChange={(e) =>
                            handleClauseChange(clause.id, { content: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500"
                        />
                      )}
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowLetterheadEdit((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    {showLetterheadEdit
                      ? "Hide Letterhead Details"
                      : "Edit Letterhead & Registration Info"}
                  </button>

                  {showLetterheadEdit && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                      <div>
                        <label className={labelCls}>Registration No.</label>
                        <input
                          type="text"
                          value={letter.registrationNumber}
                          onChange={(e) =>
                            updateField("registrationNumber", e.target.value)
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Website</label>
                        <input
                          type="text"
                          value={letter.companyWebsite}
                          onChange={(e) =>
                            updateField("companyWebsite", e.target.value)
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Phone 1</label>
                        <input
                          type="text"
                          value={letter.companyPhone1}
                          onChange={(e) =>
                            updateField("companyPhone1", e.target.value)
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Phone 2</label>
                        <input
                          type="text"
                          value={letter.companyPhone2}
                          onChange={(e) =>
                            updateField("companyPhone2", e.target.value)
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Email</label>
                        <input
                          type="text"
                          value={letter.companyEmail}
                          onChange={(e) =>
                            updateField("companyEmail", e.target.value)
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Address Line 1</label>
                        <input
                          type="text"
                          value={letter.companyAddressLine1}
                          onChange={(e) =>
                            updateField("companyAddressLine1", e.target.value)
                          }
                          className={inputCls}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={labelCls}>Address Line 2</label>
                        <input
                          type="text"
                          value={letter.companyAddressLine2}
                          onChange={(e) =>
                            updateField("companyAddressLine2", e.target.value)
                          }
                          className={inputCls}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Document Preview Stage */}
        <div className="xl:col-span-7 xl:sticky xl:top-20 print:col-span-12 print:static">
          <div className="rounded-2xl border border-slate-200 bg-slate-100/80 p-3 sm:p-5 print:border-none print:bg-white print:p-0">
            {/* Stage Toolbar */}
            <div className="print:hidden flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200/80">
              <div className="flex items-center gap-2">
                <FileSignature className="w-4 h-4 text-[#1d61e7]" />
                <span className="text-xs font-bold text-slate-700">
                  Document Preview
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                  {letter.candidateName.trim() || "New Candidate"}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500 mr-1">Zoom:</span>
                {([85, 95, 100] as const).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setPreviewZoom(z)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      previewZoom === z
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {z}%
                  </button>
                ))}
              </div>
            </div>

            {/* Paper Wrapper */}
            <div
              className="mx-auto transition-all duration-150 print:w-full"
              style={{
                maxWidth:
                  previewZoom === 85
                    ? "85%"
                    : previewZoom === 95
                      ? "95%"
                      : "100%",
              }}
            >
              <OfferLetterPreview letter={letter} />
            </div>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}

const labelCls = "block text-[11px] font-semibold text-slate-600 mb-1";
const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function SectionCard({
  title,
  subtitle,
  rightAction,
  children,
}: {
  title: string;
  subtitle: string;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <h2 className="text-sm font-bold text-slate-900">{title}</h2>
          <p className="text-[11px] text-slate-500">{subtitle}</p>
        </div>
        {rightAction}
      </div>
      {children}
    </div>
  );
}
