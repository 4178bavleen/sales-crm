import { useEffect } from "react";
import {
  X,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  UserCheck,
  FileText,
  Paperclip,
  HeartPulse,
  Eye,
  ShieldAlert,
  AlertTriangle,
  User,
  Check,
} from "lucide-react";
import type { LeaveRecord } from "../../types/leave";
import {
  calculateDaysBetween,
  formatLeaveDate,
  getLeaveStatusBadge,
  getLeaveTypeDetails,
} from "../../lib/leaves";

export type LeaveDetailDialogProps = {
  leave: LeaveRecord | null;
  mode: "my" | "approvals";
  actionLoadingId?: number | null;
  onClose: () => void;
  onOpenDocument: (leave: LeaveRecord) => void;
  onCancel?: (leaveId: number) => void;
  onApprove?: (leaveId: number) => void;
  onReject?: (leave: LeaveRecord) => void;
};

export default function LeaveDetailDialog({
  leave,
  mode,
  actionLoadingId,
  onClose,
  onOpenDocument,
  onCancel,
  onApprove,
  onReject,
}: LeaveDetailDialogProps) {
  useEffect(() => {
    if (!leave) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [leave, onClose]);

  if (!leave) return null;

  const typeInfo = getLeaveTypeDetails(leave.leaveType);
  const statusInfo = getLeaveStatusBadge(leave.status);
  const days = leave.totalDays ?? calculateDaysBetween(leave.startDate, leave.endDate);
  const isPending = leave.status === "PENDING";
  const isProcessing = actionLoadingId === leave.id;

  const paidDays = leave.approvalPreview?.paidDays ?? leave.paidDays;
  const lwpDays = leave.approvalPreview?.lwpDays ?? leave.lwpDays ?? 0;
  const hasLwp = lwpDays > 0 || Boolean(leave.isLwp) || Boolean(leave.approvalPreview?.isLwp);

  const handover = leave.handoverEmployee;
  const handoverPhone = handover?.phones?.[0]
    ? `${handover.phones[0].dialCode} ${handover.phones[0].number}`
    : handover?.phone;

  return (
    <div
      className="dialog-overlay-in fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 sm:p-5 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Leave details"
        className="dialog-enter flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Leave Request #{leave.id}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${typeInfo.badgeClass}`}
              >
                {typeInfo.label}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusInfo.badgeClass}`}
              >
                {leave.status === "APPROVED" && (
                  <CheckCircle2 size={12} className="text-emerald-600" />
                )}
                {leave.status === "REJECTED" && (
                  <XCircle size={12} className="text-rose-600" />
                )}
                {leave.status === "PENDING" && (
                  <Clock size={12} className="text-amber-600" />
                )}
                <span>{statusInfo.label}</span>
              </span>
            </div>

            <h2 className="mt-1.5 text-lg font-bold text-slate-900 truncate">
              {leave.user?.name || "Employee Leave"}
            </h2>
            {(leave.user?.employeeProfile?.employeeCode ||
              leave.user?.employeeProfile?.department?.name ||
              leave.user?.employeeProfile?.designation?.name ||
              leave.user?.email) && (
              <p className="mt-0.5 text-xs text-slate-500">
                {[
                  leave.user?.employeeProfile?.employeeCode,
                  leave.user?.employeeProfile?.designation?.name,
                  leave.user?.employeeProfile?.department?.name,
                  leave.user?.email,
                ]
                  .filter(Boolean)
                  .join(" • ")}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition cursor-pointer"
            aria-label="Close leave details"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Duration & Pay Breakdown Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:col-span-2">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Calendar size={12} />
                Leave Dates
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {formatLeaveDate(leave.startDate)} — {formatLeaveDate(leave.endDate)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Applied on {formatLeaveDate(leave.createdAt)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Clock size={12} />
                Duration
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {days} {days === 1 ? "Day" : "Days"}
              </p>
              {hasLwp ? (
                <p className="mt-1 text-[11px] font-semibold text-rose-700">
                  {(paidDays ?? 0) > 0
                    ? `${paidDays} Paid + ${lwpDays} LWP`
                    : `${lwpDays} LWP (Unpaid)`}
                </p>
              ) : (
                <p className="mt-1 text-[11px] font-medium text-emerald-700">
                  {paidDays !== undefined ? `${paidDays} Paid` : "Paid Leave"}
                </p>
              )}
            </div>
          </div>

          {/* Pending LWP Quota Warning */}
          {mode === "approvals" && isPending && leave.approvalPreview?.isLwp && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <AlertTriangle size={16} className="shrink-0 text-amber-600 mt-0.5" />
              <div>
                <p className="font-bold">Leave Quota Exhausted (LWP Notice)</p>
                <p className="mt-0.5 text-amber-800">
                  {leave.approvalPreview.warningMessage ||
                    `Approving this request will mark ${leave.approvalPreview.lwpDays} day(s) as Leave Without Pay (LWP).`}
                </p>
              </div>
            </div>
          )}

          {/* LWP Dates List if present */}
          {Array.isArray(leave.lwpDates) && leave.lwpDates.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                LWP (Unpaid) Dates
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {leave.lwpDates.map((d) => (
                  <span
                    key={d}
                    className="rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-mono font-semibold text-rose-700"
                  >
                    {formatLeaveDate(d)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Reason */}
          <div className="space-y-1.5">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <FileText size={13} />
              <span>Reason for Leave</span>
            </h3>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-700 whitespace-pre-line">
              {leave.reason || "No reason provided."}
            </div>
          </div>

          {/* Work Handover */}
          {(handover || leave.handoverNotes) && (
            <div className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <UserCheck size={13} />
                <span>Work Handover</span>
              </h3>
              <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3.5 space-y-2 text-xs">
                {handover && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-bold text-slate-900">{handover.name}</span>
                    {handover.employeeProfile?.employeeCode && (
                      <span className="font-mono text-[11px] font-semibold text-blue-700">
                        ({handover.employeeProfile.employeeCode})
                      </span>
                    )}
                    {(handover.employeeProfile?.designation?.name ||
                      handover.employeeProfile?.department?.name) && (
                      <span className="text-slate-600">
                        •{" "}
                        {[
                          handover.employeeProfile?.designation?.name,
                          handover.employeeProfile?.department?.name,
                        ]
                          .filter(Boolean)
                          .join(" / ")}
                      </span>
                    )}
                    {(handoverPhone || handover.email) && (
                      <span className="text-slate-500">
                        • {[handoverPhone, handover.email].filter(Boolean).join(" • ")}
                      </span>
                    )}
                  </div>
                )}
                {leave.handoverNotes && (
                  <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                    {leave.handoverNotes}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Attached Document */}
          {leave.documentName && (
            <div className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                {leave.leaveType === "SICK" ? (
                  <HeartPulse size={13} className="text-rose-500" />
                ) : (
                  <Paperclip size={13} />
                )}
                <span>
                  {leave.leaveType === "SICK"
                    ? "Doctor's Prescription / Attachment"
                    : "Supporting Document"}
                </span>
              </h3>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                <span className="truncate text-xs font-semibold text-slate-800">
                  {leave.documentName}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenDocument(leave)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition cursor-pointer"
                >
                  <Eye size={13} />
                  <span>View Document</span>
                </button>
              </div>
            </div>
          )}

          {/* Rejection Note */}
          {leave.rejectionReason && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs">
              <p className="flex items-center gap-1.5 font-bold text-rose-800">
                <ShieldAlert size={14} />
                <span>Rejection Reason</span>
              </p>
              <p className="mt-1 text-rose-700 whitespace-pre-line leading-relaxed">
                {leave.rejectionReason}
              </p>
            </div>
          )}

          {/* Review Status */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-500">
              <User size={13} />
              Review Status
            </span>
            {leave.approvedBy ? (
              <span className="font-semibold text-slate-800">
                {leave.status === "REJECTED" ? "Rejected" : "Reviewed"} by {leave.approvedBy.name}
                {leave.approvedAt ? ` on ${formatLeaveDate(leave.approvedAt)}` : ""}
              </span>
            ) : (
              <span className="italic text-slate-400">
                {leave.status === "CANCELLED" ? "Cancelled by employee" : "Not reviewed yet"}
              </span>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/70 px-6 py-3.5">
          {mode === "my" && isPending && onCancel && (
            <button
              type="button"
              onClick={() => onCancel(leave.id)}
              disabled={isProcessing}
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition disabled:opacity-50 cursor-pointer"
            >
              {isProcessing ? "Cancelling..." : "Cancel Leave"}
            </button>
          )}

          {mode === "approvals" && isPending && onReject && (
            <button
              type="button"
              onClick={() => onReject(leave)}
              disabled={isProcessing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition disabled:opacity-50 cursor-pointer"
            >
              <X size={13} />
              <span>Reject</span>
            </button>
          )}

          {mode === "approvals" && isPending && onApprove && (
            <button
              type="button"
              onClick={() => onApprove(leave.id)}
              disabled={isProcessing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 shadow-xs transition disabled:opacity-50 cursor-pointer"
            >
              <Check size={13} />
              <span>{isProcessing ? "Approving..." : "Approve"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
