import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Loader2,
  Receipt,
  RotateCw,
  X,
} from "lucide-react";
import StatCard from "../../components/ui/StatCard";
import { fetchInvoices, formatInvoiceAmount } from "../../lib/invoices";
import type { Invoice, InvoicePaymentStatus, InvoiceStatus } from "../../types/invoice";

function parseUtcDay(dateStr: string): Date {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return new Date(0);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function getMonthKey(dateStr: string): string {
  const d = parseUtcDay(dateStr);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function getDayKey(dateStr: string): string {
  const d = parseUtcDay(dateStr);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate()
  ).padStart(2, "0")}`;
}

function formatMonthLabel(monthKey: string): string {
  const [yr, mo] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(yr, (mo || 1) - 1, 1));
  return d.toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
}

function formatMonthFullLabel(monthKey: string): string {
  const [yr, mo] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(yr, (mo || 1) - 1, 1));
  return d.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

function formatCompactAxis(val: number, currency: string): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(val);
}

function getCompanyStatusBadge(status: InvoiceStatus) {
  switch (status) {
    case "ISSUED":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "SENT":
      return "bg-purple-50 text-purple-700 border-purple-200";
    case "CANCELLED":
      return "bg-slate-100 text-slate-600 border-slate-200";
    case "DRAFT":
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

function getPaymentStatusBadge(inv: Invoice) {
  if (inv.status === "CANCELLED") {
    return { label: "Void", cls: "bg-slate-50 text-slate-400 border-slate-200" };
  }
  const p = inv.paymentStatus || "UNPAID";
  switch (p) {
    case "PAID":
      return { label: "Paid", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
    case "PARTIALLY_PAID":
      return { label: "Partially Paid", cls: "bg-blue-50 text-blue-700 border-blue-200" };
    case "OVERDUE":
      return { label: "Overdue", cls: "bg-rose-50 text-rose-700 border-rose-200" };
    case "UNPAID":
    default:
      return { label: "Unpaid", cls: "bg-amber-50 text-amber-700 border-amber-200" };
  }
}

const COMPANY_STATUS_META: Array<{ key: InvoiceStatus; label: string; color: string }> = [
  { key: "DRAFT", label: "Draft", color: "bg-slate-400" },
  { key: "ISSUED", label: "Issued", color: "bg-indigo-500" },
  { key: "SENT", label: "Sent", color: "bg-purple-500" },
  { key: "CANCELLED", label: "Cancelled", color: "bg-rose-400" },
];

const PAYMENT_STATUS_META: Array<{ key: InvoicePaymentStatus; label: string; color: string }> = [
  { key: "PAID", label: "Paid", color: "bg-emerald-500" },
  { key: "PARTIALLY_PAID", label: "Partially Paid", color: "bg-blue-500" },
  { key: "UNPAID", label: "Unpaid", color: "bg-amber-400" },
  { key: "OVERDUE", label: "Overdue", color: "bg-rose-500" },
];

async function fetchAllInvoicesForReport(): Promise<Invoice[]> {
  const first = await fetchInvoices({ page: 1, limit: 100, sortBy: "issueDate", sortOrder: "desc" });
  const all = [...first.invoices];
  const totalPages = first.pagination?.totalPages || 1;
  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, i) =>
        fetchInvoices({ page: i + 2, limit: 100, sortBy: "issueDate", sortOrder: "desc" })
      )
    );
    for (const pageRes of rest) {
      all.push(...pageRes.invoices);
    }
  }
  return all;
}

export default function InvoiceReportPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedCurrency, setSelectedCurrency] = useState<string>("INR");
  const [selectedMonth, setSelectedMonth] = useState<string>("ALL");
  const [companyStatusFilter, setCompanyStatusFilter] = useState<"ALL" | InvoiceStatus>("ALL");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<"ALL" | InvoicePaymentStatus>("ALL");
  const [todayIso] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const currentMonthKey = todayIso.slice(0, 7);

  const loadData = useCallback(async () => {
    setRefreshing(true);
    try {
      const list = await fetchAllInvoicesForReport();
      setInvoices(list);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load invoice report");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchAllInvoicesForReport()
      .then((list) => {
        if (cancelled) return;
        setInvoices(list);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load invoice report");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const availableCurrencies = useMemo(() => {
    const set = new Set<string>();
    for (const inv of invoices) {
      if (inv.currency) set.add(inv.currency);
    }
    const list = Array.from(set);
    list.sort((a, b) => (a === "INR" ? -1 : b === "INR" ? 1 : a.localeCompare(b)));
    return list;
  }, [invoices]);

  const activeCurrency = availableCurrencies.includes(selectedCurrency)
    ? selectedCurrency
    : availableCurrencies[0] ?? "INR";

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const inv of invoices) {
      if ((inv.currency || "INR") !== activeCurrency) continue;
      if (inv.issueDate) set.add(getMonthKey(inv.issueDate));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [invoices, activeCurrency]);

  const activeMonth =
    selectedMonth === "ALL" || availableMonths.includes(selectedMonth)
      ? selectedMonth
      : "ALL";

  const activeMonthIdx = activeMonth === "ALL" ? -1 : availableMonths.indexOf(activeMonth);
  const canStepOlder =
    availableMonths.length > 0 &&
    (activeMonth === "ALL" || activeMonthIdx < availableMonths.length - 1);
  const canStepNewer = activeMonth !== "ALL" && activeMonthIdx > 0;
  const activePeriodLabel =
    activeMonth === "ALL" ? "All Months" : formatMonthFullLabel(activeMonth);

  const report = useMemo(() => {
    const isMonthFiltered = activeMonth !== "ALL";

    const periodInvoices = invoices.filter((inv) => {
      if ((inv.currency || "INR") !== activeCurrency) return false;
      if (isMonthFiltered && getMonthKey(inv.issueDate) !== activeMonth) return false;
      return true;
    });

    const filteredInvoices = periodInvoices.filter((inv) => {
      if (companyStatusFilter !== "ALL" && inv.status !== companyStatusFilter) return false;
      if (paymentStatusFilter !== "ALL") {
        if (inv.status === "CANCELLED") return false;
        if ((inv.paymentStatus || "UNPAID") !== paymentStatusFilter) return false;
      }
      return true;
    });

    let totalInvoiced = 0;
    let totalSubtotal = 0;
    let totalTax = 0;
    let totalDiscount = 0;
    let totalPaid = 0;
    let totalDue = 0;
    let activeCount = 0;
    let cancelledCount = 0;
    let overdueCount = 0;
    let overdueAmount = 0;

    const companyCounts: Record<string, { count: number; amount: number }> = {};
    const paymentCounts: Record<string, { count: number; amount: number }> = {};
    const monthlyMap = new Map<string, { monthKey: string; invoiced: number; paid: number }>();
    const dailyMap = new Map<string, { dayKey: string; invoiced: number; paid: number }>();

    for (const inv of filteredInvoices) {
      const grand = Number(inv.grandTotal || 0);
      const sub = Number(inv.subtotal || 0);
      const tax = Number(inv.taxAmount || 0);
      const disc = Number(inv.totalDiscount || 0);
      const paid = Number(inv.amountPaid || 0);
      const due = Number(inv.amountDue || 0);

      const cs = companyCounts[inv.status] ?? { count: 0, amount: 0 };
      cs.count += 1;
      cs.amount += grand;
      companyCounts[inv.status] = cs;

      if (inv.status === "CANCELLED") {
        cancelledCount += 1;
        continue;
      }

      activeCount += 1;
      totalInvoiced += grand;
      totalSubtotal += sub;
      totalTax += tax;
      totalDiscount += disc;
      totalPaid += paid;
      totalDue += due;

      const pStatus = inv.paymentStatus || "UNPAID";
      const ps = paymentCounts[pStatus] ?? { count: 0, amount: 0 };
      ps.count += 1;
      ps.amount += grand;
      paymentCounts[pStatus] = ps;

      if (pStatus === "OVERDUE") {
        overdueCount += 1;
        overdueAmount += due;
      }

      if (isMonthFiltered) {
        const dk = getDayKey(inv.issueDate);
        const entry = dailyMap.get(dk) ?? { dayKey: dk, invoiced: 0, paid: 0 };
        entry.invoiced += grand;
        entry.paid += paid;
        dailyMap.set(dk, entry);
      } else {
        const mk = getMonthKey(inv.issueDate);
        const entry = monthlyMap.get(mk) ?? { monthKey: mk, invoiced: 0, paid: 0 };
        entry.invoiced += grand;
        entry.paid += paid;
        monthlyMap.set(mk, entry);
      }
    }

    let trendData: Array<{ label: string; Invoiced: number; Paid: number }> = [];
    if (!isMonthFiltered) {
      trendData = Array.from(monthlyMap.values())
        .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
        .slice(-12)
        .map((m) => ({
          label: formatMonthLabel(m.monthKey),
          Invoiced: Math.round(m.invoiced * 100) / 100,
          Paid: Math.round(m.paid * 100) / 100,
        }));
    } else if (dailyMap.size > 0) {
      const [yr, mo] = activeMonth.split("-").map(Number);
      const daysInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
      const shortMon = new Date(Date.UTC(yr, mo - 1, 1)).toLocaleDateString("en-IN", {
        month: "short",
        timeZone: "UTC",
      });
      trendData = Array.from({ length: daysInMonth }, (_, idx) => {
        const dayNum = idx + 1;
        const dayKey = `${activeMonth}-${String(dayNum).padStart(2, "0")}`;
        const entry = dailyMap.get(dayKey);
        return {
          label: `${dayNum} ${shortMon}`,
          Invoiced: Math.round((entry?.invoiced ?? 0) * 100) / 100,
          Paid: Math.round((entry?.paid ?? 0) * 100) / 100,
        };
      });
    }

    const paidPct =
      totalInvoiced > 0 ? Math.min(100, Math.round((totalPaid / totalInvoiced) * 100)) : 0;

    return {
      filteredInvoices,
      totalInvoiced: Math.round(totalInvoiced * 100) / 100,
      totalSubtotal: Math.round(totalSubtotal * 100) / 100,
      totalTax: Math.round(totalTax * 100) / 100,
      totalDiscount: Math.round(totalDiscount * 100) / 100,
      totalPaid: Math.round(totalPaid * 100) / 100,
      totalDue: Math.round(totalDue * 100) / 100,
      paidPct,
      activeCount,
      cancelledCount,
      overdueCount,
      overdueAmount: Math.round(overdueAmount * 100) / 100,
      companyCounts,
      paymentCounts,
      trendData,
    };
  }, [invoices, activeCurrency, activeMonth, companyStatusFilter, paymentStatusFilter]);

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    const summarySheet = XLSX.utils.json_to_sheet([
      { Metric: "Period", Value: activePeriodLabel },
      { Metric: "Currency", Value: activeCurrency },
      { Metric: "Active Invoices", Value: report.activeCount },
      { Metric: "Cancelled Invoices", Value: report.cancelledCount },
      { Metric: "Subtotal (Pre-Tax)", Value: report.totalSubtotal },
      { Metric: "Total Tax", Value: report.totalTax },
      { Metric: "Total Discount", Value: report.totalDiscount },
      { Metric: "Total Invoiced", Value: report.totalInvoiced },
      { Metric: "Amount Collected", Value: report.totalPaid },
      { Metric: "Outstanding Due", Value: report.totalDue },
    ]);
    XLSX.utils.book_append_sheet(wb, summarySheet, "Summary");

    const statusSheet = XLSX.utils.json_to_sheet([
      ...COMPANY_STATUS_META.map((s) => ({
        Group: "Company Status",
        Status: s.label,
        Invoices: report.companyCounts[s.key]?.count || 0,
        Amount: Math.round((report.companyCounts[s.key]?.amount || 0) * 100) / 100,
        Currency: activeCurrency,
      })),
      ...PAYMENT_STATUS_META.map((s) => ({
        Group: "Payment Status",
        Status: s.label,
        Invoices: report.paymentCounts[s.key]?.count || 0,
        Amount: Math.round((report.paymentCounts[s.key]?.amount || 0) * 100) / 100,
        Currency: activeCurrency,
      })),
    ]);
    XLSX.utils.book_append_sheet(wb, statusSheet, "Status Breakdown");

    const invoicesSheet = XLSX.utils.json_to_sheet(
      report.filteredInvoices.map((inv) => ({
        "Invoice #": inv.invoiceNumber,
        Client: inv.customer?.company?.name || inv.customer?.primaryContact?.fullName || "Direct Client",
        "Issue Date": inv.issueDate.slice(0, 10),
        "Due Date": inv.dueDate.slice(0, 10),
        "Company Status": inv.status,
        "Payment Status": inv.status === "CANCELLED" ? "VOID" : inv.paymentStatus || "UNPAID",
        Currency: inv.currency,
        Subtotal: Number(inv.subtotal || 0),
        Tax: Number(inv.taxAmount || 0),
        "Grand Total": Number(inv.grandTotal || 0),
        Paid: Number(inv.amountPaid || 0),
        Due: Number(inv.amountDue || 0),
      }))
    );
    XLSX.utils.book_append_sheet(wb, invoicesSheet, "Invoices");

    const todayStr = new Date().toISOString().slice(0, 10);
    const suffix = activeMonth === "ALL" ? todayStr : activeMonth;
    XLSX.writeFile(wb, `invoice-report-${activeCurrency}-${suffix}.xlsx`);
  };

  return (
    <div className="min-w-0 space-y-6 pb-10">
      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Invoice Report</h1>
         
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={refreshing || loading}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-2xs hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            title="Refresh"
          >
            <RotateCw className={`h-4 w-4 ${refreshing ? "animate-spin text-[#1d61e7]" : ""}`} />
          </button>

          <Link
            to="/invoices"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <Receipt className="h-3.5 w-3.5 text-slate-500" />
            <span>Open Invoices</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          <AlertCircle className="h-4 w-4 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-[#1d61e7]" />
          <span className="ml-2 text-sm">Loading invoice report...</span>
        </div>
      ) : invoices.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white py-14 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">No invoices to report yet</p>
          <p className="mt-1 text-xs text-slate-400">
            Create invoices to generate issuance and status analytics.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* TOOLBAR */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {availableCurrencies.length > 1 && (
                <div className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1 w-fit">
                  {availableCurrencies.map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => setSelectedCurrency(curr)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                        activeCurrency === curr
                          ? "bg-[#1d61e7] text-white"
                          : "text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {curr}
                    </button>
                  ))}
                </div>
              )}

              {/* Monthwise Filter */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!canStepOlder}
                  onClick={() => {
                    if (activeMonth === "ALL") {
                      if (availableMonths[0]) setSelectedMonth(availableMonths[0]);
                    } else if (activeMonthIdx < availableMonths.length - 1) {
                      setSelectedMonth(availableMonths[activeMonthIdx + 1]);
                    }
                  }}
                  aria-label="Previous month"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-2xs hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>

                <div className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 shadow-2xs">
                  <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <select
                    aria-label="Filter by month"
                    value={activeMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="bg-transparent pr-1 text-xs font-semibold text-slate-700 outline-none cursor-pointer"
                  >
                    <option value="ALL">All Months</option>
                    {availableMonths.map((mk) => (
                      <option key={mk} value={mk}>
                        {formatMonthFullLabel(mk)}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={!canStepNewer}
                  onClick={() => {
                    if (activeMonthIdx > 0) {
                      setSelectedMonth(availableMonths[activeMonthIdx - 1]);
                    }
                  }}
                  aria-label="Next month"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-2xs hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>

                {availableMonths.includes(currentMonthKey) && activeMonth !== currentMonthKey && (
                  <button
                    type="button"
                    onClick={() => setSelectedMonth(currentMonthKey)}
                    className="inline-flex h-8 items-center rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition cursor-pointer"
                  >
                    This Month
                  </button>
                )}

                {activeMonth !== "ALL" && (
                  <button
                    type="button"
                    onClick={() => setSelectedMonth("ALL")}
                    className="inline-flex h-8 items-center gap-1 rounded-xl border border-blue-200 bg-blue-50/70 px-2.5 text-xs font-semibold text-[#1d61e7] hover:bg-blue-100/70 transition cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                    <span>All Months</span>
                  </button>
                )}
              </div>

              <select
                value={companyStatusFilter}
                onChange={(e) => setCompanyStatusFilter(e.target.value as "ALL" | InvoiceStatus)}
                aria-label="Filter by company status"
                className="h-8 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-[#1d61e7]"
              >
                <option value="ALL">All Company Statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="ISSUED">Issued</option>
                <option value="SENT">Sent</option>
                <option value="CANCELLED">Cancelled</option>
              </select>

              <select
                value={paymentStatusFilter}
                onChange={(e) =>
                  setPaymentStatusFilter(e.target.value as "ALL" | InvoicePaymentStatus)
                }
                aria-label="Filter by payment status"
                className="h-8 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-[#1d61e7]"
              >
                <option value="ALL">All Payment Statuses</option>
                <option value="UNPAID">Unpaid</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
                <option value="PAID">Paid</option>
                <option value="OVERDUE">Overdue</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={report.filteredInvoices.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Excel Report</span>
            </button>
          </div>

          {/* 4 KPI CARDS */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Invoiced"
              value={formatInvoiceAmount(report.totalInvoiced, activeCurrency)}
              subtext={
                <span>
                  {report.activeCount} active • {report.cancelledCount} cancelled
                </span>
              }
              color="blue"
            />
            <StatCard
              label="Tax & Discounts"
              value={formatInvoiceAmount(report.totalTax, activeCurrency)}
              subtext={
                <span>Discounts: {formatInvoiceAmount(report.totalDiscount, activeCurrency)}</span>
              }
              color="indigo"
            />
            <StatCard
              label="Collected Against Invoices"
              value={formatInvoiceAmount(report.totalPaid, activeCurrency)}
              subtext={<span>{report.paidPct}% of total invoiced</span>}
              color="emerald"
            />
            <StatCard
              label="Outstanding Due"
              value={formatInvoiceAmount(report.totalDue, activeCurrency)}
              subtext={
                <span>
                  {report.overdueCount} overdue (
                  {formatInvoiceAmount(report.overdueAmount, activeCurrency)})
                </span>
              }
              color="amber"
            />
          </div>

          {/* TREND CHART + STATUS BREAKDOWN */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Invoice Issuance vs Paid</h3>
                  <p className="text-[11px] text-slate-400">
                    {activeMonth === "ALL"
                      ? `Monthly breakdown in ${activeCurrency}`
                      : `Daily breakdown for ${activePeriodLabel} (${activeCurrency})`}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#1d61e7]" />
                    Invoiced
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                    Paid
                  </span>
                </div>
              </div>

              {report.trendData.length === 0 ? (
                <div className="flex h-56 items-center justify-center text-xs text-slate-400">
                  No invoice activity for this filter.
                </div>
              ) : (
                <div className="mt-4 h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={report.trendData}
                      margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
                      barGap={6}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: "#64748b" }}
                        tickLine={false}
                        axisLine={false}
                        minTickGap={16}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: "#64748b" }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v: number) => formatCompactAxis(v, activeCurrency)}
                      />
                      <Tooltip
                        formatter={(value) => formatInvoiceAmount(Number(value ?? 0), activeCurrency)}
                        contentStyle={{
                          borderRadius: "12px",
                          borderColor: "#e2e8f0",
                          fontSize: "12px",
                        }}
                      />
                      <Bar dataKey="Invoiced" fill="#1d61e7" radius={[5, 5, 0, 0]} maxBarSize={32} />
                      <Bar dataKey="Paid" fill="#10b981" radius={[5, 5, 0, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">By Company Status</h3>
                <p className="text-[11px] text-slate-400">Workflow distribution ({activePeriodLabel})</p>
                <div className="mt-3 space-y-2.5">
                  {COMPANY_STATUS_META.map((s) => {
                    const entry = report.companyCounts[s.key] ?? { count: 0, amount: 0 };
                    const total = report.filteredInvoices.length || 1;
                    const pct = Math.round((entry.count / total) * 100);
                    return (
                      <div key={s.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-700">
                            {s.label} ({entry.count})
                          </span>
                          <span className="font-bold text-slate-900">
                            {formatInvoiceAmount(entry.amount, activeCurrency)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${s.color}`}
                            style={{ width: `${entry.count > 0 ? Math.max(4, pct) : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-sm font-bold text-slate-900">By Payment Status</h3>
                <p className="text-[11px] text-slate-400">Active invoices settlement breakdown</p>
                <div className="mt-3 space-y-2.5">
                  {PAYMENT_STATUS_META.map((s) => {
                    const entry = report.paymentCounts[s.key] ?? { count: 0, amount: 0 };
                    const total = report.activeCount || 1;
                    const pct = Math.round((entry.count / total) * 100);
                    return (
                      <div key={s.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-700">
                            {s.label} ({entry.count})
                          </span>
                          <span className="font-bold text-slate-900">
                            {formatInvoiceAmount(entry.amount, activeCurrency)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${s.color}`}
                            style={{ width: `${entry.count > 0 ? Math.max(4, pct) : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* INVOICES TABLE */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Invoices Breakdown ({report.filteredInvoices.length})
                </h3>
                <p className="text-[11px] text-slate-400">
                  All matching invoices for {activePeriodLabel} in {activeCurrency}
                </p>
              </div>
            </div>

            {report.filteredInvoices.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No invoices match the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <th className="px-4 py-3">Invoice #</th>
                      <th className="px-4 py-3">Client</th>
                      <th className="px-4 py-3">Issue / Due</th>
                      <th className="px-4 py-3 text-center">Company Status</th>
                      <th className="px-4 py-3 text-center">Payment Status</th>
                      <th className="px-4 py-3 text-right">Tax</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.filteredInvoices.map((inv) => {
                      const pBadge = getPaymentStatusBadge(inv);
                      const due = Number(inv.amountDue || 0);
                      return (
                        <tr key={inv.id} className="hover:bg-slate-50/70 transition">
                          <td className="px-4 py-3 text-xs font-semibold">
                            <Link
                              to={`/invoices/${inv.id}`}
                              className="text-[#1d61e7] hover:underline"
                            >
                              {inv.invoiceNumber}
                            </Link>
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-xs font-semibold text-slate-900">
                              {inv.customer?.company?.name ||
                                inv.customer?.primaryContact?.fullName ||
                                "Direct Client"}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-[11px] text-slate-500 whitespace-nowrap">
                            <div>Issued: {new Date(inv.issueDate).toLocaleDateString("en-IN")}</div>
                            <div className="text-slate-400">
                              Due: {new Date(inv.dueDate).toLocaleDateString("en-IN")}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getCompanyStatusBadge(
                                inv.status
                              )}`}
                            >
                              {inv.status.replace(/_/g, " ")}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${pBadge.cls}`}
                            >
                              <Clock className="h-2.5 w-2.5" />
                              {pBadge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-slate-600">
                            {formatInvoiceAmount(inv.taxAmount, inv.currency)}
                          </td>
                          <td className="px-4 py-3 text-right text-xs font-semibold text-slate-900">
                            {formatInvoiceAmount(inv.grandTotal, inv.currency)}
                          </td>
                          <td className="px-4 py-3 text-right text-xs font-bold">
                            {due <= 0 || inv.status === "CANCELLED" ? (
                              <span className="text-emerald-600">—</span>
                            ) : (
                              <span className="text-amber-700">
                                {formatInvoiceAmount(due, inv.currency)}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
