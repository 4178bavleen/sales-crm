import { useMemo, useState } from "react";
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
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  X,
} from "lucide-react";
import StatCard from "../../components/ui/StatCard";
import { formatInvoiceAmount } from "../../lib/invoices";
import type { CustomerLedgerNode, InvoicePaymentMethod } from "../../types/invoice";

const METHOD_LABELS: Record<InvoicePaymentMethod, string> = {
  BANK_TRANSFER: "Bank Transfer",
  UPI: "UPI",
  CASH: "Cash",
  CHEQUE: "Cheque",
  CREDIT_CARD: "Credit Card",
  DEBIT_CARD: "Debit Card",
  OTHER: "Other",
};

const METHOD_BAR_COLORS: Record<InvoicePaymentMethod, string> = {
  BANK_TRANSFER: "bg-[#1d61e7]",
  UPI: "bg-emerald-500",
  CASH: "bg-amber-500",
  CHEQUE: "bg-indigo-500",
  CREDIT_CARD: "bg-violet-500",
  DEBIT_CARD: "bg-sky-500",
  OTHER: "bg-slate-400",
};

function parseUtcDay(dateStr: string): Date {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return new Date(0);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function getMonthKey(dateStr: string): string {
  const d = parseUtcDay(dateStr);
  const yr = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${yr}-${mo}`;
}

function getDayKey(dateStr: string): string {
  const d = parseUtcDay(dateStr);
  const yr = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dy = String(d.getUTCDate()).padStart(2, "0");
  return `${yr}-${mo}-${dy}`;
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
  const formatted = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(val);
  return formatted;
}

interface PaymentReportProps {
  ledgers: CustomerLedgerNode[];
}

export default function PaymentReport({ ledgers }: PaymentReportProps) {
  const [selectedCurrency, setSelectedCurrency] = useState<string>("INR");
  const [selectedMonth, setSelectedMonth] = useState<string>("ALL");
  const [todayIso] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const currentMonthKey = todayIso.slice(0, 7);

  const availableCurrencies = useMemo(() => {
    const set = new Set<string>();
    for (const l of ledgers) {
      for (const inv of l.invoices) {
        if (inv.currency) set.add(inv.currency);
      }
    }
    const list = Array.from(set);
    list.sort((a, b) => {
      if (a === "INR") return -1;
      if (b === "INR") return 1;
      return a.localeCompare(b);
    });
    return list;
  }, [ledgers]);

  const activeCurrency = availableCurrencies.includes(selectedCurrency)
    ? selectedCurrency
    : availableCurrencies[0] ?? "INR";

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const l of ledgers) {
      for (const inv of l.invoices) {
        if ((inv.currency || "INR") !== activeCurrency) continue;
        if (inv.issueDate) set.add(getMonthKey(inv.issueDate));
        for (const pay of inv.payments) {
          if (pay.paymentDate) set.add(getMonthKey(pay.paymentDate));
        }
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [ledgers, activeCurrency]);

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
    const todayUtc = parseUtcDay(todayIso);
    const isMonthFiltered = activeMonth !== "ALL";

    let billedInPeriod = 0;
    let invoicesInPeriod = 0;
    let collectedInPeriod = 0;
    let paymentsInPeriod = 0;
    let totalDaysToPay = 0;
    let daysCount = 0;

    const monthlyMap = new Map<string, { monthKey: string; billed: number; collected: number }>();
    const dailyMap = new Map<string, { dayKey: string; billed: number; collected: number }>();
    const methodMap = new Map<
      InvoicePaymentMethod,
      { method: InvoicePaymentMethod; amount: number; count: number }
    >();

    const aging = {
      current: { label: "Not Yet Due", amount: 0, count: 0 },
      days1to30: { label: "1-30 Days Overdue", amount: 0, count: 0 },
      days31to60: { label: "31-60 Days Overdue", amount: 0, count: 0 },
      days60plus: { label: "60+ Days Overdue", amount: 0, count: 0 },
    };

    const clientRows: Array<{
      customerKey: string;
      companyName: string;
      contactName: string | null;
      invoiceCount: number;
      paymentCount: number;
      billed: number;
      collected: number;
      openDue: number;
      overdueDue: number;
      collectionPct: number;
    }> = [];

    const periodTransactions: Array<{
      Date: string;
      Client: string;
      Invoice: string;
      Method: string;
      Reference: string;
      Amount: number;
      Currency: string;
    }> = [];

    for (const ledger of ledgers) {
      const currencyInvoices = ledger.invoices.filter(
        (inv) => (inv.currency || "INR") === activeCurrency
      );
      if (currencyInvoices.length === 0) continue;

      let clientBilled = 0;
      let clientCollected = 0;
      let clientInvCount = 0;
      let clientPayCount = 0;
      let clientOpenDue = 0;
      let clientOverdueDue = 0;

      for (const inv of currencyInvoices) {
        const invDue = Number(inv.amountDue || 0);
        const invTotal = Number(inv.grandTotal || 0);
        const mkInv = getMonthKey(inv.issueDate);
        const invoiceMatchesPeriod = !isMonthFiltered || mkInv === activeMonth;

        if (invoiceMatchesPeriod) {
          if (invDue > 0) {
            clientOpenDue += invDue;
            const dueUtc = parseUtcDay(inv.dueDate);
            const daysPastDue = Math.floor(
              (todayUtc.getTime() - dueUtc.getTime()) / 86_400_000
            );

            if (daysPastDue <= 0 || inv.status === "DRAFT") {
              aging.current.amount += invDue;
              aging.current.count += 1;
            } else if (daysPastDue <= 30) {
              aging.days1to30.amount += invDue;
              aging.days1to30.count += 1;
              clientOverdueDue += invDue;
            } else if (daysPastDue <= 60) {
              aging.days31to60.amount += invDue;
              aging.days31to60.count += 1;
              clientOverdueDue += invDue;
            } else {
              aging.days60plus.amount += invDue;
              aging.days60plus.count += 1;
              clientOverdueDue += invDue;
            }
          }

          billedInPeriod += invTotal;
          invoicesInPeriod += 1;
          clientBilled += invTotal;
          clientInvCount += 1;

          if (isMonthFiltered) {
            const dkInv = getDayKey(inv.issueDate);
            const dInvEntry = dailyMap.get(dkInv) ?? { dayKey: dkInv, billed: 0, collected: 0 };
            dInvEntry.billed += invTotal;
            dailyMap.set(dkInv, dInvEntry);
          } else {
            const mInvEntry = monthlyMap.get(mkInv) ?? { monthKey: mkInv, billed: 0, collected: 0 };
            mInvEntry.billed += invTotal;
            monthlyMap.set(mkInv, mInvEntry);
          }
        }

        const issueUtc = parseUtcDay(inv.issueDate);

        for (const pay of inv.payments) {
          const mk = getMonthKey(pay.paymentDate);
          if (isMonthFiltered && mk !== activeMonth) continue;

          const amt = Number(pay.amount || 0);
          collectedInPeriod += amt;
          paymentsInPeriod += 1;
          clientCollected += amt;
          clientPayCount += 1;

          const payUtc = parseUtcDay(pay.paymentDate);
          const diffDays = Math.max(
            0,
            Math.round((payUtc.getTime() - issueUtc.getTime()) / 86_400_000)
          );
          totalDaysToPay += diffDays;
          daysCount += 1;

          if (isMonthFiltered) {
            const dk = getDayKey(pay.paymentDate);
            const dEntry = dailyMap.get(dk) ?? { dayKey: dk, billed: 0, collected: 0 };
            dEntry.collected += amt;
            dailyMap.set(dk, dEntry);
          } else {
            const mEntry = monthlyMap.get(mk) ?? { monthKey: mk, billed: 0, collected: 0 };
            mEntry.collected += amt;
            monthlyMap.set(mk, mEntry);
          }

          const methodEntry = methodMap.get(pay.paymentMethod) ?? {
            method: pay.paymentMethod,
            amount: 0,
            count: 0,
          };
          methodEntry.amount += amt;
          methodEntry.count += 1;
          methodMap.set(pay.paymentMethod, methodEntry);

          periodTransactions.push({
            Date: pay.paymentDate.slice(0, 10),
            Client: ledger.companyName,
            Invoice: inv.invoiceNumber,
            Method: METHOD_LABELS[pay.paymentMethod] || pay.paymentMethod,
            Reference: pay.reference || "",
            Amount: amt,
            Currency: activeCurrency,
          });
        }
      }

      if (clientInvCount > 0 || clientPayCount > 0 || (!isMonthFiltered && clientOpenDue > 0)) {
        const pct =
          clientBilled > 0
            ? Math.min(100, Math.round((clientCollected / clientBilled) * 100))
            : clientCollected > 0
            ? 100
            : 0;

        clientRows.push({
          customerKey: String(ledger.customerId ?? "unassigned"),
          companyName: ledger.companyName,
          contactName: ledger.contactName,
          invoiceCount: clientInvCount,
          paymentCount: clientPayCount,
          billed: Math.round(clientBilled * 100) / 100,
          collected: Math.round(clientCollected * 100) / 100,
          openDue: Math.round(clientOpenDue * 100) / 100,
          overdueDue: Math.round(clientOverdueDue * 100) / 100,
          collectionPct: pct,
        });
      }
    }

    clientRows.sort(
      (a, b) => b.collected - a.collected || b.openDue - a.openDue || b.billed - a.billed
    );

    let trendData: Array<{ month: string; Billed: number; Collected: number }> = [];
    if (!isMonthFiltered) {
      trendData = Array.from(monthlyMap.values())
        .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
        .slice(-12)
        .map((item) => ({
          month: formatMonthLabel(item.monthKey),
          Billed: Math.round(item.billed * 100) / 100,
          Collected: Math.round(item.collected * 100) / 100,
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
          month: `${dayNum} ${shortMon}`,
          Billed: Math.round((entry?.billed ?? 0) * 100) / 100,
          Collected: Math.round((entry?.collected ?? 0) * 100) / 100,
        };
      });
    }

    const methodBreakdown = Array.from(methodMap.values())
      .sort((a, b) => b.amount - a.amount)
      .map((m) => ({
        ...m,
        amount: Math.round(m.amount * 100) / 100,
        sharePct:
          collectedInPeriod > 0 ? Math.round((m.amount / collectedInPeriod) * 100) : 0,
      }));

    const totalOpenReceivables =
      aging.current.amount +
      aging.days1to30.amount +
      aging.days31to60.amount +
      aging.days60plus.amount;

    const agingBuckets = [
      { key: "current", color: "bg-emerald-500", text: "text-emerald-700", ...aging.current },
      { key: "days1to30", color: "bg-amber-400", text: "text-amber-700", ...aging.days1to30 },
      { key: "days31to60", color: "bg-orange-500", text: "text-orange-700", ...aging.days31to60 },
      { key: "days60plus", color: "bg-rose-500", text: "text-rose-700", ...aging.days60plus },
    ].map((b) => ({
      ...b,
      amount: Math.round(b.amount * 100) / 100,
      sharePct:
        totalOpenReceivables > 0 ? Math.round((b.amount / totalOpenReceivables) * 100) : 0,
    }));

    const collectionRate =
      billedInPeriod > 0
        ? Math.min(100, Math.round((collectedInPeriod / billedInPeriod) * 100))
        : collectedInPeriod > 0
        ? 100
        : 0;

    const avgDaysToPay = daysCount > 0 ? Math.round(totalDaysToPay / daysCount) : null;

    periodTransactions.sort((a, b) => b.Date.localeCompare(a.Date));

    return {
      billedInPeriod: Math.round(billedInPeriod * 100) / 100,
      invoicesInPeriod,
      collectedInPeriod: Math.round(collectedInPeriod * 100) / 100,
      paymentsInPeriod,
      collectionRate,
      avgDaysToPay,
      monthlyTrend: trendData,
      methodBreakdown,
      agingBuckets,
      totalOpenReceivables: Math.round(totalOpenReceivables * 100) / 100,
      clientRows,
      periodTransactions,
    };
  }, [ledgers, activeCurrency, activeMonth, todayIso]);

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    const summarySheet = XLSX.utils.json_to_sheet([
      { Metric: "Period", Value: activePeriodLabel },
      { Metric: "Currency", Value: activeCurrency },
      { Metric: "Total Billed", Value: report.billedInPeriod },
      { Metric: "Invoices Issued", Value: report.invoicesInPeriod },
      { Metric: "Total Collected", Value: report.collectedInPeriod },
      { Metric: "Payments Recorded", Value: report.paymentsInPeriod },
      { Metric: "Collection Rate (%)", Value: report.collectionRate },
      {
        Metric: "Avg. Days to Pay",
        Value: report.avgDaysToPay !== null ? `${report.avgDaysToPay} days` : "N/A",
      },
      { Metric: "Open Receivables (Snapshot)", Value: report.totalOpenReceivables },
    ]);
    XLSX.utils.book_append_sheet(wb, summarySheet, "Summary");

    const clientSheet = XLSX.utils.json_to_sheet(
      report.clientRows.map((c) => ({
        Client: c.companyName,
        Contact: c.contactName || "",
        Currency: activeCurrency,
        "Invoices": c.invoiceCount,
        "Billed": c.billed,
        "Collected": c.collected,
        "Collection %": `${c.collectionPct}%`,
        "Current Open Due": c.openDue,
        "Current Overdue": c.overdueDue,
      }))
    );
    XLSX.utils.book_append_sheet(wb, clientSheet, "Client Summary");

    const agingSheet = XLSX.utils.json_to_sheet(
      report.agingBuckets.map((b) => ({
        Bucket: b.label,
        "Open Invoices": b.count,
        "Amount Due": b.amount,
        Currency: activeCurrency,
        "Share %": `${b.sharePct}%`,
      }))
    );
    XLSX.utils.book_append_sheet(wb, agingSheet, "Aging Buckets");

    const txSheet = XLSX.utils.json_to_sheet(report.periodTransactions);
    XLSX.utils.book_append_sheet(wb, txSheet, "Payments");

    const todayStr = new Date().toISOString().slice(0, 10);
    const filenameSuffix = activeMonth === "ALL" ? todayStr : activeMonth;
    XLSX.writeFile(wb, `payment-report-${activeCurrency}-${filenameSuffix}.xlsx`);
  };

  if (ledgers.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center">
        <BarChart3 className="mx-auto h-8 w-8 text-slate-300" />
        <p className="mt-2 text-sm font-semibold text-slate-700">No payment data to report yet</p>
        <p className="mt-1 text-xs text-slate-400">
          Create invoices and record payments to generate analytics.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* REPORT TOOLBAR */}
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
              title="Previous month"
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
              title="Next month"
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
        </div>

        <button
          type="button"
          onClick={handleExportExcel}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export Excel Report</span>
        </button>
      </div>

      {/* 4 GLOBAL STAT CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Collected"
          value={formatInvoiceAmount(report.collectedInPeriod, activeCurrency)}
          subtext={
            <span>
              {report.paymentsInPeriod} payment{report.paymentsInPeriod !== 1 ? "s" : ""} recorded
            </span>
          }
          color="emerald"
        />

        <StatCard
          label="Total Billed"
          value={formatInvoiceAmount(report.billedInPeriod, activeCurrency)}
          subtext={
            <span>
              {report.invoicesInPeriod} invoice{report.invoicesInPeriod !== 1 ? "s" : ""} issued
            </span>
          }
          color="blue"
        />

        <StatCard
          label="Collection Rate"
          value={`${report.collectionRate}%`}
          subtext={<span>Collected vs total billed</span>}
          color="indigo"
        />

        <StatCard
          label="Avg. Days to Pay"
          value={report.avgDaysToPay !== null ? `${report.avgDaysToPay} days` : "—"}
          subtext={<span>From invoice date to receipt</span>}
          color="amber"
        />
      </div>

      {/* TREND CHART + METHOD BREAKDOWN */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Billed vs Collected Trend</h3>
              <p className="text-[11px] text-slate-400">
                {activeMonth === "ALL"
                  ? `Monthly comparison in ${activeCurrency}`
                  : `Daily breakdown for ${activePeriodLabel} (${activeCurrency})`}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-slate-300" />
                Billed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#1d61e7]" />
                Collected
              </span>
            </div>
          </div>

          {report.monthlyTrend.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-slate-400">
              No monthly activity yet.
            </div>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={report.monthlyTrend}
                  margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
                  barGap={6}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="month"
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
                  <Bar dataKey="Billed" fill="#cbd5e1" radius={[5, 5, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="Collected" fill="#1d61e7" radius={[5, 5, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* PAYMENT METHODS */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col">
          <div>
            <h3 className="text-sm font-bold text-slate-900">By Payment Method</h3>
            <p className="text-[11px] text-slate-400">
              {activeMonth === "ALL"
                ? `Share of total collections (${activeCurrency})`
                : `Share of collections in ${activePeriodLabel} (${activeCurrency})`}
            </p>
          </div>

          {report.methodBreakdown.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-10 text-xs text-slate-400">
              No payments recorded yet.
            </div>
          ) : (
            <div className="mt-4 space-y-3.5">
              {report.methodBreakdown.map((item) => (
                <div key={item.method} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">
                      {METHOD_LABELS[item.method] || item.method}
                    </span>
                    <span className="font-bold text-slate-900">
                      {formatInvoiceAmount(item.amount, activeCurrency)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${METHOD_BAR_COLORS[item.method]}`}
                      style={{ width: `${Math.max(4, item.sharePct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>
                      {item.count} payment{item.count !== 1 ? "s" : ""}
                    </span>
                    <span>{item.sharePct}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* RECEIVABLES AGING SNAPSHOT */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Receivables Aging</h3>
            <p className="text-[11px] text-slate-400">
              {activeMonth === "ALL"
                ? `Current open invoice balances grouped by days past due (${activeCurrency})`
                : `Open balances for invoices issued in ${activePeriodLabel} (${activeCurrency})`}
            </p>
          </div>
          <span className="text-xs font-bold text-slate-700">
            Total Open: {formatInvoiceAmount(report.totalOpenReceivables, activeCurrency)}
          </span>
        </div>

        {report.totalOpenReceivables > 0 && (
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            {report.agingBuckets.map((b) =>
              b.amount > 0 ? (
                <div
                  key={b.key}
                  className={b.color}
                  style={{ width: `${Math.max(2, b.sharePct)}%` }}
                  title={`${b.label}: ${formatInvoiceAmount(b.amount, activeCurrency)}`}
                />
              ) : null
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {report.agingBuckets.map((b) => (
            <div key={b.key} className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3">
              <div className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${b.color}`} />
                <span className="text-[11px] font-semibold text-slate-600">{b.label}</span>
              </div>
              <p className={`mt-1 text-base font-bold ${b.text}`}>
                {formatInvoiceAmount(b.amount, activeCurrency)}
              </p>
              <p className="text-[10px] text-slate-400">
                {b.count} invoice{b.count !== 1 ? "s" : ""} • {b.sharePct}%
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* CLIENT-WISE COLLECTION SUMMARY TABLE */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Client Payment Summary</h3>
            <p className="text-[11px] text-slate-400">
              {activeMonth === "ALL"
                ? `Billed, collected, and current balance due per client (${activeCurrency})`
                : `Billed, collected, and open balance for ${activePeriodLabel} (${activeCurrency})`}
            </p>
          </div>
        </div>

        {report.clientRows.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            No client activity for {activeCurrency}
            {activeMonth !== "ALL" ? ` in ${activePeriodLabel}` : ""} yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3 text-right">Invoices</th>
                  <th className="px-4 py-3 text-right">Billed</th>
                  <th className="px-4 py-3 text-right">Collected</th>
                  <th className="px-4 py-3">Collection %</th>
                  <th className="px-4 py-3 text-right">Open Balance</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.clientRows.map((row) => (
                  <tr key={row.customerKey} className="hover:bg-slate-50/70 transition">
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-slate-900">{row.companyName}</p>
                      {row.contactName && (
                        <p className="text-[11px] text-slate-400">{row.contactName}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-600">
                      {row.invoiceCount}
                    </td>
                    <td className="px-4 py-3 text-right text-xs font-medium text-slate-700">
                      {formatInvoiceAmount(row.billed, activeCurrency)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs font-bold text-emerald-700">
                      {formatInvoiceAmount(row.collected, activeCurrency)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${row.collectionPct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-semibold text-slate-600">
                          {row.collectionPct}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-xs font-bold">
                      {row.openDue <= 0 ? (
                        <span className="text-emerald-600">—</span>
                      ) : (
                        <span className={row.overdueDue > 0 ? "text-rose-600" : "text-amber-700"}>
                          {formatInvoiceAmount(row.openDue, activeCurrency)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {row.openDue <= 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          Settled
                        </span>
                      ) : row.overdueDue > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                          <AlertCircle className="h-2.5 w-2.5" />
                          Overdue
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          <Clock className="h-2.5 w-2.5" />
                          Due
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
