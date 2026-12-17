import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Banknote,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  FileText,
  IndianRupee,
  Loader2,
  Plus,
  Printer,
  RotateCw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import StatCard from "../../components/ui/StatCard";
import SalarySlipPreview from "./SalarySlipPreview";
import { hasPermission } from "../../components/auth/ProtectedRoute";
import { roleLabel } from "../../lib/users";
import {
  MONTH_OPTIONS,
  SALARY_SLIP_STATUS_CONFIG,
  deleteSalarySlipApi,
  duplicateSalarySlipApi,
  fetchSalarySlipOptions,
  fetchSalarySlipStats,
  fetchEmployeePayrollTracker,
  fetchSalarySlips,
  fetchSalarySlipRequests,
  reviewSalarySlipRequestApi,
  formatMonthYear,
  formatSalaryCurrency,
  formatSlipDate,
  syncSalarySlipLopApi,
  updateSalarySlipStatusApi,
} from "../../lib/salarySlips";
import type {
  MyPayrollTrackerResponse,
  SalarySlipData,
  SalarySlipEmployeeOption,
  SalarySlipStats,
  SalarySlipStatus,
  SalarySlipRequest,
} from "../../types/salarySlip";

const CURRENT_DATE = new Date();
const INITIAL_MONTH = CURRENT_DATE.getMonth() + 1;
const INITIAL_YEAR = CURRENT_DATE.getFullYear();

export default function SalarySlips() {
  const navigate = useNavigate();
  const canCreate = hasPermission("salary_slips.create");
  const canEdit = hasPermission("salary_slips.edit");
  const canDelete = hasPermission("salary_slips.delete");

  const [selectedMonth, setSelectedMonth] = useState<number>(INITIAL_MONTH);
  const [selectedYear, setSelectedYear] = useState<number>(INITIAL_YEAR);

  const [activeTab, setActiveTab] = useState<"employees" | "all" | "requests">("employees");
  const [employees, setEmployees] = useState<SalarySlipEmployeeOption[]>([]);
  const [slips, setSlips] = useState<SalarySlipData[]>([]);
  const [slipRequests, setSlipRequests] = useState<SalarySlipRequest[]>([]);
  const [serverStats, setServerStats] = useState<SalarySlipStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | string | null>(null);

  const [statusFilter, setStatusFilter] = useState<"ALL" | SalarySlipStatus>("ALL");
  const [monthFilter, setMonthFilter] = useState<number | "ALL">("ALL");
  const [yearFilter, setYearFilter] = useState<number | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [previewSlip, setPreviewSlip] = useState<SalarySlipData | null>(null);
  const [printTarget, setPrintTarget] = useState<SalarySlipData | null>(null);
  const [trackedEmployee, setTrackedEmployee] = useState<SalarySlipEmployeeOption | null>(null);
  const [trackedDetails, setTrackedDetails] = useState<MyPayrollTrackerResponse | null>(null);
  const [trackedLoading, setTrackedLoading] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [slipsRes, optionsRes, statsRes, reqRes] = await Promise.all([
        fetchSalarySlips({ limit: 200 }),
        fetchSalarySlipOptions(selectedMonth, selectedYear),
        fetchSalarySlipStats(),
        fetchSalarySlipRequests({ limit: 100 }),
      ]);
      setSlips(slipsRes.data);
      setEmployees(optionsRes.employees);
      setServerStats(statsRes);
      setSlipRequests(reqRes.data);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to load salary slips.",
      );
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, selectedYear, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleDuplicate = async (record: SalarySlipData) => {
    const id = Number(record.id);
    if (!Number.isFinite(id)) return;
    setBusyId(record.id);
    try {
      const cloned = await duplicateSalarySlipApi(id);
      setSlips((prev) => [cloned, ...prev]);
      const statsRes = await fetchSalarySlipStats().catch(() => null);
      if (statsRes) setServerStats(statsRes);
      showToast("success", `Duplicated as ${cloned.slipNumber}.`);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to duplicate salary slip.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (recordId: number | string) => {
    const id = Number(recordId);
    if (!Number.isFinite(id)) return;
    if (!window.confirm("Delete this salary slip?")) return;

    setBusyId(recordId);
    try {
      await deleteSalarySlipApi(id);
      setSlips((prev) => prev.filter((item) => Number(item.id) !== id));
      if (Number(previewSlip?.id) === id) setPreviewSlip(null);
      const statsRes = await fetchSalarySlipStats().catch(() => null);
      if (statsRes) setServerStats(statsRes);
      showToast("success", "Salary slip deleted.");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to delete salary slip.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (
    record: SalarySlipData,
    status: SalarySlipStatus,
  ) => {
    const id = Number(record.id);
    if (!Number.isFinite(id)) return;
    setBusyId(record.id);
    try {
      const updated = await updateSalarySlipStatusApi(id, status);
      setSlips((prev) => prev.map((item) => (Number(item.id) === id ? updated : item)));
      if (Number(previewSlip?.id) === id) setPreviewSlip(updated);
      const statsRes = await fetchSalarySlipStats().catch(() => null);
      if (statsRes) setServerStats(statsRes);
      showToast("success", `Updated status to ${SALARY_SLIP_STATUS_CONFIG[status].label}.`);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to update status.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncSlipLop = async (slipId: number) => {
    setBusyId(slipId);
    try {
      const updated = await syncSalarySlipLopApi(slipId);
      setSlips((prev) => prev.map((item) => (Number(item.id) === slipId ? updated : item)));
      showToast(
        "success",
        `Synced ${updated.slipNumber}: ${updated.lopDays} LOP day(s), Net ${formatSalaryCurrency(updated.netPay, updated.currency)}.`,
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to sync LOP on salary slip.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenEmployeeTracker = async (emp: SalarySlipEmployeeOption) => {
    setTrackedEmployee(emp);
    setTrackedDetails(null);
    setTrackedLoading(true);
    try {
      const details = await fetchEmployeePayrollTracker(emp.id, selectedMonth, selectedYear);
      setTrackedDetails(details);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to load employee payroll breakdown.",
      );
      setTrackedEmployee(null);
    } finally {
      setTrackedLoading(false);
    }
  };

  const handlePrintRecord = (record: SalarySlipData) => {
    setPrintTarget(record);
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  const getSlipForEmployeeAndPeriod = useCallback(
    (emp: SalarySlipEmployeeOption, month: number, year: number): SalarySlipData | undefined => {
      const empEmail = emp.email?.trim().toLowerCase();
      return slips.find((s) => {
        if (s.payMonth !== month || s.payYear !== year) return false;
        if (s.employeeId && s.employeeId === emp.id) return true;
        if (!s.employeeId && empEmail && s.employeeEmail?.trim().toLowerCase() === empEmail) {
          return true;
        }
        return false;
      });
    },
    [slips],
  );

  const yearOptions = useMemo(() => {
    const set = new Set<number>([INITIAL_YEAR, INITIAL_YEAR - 1, INITIAL_YEAR + 1]);
    for (const s of slips) set.add(s.payYear);
    return Array.from(set).sort((a, b) => b - a);
  }, [slips]);

  const stats = useMemo(() => {
    return {
      totalEmployees: employees.length,
      totalSlips: serverStats?.total ?? slips.length,
      issuedAndPaid: (serverStats?.issued ?? 0) + (serverStats?.paid ?? 0),
      totalNetPay: serverStats?.totalNetPay ?? 0,
    };
  }, [employees.length, serverStats, slips.length]);

  const pendingRequestKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const r of slipRequests) {
      if (r.status !== "PENDING") continue;
      const empId = Number(r.employeeId ?? r.employee?.id);
      if (!Number.isFinite(empId)) continue;
      keys.add(`${empId}-${r.payMonth}-${r.payYear}`);
    }
    return keys;
  }, [slipRequests]);

  const hasPendingRequest = useCallback(
    (employeeId: number, month: number, year: number) =>
      pendingRequestKeys.has(`${employeeId}-${month}-${year}`),
    [pendingRequestKeys],
  );

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((emp) => {
      if (
        emp.name.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        (emp.employeeCode && emp.employeeCode.toLowerCase().includes(q)) ||
        (emp.designationTitle && emp.designationTitle.toLowerCase().includes(q)) ||
        (emp.roleName && roleLabel(emp.roleName).toLowerCase().includes(q))
      ) {
        return true;
      }
      const match = getSlipForEmployeeAndPeriod(emp, selectedMonth, selectedYear);
      return Boolean(match && match.slipNumber.toLowerCase().includes(q));
    });
  }, [employees, searchQuery, getSlipForEmployeeAndPeriod, selectedMonth, selectedYear]);

  const filteredSlips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return slips.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (monthFilter !== "ALL" && item.payMonth !== monthFilter) return false;
      if (yearFilter !== "ALL" && item.payYear !== yearFilter) return false;
      if (!q) return true;
      return (
        item.employeeName.toLowerCase().includes(q) ||
        item.slipNumber.toLowerCase().includes(q) ||
        item.designation.toLowerCase().includes(q) ||
        item.employeeCode.toLowerCase().includes(q) ||
        item.departmentName.toLowerCase().includes(q)
      );
    });
  }, [slips, statusFilter, monthFilter, yearFilter, searchQuery]);

  const activePrintSlip = printTarget || previewSlip;

  return (
    <div className="space-y-5 page-enter">
      {/* Print-only canvas */}
      {activePrintSlip && (
        <div className="hidden print:block">
          <SalarySlipPreview slip={activePrintSlip} />
        </div>
      )}

      {/* Main Workspace (Hidden on Print) */}
      <div className="print:hidden space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="page-heading">Payroll & Salary Slips</h1>
            <p className="page-subheading">
              Track employee salaries, leave/LWP deductions, and generate, issue, and print monthly payslips.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer shadow-xs disabled:opacity-60"
            >
              <RotateCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>

            {canCreate && (
              <button
                type="button"
                onClick={() => navigate("/salary-slips/new")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1752c8] transition cursor-pointer shadow-sm shadow-blue-600/20"
              >
                <Plus className="w-4 h-4" />
                Add Salary Slip
              </button>
            )}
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

        {/* KPI Stats Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Active Employees"
            value={stats.totalEmployees}
            subtext="Eligible for monthly payroll"
            icon={Users}
            color="blue"
            isActive={activeTab === "employees"}
            onClick={() => setActiveTab("employees")}
          />
          <StatCard
            label="Generated Slips"
            value={stats.totalSlips}
            subtext="All salary slips in DB"
            icon={Banknote}
            color="purple"
            isActive={activeTab === "all" && statusFilter === "ALL"}
            onClick={() => {
              setActiveTab("all");
              setStatusFilter("ALL");
            }}
          />
          <StatCard
            label="Issued & Paid"
            value={stats.issuedAndPaid}
            subtext="Released to employees"
            icon={CheckCircle2}
            color="emerald"
            isActive={activeTab === "all" && statusFilter === "PAID"}
            onClick={() => {
              setActiveTab("all");
              setStatusFilter("PAID");
            }}
          />
          <StatCard
            label="Total Net Payout"
            value={formatSalaryCurrency(stats.totalNetPay)}
            subtext="Excluding cancelled slips"
            icon={IndianRupee}
            color="sky"
            onClick={() => setActiveTab("all")}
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
                  Employees Payroll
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
                  All Salary Slips
                  <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                    {slips.length}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeTab === "employees" && (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(Number(e.target.value))}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                    >
                      {MONTH_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(Number(e.target.value))}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      activeTab === "employees"
                        ? "Search employee, code, or slip no..."
                        : "Search employee, slip no, designation..."
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white transition"
                  />
                </div>
              </div>
            </div>

            {/* Secondary Filters for All Salary Slips Tab */}
    
        {activeTab === "requests" && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Employee Salary Slip Requests</h2>
                <p className="text-[11px] text-slate-500">Employees request slips here. Create/issue the slip, then mark fulfilled (auto-fulfilled when an issued/paid slip exists for same month).</p>
              </div>
              <button type="button" onClick={() => void loadData()} className="text-xs font-semibold text-[#1d61e7] hover:underline cursor-pointer">Refresh</button>
            </div>
            {slipRequests.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">No salary slip requests.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 uppercase text-[11px] font-bold tracking-wider">
                      <th className="py-3 px-4">Employee</th>
                      <th className="py-3 px-4">Requested Period</th>
                      <th className="py-3 px-4">Requested On</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Message</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {slipRequests.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800">{r.employee?.name || "Employee"}</div>
                          <div className="text-[11px] text-slate-500">{r.employee?.employeeCode || r.employee?.email || ""}</div>
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-800">{formatMonthYear(r.payMonth, r.payYear)}</td>
                        <td className="py-3 px-4 text-slate-600">{formatSlipDate(r.createdAt)}</td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${r.status === 'PENDING' ? 'bg-amber-50 text-amber-700 border-amber-200' : r.status === 'FULFILLED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : r.status === 'REJECTED' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>{r.status}</span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 max-w-[260px] truncate" title={r.reviewNote || r.message || ""}>{r.reviewNote || r.message || "�"}</td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2 justify-end">
                            {r.status === "PENDING" && canCreate && (
                              <button type="button" onClick={() => navigate(`/salary-slips/new?employeeId=${r.employeeId}&month=${r.payMonth}&year=${r.payYear}&requestId=${r.id}`)} className="text-xs font-semibold text-[#1d61e7] hover:underline cursor-pointer">Create Slip</button>
                            )}
                            {r.status === "PENDING" && (canEdit || canCreate) && (
                              <button type="button" onClick={async () => { try { await reviewSalarySlipRequestApi(r.id, { status: "FULFILLED" }); showToast("success", "Request marked fulfilled."); await loadData(); } catch (err) { showToast("error", err instanceof Error ? err.message : "Failed to update request."); } }} className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer">Mark Fulfilled</button>
                            )}
                            {r.status === "PENDING" && (canEdit || canCreate) && (
                              <button type="button" onClick={async () => { const note = window.prompt("Rejection note (optional):") || undefined; try { await reviewSalarySlipRequestApi(r.id, { status: "REJECTED", reviewNote: note }); showToast("success", "Request rejected."); await loadData(); } catch (err) { showToast("error", err instanceof Error ? err.message : "Failed to reject request."); } }} className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer">Reject</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        {activeTab === "all" && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={monthFilter}
                    onChange={(e) =>
                      setMonthFilter(e.target.value === "ALL" ? "ALL" : Number(e.target.value))
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 outline-none"
                  >
                    <option value="ALL">All Months</option>
                    {MONTH_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={yearFilter}
                    onChange={(e) =>
                      setYearFilter(e.target.value === "ALL" ? "ALL" : Number(e.target.value))
                    }
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 outline-none"
                  >
                    <option value="ALL">All Years</option>
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {(["ALL", "DRAFT", "ISSUED", "PAID", "CANCELLED"] as const).map((st) => (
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
                      {st === "ALL" ? "All Status" : SALARY_SLIP_STATUS_CONFIG[st].label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* VIEW 1: EMPLOYEES PAYROLL MATRIX */}
          {activeTab === "employees" && (
            <>
              {loading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-[#1d61e7]" />
                  <p className="text-xs font-medium">Loading employees and salary slips...</p>
                </div>
              ) : filteredEmployees.length === 0 ? (
                <div className="py-16 px-4 text-center space-y-3">
                  <Users className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800">
                    {employees.length === 0
                      ? "No active employees found"
                      : "No employees match your search"}
                  </p>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => navigate("/salary-slips/new")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1752c8] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Salary Slip
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 uppercase text-[11px] font-bold tracking-wider">
                        <th className="py-3 px-4 min-w-[210px]">Employee</th>
                        <th className="py-3 px-4">Code & Department</th>
                        <th className="py-3 px-4 text-right">Base Salary</th>
                        <th className="py-3 px-4">Payable / LOP</th>
                        <th className="py-3 px-4 text-right">Est. Net Pay</th>
                        <th className="py-3 px-4 min-w-[240px]">
                          {formatMonthYear(selectedMonth, selectedYear)} Slip
                        </th>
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
                        const slip = getSlipForEmployeeAndPeriod(
                          emp,
                          selectedMonth,
                          selectedYear,
                        );
                        const requested = hasPendingRequest(emp.id, selectedMonth, selectedYear);

                        return (
                          <tr
                            key={emp.id}
                            className="hover:bg-slate-50/60 transition-colors"
                          >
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
                                    {emp.designationTitle ||
                                      (emp.roleName ? roleLabel(emp.roleName) : emp.email)}
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="py-3 px-4">
                              <div className="font-mono text-[11px] font-semibold text-slate-700">
                                {emp.employeeCode || "—"}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {emp.departmentName || "—"}
                              </div>
                            </td>

                            <td className="py-3 px-4 text-right font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                              {emp.salary ? formatSalaryCurrency(emp.salary) : "—"}
                            </td>

                            <td className="py-3 px-4 whitespace-nowrap">
                              {emp.payrollSummary ? (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="space-y-0.5">
                                    <div className="font-semibold text-slate-800">
                                      {emp.payrollSummary.paidDays} / {emp.payrollSummary.totalDays} days
                                    </div>
                                    {emp.payrollSummary.lopDays > 0 ? (
                                      <div className="text-[11px] font-semibold text-rose-600">
                                        {emp.payrollSummary.lopDays} LOP (−
                                        {formatSalaryCurrency(emp.payrollSummary.lopDeduction)})
                                      </div>
                                    ) : (
                                      <div className="text-[11px] text-emerald-600">0 LOP</div>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => void handleOpenEmployeeTracker(emp)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-[#1d61e7] transition cursor-pointer"
                                    title="Track leave quota, LWP & salary breakdown"
                                  >
                                    <Eye className="w-3 h-3" />
                                    Track
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400">—</span>
                              )}
                            </td>

                            <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                              {emp.salary && emp.payrollSummary
                                ? formatSalaryCurrency(emp.payrollSummary.estimatedNetPay)
                                : "—"}
                            </td>

                            <td className="py-3 px-4">
                              {slip ? (
                                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-2xs">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewSlip(slip)}
                                    className="min-w-0 text-left flex-1 cursor-pointer"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                          SALARY_SLIP_STATUS_CONFIG[slip.status].dotClass
                                        }`}
                                      />
                                      <span className="font-mono text-[11px] font-semibold text-slate-800 truncate">
                                        {slip.slipNumber}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-500 mt-0.5">
                                      {SALARY_SLIP_STATUS_CONFIG[slip.status].label} �?� Net{" "}
                                      <strong className="text-slate-700">
                                        {formatSalaryCurrency(slip.netPay, slip.currency)}
                                      </strong>
                                    </div>
                                    {requested && (
                                      <div className="mt-1">
                                        <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                                          Requested
                                        </span>
                                      </div>
                                    )}
                                  </button>

                                  <div className="flex items-center gap-0.5 shrink-0">
                                    {canEdit && slip.status === "DRAFT" && (
                                      <button
                                        type="button"
                                        disabled={busyId === slip.id}
                                        onClick={() => void handleSyncSlipLop(Number(slip.id))}
                                        className="p-1 rounded-md text-slate-400 hover:text-amber-700 hover:bg-amber-50 transition cursor-pointer disabled:opacity-50"
                                        title="Recalculate LOP & days from latest leaves/attendance"
                                      >
                                        <RotateCw className={`w-3.5 h-3.5 ${busyId === slip.id ? "animate-spin" : ""}`} />
                                      </button>
                                    )}
                                    {canEdit && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          navigate(
                                            `/salary-slips/${encodeURIComponent(String(slip.id))}/edit`,
                                          )
                                        }
                                        className="p-1 rounded-md text-slate-400 hover:text-[#1d61e7] hover:bg-blue-50 transition cursor-pointer"
                                        title="Edit"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handlePrintRecord(slip)}
                                      className="p-1 rounded-md text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                                      title="Print / PDF"
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                    </button>
                                    {canCreate && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          navigate(
                                            `/salary-slips/new?employeeId=${emp.id}&month=${selectedMonth}&year=${selectedYear}`,
                                          )
                                        }
                                        className="p-1 rounded-md text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition cursor-pointer"
                                        title={`Generate new slip for ${emp.name}`}
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ) : canCreate ? (
                                <div className="flex items-center gap-2 flex-wrap">
                                  {requested && (
                                    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                                      Requested
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      navigate(
                                        `/salary-slips/new?employeeId=${emp.id}&month=${selectedMonth}&year=${selectedYear}`,
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:border-blue-300 hover:bg-blue-50/60 hover:text-[#1d61e7] transition cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    Generate Slip
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400">—</span>
                              )}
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

          {/* VIEW 2: ALL SALARY SLIPS */}
          {activeTab === "all" && (
            <>
              {loading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-[#1d61e7]" />
                  <p className="text-xs font-medium">Loading salary slips...</p>
                </div>
              ) : filteredSlips.length === 0 ? (
                <div className="py-16 px-4 text-center space-y-3">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                    <Banknote className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {slips.length === 0
                        ? "No salary slips generated yet"
                        : "No salary slips match your filter"}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {slips.length === 0
                        ? "Add a salary slip for an employee to persist it in the database."
                        : "Try clearing your search or switching filters."}
                    </p>
                  </div>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => navigate("/salary-slips/new")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1752c8] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Salary Slip
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 uppercase text-[11px] font-bold tracking-wider">
                        <th className="py-3 px-4">Slip No</th>
                        <th className="py-3 px-4">Pay Period</th>
                        <th className="py-3 px-4">Employee</th>
                        <th className="py-3 px-4">Paid / LOP Days</th>
                        <th className="py-3 px-4 text-right">Gross</th>
                        <th className="py-3 px-4 text-right">Deductions</th>
                        <th className="py-3 px-4 text-right">Net Pay</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredSlips.map((item) => {
                        const isBusy = busyId === item.id;
                        return (
                          <tr
                            key={item.id}
                            className="hover:bg-slate-50/70 transition-colors"
                          >
                            <td className="py-3 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                              {item.slipNumber}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-semibold text-slate-800">
                                {formatMonthYear(item.payMonth, item.payYear)}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Issued: {formatSlipDate(item.issueDate)}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">
                                {item.employeeName}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {item.designation}
                                {item.employeeCode ? ` • ${item.employeeCode}` : ""}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                              {item.paidDays} / {item.totalDays} days
                              {Number(item.lopDays) > 0 && (
                                <span className="text-rose-600 ml-1">
                                  ({item.lopDays} LOP)
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums text-slate-700 whitespace-nowrap">
                              {formatSalaryCurrency(item.grossEarnings, item.currency)}
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums text-rose-600 whitespace-nowrap">
                              {formatSalaryCurrency(item.totalDeductions, item.currency)}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatSalaryCurrency(item.netPay, item.currency)}
                            </td>
                            <td className="py-3 px-4">
                              <select
                                value={item.status}
                                disabled={!canEdit || isBusy}
                                onChange={(e) =>
                                  void handleStatusChange(
                                    item,
                                    e.target.value as SalarySlipStatus,
                                  )
                                }
                                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold outline-none cursor-pointer disabled:opacity-60 ${
                                  SALARY_SLIP_STATUS_CONFIG[item.status].badgeClass
                                }`}
                              >
                                <option value="DRAFT">Draft</option>
                                <option value="ISSUED">Issued</option>
                                <option value="PAID">Paid</option>
                                <option value="CANCELLED">Cancelled</option>
                              </select>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => setPreviewSlip(item)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 transition cursor-pointer"
                                  title="Preview"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      navigate(
                                        `/salary-slips/${encodeURIComponent(String(item.id))}/edit`,
                                      )
                                    }
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-[#1d61e7] hover:bg-blue-50 transition cursor-pointer"
                                    title="Edit"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handlePrintRecord(item)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                                  title="Print / PDF"
                                >
                                  <Printer className="w-4 h-4" />
                                </button>
                                {canCreate && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleDuplicate(item)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer disabled:opacity-50"
                                    title="Duplicate"
                                  >
                                    <Copy className="w-4 h-4" />
                                  </button>
                                )}
                                {canDelete && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleDelete(item.id)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
                                    title="Delete"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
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

      {/* Employee Payroll Breakdown Modal (Admin Tracking) */}
      {trackedEmployee && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-slate-50/70">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {trackedEmployee.name} — {formatMonthYear(selectedMonth, selectedYear)} Payroll Breakdown
                </h3>
                <p className="text-[11px] text-slate-500">
                  {trackedEmployee.employeeCode ? `${trackedEmployee.employeeCode} • ` : ""}
                  {trackedEmployee.designationTitle || trackedEmployee.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTrackedEmployee(null);
                  setTrackedDetails(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {trackedLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-[#1d61e7]" />
                  <span>Loading payroll breakdown...</span>
                </div>
              ) : trackedDetails ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                      <div className="text-[10px] font-semibold uppercase text-slate-500">Base Salary</div>
                      <div className="text-sm font-bold text-slate-900 mt-1">
                        {trackedDetails.employee.salary
                          ? formatSalaryCurrency(trackedDetails.employee.salary)
                          : "Not Set"}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {formatSalaryCurrency(trackedDetails.payroll.perDayRate ?? 0)}/day
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                      <div className="text-[10px] font-semibold uppercase text-slate-500">Payable Days</div>
                      <div className="text-sm font-bold text-slate-900 mt-1">
                        {trackedDetails.payroll.paidDays} / {trackedDetails.payroll.totalDays}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {trackedDetails.payroll.lopDays} LOP day(s)
                      </div>
                    </div>
                    <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                      <div className="text-[10px] font-semibold uppercase text-rose-700">LOP Deduction</div>
                      <div className="text-sm font-bold text-rose-700 mt-1">
                        −{formatSalaryCurrency(trackedDetails.payroll.lopDeduction ?? 0)}
                      </div>
                      <div className="text-[10px] text-rose-600 mt-0.5">
                        LWP {trackedDetails.payroll.lwpLeaveDays ?? 0}d • Abs {trackedDetails.payroll.absentDays ?? 0}d • Half {trackedDetails.payroll.halfDays ?? 0}d
                      </div>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                      <div className="text-[10px] font-semibold uppercase text-emerald-700">Est. Net Pay</div>
                      <div className="text-sm font-bold text-emerald-800 mt-1">
                        {trackedDetails.employee.salary
                          ? formatSalaryCurrency(trackedDetails.payroll.estimatedNetPay ?? 0)
                          : "—"}
                      </div>
                      {(trackedDetails.payroll.pendingLwpDays ?? 0) > 0 && (
                        <div className="text-[10px] text-amber-700 mt-0.5">
                          +{trackedDetails.payroll.pendingLwpDays}d pending LWP
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Leave Quota Summary */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">
                      Leave Quota Status ({formatMonthYear(selectedMonth, selectedYear)})
                    </div>
                    <div className="divide-y divide-slate-100">
                      {(trackedDetails.leaveStats?.policies ?? []).map((p) => (
                        <div key={p.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-slate-800">{p.name}</span>{" "}
                            <span className="text-[10px] text-slate-500">
                              ({p.activePeriodLabel || p.periodLabel})
                            </span>
                          </div>
                          <div className="text-right">
                            {p.isPaid ? (
                              <span className={p.remainingDays <= 0 && p.quota > 0 ? "text-rose-600 font-semibold" : "text-slate-700 font-semibold"}>
                                {p.usedDays}/{p.quota} used • {p.remainingDays} left
                                {p.lwpDays && p.lwpDays > 0 ? ` (+${p.lwpDays} LWP)` : ""}
                              </span>
                            ) : (
                              <span className="text-slate-500">Unpaid ({p.lwpDays ?? 0}d)</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Day-by-Day Impact Events */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-bold text-slate-800">
                      Leave & Attendance Salary Impact Events
                    </div>
                    {!trackedDetails.payroll.breakdown || trackedDetails.payroll.breakdown.length === 0 ? (
                      <div className="px-4 py-6 text-center text-slate-500">
                        No LWP leaves, absences, or half-days recorded this month.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {trackedDetails.payroll.breakdown.map((ev, i) => (
                          <div key={`${ev.date}-${i}`} className="px-4 py-2.5 flex items-center justify-between gap-2">
                            <div>
                              <div className="font-semibold text-slate-800">{ev.label}</div>
                              <div className="text-[11px] text-slate-500">
                                {ev.endDate && ev.endDate !== ev.date
                                  ? `${formatSlipDate(ev.date)} to ${formatSlipDate(ev.endDate)}`
                                  : formatSlipDate(ev.date)}{" "}
                                • {ev.days} day(s)
                              </div>
                            </div>
                            <div className="font-semibold tabular-nums">
                              {ev.type === "PAID_LEAVE" ? (
                                <span className="text-emerald-700">Paid (₹0)</span>
                              ) : (
                                <span className={ev.type === "PENDING_LWP" ? "text-amber-700" : "text-rose-600"}>
                                  −{formatSalaryCurrency(ev.impactAmount)}
                                  {ev.type === "PENDING_LWP" ? " (Pending)" : ""}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2">
              {canCreate && (
                <button
                  type="button"
                  onClick={() => {
                    const empId = trackedEmployee.id;
                    setTrackedEmployee(null);
                    navigate(`/salary-slips/new?employeeId=${empId}&month=${selectedMonth}&year=${selectedYear}`);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1752c8] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Generate / Edit Slip
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setTrackedEmployee(null);
                  setTrackedDetails(null);
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewSlip && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-slate-100 rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 bg-white px-5 py-3.5 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {previewSlip.slipNumber} — {previewSlip.employeeName}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {formatMonthYear(previewSlip.payMonth, previewSlip.payYear)} • Net{" "}
                  {formatSalaryCurrency(previewSlip.netPay, previewSlip.currency)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/salary-slips/${encodeURIComponent(String(previewSlip.id))}/edit`,
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handlePrintRecord(previewSlip)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1752c8] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewSlip(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto p-5">
              <SalarySlipPreview slip={previewSlip} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
