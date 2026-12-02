import React, { useState } from "react";
import {
  CalendarDays,
  X,
  AlertCircle,
  Clock,
  RotateCw,
  Send,
  Info,
} from "lucide-react";
import {
  LEAVE_TYPES,
  type ApplyLeavePayload,
  type LeaveRecord,
  type LeaveType,
} from "../../types/leave";
import {
  applyLeave,
  calculateDaysBetween,
  getLeaveTypeDetails,
} from "../../lib/leaves";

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
  const [leaveType, setLeaveType] = useState<LeaveType>("CASUAL");
  const [startDate, setStartDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [reason, setReason] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const daysCount = calculateDaysBetween(startDate, endDate);

  const handleClose = () => {
    if (loading) return;
    setError(null);
    onClose();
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

    setLoading(true);
    try {
      const payload: ApplyLeavePayload = {
        leaveType,
        startDate,
        endDate,
        reason: reason.trim(),
      };
      const created = await applyLeave(payload);
      setReason("");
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

            {/* Leave Type Selector */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Leave Category <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {LEAVE_TYPES.map((type) => {
                  const info = getLeaveTypeDetails(type);
                  const isSelected = leaveType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setLeaveType(type)}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer text-left ${
                        isSelected
                          ? "border-[#1d61e7] bg-blue-50/70 text-[#1d61e7] ring-1 ring-[#1d61e7]"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="truncate">{info.label}</span>
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          isSelected ? "bg-[#1d61e7]" : "bg-slate-200"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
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
            </div>

            {/* Reason */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Reason / Remarks <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Briefly describe the reason for your leave request..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 transition resize-none"
                required
              />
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
