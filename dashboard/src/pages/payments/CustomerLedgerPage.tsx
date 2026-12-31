import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  GitBranch,
  Loader2,
  Plus,
  RotateCw,
  Search,
  Table as TableIcon,
  Wallet,
  X,
} from "lucide-react";
import StatCard from "../../components/ui/StatCard";
import { hasPermission } from "../../components/auth/ProtectedRoute";
import CustomerLedgerTree from "./CustomerLedgerTree";
import {
  downloadCustomerReportPdf,
  fetchInvoicePaymentsLedger,
  recordInvoicePayment,
  formatInvoiceAmount,
} from "../../lib/invoices";
import type {
  CustomerLedgerInvoiceNode,
  CustomerLedgerNode,
  InvoicePaymentLedgerInvoiceRef,
  InvoicePaymentMethod,
  InvoicePaymentsLedgerSummary,
} from "../../types/invoice";

const PAYMENT_METHOD_LABELS: Record<InvoicePaymentMethod, string> = {
  BANK_TRANSFER: "Bank Transfer",
  UPI: "UPI",
  CASH: "Cash",
  CHEQUE: "Cheque",
  CREDIT_CARD: "Credit Card",
  DEBIT_CARD: "Debit Card",
  OTHER: "Other",
};

const PAYMENT_METHODS: InvoicePaymentMethod[] = [
  "BANK_TRANSFER",
  "UPI",
  "CASH",
  "CHEQUE",
  "CREDIT_CARD",
  "DEBIT_CARD",
  "OTHER",
];

const LEDGER_STATUS_STYLE: Record<
  CustomerLedgerNode["status"],
  { label: string; badge: string }
> = {
  SETTLED: {
    label: "Settled",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  PARTIAL: {
    label: "Partial",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
  },
  DUE: {
    label: "Due",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
  },
  OVERDUE: {
    label: "Overdue",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

function formatShortDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return dateStr.slice(0, 10);
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getCurrencySymbol(currencyCode = "INR"): string {
  try {
    const parts = new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currencyCode || "INR",
    }).formatToParts(0);
    return parts.find((p) => p.type === "currency")?.value || currencyCode;
  } catch {
    return currencyCode || "₹";
  }
}

function getClientLabel(inv?: InvoicePaymentLedgerInvoiceRef | null): {
  company: string;
  contact: string;
} {
  const company = inv?.customer?.company?.name || "Client Account";
  const contact = inv?.customer?.primaryContact?.fullName || "";
  return { company, contact };
}

export default function CustomerLedgerPage() {
  const canRecordPayment = hasPermission("invoices.edit");

  const [openInvoices, setOpenInvoices] = useState<InvoicePaymentLedgerInvoiceRef[]>([]);
  const [customerLedgers, setCustomerLedgers] = useState<CustomerLedgerNode[]>([]);
  const [summary, setSummary] = useState<InvoicePaymentsLedgerSummary>({
    totalCollected: 0,
    collectedThisMonth: 0,
    paymentCount: 0,
    totalOutstanding: 0,
    openInvoicesCount: 0,
    overdueAmount: 0,
    overdueCount: 0,
  });

  const [viewMode, setViewMode] = useState<"GRAPHICAL" | "TABULAR">("GRAPHICAL");
  const [tableSearch, setTableSearch] = useState("");
  const [tableStatusFilter, setTableStatusFilter] = useState<"ALL" | "OPEN" | "OVERDUE" | "SETTLED">("ALL");
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Record Payment Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | "">("");
  const [payAmount, setPayAmount] = useState<string>("");
  const [payDate, setPayDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState<InvoicePaymentMethod>("BANK_TRANSFER");
  const [payReference, setPayReference] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [syncToCashflow, setSyncToCashflow] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  const loadData = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetchInvoicePaymentsLedger({ page: 1, limit: 1 });
      setOpenInvoices(res.openInvoices);
      setCustomerLedgers(res.customerLedgers || []);
      setSummary(res.summary);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load customer report";
      showToast("error", message);
    } finally {
      setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    let cancelled = false;
    fetchInvoicePaymentsLedger({ page: 1, limit: 1 })
      .then((res) => {
        if (cancelled) return;
        setOpenInvoices(res.openInvoices);
        setCustomerLedgers(res.customerLedgers || []);
        setSummary(res.summary);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : "Failed to load customer report";
        showToast("error", message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const selectedInvoice = useMemo(
    () => openInvoices.find((inv) => inv.id === Number(selectedInvoiceId)) ?? null,
    [openInvoices, selectedInvoiceId]
  );

  const openRecordModal = (invoice?: InvoicePaymentLedgerInvoiceRef) => {
    const target = invoice ?? openInvoices[0] ?? null;
    setSelectedInvoiceId(target ? target.id : "");
    setPayAmount(target ? String(Number(target.amountDue || 0)) : "");
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayMethod("BANK_TRANSFER");
    setPayReference("");
    setPayNotes("");
    setSyncToCashflow(true);
    setModalOpen(true);
  };

  const handleInvoiceSelect = (val: string) => {
    const idNum = Number(val);
    setSelectedInvoiceId(idNum || "");
    const match = openInvoices.find((i) => i.id === idNum);
    setPayAmount(match ? String(Number(match.amountDue || 0)) : "");
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) {
      showToast("error", "Please select an invoice.");
      return;
    }
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast("error", "Please enter a valid payment amount.");
      return;
    }
    const maxDue = Number(selectedInvoice.amountDue || 0);
    if (amt > maxDue) {
      showToast(
        "error",
        `Amount cannot exceed balance due (${formatInvoiceAmount(maxDue, selectedInvoice.currency)}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      await recordInvoicePayment(selectedInvoice.id, {
        amount: amt,
        paymentDate: payDate,
        paymentMethod: payMethod,
        reference: payReference.trim() || null,
        notes: payNotes.trim() || null,
        syncToCashflow,
      });
      setModalOpen(false);
      showToast("success", `Recorded payment for ${selectedInvoice.invoiceNumber}.`);
      await loadData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to record payment";
      showToast("error", message);
    } finally {
      setSubmitting(false);
    }
  };

  const openRecordModalForLedgerInvoice = (
    inv: CustomerLedgerInvoiceNode,
    ledger: CustomerLedgerNode
  ) => {
    const matchingOpen = openInvoices.find((o) => o.id === inv.id);
    if (matchingOpen) {
      openRecordModal(matchingOpen);
      return;
    }
    openRecordModal({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      status: inv.status,
      currency: inv.currency,
      grandTotal: inv.grandTotal,
      amountPaid: inv.amountPaid,
      amountDue: inv.amountDue,
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      isOverdue: inv.isOverdue,
      customer: {
        id: ledger.customerId ?? 0,
        company: { id: ledger.customerId ?? 0, name: ledger.companyName },
        primaryContact: ledger.contactName
          ? { id: 0, fullName: ledger.contactName, email: ledger.contactEmail ?? "" }
          : null,
      },
    });
  };

  const filteredTableLedgers = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return customerLedgers.filter((l) => {
      if (tableStatusFilter === "OPEN" && l.totalDue <= 0) return false;
      if (tableStatusFilter === "OVERDUE" && !l.hasOverdue) return false;
      if (tableStatusFilter === "SETTLED" && l.totalDue > 0) return false;
      if (!q) return true;
      return (
        l.companyName.toLowerCase().includes(q) ||
        (l.contactName && l.contactName.toLowerCase().includes(q)) ||
        (l.contactEmail && l.contactEmail.toLowerCase().includes(q)) ||
        l.invoices.some(
          (inv) =>
            inv.invoiceNumber.toLowerCase().includes(q) ||
            inv.payments.some((p) => p.reference?.toLowerCase().includes(q))
        )
      );
    });
  }, [customerLedgers, tableSearch, tableStatusFilter]);

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const customerSheet = XLSX.utils.json_to_sheet(
      filteredTableLedgers.map((l) => ({
        Customer: l.companyName,
        Contact: l.contactName || "",
        Email: l.contactEmail || "",
        Currency: l.currency,
        Invoices: l.invoiceCount,
        Payments: l.paymentCount,
        "Total Billed": l.totalBilled,
        "Total Paid": l.totalPaid,
        "Balance Due": l.totalDue,
        Status: LEDGER_STATUS_STYLE[l.status]?.label || l.status,
      }))
    );
    XLSX.utils.book_append_sheet(wb, customerSheet, "Customer Summary");

    const invoiceRows = filteredTableLedgers.flatMap((l) =>
      l.invoices.map((inv) => ({
        Customer: l.companyName,
        "Invoice #": inv.invoiceNumber,
        "Issue Date": inv.issueDate.slice(0, 10),
        "Due Date": inv.dueDate.slice(0, 10),
        Currency: inv.currency,
        "Grand Total": inv.grandTotal,
        "Amount Paid": inv.amountPaid,
        "Balance Due": inv.amountDue,
        Overdue: inv.isOverdue ? "Yes" : "No",
      }))
    );
    const invoicesSheet = XLSX.utils.json_to_sheet(invoiceRows);
    XLSX.utils.book_append_sheet(wb, invoicesSheet, "Customer Invoices");
    XLSX.writeFile(wb, `customer-report-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleExportPdf = async () => {
    if (filteredTableLedgers.length === 0 || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadCustomerReportPdf({
        search: tableSearch,
        status: tableStatusFilter,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to download PDF report";
      showToast("error", message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="min-w-0 space-y-6 pb-10">
      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Customer Report</h1>
       
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode("GRAPHICAL")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                viewMode === "GRAPHICAL"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span>Graphical</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("TABULAR")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                viewMode === "TABULAR"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <TableIcon className="h-3.5 w-3.5" />
              <span>Tabular</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredTableLedgers.length === 0 || loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-semibold text-emerald-700 shadow-2xs hover:bg-emerald-100/80 disabled:opacity-50 transition cursor-pointer"
            title="Download Excel Report"
          >
            <Download className="h-3.5 w-3.5" />
            <span>EXCEL</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportPdf()}
            disabled={filteredTableLedgers.length === 0 || loading || downloadingPdf}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3 text-xs font-semibold text-rose-700 shadow-2xs hover:bg-rose-100/80 disabled:opacity-50 transition cursor-pointer"
            title="Download PDF Report"
          >
            {downloadingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={refreshing || loading}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-2xs hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            title="Refresh"
          >
            <RotateCw className={`h-4 w-4 ${refreshing ? "animate-spin text-[#1d61e7]" : ""}`} />
          </button>

          {canRecordPayment && (
            <button
              type="button"
              onClick={() => openRecordModal()}
              disabled={openInvoices.length === 0}
              title={
                openInvoices.length === 0
                  ? "No unpaid invoices available"
                  : "Record a client payment"
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Record Payment</span>
            </button>
          )}
        </div>
      </div>

      {/* TOAST */}
      {toast && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded p-0.5 hover:bg-black/5 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 4 CLEAN KPI CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Collected"
          value={formatInvoiceAmount(summary.totalCollected)}
          subtext={<span>{summary.paymentCount} recorded payments</span>}
          icon={CheckCircle2}
          color="emerald"
        />

        <StatCard
          label="This Month"
          value={formatInvoiceAmount(summary.collectedThisMonth)}
          subtext={<span>Current month collections</span>}
          icon={Wallet}
          color="blue"
        />

        <StatCard
          label="Pending Receivables"
          value={formatInvoiceAmount(summary.totalOutstanding)}
          subtext={<span>{summary.openInvoicesCount} open invoices</span>}
          icon={Clock}
          color="amber"
        />

        <StatCard
          label="Overdue Balance"
          value={formatInvoiceAmount(summary.overdueAmount)}
          subtext={<span>{summary.overdueCount} overdue invoices</span>}
          icon={AlertCircle}
          color="rose"
        />
      </div>

      {/* CUSTOMER REPORT CONTENT (GRAPHICAL OR TABULAR) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#1d61e7]" />
            Loading customer report...
          </div>
        ) : viewMode === "GRAPHICAL" ? (
          <CustomerLedgerTree
            ledgers={customerLedgers}
            canRecordPayment={canRecordPayment}
            onRecordForInvoice={openRecordModalForLedgerInvoice}
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="Search customer, invoice #..."
                    className="h-9 w-56 rounded-xl border border-slate-200 bg-slate-50/50 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-[#1d61e7] focus:bg-white"
                  />
                </div>

                <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
                  {(
                    [
                      { id: "ALL", label: "All" },
                      { id: "OPEN", label: "Open Due" },
                      { id: "OVERDUE", label: "Overdue" },
                      { id: "SETTLED", label: "Settled" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTableStatusFilter(f.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                        tableStatusFilter === f.id
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredTableLedgers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center text-xs text-slate-400">
                No customer accounts match your current filter.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <th className="w-9 py-3 px-3" />
                      <th className="py-3 px-3">Customer</th>
                      <th className="py-3 px-3 text-right">Invoices</th>
                      <th className="py-3 px-3 text-right">Payments</th>
                      <th className="py-3 px-3 text-right">Total Billed</th>
                      <th className="py-3 px-3 text-right">Total Paid</th>
                      <th className="py-3 px-3 text-right">Balance Due</th>
                      <th className="py-3 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTableLedgers.map((ledger) => {
                      const key = String(ledger.customerId ?? "unassigned");
                      const isExpanded = Boolean(expandedKeys[key]);
                      const statusMeta = LEDGER_STATUS_STYLE[ledger.status];
                      return (
                        <Fragment key={key}>
                          <tr
                            onClick={() =>
                              setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }))
                            }
                            className={`cursor-pointer transition ${
                              isExpanded ? "bg-blue-50/40" : "hover:bg-slate-50/70"
                            }`}
                          >
                            <td className="py-3 px-3 text-slate-400">
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4 text-[#1d61e7]" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-semibold text-slate-900">{ledger.companyName}</p>
                              {(ledger.contactName || ledger.contactEmail) && (
                                <p className="text-[11px] text-slate-400">
                                  {[ledger.contactName, ledger.contactEmail]
                                    .filter(Boolean)
                                    .join(" • ")}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right text-slate-700">
                              {ledger.invoiceCount}
                            </td>
                            <td className="py-3 px-3 text-right text-slate-700">
                              {ledger.paymentCount}
                            </td>
                            <td className="py-3 px-3 text-right font-medium text-slate-800 whitespace-nowrap">
                              {formatInvoiceAmount(ledger.totalBilled, ledger.currency)}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold text-emerald-700 whitespace-nowrap">
                              {formatInvoiceAmount(ledger.totalPaid, ledger.currency)}
                            </td>
                            <td className="py-3 px-3 text-right font-bold whitespace-nowrap">
                              {ledger.totalDue <= 0 ? (
                                <span className="text-emerald-600">—</span>
                              ) : (
                                <span
                                  className={
                                    ledger.hasOverdue ? "text-rose-600" : "text-amber-700"
                                  }
                                >
                                  {formatInvoiceAmount(ledger.totalDue, ledger.currency)}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badge}`}
                              >
                                {statusMeta.label}
                              </span>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-slate-50/60">
                              <td colSpan={8} className="p-3 pl-10">
                                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                                  <table className="w-full text-left text-[11px]">
                                    <thead>
                                      <tr className="border-b border-slate-100 bg-slate-50/60 font-semibold uppercase tracking-wider text-slate-400">
                                        <th className="py-2 px-3">Invoice #</th>
                                        <th className="py-2 px-3">Issued</th>
                                        <th className="py-2 px-3">Due</th>
                                        <th className="py-2 px-3 text-right">Total</th>
                                        <th className="py-2 px-3 text-right">Paid</th>
                                        <th className="py-2 px-3 text-right">Balance Due</th>
                                        <th className="py-2 px-3">Payments</th>
                                        <th className="py-2 px-3 text-right">Action</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {ledger.invoices.map((inv) => (
                                        <tr key={inv.id} className="hover:bg-slate-50/60">
                                          <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                                            <Link
                                              to={`/invoices/${inv.id}`}
                                              className="text-[#1d61e7] hover:underline"
                                              onClick={(e) => e.stopPropagation()}
                                            >
                                              {inv.invoiceNumber}
                                            </Link>
                                          </td>
                                          <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                                            {formatShortDate(inv.issueDate)}
                                          </td>
                                          <td className="py-2.5 px-3 whitespace-nowrap">
                                            <span
                                              className={
                                                inv.isOverdue
                                                  ? "font-semibold text-rose-600"
                                                  : "text-slate-600"
                                              }
                                            >
                                              {formatShortDate(inv.dueDate)}
                                              {inv.isOverdue ? " (Overdue)" : ""}
                                            </span>
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-medium text-slate-800 whitespace-nowrap">
                                            {formatInvoiceAmount(inv.grandTotal, inv.currency)}
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-semibold text-emerald-700 whitespace-nowrap">
                                            {formatInvoiceAmount(inv.amountPaid, inv.currency)}
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                                            {inv.amountDue <= 0 ? (
                                              <span className="text-emerald-600">Settled</span>
                                            ) : (
                                              <span
                                                className={
                                                  inv.isOverdue ? "text-rose-600" : "text-amber-700"
                                                }
                                              >
                                                {formatInvoiceAmount(inv.amountDue, inv.currency)}
                                              </span>
                                            )}
                                          </td>
                                          <td className="py-2.5 px-3">
                                            {inv.payments.length === 0 ? (
                                              <span className="text-slate-400">No payments</span>
                                            ) : (
                                              <div className="flex flex-wrap gap-1">
                                                {inv.payments.map((p) => (
                                                  <span
                                                    key={p.id}
                                                    className="inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 border border-emerald-200"
                                                  >
                                                    {formatShortDate(p.paymentDate)} •{" "}
                                                    {PAYMENT_METHOD_LABELS[p.paymentMethod] ||
                                                      p.paymentMethod}{" "}
                                                    •{" "}
                                                    {formatInvoiceAmount(p.amount, inv.currency)}
                                                  </span>
                                                ))}
                                              </div>
                                            )}
                                          </td>
                                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                            {inv.amountDue > 0 && canRecordPayment ? (
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  openRecordModalForLedgerInvoice(inv, ledger);
                                                }}
                                                className="inline-flex items-center gap-1 rounded-lg bg-[#1d61e7] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-blue-700 cursor-pointer"
                                              >
                                                <Plus className="h-3 w-3" />
                                                Record
                                              </button>
                                            ) : (
                                              <Link
                                                to={`/invoices/${inv.id}`}
                                                onClick={(e) => e.stopPropagation()}
                                                className="text-[11px] font-semibold text-slate-500 hover:text-[#1d61e7]"
                                              >
                                                View
                                              </Link>
                                            )}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* RECORD PAYMENT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <form
            onSubmit={(e) => void handleRecordPayment(e)}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Record Payment</h3>
                <p className="text-xs text-slate-500">
                  Log full or partial payment against an open invoice.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Invoice</label>
                <select
                  required
                  value={selectedInvoiceId}
                  onChange={(e) => handleInvoiceSelect(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none focus:border-[#1d61e7]"
                >
                  <option value="">Select an open invoice...</option>
                  {openInvoices.map((inv) => {
                    const c = getClientLabel(inv);
                    return (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} — {c.company} (Due:{" "}
                        {formatInvoiceAmount(inv.amountDue, inv.currency)})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-semibold text-slate-700">
                    Amount{selectedInvoice ? ` (${selectedInvoice.currency})` : ""}
                  </label>
                  {selectedInvoice && (
                    <span className="text-[11px] font-medium text-slate-500">
                      Due: {formatInvoiceAmount(selectedInvoice.amountDue, selectedInvoice.currency)}
                    </span>
                  )}
                </div>
                <div className="flex items-center rounded-xl border border-slate-200 bg-white overflow-hidden focus-within:border-[#1d61e7]">
                  <span className="inline-flex items-center gap-1 border-r border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-600 select-none">
                    <span>{getCurrencySymbol(selectedInvoice?.currency)}</span>
                    <span className="text-[10px] text-slate-400">
                      {selectedInvoice?.currency || "INR"}
                    </span>
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={selectedInvoice ? Number(selectedInvoice.amountDue || 0) : undefined}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-slate-900 outline-none bg-transparent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Payment Date</label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-[#1d61e7]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as InvoicePaymentMethod)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none focus:border-[#1d61e7]"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_METHOD_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Reference / UTR (optional)
                </label>
                <input
                  type="text"
                  value={payReference}
                  onChange={(e) => setPayReference(e.target.value)}
                  placeholder="e.g. UTR12345678 / Cheque #402"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-[#1d61e7]"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Notes (optional)</label>
                <textarea
                  rows={2}
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Optional payment remarks..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-[#1d61e7]"
                />
              </div>

              <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncToCashflow}
                  onChange={(e) => setSyncToCashflow(e.target.checked)}
                  className="rounded border-slate-300 text-[#1d61e7]"
                />
                Sync income entry to Expense &amp; Cashflow ledger
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !selectedInvoice}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
