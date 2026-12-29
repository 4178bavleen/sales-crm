import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Loader2, RotateCw, Wallet } from "lucide-react";
import PaymentReport from "./PaymentReport";
import { fetchInvoicePaymentsLedger } from "../../lib/invoices";
import type { CustomerLedgerNode } from "../../types/invoice";

export default function PaymentReportPage() {
  const [customerLedgers, setCustomerLedgers] = useState<CustomerLedgerNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReportData = useCallback(async () => {
    const res = await fetchInvoicePaymentsLedger({ page: 1, limit: 1 });
    return res.customerLedgers || [];
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchReportData()
      .then((ledgers) => {
        if (cancelled) return;
        setCustomerLedgers(ledgers);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load payment report");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchReportData]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const ledgers = await fetchReportData();
      setCustomerLedgers(ledgers);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to refresh payment report");
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="min-w-0 space-y-6 pb-10">
      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Payment Report</h1>
          <p className="mt-1 text-sm text-slate-500">
            Collection trends, payment method share, receivables aging &amp; client breakdown.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing || loading}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-2xs hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            title="Refresh"
          >
            <RotateCw className={`h-4 w-4 ${refreshing ? "animate-spin text-[#1d61e7]" : ""}`} />
          </button>

          <Link
            to="/payments"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
          >
            <Wallet className="h-3.5 w-3.5 text-slate-500" />
            <span>Open Payments Ledger</span>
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
          <span className="ml-2 text-sm">Loading payment report...</span>
        </div>
      ) : (
        <PaymentReport ledgers={customerLedgers} />
      )}
    </div>
  );
}
