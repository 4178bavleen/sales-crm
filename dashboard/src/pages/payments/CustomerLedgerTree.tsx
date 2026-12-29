import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  Plus,
  Receipt,
  Search,
  Wallet,
} from "lucide-react";
import { formatInvoiceAmount } from "../../lib/invoices";
import type {
  CustomerLedgerInvoiceNode,
  CustomerLedgerNode,
  InvoicePaymentMethod,
} from "../../types/invoice";

const METHOD_LABELS: Record<InvoicePaymentMethod, string> = {
  BANK_TRANSFER: "Bank Transfer",
  UPI: "UPI",
  CASH: "Cash",
  CHEQUE: "Cheque",
  CREDIT_CARD: "Credit Card",
  DEBIT_CARD: "Debit Card",
  OTHER: "Other",
};

const STATUS_STYLE: Record<
  CustomerLedgerNode["status"],
  { label: string; dot: string; badge: string }
> = {
  SETTLED: {
    label: "Settled",
    dot: "bg-emerald-500",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  PARTIAL: {
    label: "Partial",
    dot: "bg-blue-500",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
  },
  DUE: {
    label: "Due",
    dot: "bg-amber-500",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
  },
  OVERDUE: {
    label: "Overdue",
    dot: "bg-rose-500",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

function getLedgerKey(ledger: CustomerLedgerNode): string {
  return String(ledger.customerId ?? "unassigned");
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return dateStr.slice(0, 10);
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

interface FlowEdge {
  id: string;
  invoiceId: number;
  d: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tone: "emerald" | "rose" | "amber" | "blue" | "slate";
  dashed?: boolean;
}

const EDGE_COLORS: Record<FlowEdge["tone"], { stroke: string; active: string; dot: string }> = {
  emerald: { stroke: "#86efac", active: "#10b981", dot: "#10b981" },
  rose: { stroke: "#fda4af", active: "#f43f5e", dot: "#f43f5e" },
  amber: { stroke: "#fcd34d", active: "#f59e0b", dot: "#f59e0b" },
  blue: { stroke: "#93c5fd", active: "#1d61e7", dot: "#1d61e7" },
  slate: { stroke: "#cbd5e1", active: "#64748b", dot: "#94a3b8" },
};

function buildBezierPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(28, (x2 - x1) * 0.52);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

interface CustomerLedgerTreeProps {
  ledgers: CustomerLedgerNode[];
  canRecordPayment: boolean;
  onRecordForInvoice: (invoice: CustomerLedgerInvoiceNode, ledger: CustomerLedgerNode) => void;
}

export default function CustomerLedgerTree({
  ledgers,
  canRecordPayment,
  onRecordForInvoice,
}: CustomerLedgerTreeProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "OPEN" | "SETTLED">("ALL");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [hoveredInvoiceId, setHoveredInvoiceId] = useState<number | null>(null);
  const [edges, setEdges] = useState<FlowEdge[]>([]);

  const canvasRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledgers.filter((l) => {
      if (statusFilter === "OPEN" && l.totalDue <= 0) return false;
      if (statusFilter === "SETTLED" && l.totalDue > 0) return false;
      if (!q) return true;
      return (
        l.companyName.toLowerCase().includes(q) ||
        (l.contactName && l.contactName.toLowerCase().includes(q)) ||
        l.invoices.some(
          (inv) =>
            inv.invoiceNumber.toLowerCase().includes(q) ||
            inv.payments.some((p) => p.reference?.toLowerCase().includes(q))
        )
      );
    });
  }, [ledgers, search, statusFilter]);

  const activeLedger = useMemo(() => {
    if (filtered.length === 0) return null;
    return filtered.find((l) => getLedgerKey(l) === selectedKey) ?? filtered[0];
  }, [filtered, selectedKey]);

  const computeEdges = useCallback(() => {
    const container = canvasRef.current;
    if (!container || !activeLedger) {
      setEdges([]);
      return;
    }

    const rootRect = container.getBoundingClientRect();
    const clientEl = container.querySelector<HTMLElement>('[data-flow-node="client"]');
    if (!clientEl) {
      setEdges([]);
      return;
    }
    const clientRect = clientEl.getBoundingClientRect();
    const cx = clientRect.right - rootRect.left;
    const cy = clientRect.top - rootRect.top + clientRect.height / 2;

    const nextEdges: FlowEdge[] = [];

    for (const inv of activeLedger.invoices) {
      const invEl = container.querySelector<HTMLElement>(
        `[data-flow-node="invoice-${inv.id}"]`
      );
      if (!invEl) continue;

      const invRect = invEl.getBoundingClientRect();
      const ixLeft = invRect.left - rootRect.left;
      const ixRight = invRect.right - rootRect.left;
      const iy = invRect.top - rootRect.top + invRect.height / 2;

      const invTone: FlowEdge["tone"] =
        inv.amountDue <= 0
          ? "emerald"
          : inv.isOverdue
          ? "rose"
          : inv.amountPaid > 0
          ? "blue"
          : "amber";

      nextEdges.push({
        id: `c-${inv.id}`,
        invoiceId: inv.id,
        x1: cx,
        y1: cy,
        x2: ixLeft,
        y2: iy,
        d: buildBezierPath(cx, cy, ixLeft, iy),
        tone: invTone,
      });

      for (const pay of inv.payments) {
        const payEl = container.querySelector<HTMLElement>(
          `[data-flow-node="payment-${pay.id}"]`
        );
        if (!payEl) continue;
        const payRect = payEl.getBoundingClientRect();
        const px = payRect.left - rootRect.left;
        const py = payRect.top - rootRect.top + payRect.height / 2;

        nextEdges.push({
          id: `i-${inv.id}-p-${pay.id}`,
          invoiceId: inv.id,
          x1: ixRight,
          y1: iy,
          x2: px,
          y2: py,
          d: buildBezierPath(ixRight, iy, px, py),
          tone: "emerald",
        });
      }

      const pendingEl = container.querySelector<HTMLElement>(
        `[data-flow-node="pending-${inv.id}"]`
      );
      if (pendingEl) {
        const pendRect = pendingEl.getBoundingClientRect();
        const px = pendRect.left - rootRect.left;
        const py = pendRect.top - rootRect.top + pendRect.height / 2;

        nextEdges.push({
          id: `i-${inv.id}-pending`,
          invoiceId: inv.id,
          x1: ixRight,
          y1: iy,
          x2: px,
          y2: py,
          d: buildBezierPath(ixRight, iy, px, py),
          tone: inv.isOverdue ? "rose" : "amber",
          dashed: true,
        });
      }
    }

    setEdges(nextEdges);
  }, [activeLedger]);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      computeEdges();
    });

    const container = canvasRef.current;
    if (!container || typeof ResizeObserver === "undefined") {
      return () => window.cancelAnimationFrame(rafId);
    }

    const observer = new ResizeObserver(() => {
      window.requestAnimationFrame(computeEdges);
    });
    observer.observe(container);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [computeEdges]);

  if (ledgers.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center">
        <GitBranch className="mx-auto h-8 w-8 text-slate-300" />
        <p className="mt-2 text-sm font-semibold text-slate-700">No customer ledgers yet</p>
        <p className="mt-1 text-xs text-slate-400">
          Customer payment trees appear automatically once invoices are created.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[270px_1fr]">
      {/* LEFT RAIL: CLIENT PICKER */}
      <div className="flex flex-col rounded-2xl border border-slate-200/90 bg-slate-50/40 overflow-hidden">
        <div className="border-b border-slate-200/80 bg-white p-3 space-y-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search client or invoice..."
              className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-[#1d61e7] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-0.5">
            {(
              [
                { id: "ALL", label: "All" },
                { id: "OPEN", label: "Open" },
                { id: "SETTLED", label: "Settled" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`rounded-md py-1 text-[11px] font-semibold transition cursor-pointer ${
                  statusFilter === f.id
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[540px] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              No matching clients
            </p>
          ) : (
            filtered.map((ledger) => {
              const key = getLedgerKey(ledger);
              const isSelected = activeLedger && getLedgerKey(activeLedger) === key;
              const style = STATUS_STYLE[ledger.status];

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedKey(key)}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                    isSelected
                      ? "border-[#1d61e7]/35 bg-white shadow-2xs ring-1 ring-[#1d61e7]/15"
                      : "border-transparent hover:bg-white/80"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} />
                      <span
                        className={`truncate text-xs font-semibold ${
                          isSelected ? "text-[#1d61e7]" : "text-slate-800"
                        }`}
                      >
                        {ledger.companyName}
                      </span>
                    </div>
                    <span className="shrink-0 text-[10px] font-medium text-slate-400">
                      {ledger.invoiceCount} inv
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between pl-4 text-[11px]">
                    <span className="text-slate-400">
                      {ledger.paymentCount} payment{ledger.paymentCount !== 1 ? "s" : ""}
                    </span>
                    {!ledger.mixedCurrencies ? (
                      <span
                        className={`font-semibold ${
                          ledger.totalDue <= 0
                            ? "text-emerald-600"
                            : ledger.hasOverdue
                            ? "text-rose-600"
                            : "text-amber-700"
                        }`}
                      >
                        {ledger.totalDue <= 0
                          ? "Settled"
                          : `Due ${formatInvoiceAmount(ledger.totalDue, ledger.currency)}`}
                      </span>
                    ) : (
                      <span className="text-slate-500">Multi-currency</span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* RIGHT CANVAS: LEFT-TO-RIGHT FLOW TREE */}
      {activeLedger ? (
        <div className="flex flex-col rounded-2xl border border-slate-200/90 bg-white overflow-hidden">
          {/* Canvas Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1d61e7]">
                <Building2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-sm font-bold text-slate-900">
                    {activeLedger.companyName}
                  </h3>
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      STATUS_STYLE[activeLedger.status].badge
                    }`}
                  >
                    {STATUS_STYLE[activeLedger.status].label}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Client → Invoices → Payments flow
                </p>
              </div>
            </div>

            {!activeLedger.mixedCurrencies && (
              <div className="flex items-center gap-5 text-xs">
                <div>
                  <span className="block text-[10px] text-slate-400">Billed</span>
                  <span className="font-semibold text-slate-800">
                    {formatInvoiceAmount(activeLedger.totalBilled, activeLedger.currency)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">Collected</span>
                  <span className="font-semibold text-emerald-700">
                    {formatInvoiceAmount(activeLedger.totalPaid, activeLedger.currency)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">Balance Due</span>
                  <span
                    className={`font-bold ${
                      activeLedger.totalDue <= 0
                        ? "text-emerald-700"
                        : activeLedger.hasOverdue
                        ? "text-rose-600"
                        : "text-amber-700"
                    }`}
                  >
                    {activeLedger.totalDue <= 0
                      ? "Settled"
                      : formatInvoiceAmount(activeLedger.totalDue, activeLedger.currency)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Dot-Grid Flow Diagram */}
          <div
            className="flex-1 overflow-x-auto overflow-y-auto"
            style={{
              backgroundColor: "#fafbfd",
              backgroundImage: "radial-gradient(#e2e8f0 1px, transparent 1px)",
              backgroundSize: "18px 18px",
            }}
          >
            <div
              ref={canvasRef}
              className="relative inline-flex min-w-full items-center gap-14 px-7 py-8"
            >
              {/* SVG Curved Bezier Flow Connectors */}
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
              >
                {edges.map((edge) => {
                  const isHighlighted = hoveredInvoiceId === edge.invoiceId;
                  const palette = EDGE_COLORS[edge.tone];
                  return (
                    <g key={edge.id}>
                      <path
                        d={edge.d}
                        fill="none"
                        stroke={isHighlighted ? palette.active : palette.stroke}
                        strokeWidth={isHighlighted ? 2.4 : 1.75}
                        strokeDasharray={edge.dashed ? "5 4" : undefined}
                        className="transition-colors duration-150"
                      />
                      <circle cx={edge.x1} cy={edge.y1} r={3} fill={palette.dot} />
                      <circle cx={edge.x2} cy={edge.y2} r={3} fill={palette.dot} />
                    </g>
                  );
                })}
              </svg>

              {/* STAGE 1: CLIENT ROOT NODE */}
              <div
                data-flow-node="client"
                className="relative z-10 w-52 shrink-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#1d61e7]">
                  <Building2 className="h-3.5 w-3.5" />
                  <span>Client</span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-slate-900 leading-snug">
                  {activeLedger.companyName}
                </p>
                {activeLedger.contactName && (
                  <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                    {activeLedger.contactName}
                  </p>
                )}

                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    {activeLedger.invoiceCount} Invoice{activeLedger.invoiceCount !== 1 ? "s" : ""}
                  </span>
                  <span>
                    {activeLedger.paymentCount} Payment{activeLedger.paymentCount !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>

              {/* STAGE 2 & 3: INVOICES -> PAYMENTS */}
              <div className="relative z-10 flex flex-col gap-5">
                {activeLedger.invoices.map((inv) => {
                  const isSettled = inv.amountDue <= 0;
                  const isHovered = hoveredInvoiceId === inv.id;

                  return (
                    <div
                      key={inv.id}
                      onMouseEnter={() => setHoveredInvoiceId(inv.id)}
                      onMouseLeave={() => setHoveredInvoiceId(null)}
                      className="flex items-center gap-14"
                    >
                      {/* STAGE 2: INVOICE NODE */}
                      <div
                        data-flow-node={`invoice-${inv.id}`}
                        className={`w-56 shrink-0 rounded-2xl border bg-white p-3.5 shadow-sm transition ${
                          isHovered
                            ? "border-[#1d61e7]/50 ring-2 ring-[#1d61e7]/10"
                            : "border-slate-200"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            to={`/invoices/${inv.id}`}
                            className="inline-flex items-center gap-1 text-xs font-bold text-slate-900 hover:text-[#1d61e7]"
                          >
                            <Receipt className="h-3.5 w-3.5 text-slate-400" />
                            <span>{inv.invoiceNumber}</span>
                            <ExternalLink className="h-3 w-3 text-slate-300" />
                          </Link>

                          {isSettled ? (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              Paid
                            </span>
                          ) : (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                inv.isOverdue
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-amber-50 text-amber-800"
                              }`}
                            >
                              {inv.isOverdue ? "Overdue" : "Open"}
                            </span>
                          )}
                        </div>

                        <div className="mt-2 flex items-baseline justify-between">
                          <span className="text-sm font-bold text-slate-900">
                            {formatInvoiceAmount(inv.grandTotal, inv.currency)}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Due {formatDate(inv.dueDate)}
                          </span>
                        </div>

                        {!isSettled && canRecordPayment && (
                          <button
                            type="button"
                            onClick={() => onRecordForInvoice(inv, activeLedger)}
                            className="mt-2.5 flex w-full items-center justify-center gap-1 rounded-lg bg-slate-900 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1d61e7] transition cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            Record Payment
                          </button>
                        )}
                      </div>

                      {/* STAGE 3: PAYMENT LEAF NODES */}
                      <div className="flex flex-col gap-2.5">
                        {inv.payments.map((pay) => (
                          <div
                            key={pay.id}
                            data-flow-node={`payment-${pay.id}`}
                            className="w-56 shrink-0 rounded-xl border border-emerald-200/80 bg-white px-3.5 py-2.5 shadow-2xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                                <Wallet className="h-3.5 w-3.5 text-emerald-500" />
                                +{formatInvoiceAmount(pay.amount, inv.currency)}
                              </span>
                              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                {METHOD_LABELS[pay.paymentMethod] || pay.paymentMethod}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                              <span>{formatDate(pay.paymentDate)}</span>
                              {pay.reference && (
                                <span className="truncate max-w-[110px] font-mono text-[10px] text-slate-500">
                                  {pay.reference}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}

                        {!isSettled && (
                          <div
                            data-flow-node={`pending-${inv.id}`}
                            className={`w-56 shrink-0 rounded-xl border border-dashed px-3.5 py-2.5 ${
                              inv.isOverdue
                                ? "border-rose-300 bg-rose-50/50"
                                : "border-amber-300 bg-amber-50/50"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                  inv.isOverdue ? "text-rose-700" : "text-amber-800"
                                }`}
                              >
                                <Clock className="h-3 w-3" />
                                {inv.isOverdue ? "Overdue Balance" : "Balance Due"}
                              </span>
                              <span
                                className={`text-xs font-bold ${
                                  inv.isOverdue ? "text-rose-700" : "text-amber-900"
                                }`}
                              >
                                {formatInvoiceAmount(inv.amountDue, inv.currency)}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center rounded-2xl border border-dashed border-slate-200 py-16 text-xs text-slate-400">
          Select a client to view its invoice and payment flow.
        </div>
      )}
    </div>
  );
}
