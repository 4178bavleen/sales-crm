import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  Download,
  ExternalLink,
  Loader2,
  Receipt,
  RotateCw,
  Search,
} from "lucide-react";
import StatCard from "../../components/ui/StatCard";
import {
  downloadGstReportPdf,
  fetchInvoicePaymentsLedger,
  formatInvoiceAmount,
} from "../../lib/invoices";
import type { CustomerLedgerNode, InvoiceTaxType } from "../../types/invoice";

const STANDARD_GST_SLABS = [0, 5, 12, 18, 28];

const GST_SLAB_SHORT: Record<number, string> = {
  0: "0% Exempt",
  5: "5% GST",
  12: "12% GST",
  18: "18% GST",
  28: "28% GST",
};

const TAX_MODE_SHORT: Record<InvoiceTaxType, string> = {
  INTRA_STATE: "Intra-State",
  INTER_STATE: "Inter-State",
  EXEMPT: "Exempt",
};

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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

interface SlabInvoiceEntry {
  invoiceId: number;
  invoiceNumber: string;
  companyName: string;
  issueDate: string;
  taxType: InvoiceTaxType;
  slabRates: number[];
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  collectedTax: number;
  totalAmount: number;
  isPaid: boolean;
}

export default function GstSlabPage() {
  const [customerLedgers, setCustomerLedgers] = useState<CustomerLedgerNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCurrency, setSelectedCurrency] = useState<string>("INR");
  const [selectedSlab, setSelectedSlab] = useState<number | "ALL">("ALL");
  const [search, setSearch] = useState("");

  const fetchData = useCallback(async () => {
    const res = await fetchInvoicePaymentsLedger({ page: 1, limit: 1 });
    return res.customerLedgers || [];
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchData()
      .then((ledgers) => {
        if (cancelled) return;
        setCustomerLedgers(ledgers);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load GST slab data");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchData]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const ledgers = await fetchData();
      setCustomerLedgers(ledgers);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to refresh GST slab data");
    } finally {
      setRefreshing(false);
    }
  };

  const availableCurrencies = useMemo(() => {
    const set = new Set<string>();
    for (const l of customerLedgers) {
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
  }, [customerLedgers]);

  const activeCurrency = availableCurrencies.includes(selectedCurrency)
    ? selectedCurrency
    : availableCurrencies[0] ?? "INR";

  const gstData = useMemo(() => {
    const slabMap = new Map<
      number,
      {
        rate: number;
        invoiceIds: Set<number>;
        taxableAmount: number;
        cgst: number;
        sgst: number;
        igst: number;
        totalTax: number;
        collectedTax: number;
        totalAmount: number;
        invoices: SlabInvoiceEntry[];
      }
    >();

    for (const stdRate of STANDARD_GST_SLABS) {
      slabMap.set(stdRate, {
        rate: stdRate,
        invoiceIds: new Set<number>(),
        taxableAmount: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalTax: 0,
        collectedTax: 0,
        totalAmount: 0,
        invoices: [],
      });
    }

    const allInvoices: SlabInvoiceEntry[] = [];

    for (const ledger of customerLedgers) {
      for (const inv of ledger.invoices) {
        if ((inv.currency || "INR") !== activeCurrency) continue;

        const invTotal = Number(inv.grandTotal || 0);
        const paidRatio =
          invTotal > 0 ? Math.min(1, Math.max(0, Number(inv.amountPaid || 0) / invTotal)) : 0;

        let invTaxable = 0;
        let invCgst = 0;
        let invSgst = 0;
        let invIgst = 0;
        let invTax = 0;
        const invRates = new Set<number>();

        for (const slab of inv.taxBreakdown || []) {
          const r = Number(slab.rate || 0);
          const slabCollectedTax = slab.taxAmount * paidRatio;

          invRates.add(r);
          invTaxable += slab.taxableAmount;
          invCgst += slab.cgst;
          invSgst += slab.sgst;
          invIgst += slab.igst;
          invTax += slab.taxAmount;

          const entry = slabMap.get(r) ?? {
            rate: r,
            invoiceIds: new Set<number>(),
            taxableAmount: 0,
            cgst: 0,
            sgst: 0,
            igst: 0,
            totalTax: 0,
            collectedTax: 0,
            totalAmount: 0,
            invoices: [],
          };
          entry.invoiceIds.add(inv.id);
          entry.taxableAmount += slab.taxableAmount;
          entry.cgst += slab.cgst;
          entry.sgst += slab.sgst;
          entry.igst += slab.igst;
          entry.totalTax += slab.taxAmount;
          entry.collectedTax += slabCollectedTax;
          entry.totalAmount += slab.totalAmount;
          entry.invoices.push({
            invoiceId: inv.id,
            invoiceNumber: inv.invoiceNumber,
            companyName: ledger.companyName,
            issueDate: inv.issueDate,
            taxType: inv.taxType ?? "INTRA_STATE",
            slabRates: [r],
            taxableAmount: round2(slab.taxableAmount),
            cgst: round2(slab.cgst),
            sgst: round2(slab.sgst),
            igst: round2(slab.igst),
            totalTax: round2(slab.taxAmount),
            collectedTax: round2(slabCollectedTax),
            totalAmount: round2(slab.totalAmount),
            isPaid: inv.amountDue <= 0,
          });
          slabMap.set(r, entry);
        }

        allInvoices.push({
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          companyName: ledger.companyName,
          issueDate: inv.issueDate,
          taxType: inv.taxType ?? "INTRA_STATE",
          slabRates: Array.from(invRates).sort((a, b) => a - b),
          taxableAmount: round2(invTaxable),
          cgst: round2(invCgst),
          sgst: round2(invSgst),
          igst: round2(invIgst),
          totalTax: round2(invTax),
          collectedTax: round2(invTax * paidRatio),
          totalAmount: round2(invTotal),
          isPaid: inv.amountDue <= 0,
        });
      }
    }

    allInvoices.sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.invoiceId - a.invoiceId);

    const slabs = Array.from(slabMap.values())
      .sort((a, b) => a.rate - b.rate)
      .map((s) => ({
        rate: s.rate,
        label: GST_SLAB_SHORT[s.rate] ?? `${s.rate}% GST`,
        invoiceCount: s.invoiceIds.size,
        taxableAmount: round2(s.taxableAmount),
        cgst: round2(s.cgst),
        sgst: round2(s.sgst),
        igst: round2(s.igst),
        totalTax: round2(s.totalTax),
        collectedTax: round2(s.collectedTax),
        totalAmount: round2(s.totalAmount),
        invoices: [...s.invoices].sort(
          (a, b) => b.issueDate.localeCompare(a.issueDate) || b.invoiceId - a.invoiceId
        ),
      }));

    const totals = slabs.reduce(
      (acc, r) => ({
        taxableAmount: round2(acc.taxableAmount + r.taxableAmount),
        cgst: round2(acc.cgst + r.cgst),
        sgst: round2(acc.sgst + r.sgst),
        igst: round2(acc.igst + r.igst),
        totalTax: round2(acc.totalTax + r.totalTax),
        collectedTax: round2(acc.collectedTax + r.collectedTax),
        totalAmount: round2(acc.totalAmount + r.totalAmount),
      }),
      {
        taxableAmount: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalTax: 0,
        collectedTax: 0,
        totalAmount: 0,
      }
    );

    const pendingTax = Math.max(0, round2(totals.totalTax - totals.collectedTax));

    return {
      totalInvoiceCount: allInvoices.length,
      slabs,
      totals,
      pendingTax,
      allInvoices,
    };
  }, [customerLedgers, activeCurrency]);

  const activeSlabInfo = useMemo(
    () =>
      selectedSlab === "ALL"
        ? null
        : gstData.slabs.find((s) => s.rate === selectedSlab) ?? null,
    [gstData.slabs, selectedSlab]
  );

  const visibleInvoices = useMemo(() => {
    const baseList = activeSlabInfo ? activeSlabInfo.invoices : gstData.allInvoices;
    const q = search.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter(
      (inv) =>
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.companyName.toLowerCase().includes(q)
    );
  }, [activeSlabInfo, gstData.allInvoices, search]);

  const visibleTotals = useMemo(
    () =>
      visibleInvoices.reduce(
        (acc, inv) => ({
          taxableAmount: round2(acc.taxableAmount + inv.taxableAmount),
          totalTax: round2(acc.totalTax + inv.totalTax),
          collectedTax: round2(acc.collectedTax + inv.collectedTax),
          totalAmount: round2(acc.totalAmount + inv.totalAmount),
        }),
        { taxableAmount: 0, totalTax: 0, collectedTax: 0, totalAmount: 0 }
      ),
    [visibleInvoices]
  );

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    const slabSheet = XLSX.utils.json_to_sheet([
      ...gstData.slabs.map((s) => ({
        "GST Slab": s.label,
        Invoices: s.invoiceCount,
        "Taxable Amount": s.taxableAmount,
        CGST: s.cgst,
        SGST: s.sgst,
        IGST: s.igst,
        "Total GST": s.totalTax,
        "Collected GST": s.collectedTax,
        "Total Incl. GST": s.totalAmount,
        Currency: activeCurrency,
      })),
      {
        "GST Slab": "TOTAL",
        Invoices: gstData.totalInvoiceCount,
        "Taxable Amount": gstData.totals.taxableAmount,
        CGST: gstData.totals.cgst,
        SGST: gstData.totals.sgst,
        IGST: gstData.totals.igst,
        "Total GST": gstData.totals.totalTax,
        "Collected GST": gstData.totals.collectedTax,
        "Total Incl. GST": gstData.totals.totalAmount,
        Currency: activeCurrency,
      },
    ]);
    XLSX.utils.book_append_sheet(wb, slabSheet, "GST Slab Summary");

    const invoiceSheet = XLSX.utils.json_to_sheet(
      visibleInvoices.map((inv) => ({
        "Invoice #": inv.invoiceNumber,
        Client: inv.companyName,
        Date: inv.issueDate.slice(0, 10),
        "GST Mode": TAX_MODE_SHORT[inv.taxType] ?? inv.taxType,
        Slabs: inv.slabRates.map((r) => `${r}%`).join(", "),
        "Taxable Value": inv.taxableAmount,
        CGST: inv.cgst,
        SGST: inv.sgst,
        IGST: inv.igst,
        "Total GST": inv.totalTax,
        "Collected GST": inv.collectedTax,
        "Grand Total": inv.totalAmount,
        Currency: activeCurrency,
      }))
    );
    XLSX.utils.book_append_sheet(wb, invoiceSheet, "Invoice-Wise GST");

    const todayStr = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `manage-gst-report-${activeCurrency}-${todayStr}.xlsx`);
  };

  const handleExportPdf = async () => {
    if (gstData.totalInvoiceCount === 0 || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadGstReportPdf({
        currency: activeCurrency,
        slab: selectedSlab,
        search,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to download GST report PDF");
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="min-w-0 space-y-6 pb-10">
      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Manage GST</h1>
          <p className="mt-1 text-sm text-slate-500">
            Click any GST slab row to filter its invoice-wise tax breakdown.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {availableCurrencies.length > 1 && (
            <div className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1">
              {availableCurrencies.map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => {
                    setSelectedCurrency(curr);
                    setSelectedSlab("ALL");
                  }}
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

          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing || loading}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-2xs hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            title="Refresh"
          >
            <RotateCw className={`h-4 w-4 ${refreshing ? "animate-spin text-[#1d61e7]" : ""}`} />
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={loading || gstData.totalInvoiceCount === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-semibold text-emerald-700 shadow-2xs hover:bg-emerald-100/80 disabled:opacity-50 transition cursor-pointer"
            title="Download Excel Report"
          >
            <Download className="h-3.5 w-3.5" />
            <span>EXCEL</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportPdf()}
            disabled={loading || gstData.totalInvoiceCount === 0 || downloadingPdf}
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

          <Link
            to="/invoices"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <Receipt className="h-3.5 w-3.5 text-slate-500" />
            <span>Invoices</span>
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
          <span className="ml-2 text-sm">Loading GST slabs...</span>
        </div>
      ) : (
        <>
          {/* 4 GLOBAL STAT CARDS */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Taxable Value"
              value={formatInvoiceAmount(gstData.totals.taxableAmount, activeCurrency)}
              subtext={
                <span>
                  {gstData.totalInvoiceCount} invoice{gstData.totalInvoiceCount !== 1 ? "s" : ""}
                </span>
              }
              color="blue"
            />

            <StatCard
              label="Total Billed GST"
              value={formatInvoiceAmount(gstData.totals.totalTax, activeCurrency)}
              subtext={
                <span>
                  CGST {formatInvoiceAmount(gstData.totals.cgst, activeCurrency)} • SGST{" "}
                  {formatInvoiceAmount(gstData.totals.sgst, activeCurrency)}
                </span>
              }
              color="indigo"
            />

            <StatCard
              label="Collected GST"
              value={formatInvoiceAmount(gstData.totals.collectedTax, activeCurrency)}
              subtext={<span>From received payments</span>}
              color="emerald"
            />

            <StatCard
              label="Pending GST"
              value={formatInvoiceAmount(gstData.pendingTax, activeCurrency)}
              subtext={
                <span>
                  IGST billed: {formatInvoiceAmount(gstData.totals.igst, activeCurrency)}
                </span>
              }
              color="amber"
            />
          </div>

          {/* SECTION 1: CLEAN GST SLAB TABLE */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">GST Slab Summary</h2>
                <p className="text-[11px] text-slate-400">
                  Click any slab row to filter the Invoice-Wise GST table below ({activeCurrency})
                </p>
              </div>
              {selectedSlab !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setSelectedSlab("ALL")}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-[#1d61e7] hover:bg-slate-100 cursor-pointer"
                >
                  Show All Slabs
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="px-5 py-3">GST Slab</th>
                    <th className="px-4 py-3 text-right">Invoices</th>
                    <th className="px-4 py-3 text-right">Taxable Value</th>
                    <th className="px-4 py-3 text-right">CGST</th>
                    <th className="px-4 py-3 text-right">SGST</th>
                    <th className="px-4 py-3 text-right">IGST</th>
                    <th className="px-4 py-3 text-right">Total GST</th>
                    <th className="px-4 py-3 text-right">Collected GST</th>
                    <th className="px-5 py-3 text-right">Total Incl. GST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {gstData.slabs.map((slab) => {
                    const isSelected = selectedSlab === slab.rate;
                    const isEmpty = slab.invoiceCount === 0 && slab.totalAmount === 0;

                    return (
                      <tr
                        key={slab.rate}
                        onClick={() =>
                          setSelectedSlab((prev) => (prev === slab.rate ? "ALL" : slab.rate))
                        }
                        className={`cursor-pointer transition ${
                          isSelected
                            ? "bg-blue-50/70"
                            : isEmpty
                            ? "text-slate-400 bg-slate-50/30 hover:bg-slate-50/60"
                            : "hover:bg-slate-50/80"
                        }`}
                      >
                        <td className="px-5 py-3">
                          <span
                            className={`inline-flex items-center rounded-lg px-2.5 py-0.5 text-xs font-semibold ${
                              isSelected
                                ? "bg-[#1d61e7] text-white"
                                : isEmpty
                                ? "bg-slate-100 text-slate-400"
                                : slab.rate === 0
                                ? "bg-slate-100 text-slate-700"
                                : "bg-blue-50 text-[#1d61e7]"
                            }`}
                          >
                            {slab.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-xs font-medium">
                          {slab.invoiceCount}
                        </td>
                        <td className="px-4 py-3 text-right text-xs font-medium">
                          {formatInvoiceAmount(slab.taxableAmount, activeCurrency)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs">
                          {formatInvoiceAmount(slab.cgst, activeCurrency)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs">
                          {formatInvoiceAmount(slab.sgst, activeCurrency)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs">
                          {formatInvoiceAmount(slab.igst, activeCurrency)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs font-bold text-slate-900">
                          {formatInvoiceAmount(slab.totalTax, activeCurrency)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs font-semibold text-emerald-700">
                          {formatInvoiceAmount(slab.collectedTax, activeCurrency)}
                        </td>
                        <td className="px-5 py-3 text-right text-xs font-bold text-slate-900">
                          {formatInvoiceAmount(slab.totalAmount, activeCurrency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-slate-50/70 text-xs font-bold text-slate-900">
                    <td className="px-5 py-3">Total</td>
                    <td className="px-4 py-3 text-right">{gstData.totalInvoiceCount}</td>
                    <td className="px-4 py-3 text-right">
                      {formatInvoiceAmount(gstData.totals.taxableAmount, activeCurrency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatInvoiceAmount(gstData.totals.cgst, activeCurrency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatInvoiceAmount(gstData.totals.sgst, activeCurrency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatInvoiceAmount(gstData.totals.igst, activeCurrency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatInvoiceAmount(gstData.totals.totalTax, activeCurrency)}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-700">
                      {formatInvoiceAmount(gstData.totals.collectedTax, activeCurrency)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {formatInvoiceAmount(gstData.totals.totalAmount, activeCurrency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* SECTION 2: CLEAN INVOICE-WISE GST TABLE */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Invoice-Wise GST
                  {activeSlabInfo ? (
                    <span className="ml-2 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-[#1d61e7]">
                      {activeSlabInfo.label}
                    </span>
                  ) : null}
                </h2>
                <p className="text-[11px] text-slate-400">
                  {visibleInvoices.length} invoice{visibleInvoices.length !== 1 ? "s" : ""} in{" "}
                  {activeCurrency}
                </p>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search invoice # or client..."
                  className="h-9 w-60 rounded-xl border border-slate-200 bg-slate-50/50 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-[#1d61e7] focus:bg-white"
                />
              </div>
            </div>

            {visibleInvoices.length === 0 ? (
              <div className="py-14 text-center text-xs text-slate-400">
                No invoices found{activeSlabInfo ? ` under ${activeSlabInfo.label}` : ""}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <th className="px-5 py-3">Invoice &amp; Client</th>
                      <th className="px-4 py-3">Slab &amp; Mode</th>
                      <th className="px-4 py-3 text-right">Taxable Value</th>
                      <th className="px-4 py-3 text-right">GST Tax</th>
                      <th className="px-4 py-3 text-right">Collected GST</th>
                      <th className="px-5 py-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleInvoices.map((inv) => (
                      <tr key={`${selectedSlab}-${inv.invoiceId}`} className="hover:bg-slate-50/70 transition">
                        <td className="px-5 py-3.5">
                          <Link
                            to={`/invoices/${inv.invoiceId}`}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#1d61e7] hover:underline"
                          >
                            <span>{inv.invoiceNumber}</span>
                            <ExternalLink className="h-3 w-3 text-slate-400" />
                          </Link>
                          <p className="mt-0.5 text-xs font-medium text-slate-800">
                            {inv.companyName}
                          </p>
                          <p className="text-[11px] text-slate-400">{formatDate(inv.issueDate)}</p>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1">
                            {inv.slabRates.map((r) => (
                              <span
                                key={r}
                                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                  r === 0
                                    ? "bg-slate-100 text-slate-700"
                                    : "bg-blue-50 text-[#1d61e7]"
                                }`}
                              >
                                {r}%
                              </span>
                            ))}
                          </div>
                          <p className="mt-1 text-[11px] text-slate-400">
                            {TAX_MODE_SHORT[inv.taxType] ?? inv.taxType}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 text-right text-xs font-medium text-slate-800">
                          {formatInvoiceAmount(inv.taxableAmount, activeCurrency)}
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <p className="text-xs font-bold text-slate-900">
                            {formatInvoiceAmount(inv.totalTax, activeCurrency)}
                          </p>
                          {inv.totalTax > 0 ? (
                            <p className="mt-0.5 text-[10px] text-slate-400">
                              {inv.igst > 0 && inv.cgst === 0
                                ? `IGST ${formatInvoiceAmount(inv.igst, activeCurrency)}`
                                : `CGST ${formatInvoiceAmount(inv.cgst, activeCurrency)} + SGST ${formatInvoiceAmount(inv.sgst, activeCurrency)}`}
                            </p>
                          ) : (
                            <p className="mt-0.5 text-[10px] text-slate-400">Exempt</p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right text-xs font-semibold text-emerald-700">
                          {inv.collectedTax > 0
                            ? formatInvoiceAmount(inv.collectedTax, activeCurrency)
                            : "—"}
                        </td>

                        <td className="px-5 py-3.5 text-right text-xs font-bold text-slate-900">
                          {formatInvoiceAmount(inv.totalAmount, activeCurrency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50/70 text-xs font-bold text-slate-900">
                      <td className="px-5 py-3">Total ({visibleInvoices.length})</td>
                      <td className="px-4 py-3" />
                      <td className="px-4 py-3 text-right">
                        {formatInvoiceAmount(visibleTotals.taxableAmount, activeCurrency)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatInvoiceAmount(visibleTotals.totalTax, activeCurrency)}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-700">
                        {formatInvoiceAmount(visibleTotals.collectedTax, activeCurrency)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {formatInvoiceAmount(visibleTotals.totalAmount, activeCurrency)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
