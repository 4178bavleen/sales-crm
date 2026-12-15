import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Banknote,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  Printer,
  RotateCw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import SalarySlipPreview from "./SalarySlipPreview";
import { useSession } from "../../lib/useSession";
import { roleLabel } from "../../lib/users";
import {
  MONTH_OPTIONS,
  PAYMENT_METHOD_LABELS,
  SALARY_SLIP_STATUS_CONFIG,
  amountInWordsINR,
  applyLopDeductionToItems,
  computeSlipTotals,
  createDefaultSalarySlip,
  createSampleSalarySlip,
  createSalarySlipApi,
  createUid,
  defaultItemsForSalary,
  extractSalaryDesignationLabels,
  fetchEmployeeAttendanceSummaryForSlip,
  fetchSalarySlipById,
  fetchSalarySlipOptions,
  formatSalaryCurrency,
  monthPeriodStrings,
  updateSalarySlipApi,
} from "../../lib/salarySlips";
import type {
  SalaryPaymentMethod,
  SalarySlipData,
  SalarySlipEmployeeOption,
  SalarySlipItem,
  SalarySlipItemType,
  SalarySlipStatus,
} from "../../types/salarySlip";

const INITIAL_YEAR = new Date().getFullYear();

export default function AddSalarySlip() {
  const navigate = useNavigate();
  const { id: routeId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const session = useSession();

  const editId = routeId || searchParams.get("id");
  const employeeIdParam = searchParams.get("employeeId");
  const monthParam = searchParams.get("month") ? Number(searchParams.get("month")) : undefined;
  const yearParam = searchParams.get("year") ? Number(searchParams.get("year")) : undefined;

  const [slip, setSlip] = useState<SalarySlipData>(() =>
    createDefaultSalarySlip(
      session?.user?.name ? "Auth. Signatory" : "Auth. Signatory",
      undefined,
      monthParam,
      yearParam,
    ),
  );

  const [employees, setEmployees] = useState<SalarySlipEmployeeOption[]>([]);
  const [departments, setDepartments] = useState<Array<{ id: number; name: string }>>([]);
  const [designationOptions, setDesignationOptions] = useState<string[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [syncingAttendance, setSyncingAttendance] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customDesignationMode, setCustomDesignationMode] = useState(false);
  const [customDepartmentMode, setCustomDepartmentMode] = useState(false);

  const [showLetterheadEdit, setShowLetterheadEdit] = useState(false);
  const [previewZoom, setPreviewZoom] = useState<85 | 95 | 100>(95);
  const justSavedIdRef = useRef<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(
      () => {
        setToast((prev) => (prev?.message === message ? null : prev));
      },
      type === "error" ? 6000 : 3500,
    );
  }, []);

  const syncAttendanceDays = useCallback(
    async (employeeId: number, month: number, year: number) => {
      setSyncingAttendance(true);
      try {
        const summary = await fetchEmployeeAttendanceSummaryForSlip(employeeId, month, year);
        setSlip((prev) => {
          const earningsSum = prev.items
            .filter((i) => i.type === "EARNING")
            .reduce((acc, i) => acc + (Number(i.amount) || 0), 0);
          const baseSalary =
            summary.monthlySalary && summary.monthlySalary > 0
              ? summary.monthlySalary
              : earningsSum;
          const computedLopDeduction =
            summary.lopDays > 0 && summary.totalDays > 0 && baseSalary > 0
              ? Math.round((baseSalary / summary.totalDays) * summary.lopDays * 100) / 100
              : 0;
          const nextItems = applyLopDeductionToItems(
            prev.items,
            summary.lopDays,
            computedLopDeduction,
          );
          const nextTotals = computeSlipTotals(nextItems);
          return {
            ...prev,
            totalDays: summary.totalDays,
            paidDays: summary.paidDays,
            lopDays: summary.lopDays,
            items: nextItems,
            ...nextTotals,
          };
        });
      } catch {
        // Keep manual days if attendance lookup fails
      } finally {
        setSyncingAttendance(false);
      }
    },
    [],
  );

  const applyEmployeeSnapshot = useCallback(
    async (emp: SalarySlipEmployeeOption, month: number, year: number, updateSalaryItems: boolean) => {
      setCustomDesignationMode(false);
      setCustomDepartmentMode(false);
      setSlip((prev) => {
        const nextItems = updateSalaryItems
          ? defaultItemsForSalary(emp.salary && emp.salary > 0 ? emp.salary : 0)
          : prev.items;
        const totals = computeSlipTotals(nextItems);
        return {
          ...prev,
          employeeId: emp.id,
          employeeName: emp.name,
          employeeEmail: emp.email || "",
          employeeCode: emp.employeeCode || "",
          fatherName: emp.fatherName || "",
          dateOfBirth: emp.dateOfBirth ? emp.dateOfBirth.slice(0, 10) : "",
          departmentId: emp.departmentId ?? null,
          departmentName: emp.departmentName || "",
          designationId: emp.designationId ?? null,
          designation:
            emp.designationTitle ||
            (emp.roleName ? roleLabel(emp.roleName) : ""),
          joiningDate: emp.joiningDate ? emp.joiningDate.slice(0, 10) : "",
          panNumber: emp.panNumber || "",
          bankName: emp.bankName || "",
          bankAccountNumber: emp.bankAccountNumber || "",
          bankIfscCode: emp.bankIfscCode || "",
          items: nextItems,
          grossEarnings: totals.grossEarnings,
          totalDeductions: totals.totalDeductions,
          netPay: totals.netPay,
        };
      });

      await syncAttendanceDays(emp.id, month, year);
    },
    [syncAttendanceDays],
  );

  useEffect(() => {
    if (editId && justSavedIdRef.current === editId) {
      justSavedIdRef.current = null;
      return;
    }

    let active = true;
    async function load() {
      setLoadingInitial(true);
      try {
        const [options, existingRecord] = await Promise.all([
          fetchSalarySlipOptions(monthParam, yearParam),
          editId && Number.isFinite(Number(editId))
            ? fetchSalarySlipById(Number(editId))
            : Promise.resolve(null),
        ]);

        if (!active) return;
        setEmployees(options.employees);
        setDepartments(options.departments);
        setDesignationOptions(extractSalaryDesignationLabels(options, options.employees));

        if (existingRecord) {
          setSlip(existingRecord);
        } else {
          if (options.nextSlipNumber) {
            setSlip((prev) => ({
              ...prev,
              slipNumber: options.nextSlipNumber,
            }));
          }

          if (employeeIdParam) {
            const targetId = Number(employeeIdParam);
            const match = options.employees.find((e) => e.id === targetId);
            if (match) {
              await applyEmployeeSnapshot(
                match,
                monthParam ?? new Date().getMonth() + 1,
                yearParam ?? new Date().getFullYear(),
                true,
              );
            }
          }
        }
      } catch (err) {
        if (active) {
          showToast(
            "error",
            err instanceof Error ? err.message : "Failed to load salary slip data.",
          );
        }
      } finally {
        if (active) setLoadingInitial(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [editId, employeeIdParam, monthParam, yearParam, applyEmployeeSnapshot, showToast]);

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === slip.employeeId) ?? null,
    [employees, slip.employeeId],
  );

  const totals = useMemo(() => computeSlipTotals(slip.items), [slip.items]);
  const earnings = useMemo(
    () => slip.items.filter((i) => i.type === "EARNING"),
    [slip.items],
  );
  const deductions = useMemo(
    () => slip.items.filter((i) => i.type === "DEDUCTION"),
    [slip.items],
  );

  const updateField = <K extends keyof SalarySlipData>(key: K, value: SalarySlipData[K]) => {
    setSlip((prev) => ({ ...prev, [key]: value }));
  };

  const handleMonthOrYearChange = async (nextMonth: number, nextYear: number) => {
    const { periodStart, periodEnd, daysInMonth } = monthPeriodStrings(nextMonth, nextYear);
    setSlip((prev) => ({
      ...prev,
      payMonth: nextMonth,
      payYear: nextYear,
      periodStart,
      periodEnd,
      totalDays: daysInMonth,
      paidDays: Math.max(0, daysInMonth - (Number(prev.lopDays) || 0)),
    }));

    if (!editId && !slip.id) {
      try {
        const opts = await fetchSalarySlipOptions(nextMonth, nextYear);
        if (opts.nextSlipNumber) {
          setSlip((prev) => ({ ...prev, slipNumber: opts.nextSlipNumber }));
        }
      } catch {
        // ignore ref refresh error
      }
    }

    if (slip.employeeId) {
      await syncAttendanceDays(slip.employeeId, nextMonth, nextYear);
    }
  };

  const handleSelectEmployee = async (employeeIdStr: string) => {
    if (!employeeIdStr) {
      updateField("employeeId", null);
      return;
    }
    const empId = Number(employeeIdStr);
    const emp = employees.find((e) => e.id === empId);
    if (!emp) return;
    await applyEmployeeSnapshot(emp, slip.payMonth, slip.payYear, !editId && !slip.id);
  };

  const handleItemChange = (
    itemId: number | string,
    patch: Partial<Pick<SalarySlipItem, "label" | "scale" | "amount">>,
  ) => {
    setSlip((prev) => {
      const nextItems = prev.items.map((item) =>
        item.id === itemId ? { ...item, ...patch } : item,
      );
      const nextTotals = computeSlipTotals(nextItems);
      return {
        ...prev,
        items: nextItems,
        ...nextTotals,
      };
    });
  };

  const handleAddItem = (type: SalarySlipItemType) => {
    setSlip((prev) => {
      const nextItems = [
        ...prev.items,
        {
          id: createUid(type === "EARNING" ? "earn" : "ded"),
          type,
          label: type === "EARNING" ? "Other Allowance" : "Other Deduction",
          scale: type === "EARNING" ? "0" : "NA",
          amount: 0,
        },
      ];
      return { ...prev, items: nextItems };
    });
  };

  const handleRemoveItem = (itemId: number | string) => {
    setSlip((prev) => {
      const nextItems = prev.items.filter((item) => item.id !== itemId);
      const nextTotals = computeSlipTotals(nextItems);
      return {
        ...prev,
        items: nextItems,
        ...nextTotals,
      };
    });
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

  const handleSave = async (targetStatus?: SalarySlipStatus, goToList = false) => {
    if (!slip.slipNumber.trim()) {
      showToast("error", "Please enter a Slip Number.");
      return;
    }
    if (!slip.employeeName.trim()) {
      showToast("error", "Please enter or select an Employee.");
      return;
    }
    if (!slip.designation.trim()) {
      showToast("error", "Please select or enter a Designation.");
      return;
    }
    const validItems = slip.items.filter((i) => i.label.trim());
    if (validItems.length === 0) {
      showToast("error", "Please add at least one earning or deduction item.");
      return;
    }

    const toSave: SalarySlipData = {
      ...slip,
      status: targetStatus ?? slip.status,
      items: validItems,
      ...totals,
    };

    setSaving(true);
    try {
      const existingNumericId = Number(slip.id);
      const saved =
        slip.id && Number.isFinite(existingNumericId) && existingNumericId > 0
          ? await updateSalarySlipApi(existingNumericId, toSave)
          : await createSalarySlipApi(toSave);

      setSlip(saved);
      showToast("success", `Saved ${saved.slipNumber} to database.`);

      if (goToList) {
        navigate("/salary-slips");
      } else if (!editId && saved.id) {
        justSavedIdRef.current = String(saved.id);
        navigate(`/salary-slips/${saved.id}/edit`, { replace: true });
      }
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to save salary slip.",
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  };

  const handleLoadSample = () => {
    const sample = createSampleSalarySlip(
      "Auth. Signatory",
      editId || slip.id ? slip.slipNumber : slip.slipNumber,
      slip.payMonth,
      slip.payYear,
    );
    setSlip((prev) => ({
      ...sample,
      id: prev.id,
      signatureDataUrl: prev.signatureDataUrl,
    }));
    showToast("success", "Loaded sample salary slip.");
  };

  const isCustomDesignation =
    customDesignationMode ||
    (Boolean(slip.designation) && !designationOptions.includes(slip.designation));

  const isCustomDepartment =
    customDepartmentMode ||
    (Boolean(slip.departmentName) &&
      !(slip.departmentId != null && departments.some((d) => d.id === slip.departmentId)));

  const yearChoices = [INITIAL_YEAR - 1, INITIAL_YEAR, INITIAL_YEAR + 1];

  return (
    <div className="space-y-5 page-enter">
      {/* Top Action Bar (Hidden on Print) */}
      <div className="print:hidden space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-2xl border border-slate-200 px-5 py-4 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate("/salary-slips")}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition cursor-pointer shrink-0"
              title="Back to All Salary Slips"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900 tracking-tight truncate">
                  {editId ? "Edit Salary Slip" : "Add Salary Slip"}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    SALARY_SLIP_STATUS_CONFIG[slip.status].badgeClass
                  }`}
                >
                  {SALARY_SLIP_STATUS_CONFIG[slip.status].label}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Official Vibrantick Infotech Solutions payslip • live preview updates as you edit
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
              disabled={saving || loadingInitial}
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
              disabled={saving || loadingInitial}
              onClick={() => void handleSave("ISSUED")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 transition cursor-pointer shadow-xs disabled:opacity-60"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Save & Issue
            </button>

            <button
              type="button"
              disabled={saving || loadingInitial}
              onClick={() => void handleSave("PAID", true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer shadow-xs disabled:opacity-60"
            >
              <Banknote className="w-3.5 h-3.5" />
              Mark Paid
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
      {loadingInitial && (editId || employeeIdParam) ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-7 h-7 animate-spin text-[#1d61e7]" />
          <p className="text-xs font-semibold">
            {editId
              ? "Loading salary slip from database..."
              : "Fetching employee details..."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Structured Form */}
          <div className="xl:col-span-5 space-y-4 print:hidden">
            {/* Card 1: Pay Period & Reference */}
            <SectionCard
              title="1. Pay Period & Slip Reference"
              subtitle="Select salary month, year, issue date & payment mode"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className={labelCls}>Pay Month *</label>
                  <select
                    value={slip.payMonth}
                    onChange={(e) =>
                      void handleMonthOrYearChange(Number(e.target.value), slip.payYear)
                    }
                    className={inputCls}
                  >
                    {MONTH_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>Pay Year *</label>
                  <select
                    value={slip.payYear}
                    onChange={(e) =>
                      void handleMonthOrYearChange(slip.payMonth, Number(e.target.value))
                    }
                    className={inputCls}
                  >
                    {yearChoices.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>Slip Number *</label>
                  <input
                    type="text"
                    value={slip.slipNumber}
                    onChange={(e) => updateField("slipNumber", e.target.value)}
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div>
                  <label className={labelCls}>Issue Date *</label>
                  <input
                    type="date"
                    value={slip.issueDate}
                    onChange={(e) => updateField("issueDate", e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>Payment Method</label>
                  <select
                    value={slip.paymentMethod}
                    onChange={(e) =>
                      updateField("paymentMethod", e.target.value as SalaryPaymentMethod)
                    }
                    className={inputCls}
                  >
                    {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelCls}>Transaction / UTR Ref</label>
                  <input
                    type="text"
                    value={slip.paymentReference}
                    onChange={(e) => updateField("paymentReference", e.target.value)}
                    placeholder="UTR / Cheque / Ref No."
                    className={inputCls}
                  />
                </div>
              </div>
            </SectionCard>

            {/* Card 2: Employee, Bank & Attendance */}
            <SectionCard
              title="2. Employee, Bank & Attendance"
              subtitle="Select employee to auto-fill profile, bank details & attendance days"
              rightAction={
                employees.length > 0 ? (
                  <select
                    value={slip.employeeId ?? ""}
                    onChange={(e) => void handleSelectEmployee(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 outline-none focus:border-blue-500 max-w-[185px]"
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
                  <label className={labelCls}>Employee Name *</label>
                  <input
                    type="text"
                    value={slip.employeeName}
                    onChange={(e) => updateField("employeeName", e.target.value)}
                    placeholder="Enter employee full name"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>Employee Email</label>
                  <input
                    type="email"
                    value={slip.employeeEmail}
                    onChange={(e) => updateField("employeeEmail", e.target.value)}
                    placeholder="employee@company.com"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>Employee Code</label>
                  <input
                    type="text"
                    value={slip.employeeCode}
                    onChange={(e) => updateField("employeeCode", e.target.value)}
                    placeholder="e.g. VIS0038"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>Father’s Name</label>
                  <input
                    type="text"
                    value={slip.fatherName}
                    onChange={(e) => updateField("fatherName", e.target.value)}
                    placeholder="Enter father's name"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>Date of Birth (DOB)</label>
                  <input
                    type="date"
                    value={slip.dateOfBirth}
                    onChange={(e) => updateField("dateOfBirth", e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-2 space-y-2">
                  <label className={labelCls}>Department</label>
                  <select
                    value={isCustomDepartment ? "__CUSTOM__" : (slip.departmentId ?? "")}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === "__CUSTOM__") {
                        setCustomDepartmentMode(true);
                        setSlip((prev) => ({
                          ...prev,
                          departmentId: null,
                        }));
                      } else if (!raw) {
                        setCustomDepartmentMode(false);
                        setSlip((prev) => ({
                          ...prev,
                          departmentId: null,
                          departmentName: "",
                        }));
                      } else {
                        setCustomDepartmentMode(false);
                        const val = Number(raw);
                        const dept = departments.find((d) => d.id === val);
                        setSlip((prev) => ({
                          ...prev,
                          departmentId: val,
                          departmentName: dept?.name || "",
                        }));
                      }
                    }}
                    className={inputCls}
                  >
                    <option value="">-- Select Department --</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                    <option value="__CUSTOM__">Other / Custom Department...</option>
                  </select>
                  {isCustomDepartment && (
                    <input
                      type="text"
                      value={slip.departmentName}
                      onChange={(e) =>
                        setSlip((prev) => ({
                          ...prev,
                          departmentId: null,
                          departmentName: e.target.value,
                        }))
                      }
                      placeholder="Enter department name"
                      className={inputCls}
                    />
                  )}
                </div>

                <div className="sm:col-span-2 space-y-2">
                  <label className={labelCls}>Designation *</label>
                  <select
                    value={isCustomDesignation ? "__CUSTOM__" : slip.designation}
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
                    <option value="">-- Select Designation --</option>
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
                      value={slip.designation}
                      onChange={(e) => updateField("designation", e.target.value)}
                      placeholder="Enter custom designation"
                      className={inputCls}
                    />
                  )}
                </div>

                <div>
                  <label className={labelCls}>Joining Date</label>
                  <input
                    type="date"
                    value={slip.joiningDate}
                    onChange={(e) => updateField("joiningDate", e.target.value)}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>PAN Number</label>
                  <input
                    type="text"
                    value={slip.panNumber}
                    onChange={(e) => updateField("panNumber", e.target.value.toUpperCase())}
                    placeholder="ABCDE1234F"
                    className={`${inputCls} font-mono uppercase`}
                  />
                </div>

                <div>
                  <label className={labelCls}>Bank Name</label>
                  <input
                    type="text"
                    value={slip.bankName}
                    onChange={(e) => updateField("bankName", e.target.value)}
                    placeholder="e.g. HDFC Bank"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>Account Number</label>
                  <input
                    type="text"
                    value={slip.bankAccountNumber}
                    onChange={(e) => updateField("bankAccountNumber", e.target.value)}
                    placeholder="Account No."
                    className={`${inputCls} font-mono`}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>IFSC Code</label>
                  <input
                    type="text"
                    value={slip.bankIfscCode}
                    onChange={(e) => updateField("bankIfscCode", e.target.value.toUpperCase())}
                    placeholder="e.g. HDFC0001234"
                    className={`${inputCls} font-mono uppercase`}
                  />
                </div>

                {/* Attendance Days */}
                <div className="sm:col-span-2 pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-slate-500">
                      Attendance & Payable Days
                    </span>
                    {slip.employeeId && (
                      <button
                        type="button"
                        disabled={syncingAttendance}
                        onClick={() =>
                          void syncAttendanceDays(
                            slip.employeeId!,
                            slip.payMonth,
                            slip.payYear,
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1d61e7] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        <RotateCw
                          className={`w-3 h-3 ${syncingAttendance ? "animate-spin" : ""}`}
                        />
                        Sync Attendance
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className={labelCls}>Month Days</label>
                      <input
                        type="number"
                        min={0}
                        max={31}
                        step={0.5}
                        value={slip.totalDays}
                        onChange={(e) =>
                          updateField("totalDays", Math.max(0, Number(e.target.value) || 0))
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Present / Paid Days</label>
                      <input
                        type="number"
                        min={0}
                        max={31}
                        step={0.5}
                        value={slip.paidDays}
                        onChange={(e) => {
                          const paid = Math.max(0, Number(e.target.value) || 0);
                          setSlip((prev) => ({
                            ...prev,
                            paidDays: paid,
                            lopDays: Math.max(0, (Number(prev.totalDays) || 0) - paid),
                          }));
                        }}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>LOP Days</label>
                      <input
                        type="number"
                        min={0}
                        max={31}
                        step={0.5}
                        value={slip.lopDays}
                        onChange={(e) => {
                          const lop = Math.max(0, Number(e.target.value) || 0);
                          setSlip((prev) => ({
                            ...prev,
                            lopDays: lop,
                            paidDays: Math.max(0, (Number(prev.totalDays) || 0) - lop),
                          }));
                        }}
                        className={inputCls}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </SectionCard>

            {/* Card 3: Earnings & Deductions */}
            <SectionCard
              title="3. Earnings & Deductions"
              subtitle="Auto-loaded from Employee Details salary + attendance/LWP deductions"
              rightAction={
                selectedEmployee?.salary && selectedEmployee.salary > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSlip((prev) => {
                        const existingLop = prev.items.filter(
                          (i) => i.type === "DEDUCTION" && /loss of pay|\blwp\b|\blop\b/i.test(i.label),
                        );
                        const existingOtherDed = prev.items.filter(
                          (i) => i.type === "DEDUCTION" && !/loss of pay|\blwp\b|\blop\b/i.test(i.label),
                        );
                        const fresh = defaultItemsForSalary(selectedEmployee.salary!).filter(
                          (i) => i.type === "EARNING",
                        );
                        const nextItems = [
                          ...fresh,
                          ...(existingLop.length > 0 || existingOtherDed.length > 0
                            ? [...existingLop, ...existingOtherDed]
                            : defaultItemsForSalary(selectedEmployee.salary!).filter(
                                (i) => i.type === "DEDUCTION",
                              )),
                        ];
                        return { ...prev, items: nextItems, ...computeSlipTotals(nextItems) };
                      });
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-[#1d61e7] hover:bg-blue-50 cursor-pointer"
                  >
                    Use Profile Salary ({formatSalaryCurrency(selectedEmployee.salary, slip.currency)})
                  </button>
                ) : null
              }
            >
              <div className="space-y-4">
                {selectedEmployee && !(selectedEmployee.salary && selectedEmployee.salary > 0) && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-900">
                    <span className="font-bold">Salary not set in Employee Details:</span>{" "}
                    {selectedEmployee.name} does not have a Monthly Salary configured yet. Set it under{" "}
                    <button
                      type="button"
                      onClick={() => navigate(`/employees/${selectedEmployee.id}`)}
                      className="font-semibold underline hover:text-amber-950 cursor-pointer"
                    >
                      Employee Details → Company
                    </button>{" "}
                    or enter amounts manually below.
                  </div>
                )}
                {/* Earnings */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-emerald-700">
                      Earnings ({formatSalaryCurrency(totals.grossEarnings, slip.currency)})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAddItem("EARNING")}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1d61e7] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Earning
                    </button>
                  </div>

                  <div className="grid grid-cols-[1fr_80px_96px_28px] gap-1.5 text-[10px] font-semibold uppercase text-slate-400 px-0.5">
                    <span>Component</span>
                    <span>Scale</span>
                    <span className="text-right">Amount</span>
                    <span />
                  </div>

                  {earnings.map((item) => (
                    <div key={item.id} className="grid grid-cols-[1fr_80px_96px_28px] items-center gap-1.5">
                      <input
                        type="text"
                        value={item.label}
                        onChange={(e) =>
                          handleItemChange(item.id, { label: e.target.value })
                        }
                        placeholder="Component name"
                        className={inputCls}
                      />
                      <input
                        type="text"
                        value={item.scale ?? ""}
                        onChange={(e) =>
                          handleItemChange(item.id, { scale: e.target.value })
                        }
                        placeholder="Scale"
                        className={inputCls}
                      />
                      <input
                        type="number"
                        min={0}
                        step={100}
                        value={item.amount}
                        onChange={(e) =>
                          handleItemChange(item.id, {
                            amount: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className={`${inputCls} text-right font-semibold`}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Deductions */}
                <div className="space-y-2 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase text-rose-700">
                      Deductions ({formatSalaryCurrency(totals.totalDeductions, slip.currency)})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAddItem("DEDUCTION")}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1d61e7] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Deduction
                    </button>
                  </div>

                  {deductions.length === 0 ? (
                    <p className="text-[11px] text-slate-400">No deductions added.</p>
                  ) : (
                    <>
                      <div className="grid grid-cols-[1fr_80px_96px_28px] gap-1.5 text-[10px] font-semibold uppercase text-slate-400 px-0.5">
                        <span>Deduction</span>
                        <span>Scale</span>
                        <span className="text-right">Amount</span>
                        <span />
                      </div>
                      {deductions.map((item) => (
                        <div key={item.id} className="grid grid-cols-[1fr_80px_96px_28px] items-center gap-1.5">
                          <input
                            type="text"
                            value={item.label}
                            onChange={(e) =>
                              handleItemChange(item.id, { label: e.target.value })
                            }
                            placeholder="Deduction name"
                            className={inputCls}
                          />
                          <input
                            type="text"
                            value={item.scale ?? ""}
                            onChange={(e) =>
                              handleItemChange(item.id, { scale: e.target.value })
                            }
                            placeholder="NA"
                            className={inputCls}
                          />
                          <input
                            type="number"
                            min={0}
                            step={50}
                            value={item.amount}
                            onChange={(e) =>
                              handleItemChange(item.id, {
                                amount: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className={`${inputCls} text-right font-semibold`}
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </>
                  )}
                </div>

                {/* Net Pay Live Summary */}
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase text-blue-700">Net Pay</p>
                    <p className="text-[11px] text-slate-600 truncate">
                      {amountInWordsINR(totals.netPay)}
                    </p>
                  </div>
                  <p className="text-base font-extrabold text-[#13385a] tabular-nums shrink-0">
                    {formatSalaryCurrency(totals.netPay, slip.currency)}
                  </p>
                </div>
              </div>
            </SectionCard>

            {/* Card 4: Signature & Notes */}
            <SectionCard
              title="4. Authorized Signature & Notes"
              subtitle="Signatory image, footer notes & letterhead overrides"
            >
              <div className="space-y-3">
                {slip.signatureDataUrl ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 shrink-0">
                        <img
                          src={slip.signatureDataUrl}
                          alt="Uploaded Signature"
                          className="h-10 max-w-[140px] object-contain"
                        />
                      </div>
                      <p className="text-xs font-semibold text-slate-800">Signature Ready</p>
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
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-4 text-center hover:border-blue-300 hover:bg-blue-50/30 transition cursor-pointer">
                    <div className="h-8 w-8 rounded-full bg-blue-50 text-[#1d61e7] flex items-center justify-center">
                      <Upload className="w-4 h-4" />
                    </div>
                    <p className="text-xs font-semibold text-slate-700">
                      Click to upload signature image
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
                      value={slip.signatoryName}
                      onChange={(e) => updateField("signatoryName", e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Signatory Designation</label>
                    <input
                      type="text"
                      value={slip.signatoryDesignation}
                      onChange={(e) => updateField("signatoryDesignation", e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Payslip Note</label>
                  <textarea
                    rows={2}
                    value={slip.notes}
                    onChange={(e) => updateField("notes", e.target.value)}
                    className={inputCls}
                  />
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
                    {showLetterheadEdit ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {showLetterheadEdit && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                      <div>
                        <label className={labelCls}>Registration No.</label>
                        <input
                          type="text"
                          value={slip.registrationNumber}
                          onChange={(e) => updateField("registrationNumber", e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Website</label>
                        <input
                          type="text"
                          value={slip.companyWebsite}
                          onChange={(e) => updateField("companyWebsite", e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Phone 1</label>
                        <input
                          type="text"
                          value={slip.companyPhone1}
                          onChange={(e) => updateField("companyPhone1", e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Email</label>
                        <input
                          type="text"
                          value={slip.companyEmail}
                          onChange={(e) => updateField("companyEmail", e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Address Line 1</label>
                        <input
                          type="text"
                          value={slip.companyAddressLine1}
                          onChange={(e) => updateField("companyAddressLine1", e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Address Line 2</label>
                        <input
                          type="text"
                          value={slip.companyAddressLine2}
                          onChange={(e) => updateField("companyAddressLine2", e.target.value)}
                          className={inputCls}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </SectionCard>
          </div>

          {/* RIGHT COLUMN: Live Salary Slip Preview */}
          <div className="xl:col-span-7 xl:sticky xl:top-20 print:col-span-12 print:static">
            <div className="rounded-2xl border border-slate-200 bg-slate-100/80 p-3 sm:p-5 print:border-none print:bg-white print:p-0">
              <div className="print:hidden flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200/80">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#1d61e7]" />
                  <span className="text-xs font-bold text-slate-700">Payslip Preview</span>
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-500">
                    <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                    {slip.employeeName.trim() || "New Employee"}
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

              <div
                className="mx-auto transition-all duration-150 print:w-full"
                style={{
                  maxWidth:
                    previewZoom === 85 ? "85%" : previewZoom === 95 ? "95%" : "100%",
                }}
              >
                <SalarySlipPreview slip={slip} />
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
