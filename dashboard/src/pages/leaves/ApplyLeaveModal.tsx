import React, { useState, useRef, useEffect } from "react";
import {
  CalendarDays,
  X,
  AlertCircle,
  Clock,
  RotateCw,
  Send,
  Info,
  Paperclip,
  UploadCloud,
  FileText,
  HeartPulse,
  Palmtree,
  Calendar,
  Trash2,
  CheckCircle2,
  ChevronDown,
  UserCheck,
  Mail,
  Phone,
  Building2,
  Briefcase,
} from "lucide-react";
import {
  LEAVE_TYPES,
  type ApplyLeavePayload,
  type LeaveRecord,
  type LeavePolicy,
  type LeavePreviewResponse,
  type HandoverEmployeeOption,
} from "../../types/leave";
import {
  applyLeave,
  calculateDaysBetween,
  getLeaveTypeDetails,
  fetchActiveLeavePolicies,
  fetchLeavePreview,
  fetchHandoverEmployees,
} from "../../lib/leaves";

function getCategoryPillIcon(code: string, name: string) {
  const text = `${code} ${name}`.toUpperCase();
  if (text.includes("SICK") || text.includes("MEDICAL")) return HeartPulse;
  if (text.includes("EARNED") || text.includes("VACATION") || text.includes("PRIVILEGE")) {
    return Palmtree;
  }
  if (text.includes("COMP") || text.includes("OVERTIME")) return Clock;
  return Calendar;
}

interface ApplyLeaveModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newLeave: LeaveRecord) => void;
}

export default function ApplyLeaveModal({
  isOpen,
  onClose,
  onSuccess,
}: ApplyLeaveModalProps) {
  const [policies, setPolicies] = useState<LeavePolicy[]>([]);
  const [leaveType, setLeaveType] = useState<string>("CASUAL");
  const [startDate, setStartDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [reason, setReason] = useState<string>("");
  const [handoverEmployees, setHandoverEmployees] = useState<
    HandoverEmployeeOption[]
  >([]);
  const [handoverLoading, setHandoverLoading] = useState<boolean>(false);
  const [handoverEmployeeId, setHandoverEmployeeId] = useState<string>("");
  const [handoverNotes, setHandoverNotes] = useState<string>("");
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<LeavePreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    void fetchActiveLeavePolicies()
      .then((data) => {
        if (!cancelled && data && data.length > 0) {
          setPolicies(data);
          setLeaveType(data[0].code);
        }
      })
      .catch((err) => {
        console.error("Failed to load active policies:", err);
      });

    void Promise.resolve()
      .then(() => {
        if (!cancelled) setHandoverLoading(true);
        return fetchHandoverEmployees();
      })
      .then((employees) => {
        if (!cancelled) setHandoverEmployees(employees);
      })
      .catch((err) => {
        console.error("Failed to load handover employees:", err);
        if (!cancelled) setHandoverEmployees([]);
      })
      .finally(() => {
        if (!cancelled) setHandoverLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !leaveType || !startDate || !endDate || startDate > endDate) {
      setPreview(null);
      return;
    }

    let cancelled = false;
    setPreviewLoading(true);
    void fetchLeavePreview(leaveType, startDate, endDate)
      .then((res) => {
        if (!cancelled) setPreview(res);
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, leaveType, startDate, endDate]);

  if (!isOpen) return null;

  const currentPolicy = policies.find(
    (p) => p.code === leaveType || p.name === leaveType,
  );
  const isMedical =
    leaveType === "SICK" ||
    /sick|medical|doctor|prescription/i.test(currentPolicy?.name || "");
  const isDocRequired = Boolean(currentPolicy?.requiresDocument || isMedical);
  const docDescription =
    currentPolicy?.documentDescription ||
    (isMedical
      ? "Upload prescription, doctor's note, or medical slip"
      : "Upload supporting documentation (PDF, PNG, JPG up to 10MB)");

  const daysCount = calculateDaysBetween(startDate, endDate);
  const selectedHandoverEmployee =
    handoverEmployees.find((emp) => String(emp.id) === handoverEmployeeId) ||
    null;

  const getEmployeePhone = (emp: HandoverEmployeeOption) => {
    const primary = emp.phones?.[0];
    if (primary) return `${primary.dialCode} ${primary.number}`;
    return emp.phone || null;
  };

  const handleClose = () => {
    if (loading) return;
    setError(null);
    onClose();
  };

  const handleFileChange = (incomingFile: File | null) => {
    if (!incomingFile) return;

    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/jpg",
    ];
    if (!allowedTypes.includes(incomingFile.type)) {
      setError("Only PDF, JPG, PNG, and WEBP files are allowed.");
      return;
    }

    if (incomingFile.size > 10 * 1024 * 1024) {
      setError("Attachment size exceeds 10MB limit.");
      return;
    }

    setError(null);
    setFile(incomingFile);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!startDate || !endDate) {
      setError("Please select both start date and end date.");
      return;
    }

    if (startDate > endDate) {
      setError("Start date cannot be after end date.");
      return;
    }

    if (!reason.trim() || reason.trim().length < 3) {
      setError("Please provide a reason of at least 3 characters.");
      return;
    }

    const parsedHandoverId = Number(handoverEmployeeId);
    if (
      !parsedHandoverId ||
      !Number.isInteger(parsedHandoverId) ||
      parsedHandoverId <= 0
    ) {
      setError("Please select a handover employee for your leave request.");
      return;
    }

    if (!handoverNotes.trim() || handoverNotes.trim().length < 3) {
      setError(
        "Please provide handover details (tasks/responsibilities) of at least 3 characters.",
      );
      return;
    }

    setLoading(true);
    try {
      const payload: ApplyLeavePayload = {
        leaveType,
        startDate,
        endDate,
        reason: reason.trim(),
        handoverEmployeeId: parsedHandoverId,
        handoverNotes: handoverNotes.trim(),
        document: file,
      };
      const created = await applyLeave(payload);
      setReason("");
      setHandoverEmployeeId("");
      setHandoverNotes("");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      onSuccess(created);
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to submit leave request. Please check dates.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-6 dialog-overlay-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apply-leave-title"
    >
      <div className="relative flex w-full max-w-lg max-h-[calc(100vh-2rem)] sm:max-h-[calc(100vh-3rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dialog-enter">
        {/* Header (pinned) */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1d61e7] border border-blue-100">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3
                id="apply-leave-title"
                className="text-base font-bold text-slate-900 truncate"
              >
                Apply for Leave
              </h3>
              <p className="text-xs text-slate-500 truncate">
                Submit a new leave request for manager review
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={loading}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form (scrollable body + pinned footer) */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col min-h-0 overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {/* Error Alert */}
            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                <div className="flex-1 font-medium">{error}</div>
              </div>
            )}

            {/* Leave Type Selector Dropdown */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Leave Category <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value)}
                  className="w-full appearance-none rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 py-2.5 text-xs font-semibold text-slate-900 shadow-xs focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition cursor-pointer"
                  required
                >
                  {(policies.length > 0
                    ? policies
                    : LEAVE_TYPES.map((t) => ({
                        code: t,
                        name: getLeaveTypeDetails(t).label,
                        id: 0,
                        quota: 12,
                        period: "YEARLY" as const,
                        isPaid: true,
                        requiresDocument: t === "SICK",
                        sortOrder: 0,
                        isActive: true,
                      }))
                  ).map((cat) => {
                    let periodLabel = "Per Year";
                    if (cat.period === "MONTHLY") periodLabel = "Per Month";
                    else if (cat.period === "QUARTERLY") periodLabel = "Per Quarter";
                    else if (cat.period === "HALF_YEARLY") periodLabel = "Per Half-Year";

                    return (
                      <option key={cat.code} value={cat.code}>
                        {cat.name} ({cat.quota} Days • {periodLabel} •{" "}
                        {cat.isPaid ? "Paid" : "Unpaid"}
                        {cat.requiresDocument ? " • Document Required" : ""})
                      </option>
                    );
                  })}
                </select>
                <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
              </div>

              {/* Selected Category Details Card */}
              {currentPolicy && (
                <div className="mt-2.5 flex items-center justify-between p-3 rounded-xl border border-blue-100 bg-blue-50/40 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
                      {React.createElement(
                        getCategoryPillIcon(currentPolicy.code, currentPolicy.name),
                        { className: "h-4 w-4" },
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 truncate">
                          {currentPolicy.name}
                        </span>
                        {currentPolicy.requiresDocument && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded">
                            Doc Required
                          </span>
                        )}
                      </div>
                      {currentPolicy.description ? (
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {currentPolicy.description}
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Code: {currentPolicy.code}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    <span className="font-semibold text-blue-800 bg-blue-100/70 px-2 py-0.5 rounded-md text-[10px]">
                      {currentPolicy.quota} Days /{" "}
                      {currentPolicy.period === "MONTHLY"
                        ? "Month"
                        : currentPolicy.period === "QUARTERLY"
                          ? "Quarter"
                          : currentPolicy.period === "HALF_YEARLY"
                            ? "Half-Year"
                            : "Year"}
                    </span>
                    <span
                      className={`font-semibold px-2 py-0.5 rounded-md text-[10px] border ${
                        currentPolicy.isPaid
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {currentPolicy.isPaid ? "Paid" : "Unpaid"}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Dates & Duration */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Start Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (e.target.value > endDate) {
                        setEndDate(e.target.value);
                      }
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    End Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200/70 text-slate-600">
                <span className="flex items-center gap-1.5 font-medium">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  Requested Duration
                </span>
                <span className="font-bold text-slate-900 bg-white px-2.5 py-0.5 rounded-lg border border-slate-200">
                  {daysCount} {daysCount === 1 ? "Day" : "Days"}
                </span>
              </div>

              {/* Live Quota & LWP Impact Preview */}
              {previewLoading ? (
                <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-500 flex items-center gap-2">
                  <RotateCw className="h-3.5 w-3.5 animate-spin text-blue-600" />
                  <span>Checking leave quota & salary impact...</span>
                </div>
              ) : preview ? (
                preview.lwpDays > 0 ? (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-900 space-y-1.5">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                      <div className="space-y-1 flex-1">
                        <div className="font-bold text-amber-950">
                          Loss of Pay (LWP) Applicable: {preview.lwpDays} of {preview.totalDays} day(s)
                        </div>
                        <p className="leading-relaxed">
                          {preview.warningMessage ||
                            `Your quota is exhausted for this period. ${preview.lwpDays} day(s) will be approved as LWP.`}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <span className="inline-flex items-center rounded-md bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                            Paid: {preview.paidDays} day(s)
                          </span>
                          <span className="inline-flex items-center rounded-md bg-rose-100 px-2 py-0.5 font-semibold text-rose-800">
                            LWP: {preview.lwpDays} day(s)
                          </span>
                          {preview.estimatedLopDeduction > 0 && (
                            <span className="inline-flex items-center rounded-md bg-white border border-amber-200 px-2 py-0.5 font-bold text-rose-700">
                              Est. Salary Deduction: ₹
                              {preview.estimatedLopDeduction.toLocaleString("en-IN", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-800 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Covered by paid quota ({preview.paidDays} Paid day(s), 0 LWP)
                      </span>
                      {preview.periodBreakdown[0] && (
                        <span className="font-mono text-[10px] text-emerald-700">
                          {preview.periodBreakdown[0].periodLabel}:{" "}
                          {preview.periodBreakdown[0].remainingBeforeRequest}/
                          {preview.periodBreakdown[0].quota} left
                        </span>
                      )}
                    </div>
                    {preview.warningMessage && (
                      <p className="text-[11px] text-amber-800 font-medium">
                        {preview.warningMessage}
                      </p>
                    )}
                  </div>
                )
              ) : null}
            </div>

            {/* Reason */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Reason / Remarks <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Briefly describe the reason for your leave request..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 transition resize-none"
                required
              />
            </div>

            {/* Mandatory Handover Details (Employee Details) */}
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                  <UserCheck className="h-3.5 w-3.5 text-[#1d61e7]" />
                  <span>
                    Handover Details (Employee Details){" "}
                    <span className="text-rose-500">*</span>
                  </span>
                </label>
                <span className="text-[10px] font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-100">
                  Mandatory
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Handover Employee <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <select
                    value={handoverEmployeeId}
                    onChange={(e) => setHandoverEmployeeId(e.target.value)}
                    disabled={handoverLoading}
                    className="w-full appearance-none rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 py-2.5 text-xs font-semibold text-slate-900 shadow-xs focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition cursor-pointer disabled:opacity-60"
                    required
                  >
                    <option value="">
                      {handoverLoading
                        ? "Loading employees..."
                        : handoverEmployees.length === 0
                          ? "No eligible employees available"
                          : "Select colleague taking over responsibilities..."}
                    </option>
                    {handoverEmployees.map((emp) => {
                      const code = emp.employeeProfile?.employeeCode
                        ? ` (${emp.employeeProfile.employeeCode})`
                        : "";
                      const roleOrDesig =
                        emp.employeeProfile?.designation?.name ||
                        emp.employeeProfile?.designationTitle ||
                        emp.role?.name;
                      const dept = emp.employeeProfile?.department?.name;
                      const meta = [roleOrDesig, dept].filter(Boolean).join(" • ");
                      return (
                        <option key={emp.id} value={String(emp.id)}>
                          {emp.name}
                          {code}
                          {meta ? ` — ${meta}` : ""}
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                </div>
                {!handoverLoading && handoverEmployees.length === 0 && (
                  <p className="mt-1.5 text-[11px] text-amber-700 font-medium">
                    No other active employee accounts were found. Please contact HR/Admin to add colleagues before submitting.
                  </p>
                )}
              </div>

              {selectedHandoverEmployee && (
                <div className="rounded-xl border border-blue-100 bg-white p-3 text-[11px] text-slate-700 space-y-1.5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {selectedHandoverEmployee.name}
                    </span>
                    {selectedHandoverEmployee.employeeProfile?.employeeCode && (
                      <span className="font-mono text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-md">
                        {selectedHandoverEmployee.employeeProfile.employeeCode}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-600">
                    {(selectedHandoverEmployee.employeeProfile?.designation?.name ||
                      selectedHandoverEmployee.employeeProfile?.designationTitle ||
                      selectedHandoverEmployee.role?.name) && (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Briefcase className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">
                          {selectedHandoverEmployee.employeeProfile?.designation?.name ||
                            selectedHandoverEmployee.employeeProfile?.designationTitle ||
                            selectedHandoverEmployee.role?.name}
                        </span>
                      </div>
                    )}
                    {selectedHandoverEmployee.employeeProfile?.department?.name && (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">
                          {selectedHandoverEmployee.employeeProfile.department.name}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">
                        {selectedHandoverEmployee.employeeProfile?.officialMail ||
                          selectedHandoverEmployee.email}
                      </span>
                    </div>
                    {getEmployeePhone(selectedHandoverEmployee) && (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">
                          {getEmployeePhone(selectedHandoverEmployee)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Handover Tasks & Responsibilities <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  value={handoverNotes}
                  onChange={(e) => setHandoverNotes(e.target.value)}
                  placeholder="Specify tasks, active leads/clients, or responsibilities handed over during your absence..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 transition resize-none"
                  required
                />
              </div>
            </div>

            {/* Document / Medical Prescription Upload */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                  {isMedical ? (
                    <>
                      <HeartPulse className="h-3.5 w-3.5 text-rose-500" />
                      <span>Doctor&apos;s Prescription / Medical Certificate</span>
                    </>
                  ) : (
                    <>
                      <Paperclip className="h-3.5 w-3.5 text-slate-500" />
                      <span>
                        Supporting Document {isDocRequired ? "(Required)" : "(Optional)"}
                      </span>
                    </>
                  )}
                </label>
                {isDocRequired && (
                  <span className="text-[10px] font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-100">
                    {isMedical ? "Prescription Required" : "Document Required"}
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                className="hidden"
              />

              {!file ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    handleFileChange(e.dataTransfer.files?.[0] || null);
                  }}
                  className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed transition cursor-pointer text-center ${
                    isDragging
                      ? "border-blue-500 bg-blue-50/50"
                      : isMedical
                        ? "border-rose-200/80 bg-rose-50/30 hover:bg-rose-50/60"
                        : "border-slate-200 bg-slate-50/40 hover:bg-slate-50/80"
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl mb-2 ${
                      isMedical
                        ? "bg-rose-100 text-rose-600"
                        : "bg-blue-50 text-blue-600"
                    }`}
                  >
                    <UploadCloud className="h-5 w-5" />
                  </div>
                  <div className="text-xs font-semibold text-slate-800">
                    {docDescription}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Click to browse or drag & drop (PDF, PNG, JPG up to 10MB)
                  </p>
                </div>
              ) : (
                <div className="flex items-center justify-between p-3 rounded-xl border border-blue-200 bg-blue-50/50">
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="overflow-hidden text-left">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 truncate">
                        <span className="truncate">{file.name}</span>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {formatFileSize(file.size)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                    title="Remove attachment"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-blue-50/70 p-3 text-[11px] text-blue-800 border border-blue-100">
              <Info className="h-4 w-4 shrink-0 text-[#1d61e7] mt-0.5" />
              <span>
                Once approved, your leave days will be automatically recorded in the
                company attendance register as approved time off.
              </span>
            </div>
          </div>

          {/* Actions (pinned footer) */}
          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/50 px-5 py-3.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1d61e7] px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#1752c8] transition disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <RotateCw className="h-3.5 w-3.5 animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  <span>Submit Application</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
