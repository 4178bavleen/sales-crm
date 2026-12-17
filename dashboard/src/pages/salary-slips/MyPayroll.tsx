import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Banknote,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  IndianRupee,
  Loader2,
  Printer,
  RotateCw,
  ShieldAlert,
  TrendingDown,
  Wallet,
  X,
} from "lucide-react";
import StatCard from "../../components/ui/StatCard";
import SalarySlipPreview from "./SalarySlipPreview";
import {
  MONTH_OPTIONS,
  SALARY_SLIP_STATUS_CONFIG,
  fetchMyPayrollTracker,
  fetchMySalarySlips,
  fetchMySalarySlipRequests,
  createMySalarySlipRequest,
  cancelMySalarySlipRequest,
  formatMonthYear,
  formatSalaryCurrency,
  formatSlipDate,
} from "../../lib/salarySlips";
import type {
  MyPayrollTrackerResponse,
  SalarySlipData,
  SalarySlipRequest,
} from "../../types/salarySlip";

const NOW = new Date();
const CURRENT_MONTH = NOW.getMonth() + 1;
const CURRENT_YEAR = NOW.getFullYear();

export default function MyPayroll() {
  const [selectedMonth, setSelectedMonth] = useState<number>(CURRENT_MONTH);
  const [selectedYear, setSelectedYear] = useState<number>(CURRENT_YEAR);
  const [tracker, setTracker] = useState<MyPayrollTrackerResponse | null>(null);
  const [mySlips, setMySlips] = useState<SalarySlipData[]>([]);
  const [myRequests, setMyRequests] = useState<SalarySlipRequest[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [requesting, setRequesting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewSlip, setPreviewSlip] = useState<SalarySlipData | null>(null);
  const [printTarget, setPrintTarget] = useState<SalarySlipData | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [trackerRes, slipsRes, reqRes] = await Promise.all([
        fetchMyPayrollTracker(selectedMonth, selectedYear),
        fetchMySalarySlips(),
        fetchMySalarySlipRequests(),
      ]);
      setTracker(trackerRes);
      setMySlips(slipsRes);
      setMyRequests(reqRes);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load your payroll details.",
      );
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, selectedYear]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const yearOptions = useMemo(() => {
    const set = new Set<number>([CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1]);
    for (const s of mySlips) set.add(s.payYear);
    return Array.from(set).sort((a, b) => b - a);
  }, [mySlips]);

  const handlePrint = (slip: SalarySlipData) => {
    setPrintTarget(slip);
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  const activePrintSlip = printTarget || previewSlip;
  const payroll = tracker?.payroll;
  const officialSlip = tracker?.officialSlip ?? null;
  const monthlySalary = tracker?.employee?.salary ?? null;
  const hasSalary = Boolean(monthlySalary && monthlySalary > 0);
  const projectedNet = officialSlip
    ? officialSlip.netPay
    : (payroll?.estimatedNetPay ?? 0);

  return (
    <div className="space-y-6 pb-16 page-enter">
      {/* Print-only canvas */}
      {activePrintSlip && (
        <div className="hidden print:block">
          <SalarySlipPreview slip={activePrintSlip} />
        </div>
      )}

      {/* Main Screen Workspace */}
      <div className="print:hidden space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h1 className="page-heading">My Payroll & Salary Tracker</h1>
              <p className="page-subheading">
                Track your projected salary for {formatMonthYear(selectedMonth, selectedYear)}, leave quota, LWP deductions, and issued salary slips.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500 shadow-xs"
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
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500 shadow-xs"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer shadow-xs disabled:opacity-60"
            >
              <RotateCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={async () => {
                setRequesting(true);
                setError(null);
                setNotice(null);
                try {
                  await createMySalarySlipRequest({ payMonth: selectedMonth, payYear: selectedYear });
                  setNotice(`Salary slip request submitted for ${formatMonthYear(selectedMonth, selectedYear)}. Admin/HR will issue it.`);
                  await loadData();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Failed to submit salary slip request.");
                } finally {
                  setRequesting(false);
                }
              }}
              disabled={requesting || loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1752c8] transition shadow-xs disabled:opacity-60 cursor-pointer"
            >
              {requesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
              Request Salary Slip
            </button>
            <Link
              to="/leaves"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-xs"
            >
              <CalendarOff className="w-3.5 h-3.5" />
              Manage Leaves
            </Link>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        {loading && !tracker ? (
          <div className="bg-white rounded-2xl border border-slate-200 py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[#1d61e7]" />
            <p className="text-xs font-medium">Calculating monthly payroll...</p>
          </div>
        ) : tracker && payroll ? (
          <>
            {!hasSalary && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <span className="font-bold">Monthly base salary not configured:</span>{" "}
                  Your employee profile does not have a monthly salary set yet. Leave & LOP days are tracked below; ask HR/Admin to configure your salary in Employee Management.
                </div>
              </div>
            )}

            {/* KPI Cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Monthly Base Salary"
                value={hasSalary ? formatSalaryCurrency(monthlySalary!) : "Not Set"}
                subtext={
                  hasSalary
                    ? `${formatSalaryCurrency(payroll.perDayRate ?? 0)} / day (${payroll.totalDays} days)`
                    : `${payroll.totalDays} calendar days in month`
                }
                icon={IndianRupee}
                color="blue"
              />

              <StatCard
                label="Payable Days"
                value={`${payroll.paidDays} / ${payroll.totalDays}`}
                subtext={
                  payroll.lopDays > 0
                    ? `${payroll.lopDays} LOP day(s) (${payroll.lwpLeaveDays ?? 0} LWP, ${payroll.absentDays ?? 0} Absent, ${payroll.halfDays ?? 0} Half)`
                    : "No LOP days this month"
                }
                icon={CalendarDays}
                color="sky"
              />

              <StatCard
                label="LWP / LOP Deduction"
                value={
                  hasSalary
                    ? `-${formatSalaryCurrency(payroll.lopDeduction ?? 0)}`
                    : `${payroll.lopDays} Days`
                }
                subtext={
                  (payroll.pendingLwpDays ?? 0) > 0
                    ? `Pending LWP: ${payroll.pendingLwpDays}d (−${formatSalaryCurrency(payroll.pendingLopDeduction ?? 0)} if approved)`
                    : "Based on approved LWP & attendance"
                }
                icon={TrendingDown}
                color="rose"
              />

              <StatCard
                label={officialSlip ? "Official Net Pay" : "Projected This Month"}
                value={hasSalary || officialSlip ? formatSalaryCurrency(projectedNet) : "—"}
                subtext={
                  officialSlip
                    ? `${officialSlip.slipNumber} • ${SALARY_SLIP_STATUS_CONFIG[officialSlip.status].label}`
                    : (payroll.pendingLwpDays ?? 0) > 0 && hasSalary
                      ? `If pending LWP approved: ${formatSalaryCurrency(payroll.netPayIfPendingApproved ?? 0)}`
                      : `Live estimate for ${formatMonthYear(selectedMonth, selectedYear)}`
                }
                icon={Banknote}
                color="emerald"
              />
            </div>

            {/* Official Slip Quick Banner if already issued/paid for selected month */}
            {officialSlip && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                  <div className="text-xs">
                    <div className="font-bold text-emerald-950">
                      Official Salary Slip {SALARY_SLIP_STATUS_CONFIG[officialSlip.status].label}:{" "}
                      <span className="font-mono">{officialSlip.slipNumber}</span>
                    </div>
                    <div className="text-emerald-800">
                      Gross {formatSalaryCurrency(officialSlip.grossEarnings, officialSlip.currency)} − Deductions{" "}
                      {formatSalaryCurrency(officialSlip.totalDeductions, officialSlip.currency)} = Net{" "}
                      <strong>{formatSalaryCurrency(officialSlip.netPay, officialSlip.currency)}</strong>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewSlip(officialSlip)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View Slip
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrint(officialSlip)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print / PDF
                  </button>
                </div>
              </div>
            )}

            {/* Two-column breakdown: Leave Quota & Salary Impact Events */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Left: Leave Policy Quotas */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Leave Quotas ({formatMonthYear(selectedMonth, selectedYear)})
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Paid allowance per policy; excess leaves convert to LWP automatically
                    </p>
                  </div>
                  <Link
                    to="/leaves"
                    className="text-xs font-semibold text-[#1d61e7] hover:underline"
                  >
                    Apply Leave
                  </Link>
                </div>

                <div className="divide-y divide-slate-100">
                  {(tracker.leaveStats?.policies ?? []).map((p) => {
                    const exhausted = p.isPaid && p.quota > 0 && p.remainingDays <= 0;
                    return (
                      <div
                        key={p.id}
                        className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">{p.name}</span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                              {p.activePeriodLabel || p.periodLabel}
                            </span>
                            {exhausted && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                                Exhausted → LWP
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {p.isPaid
                              ? `${p.usedDays} of ${p.quota} paid day(s) used`
                              : "Always Unpaid (LWP)"}
                            {p.lwpDays && p.lwpDays > 0
                              ? ` • ${p.lwpDays} LWP day(s) taken`
                              : ""}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          {p.isPaid ? (
                            <span
                              className={`font-bold ${
                                exhausted ? "text-rose-600" : "text-emerald-700"
                              }`}
                            >
                              {p.remainingDays} Left
                            </span>
                          ) : (
                            <span className="font-semibold text-slate-500">Unpaid</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right: Month Salary & LWP Impact Breakdown */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100">
                  <h2 className="text-sm font-bold text-slate-900">
                    Salary & Attendance Impact Breakdown
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Leaves, absences, and half-days affecting {formatMonthYear(selectedMonth, selectedYear)} pay
                  </p>
                </div>

                {!payroll.breakdown || payroll.breakdown.length === 0 ? (
                  <div className="py-12 px-5 text-center space-y-2">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                    <p className="text-xs font-semibold text-slate-800">
                      Full attendance — zero salary deductions
                    </p>
                    <p className="text-[11px] text-slate-500">
                      No LWP leaves, absences, or half-days recorded in {formatMonthYear(selectedMonth, selectedYear)}.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {payroll.breakdown.map((ev, idx) => {
                      const isDeduction = ev.type !== "PAID_LEAVE";
                      const isPending = ev.type === "PENDING_LWP";
                      return (
                        <div
                          key={`${ev.date}-${ev.type}-${idx}`}
                          className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            {ev.type === "PAID_LEAVE" ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : isPending ? (
                              <Clock className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                            ) : (
                              <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">
                                {ev.label}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {ev.endDate && ev.endDate !== ev.date
                                  ? `${formatSlipDate(ev.date)} to ${formatSlipDate(ev.endDate)}`
                                  : formatSlipDate(ev.date)}{" "}
                                • {ev.days} day(s)
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0 font-semibold tabular-nums">
                            {ev.type === "PAID_LEAVE" ? (
                              <span className="text-emerald-700">Paid (₹0)</span>
                            ) : isPending ? (
                              <span className="text-amber-700">
                                {hasSalary
                                  ? `−${formatSalaryCurrency(ev.impactAmount)} (Pending)`
                                  : `${ev.days}d Pending`}
                              </span>
                            ) : (
                              <span className={isDeduction ? "text-rose-600" : "text-slate-700"}>
                                {hasSalary
                                  ? `−${formatSalaryCurrency(ev.impactAmount)}`
                                  : `${ev.days}d LOP`}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* My Salary Slip Requests */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">My Salary Slip Requests</h2>
                  <p className="text-[11px] text-slate-500">Request a slip for a month. Admin/HR will generate and issue it.</p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">{myRequests.length}</span>
              </div>
              {myRequests.length === 0 ? (
                <div className="py-8 px-4 text-center text-[11px] text-slate-500">No salary slip requests yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 uppercase text-[11px] font-bold tracking-wider">
                        <th className="py-3 px-4">Period</th>
                        <th className="py-3 px-4">Requested On</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Note</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {myRequests.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-semibold text-slate-800">{formatMonthYear(r.payMonth, r.payYear)}</td>
                          <td className="py-3 px-4 text-slate-600">{formatSlipDate(r.createdAt)}</td>
                          <td className="py-3 px-4">
                            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${r.status === 'PENDING' ? 'bg-amber-50 text-amber-700 border-amber-200' : r.status === 'FULFILLED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : r.status === 'REJECTED' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>{r.status}</span>
                          </td>
                          <td className="py-3 px-4 text-slate-600 max-w-[260px] truncate" title={r.reviewNote || r.message || ''}>{r.reviewNote || r.message || '�'}</td>
                          <td className="py-3 px-4 text-right">
                            {r.status === 'PENDING' ? (
                              <button type="button" onClick={async () => { try { await cancelMySalarySlipRequest(r.id); setNotice('Request cancelled.'); await loadData(); } catch (err) { setError(err instanceof Error ? err.message : 'Failed to cancel request.'); } }} className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer">Cancel</button>
                            ) : r.fulfilledSlip ? (
                              <button type="button" onClick={() => { const slip = mySlips.find(s => s.id === r.fulfilledSlip?.id); if (slip) setPreviewSlip(slip); }} className="text-xs font-semibold text-[#1d61e7] hover:underline cursor-pointer">View Slip</button>
                            ) : <span className="text-slate-400">�</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Issued & Paid Salary Slips History */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">My Salary Slips</h2>
                  <p className="text-[11px] text-slate-500">
                    Official issued and paid payslips released to your account
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                  {mySlips.length}
                </span>
              </div>

              {mySlips.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-2">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700">
                    No issued salary slips yet
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Once HR issues or pays your monthly salary slip, it will appear here for download & printing.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 uppercase text-[11px] font-bold tracking-wider">
                        <th className="py-3 px-4">Slip No</th>
                        <th className="py-3 px-4">Pay Period</th>
                        <th className="py-3 px-4">Paid / LOP Days</th>
                        <th className="py-3 px-4 text-right">Gross</th>
                        <th className="py-3 px-4 text-right">Deductions</th>
                        <th className="py-3 px-4 text-right">Net Pay</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {mySlips.map((slip) => (
                        <tr key={slip.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {slip.slipNumber}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-semibold text-slate-800">
                              {formatMonthYear(slip.payMonth, slip.payYear)}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Issued: {formatSlipDate(slip.issueDate)}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                            {slip.paidDays} / {slip.totalDays} days
                            {Number(slip.lopDays) > 0 && (
                              <span className="text-rose-600 ml-1">({slip.lopDays} LOP)</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                            {formatSalaryCurrency(slip.grossEarnings, slip.currency)}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums text-rose-600">
                            {formatSalaryCurrency(slip.totalDeductions, slip.currency)}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                            {formatSalaryCurrency(slip.netPay, slip.currency)}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                SALARY_SLIP_STATUS_CONFIG[slip.status].badgeClass
                              }`}
                            >
                              {SALARY_SLIP_STATUS_CONFIG[slip.status].label}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setPreviewSlip(slip)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 transition cursor-pointer"
                                title="Preview"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePrint(slip)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                                title="Print / PDF"
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>

      {/* Preview Modal */}
      {previewSlip && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-slate-100 rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 bg-white px-5 py-3.5 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {previewSlip.slipNumber} — {formatMonthYear(previewSlip.payMonth, previewSlip.payYear)}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Net Pay {formatSalaryCurrency(previewSlip.netPay, previewSlip.currency)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrint(previewSlip)}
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
