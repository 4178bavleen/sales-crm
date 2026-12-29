import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as XLSX from "xlsx";
import {
  CheckCircle2,
  AlertCircle,
  Clock,
  Wallet,
  Plus,
  Search,
  RotateCw,
  Download,
  ExternalLink,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Receipt,
} from "lucide-react";
import StatCard from "../../components/ui/StatCard";
import { hasPermission } from "../../components/auth/ProtectedRoute";
import CustomerLedgerTree from "./CustomerLedgerTree";
import {
  fetchInvoicePaymentsLedger,
  recordInvoicePayment,
  deleteInvoicePayment,
  formatInvoiceAmount,
} from "../../lib/invoices";
import type {
  InvoicePaymentMethod,
  InvoicePaymentLedgerItem,
  InvoicePaymentLedgerInvoiceRef,
  InvoicePaymentsLedgerSummary,
  CustomerLedgerNode,
  CustomerLedgerInvoiceNode,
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

function formatPaymentDate(dateStr?: string | null): string {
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

export default function Payments() {
  const canRecordPayment = hasPermission("invoices.edit");

  const [activeTab, setActiveTab] = useState<"LEDGER" | "CUSTOMER_TREE" | "RECEIVABLES">("LEDGER");
  const [payments, setPayments] = useState<InvoicePaymentLedgerItem[]>([]);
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

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Filters
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState<"ALL" | InvoicePaymentMethod>("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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

  // Reverse Payment Confirmation
  const [deleteTarget, setDeleteTarget] = useState<InvoicePaymentLedgerItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const showToast = useCallback((type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadPayments = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetchInvoicePaymentsLedger({
          page,
          limit: 15,
          search: debouncedSearch || undefined,
          paymentMethod: methodFilter === "ALL" ? undefined : methodFilter,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        });
        setPayments(res.payments);
        setOpenInvoices(res.openInvoices);
        setCustomerLedgers(res.customerLedgers || []);
        setSummary(res.summary);
        setTotalPages(res.pagination.totalPages);
        setTotalCount(res.pagination.total);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to load payments ledger";
        showToast("error", message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, debouncedSearch, methodFilter, startDate, endDate, showToast]
  );

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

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
      showToast("error", `Amount cannot exceed balance due (${formatInvoiceAmount(maxDue, selectedInvoice.currency)}).`);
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
      await loadPayments(true);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to record payment";
      showToast("error", message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReverse = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteInvoicePayment(deleteTarget.id);
      setDeleteTarget(null);
      showToast("success", "Payment reversed and invoice balance restored.");
      await loadPayments(true);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to reverse payment";
      showToast("error", message);
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    if (payments.length === 0) return;
    const rows = payments.map((p) => {
      const client = getClientLabel(p.invoice);
      return {
        Date: formatPaymentDate(p.paymentDate),
        Invoice: p.invoice.invoiceNumber,
        Client: client.company,
        Contact: client.contact || "-",
        Method: PAYMENT_METHOD_LABELS[p.paymentMethod] || p.paymentMethod,
        Reference: p.reference || "-",
        Amount: Number(p.amount || 0),
        Currency: p.invoice.currency,
        "Invoice Balance Due": Number(p.invoice.amountDue || 0),
        Notes: p.notes || "-",
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Payments");
    XLSX.writeFile(wb, `payment-ledger-${new Date().toISOString().slice(0, 10)}.csv`);
  };

  const hasFilters =
    Boolean(searchInput.trim()) || methodFilter !== "ALL" || Boolean(startDate) || Boolean(endDate);

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setMethodFilter("ALL");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  return (
    <div className="min-w-0 space-y-6 pb-10">
      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Payments</h1>
          <p className="mt-1 text-sm text-slate-500">
            Client payment ledger, invoice collections &amp; pending receivables.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadPayments(true)}
            disabled={refreshing}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-2xs hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            title="Refresh"
          >
            <RotateCw className={`h-4 w-4 ${refreshing ? "animate-spin text-[#1d61e7]" : ""}`} />
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={payments.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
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
          onClick={() => setActiveTab("RECEIVABLES")}
        />

        <StatCard
          label="Overdue Balance"
          value={formatInvoiceAmount(summary.overdueAmount)}
          subtext={<span>{summary.overdueCount} overdue invoices</span>}
          icon={AlertCircle}
          color="rose"
          onClick={() => setActiveTab("RECEIVABLES")}
        />
      </div>

      {/* MAIN LEDGER CARD */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        {/* Tabs + Filters Header */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1 w-fit">
            <button
              type="button"
              onClick={() => setActiveTab("LEDGER")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === "LEDGER"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Payment Ledger ({totalCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("CUSTOMER_TREE")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === "CUSTOMER_TREE"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Customer Ledger ({customerLedgers.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("RECEIVABLES")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === "RECEIVABLES"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Pending Receivables ({openInvoices.length})
            </button>
          </div>

          {activeTab === "LEDGER" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search invoice, client, UTR..."
                  className="h-9 w-56 rounded-xl border border-slate-200 bg-slate-50/50 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-[#1d61e7] focus:bg-white"
                />
              </div>

              <select
                value={methodFilter}
                onChange={(e) => {
                  setMethodFilter(e.target.value as "ALL" | InvoicePaymentMethod);
                  setPage(1);
                }}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-[#1d61e7]"
              >
                <option value="ALL">All Methods</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                title="From date"
                className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-700 outline-none focus:border-[#1d61e7]"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                title="To date"
                className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-700 outline-none focus:border-[#1d61e7]"
              />

              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="h-9 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          )}
        </div>

        {/* TAB 1: PAYMENT LEDGER */}
        {activeTab === "LEDGER" && (
          <>
            {loading ? (
              <div className="flex items-center justify-center py-16 text-xs text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#1d61e7]" />
                Loading payment ledger...
              </div>
            ) : payments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center">
                <Wallet className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-700">
                  No payments recorded yet
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {hasFilters
                    ? "Try clearing your filters to see all payments."
                    : "Record an invoice payment to start tracking client collections."}
                </p>
                {canRecordPayment && openInvoices.length > 0 && !hasFilters && (
                  <button
                    type="button"
                    onClick={() => openRecordModal()}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Record First Payment
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <th className="py-3 px-3">Date</th>
                      <th className="py-3 px-3">Invoice</th>
                      <th className="py-3 px-3">Client</th>
                      <th className="py-3 px-3">Method &amp; Ref</th>
                      <th className="py-3 px-3 text-right">Amount Paid</th>
                      <th className="py-3 px-3">Invoice Balance</th>
                      <th className="py-3 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => {
                      const client = getClientLabel(p.invoice);
                      const due = Number(p.invoice.amountDue || 0);
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                            {formatPaymentDate(p.paymentDate)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <Link
                              to={`/invoices/${p.invoiceId}`}
                              className="font-semibold text-slate-900 hover:text-[#1d61e7]"
                            >
                              {p.invoice.invoiceNumber}
                            </Link>
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-semibold text-slate-900 truncate max-w-[190px]">
                              {client.company}
                            </p>
                            {client.contact && (
                              <p className="text-[11px] text-slate-500 truncate max-w-[190px]">
                                {client.contact}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span className="inline-flex rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              {PAYMENT_METHOD_LABELS[p.paymentMethod] || p.paymentMethod}
                            </span>
                            {p.reference && (
                              <p className="mt-0.5 font-mono text-[11px] text-slate-500 truncate max-w-[160px]">
                                {p.reference}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap font-bold text-emerald-700">
                            +{formatInvoiceAmount(p.amount, p.invoice.currency)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {due <= 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                Settled
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                {formatInvoiceAmount(due, p.invoice.currency)} due
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <Link
                                to={`/invoices/${p.invoiceId}`}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#1d61e7]"
                                title="View Invoice"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Link>
                              {canRecordPayment && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(p)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                  title="Reverse Payment"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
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

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
                <span>
                  Page <strong>{page}</strong> of <strong>{totalPages}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 2: PENDING RECEIVABLES */}
        {activeTab === "RECEIVABLES" && (
          openInvoices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
              <p className="mt-2 text-sm font-semibold text-slate-700">
                All invoices are settled
              </p>
              <p className="mt-1 text-xs text-slate-400">
                There are no pending or overdue invoice balances right now.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-3">Invoice</th>
                    <th className="py-3 px-3">Client</th>
                    <th className="py-3 px-3">Due Date</th>
                    <th className="py-3 px-3 text-right">Total / Paid</th>
                    <th className="py-3 px-3 text-right">Balance Due</th>
                    <th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {openInvoices.map((inv) => {
                    const client = getClientLabel(inv);
                    return (
                      <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-3 whitespace-nowrap">
                          <Link
                            to={`/invoices/${inv.id}`}
                            className="inline-flex items-center gap-1.5 font-semibold text-slate-900 hover:text-[#1d61e7]"
                          >
                            <Receipt className="h-3.5 w-3.5 text-slate-400" />
                            {inv.invoiceNumber}
                          </Link>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-semibold text-slate-900">{client.company}</p>
                          {client.contact && (
                            <p className="text-[11px] text-slate-500">{client.contact}</p>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              inv.isOverdue
                                ? "bg-rose-50 text-rose-700 border border-rose-200"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {formatPaymentDate(inv.dueDate)}
                            {inv.isOverdue ? " • Overdue" : ""}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap text-slate-600">
                          <div>{formatInvoiceAmount(inv.grandTotal, inv.currency)}</div>
                          <div className="text-[11px] text-emerald-700">
                            Paid: {formatInvoiceAmount(inv.amountPaid, inv.currency)}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap font-bold text-amber-700">
                          {formatInvoiceAmount(inv.amountDue, inv.currency)}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          {canRecordPayment ? (
                            <button
                              type="button"
                              onClick={() => openRecordModal(inv)}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#1d61e7] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700 transition cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                              Record Payment
                            </button>
                          ) : (
                            <Link
                              to={`/invoices/${inv.id}`}
                              className="text-xs font-semibold text-[#1d61e7] hover:underline"
                            >
                              View
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}

        {activeTab === "CUSTOMER_TREE" && (
          <CustomerLedgerTree
            ledgers={customerLedgers}
            canRecordPayment={canRecordPayment}
            onRecordForInvoice={(inv: CustomerLedgerInvoiceNode, ledger: CustomerLedgerNode) => {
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
            }}
          />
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

      {/* REVERSE PAYMENT CONFIRMATION MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Reverse Payment?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will remove the{" "}
              <strong>
                {formatInvoiceAmount(deleteTarget.amount, deleteTarget.invoice.currency)}
              </strong>{" "}
              payment on <strong>{deleteTarget.invoice.invoiceNumber}</strong> and restore its
              balance due.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmReverse()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Reverse Payment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
