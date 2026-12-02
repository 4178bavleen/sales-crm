import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Briefcase,
  Copy,
  Edit3,
  Eye,
  FileText,
  GraduationCap,
  IndianRupee,
  Loader2,
  Plus,
  Printer,
  RotateCw,
  ScrollText,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import StatCard from "../../components/ui/StatCard";
import OfferLetterPreview from "./OfferLetterPreview";
import { useSession } from "../../lib/useSession";
import { roleLabel } from "../../lib/users";
import {
  EMPLOYMENT_WORK_TYPE_LABELS,
  OFFER_STATUS_CONFIG,
  OFFER_TYPE_CONFIG,
  createSampleOfferLetter,
  createUid,
  deleteOfferLetterRecord,
  fetchAllEmployeesForOfferLetter,
  formatCurrencyAmount,
  formatOfferDate,
  loadSavedOfferLetters,
  nextOfferReferenceNumber,
  saveOfferLetterRecord,
} from "../../lib/offerLetters";
import type {
  EmployeeOption,
  OfferLetterCategory,
  OfferLetterData,
  OfferLetterStatus,
} from "../../types/offerLetter";

const LETTER_COLUMNS: Array<{
  type: OfferLetterCategory;
  shortTitle: string;
  dotColor: string;
  hoverClass: string;
}> = [
  {
    type: "EMPLOYEE",
    shortTitle: "Employment Offer",
    dotColor: "bg-indigo-500",
    hoverClass: "hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700",
  },
  {
    type: "INTERN",
    shortTitle: "Internship Offer",
    dotColor: "bg-violet-500",
    hoverClass: "hover:border-violet-300 hover:bg-violet-50/60 hover:text-violet-700",
  },
  {
    type: "PROMOTION",
    shortTitle: "Promotion Letter",
    dotColor: "bg-amber-500",
    hoverClass: "hover:border-amber-300 hover:bg-amber-50/60 hover:text-amber-700",
  },
  {
    type: "SALARY_REVISION",
    shortTitle: "Salary Revision",
    dotColor: "bg-emerald-500",
    hoverClass: "hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-700",
  },
];

export default function OfferLetters() {
  const navigate = useNavigate();
  const session = useSession();
  const isAdmin = session?.user?.role?.toUpperCase() === "ADMIN";
  const currentUserName = session?.user?.name || "Auth. Signatory";

  const [activeTab, setActiveTab] = useState<"employees" | "all">("employees");
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [savedLetters, setSavedLetters] = useState<OfferLetterData[]>(() =>
    loadSavedOfferLetters(),
  );

  const [typeFilter, setTypeFilter] = useState<"ALL" | OfferLetterCategory>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | OfferLetterStatus>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [previewLetter, setPreviewLetter] = useState<OfferLetterData | null>(null);
  const [printTarget, setPrintTarget] = useState<OfferLetterData | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  const handleRefresh = useCallback(async () => {
    setEmployeesLoading(true);
    setSavedLetters(loadSavedOfferLetters());
    try {
      const list = await fetchAllEmployeesForOfferLetter(isAdmin);
      setEmployees(list);
    } finally {
      setEmployeesLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    let active = true;
    fetchAllEmployeesForOfferLetter(isAdmin)
      .then((list) => {
        if (active) setEmployees(list);
      })
      .finally(() => {
        if (active) setEmployeesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const handleLoadDemoSamples = () => {
    const existing = loadSavedOfferLetters();
    const empSample = createSampleOfferLetter(existing, currentUserName, "EMPLOYEE");
    const afterEmp = saveOfferLetterRecord(empSample);
    const internSample = createSampleOfferLetter(afterEmp, currentUserName, "INTERN");
    const finalList = saveOfferLetterRecord(internSample);
    setSavedLetters(finalList);
    showToast("success", "Added sample Employee and Internship offer letters.");
  };

  const handleDuplicate = (record: OfferLetterData) => {
    const cloned: OfferLetterData = {
      ...record,
      id: createUid("ol"),
      referenceNumber: nextOfferReferenceNumber(savedLetters, record.letterType),
      status: "DRAFT",
    };
    const nextList = saveOfferLetterRecord(cloned);
    setSavedLetters(nextList);
    showToast("success", `Duplicated as ${cloned.referenceNumber}.`);
  };

  const handleDelete = (id: string) => {
    if (!window.confirm("Delete this letter?")) return;
    const nextList = deleteOfferLetterRecord(id);
    setSavedLetters(nextList);
    if (previewLetter?.id === id) setPreviewLetter(null);
    showToast("success", "Letter deleted.");
  };

  const handleStatusChange = (record: OfferLetterData, status: OfferLetterStatus) => {
    const nextList = saveOfferLetterRecord({ ...record, status });
    setSavedLetters(nextList);
    if (previewLetter?.id === record.id) {
      setPreviewLetter(nextList.find((item) => item.id === record.id) ?? null);
    }
  };

  const handlePrintRecord = (record: OfferLetterData) => {
    setPrintTarget(record);
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  const getLettersForEmployee = useCallback(
    (emp: EmployeeOption, category: OfferLetterCategory): OfferLetterData[] => {
      const empEmail = emp.email?.trim().toLowerCase();
      return savedLetters
        .filter((l) => {
          if ((l.letterType || "EMPLOYEE") !== category) return false;
          if (l.linkedEmployeeId && l.linkedEmployeeId === emp.id) return true;
          if (
            !l.linkedEmployeeId &&
            empEmail &&
            l.candidateEmail?.trim().toLowerCase() === empEmail
          ) {
            return true;
          }
          return false;
        })
        .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
    },
    [savedLetters],
  );

  const stats = useMemo(() => {
    return {
      totalEmployees: employees.length,
      employeeOffers: savedLetters.filter(
        (l) => (l.letterType || "EMPLOYEE") === "EMPLOYEE",
      ).length,
      internOffers: savedLetters.filter((l) => l.letterType === "INTERN").length,
      promotionsAndRevisions: savedLetters.filter(
        (l) => l.letterType === "PROMOTION" || l.letterType === "SALARY_REVISION",
      ).length,
    };
  }, [employees.length, savedLetters]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((emp) => {
      if (
        emp.name.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        (emp.roleName && roleLabel(emp.roleName).toLowerCase().includes(q))
      ) {
        return true;
      }
      return LETTER_COLUMNS.some((col) =>
        getLettersForEmployee(emp, col.type).some((l) =>
          l.referenceNumber.toLowerCase().includes(q),
        ),
      );
    });
  }, [employees, searchQuery, getLettersForEmployee]);

  const filteredLetters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedLetters.filter((item) => {
      if (typeFilter !== "ALL" && (item.letterType || "EMPLOYEE") !== typeFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.candidateName.toLowerCase().includes(q) ||
        item.referenceNumber.toLowerCase().includes(q) ||
        item.designation.toLowerCase().includes(q) ||
        item.reportingManager.toLowerCase().includes(q) ||
        item.duration.toLowerCase().includes(q)
      );
    });
  }, [savedLetters, typeFilter, statusFilter, searchQuery]);

  const activePrintLetter = printTarget || previewLetter;

  return (
    <div className="space-y-5 page-enter">
      {/* Print-only canvas */}
      {activePrintLetter && (
        <div className="hidden print:block">
          <OfferLetterPreview letter={activePrintLetter} />
        </div>
      )}

      {/* Main Workspace (Hidden on Print) */}
      <div className="print:hidden space-y-5">
        {/* Clean Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="page-heading">HRMS Offer Letters</h1>
            <p className="page-subheading">
              Manage employee offer, internship, promotion, and salary revision letters in one place.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer shadow-xs"
              title="Refresh employees and letters"
            >
              <RotateCw className={`w-3.5 h-3.5 ${employeesLoading ? "animate-spin" : ""}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => navigate("/offer-letters/new")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1752c8] transition cursor-pointer shadow-sm shadow-blue-600/20"
            >
              <Plus className="w-4 h-4" />
              Generate Letter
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

        {/* KPI Stats Cards (Global StatCard) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Employees"
            value={stats.totalEmployees}
            subtext="Active employees in CRM"
            icon={Users}
            color="blue"
            isActive={activeTab === "employees"}
            onClick={() => setActiveTab("employees")}
          />
          <StatCard
            label="Employment Offers"
            value={stats.employeeOffers}
            subtext="Full-time offer letters"
            icon={Briefcase}
            color="emerald"
            isActive={activeTab === "all" && typeFilter === "EMPLOYEE"}
            onClick={() => {
              setActiveTab("all");
              setTypeFilter("EMPLOYEE");
            }}
          />
          <StatCard
            label="Internship Offers"
            value={stats.internOffers}
            subtext="Internship offer letters"
            icon={GraduationCap}
            color="purple"
            isActive={activeTab === "all" && typeFilter === "INTERN"}
            onClick={() => {
              setActiveTab("all");
              setTypeFilter("INTERN");
            }}
          />
          <StatCard
            label="Promotions & Revisions"
            value={stats.promotionsAndRevisions}
            subtext="Role & salary updates"
            icon={TrendingUp}
            color="sky"
            isActive={
              activeTab === "all" &&
              (typeFilter === "PROMOTION" || typeFilter === "SALARY_REVISION")
            }
            onClick={() => {
              setActiveTab("all");
              setTypeFilter("PROMOTION");
            }}
          />
        </div>

        {/* Main Content Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Toolbar */}
          <div className="p-4 border-b border-slate-100 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Segmented Tabs */}
              <div className="inline-flex rounded-xl bg-slate-100 p-1 self-start">
                <button
                  type="button"
                  onClick={() => setActiveTab("employees")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    activeTab === "employees"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  Employees Matrix
                  <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                    {employees.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("all")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    activeTab === "all"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  All Letters
                  <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                    {savedLetters.length}
                  </span>
                </button>
              </div>

              {/* Search */}
              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    activeTab === "employees"
                      ? "Search employee, role, or ref no..."
                      : "Search candidate, ref no, designation..."
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white transition"
                />
              </div>
            </div>

            {/* Secondary Filters for All Letters Tab */}
            {activeTab === "all" && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    ["ALL", "EMPLOYEE", "INTERN", "PROMOTION", "SALARY_REVISION"] as const
                  ).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setTypeFilter(cat)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                        typeFilter === cat
                          ? "bg-[#1d61e7] text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {cat === "ALL" ? "All Types" : OFFER_TYPE_CONFIG[cat].label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {(["ALL", "DRAFT", "ISSUED", "ACCEPTED", "DECLINED"] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                          statusFilter === st
                            ? "bg-blue-50 text-[#1d61e7] border border-blue-200"
                            : "text-slate-500 hover:bg-slate-100 border border-transparent"
                        }`}
                      >
                        {st === "ALL" ? "All Status" : OFFER_STATUS_CONFIG[st].label}
                      </button>
                    ),
                  )}
                </div>
              </div>
            )}
          </div>

          {/* VIEW 1: EMPLOYEES MATRIX */}
          {activeTab === "employees" && (
            <>
              {employeesLoading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-[#1d61e7]" />
                  <p className="text-xs font-medium">Loading employees...</p>
                </div>
              ) : filteredEmployees.length === 0 ? (
                <div className="py-16 px-4 text-center space-y-3">
                  <Users className="w-8 h-8 text-slate-300 mx-auto" />
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {employees.length === 0
                        ? "No active employees found"
                        : "No employees match your search"}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      You can still generate letters for external candidates anytime.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate("/offer-letters/new")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1752c8] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Generate Letter
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 uppercase text-[11px] font-bold tracking-wider">
                        <th className="py-3 px-4 min-w-[210px]">Employee</th>
                        {LETTER_COLUMNS.map((col) => (
                          <th key={col.type} className="py-3 px-3 min-w-[168px]">
                            <span className="inline-flex items-center gap-1.5 text-slate-700">
                              <span
                                className={`h-2 w-2 rounded-full ${col.dotColor}`}
                              />
                              {col.shortTitle}
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredEmployees.map((emp) => {
                        const initials = emp.name
                          .split(" ")
                          .map((p) => p[0])
                          .filter(Boolean)
                          .slice(0, 2)
                          .join("")
                          .toUpperCase();

                        return (
                          <tr
                            key={emp.id}
                            className="hover:bg-slate-50/60 transition-colors"
                          >
                            {/* Employee Info */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div className="h-9 w-9 rounded-full bg-[#1d61e7]/10 text-[#1d61e7] font-bold text-xs flex items-center justify-center shrink-0">
                                  {initials || "E"}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 truncate">
                                    {emp.name}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {emp.roleName
                                      ? roleLabel(emp.roleName)
                                      : emp.email}
                                  </p>
                                </div>
                              </div>
                            </td>

                            {/* 4 Letter Type Cells */}
                            {LETTER_COLUMNS.map((col) => {
                              const matches = getLettersForEmployee(emp, col.type);
                              const latest = matches[0];

                              return (
                                <td key={col.type} className="py-3 px-3">
                                  {latest ? (
                                    <div className="group flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 shadow-2xs hover:border-slate-300 transition">
                                      <button
                                        type="button"
                                        onClick={() => setPreviewLetter(latest)}
                                        className="min-w-0 text-left flex-1 cursor-pointer"
                                        title={`Preview ${latest.referenceNumber}`}
                                      >
                                        <div className="flex items-center gap-1.5">
                                          <span
                                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                              OFFER_STATUS_CONFIG[latest.status].dotClass
                                            }`}
                                          />
                                          <span className="font-mono text-[11px] font-semibold text-slate-800 truncate">
                                            {latest.referenceNumber}
                                          </span>
                                        </div>
                                        <div className="text-[10px] text-slate-500 truncate mt-0.5">
                                          {OFFER_STATUS_CONFIG[latest.status].label}
                                          {matches.length > 1
                                            ? ` • +${matches.length - 1} more`
                                            : ""}
                                        </div>
                                      </button>

                                      <div className="flex items-center gap-0.5 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            navigate(
                                              `/offer-letters/new?id=${encodeURIComponent(latest.id)}`,
                                            )
                                          }
                                          className="p-1 rounded-md text-slate-400 hover:text-[#1d61e7] hover:bg-blue-50 transition cursor-pointer"
                                          title="Edit"
                                        >
                                          <Edit3 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handlePrintRecord(latest)}
                                          className="p-1 rounded-md text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                                          title="Print / PDF"
                                        >
                                          <Printer className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            navigate(
                                              `/offer-letters/new?type=${col.type}&employeeId=${emp.id}`,
                                            )
                                          }
                                          className="p-1 rounded-md text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition cursor-pointer"
                                          title={`Issue new ${col.shortTitle}`}
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        navigate(
                                          `/offer-letters/new?type=${col.type}&employeeId=${emp.id}`,
                                        )
                                      }
                                      className={`inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[11px] font-medium text-slate-500 transition cursor-pointer ${col.hoverClass}`}
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      Generate
                                    </button>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* VIEW 2: ALL GENERATED LETTERS */}
          {activeTab === "all" && (
            <>
              {filteredLetters.length === 0 ? (
                <div className="py-16 px-4 text-center space-y-3">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                    <ScrollText className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {savedLetters.length === 0
                        ? "No letters generated yet"
                        : "No letters match your filter"}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {savedLetters.length === 0
                        ? "Generate a letter from the Employees Matrix or load sample data."
                        : "Try clearing your search or switching filters."}
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => navigate("/offer-letters/new")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1752c8] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Generate Letter
                    </button>
                    {savedLetters.length === 0 && (
                      <button
                        type="button"
                        onClick={handleLoadDemoSamples}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        Load Sample Offers
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 uppercase text-[11px] font-bold tracking-wider">
                        <th className="py-3 px-4">Reference No</th>
                        <th className="py-3 px-4">Letter Type</th>
                        <th className="py-3 px-4">Candidate / Employee</th>
                        <th className="py-3 px-4">Designation & Mode</th>
                        <th className="py-3 px-4">Effective / Generated</th>
                        <th className="py-3 px-4 text-right">Salary</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLetters.map((item) => {
                        const cat = item.letterType || "EMPLOYEE";
                        const typeMeta = OFFER_TYPE_CONFIG[cat];
                        return (
                          <tr
                            key={item.id}
                            className="hover:bg-slate-50/70 transition-colors"
                          >
                            <td className="py-3 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                              {item.referenceNumber}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${typeMeta.badgeClass}`}
                              >
                                {cat === "INTERN" ? (
                                  <GraduationCap className="w-3 h-3" />
                                ) : cat === "PROMOTION" ? (
                                  <TrendingUp className="w-3 h-3" />
                                ) : cat === "SALARY_REVISION" ? (
                                  <IndianRupee className="w-3 h-3" />
                                ) : (
                                  <Briefcase className="w-3 h-3" />
                                )}
                                {typeMeta.shortLabel}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">
                                {item.candidateName}
                              </div>
                              {item.reportingManager && (
                                <div className="text-[11px] text-slate-500">
                                  Mgr: {item.reportingManager}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-800">
                                {item.designation}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {EMPLOYMENT_WORK_TYPE_LABELS[item.employmentType] ||
                                  item.employmentType}
                                {item.duration ? ` • ${item.duration}` : ""}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="text-slate-800 font-medium">
                                {formatOfferDate(item.joiningDate)}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Gen: {formatOfferDate(item.issueDate)}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatCurrencyAmount(item.salaryAmount, item.currency)}
                              <span className="text-[10px] font-normal text-slate-500">
                                /{item.salaryPeriod === "MONTHLY" ? "mo" : "yr"}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <select
                                value={item.status}
                                onChange={(e) =>
                                  handleStatusChange(
                                    item,
                                    e.target.value as OfferLetterStatus,
                                  )
                                }
                                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold outline-none cursor-pointer ${
                                  OFFER_STATUS_CONFIG[item.status].badgeClass
                                }`}
                              >
                                <option value="DRAFT">Draft</option>
                                <option value="ISSUED">Issued</option>
                                <option value="ACCEPTED">Accepted</option>
                                <option value="DECLINED">Declined</option>
                              </select>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => setPreviewLetter(item)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 transition cursor-pointer"
                                  title="Preview"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigate(
                                      `/offer-letters/new?id=${encodeURIComponent(item.id)}`,
                                    )
                                  }
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#1d61e7] hover:bg-blue-50 transition cursor-pointer"
                                  title="Edit"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePrintRecord(item)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                                  title="Print / PDF"
                                >
                                  <Printer className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDuplicate(item)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                                  title="Duplicate"
                                >
                                  <Copy className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(item.id)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                  title="Delete"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Preview Modal */}
      {previewLetter && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-slate-100 rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 bg-white px-5 py-3.5 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {previewLetter.referenceNumber} — {previewLetter.candidateName}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {OFFER_TYPE_CONFIG[previewLetter.letterType || "EMPLOYEE"].label}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/offer-letters/new?id=${encodeURIComponent(previewLetter.id)}`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintRecord(previewLetter)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1752c8] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewLetter(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto p-5">
              <OfferLetterPreview letter={previewLetter} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
