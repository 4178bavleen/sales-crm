import { Mail, MapPin, Phone } from "lucide-react";
import {
  PAYMENT_METHOD_LABELS,
  amountInWordsINR,
  computeSlipTotals,
  formatMonthYear,
  formatSlipDate,
  formatSlipDateShortMonth,
} from "../../lib/salarySlips";
import type { SalarySlipData } from "../../types/salarySlip";

interface SalarySlipPreviewProps {
  slip: SalarySlipData;
}

function formatDecimalAmount(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return safe.toFixed(2);
}

function currencySymbol(currency = "INR"): string {
  if (currency.toUpperCase() === "INR") return "₹";
  return `${currency} `;
}

export default function SalarySlipPreview({ slip }: SalarySlipPreviewProps) {
  const earnings = (slip.items ?? []).filter((i) => i.type === "EARNING");
  const deductions = (slip.items ?? []).filter((i) => i.type === "DEDUCTION");
  const totals = computeSlipTotals(slip.items ?? []);
  const maxRows = Math.max(earnings.length, deductions.length, 1);
  const symbol = currencySymbol(slip.currency);
  const showSignatureBlock =
    Boolean(slip.signatureDataUrl) ||
    (Boolean(slip.signatoryName?.trim()) && slip.signatoryName.trim() !== "Auth. Signatory");

  return (
    <div className="relative bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden print:rounded-none print:border-none print:shadow-none">
      {/* Left Vertical Navy Stripe (Official Vibrantick Letterhead Style) */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-4 sm:w-6 bg-[#13385a] z-10"
      />

      {/* Subtle Center Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center z-0 opacity-[0.045]"
      >
        <VibrantickWingSvg className="w-64 h-64 sm:w-80 sm:h-80 text-[#13385a]" />
      </div>

      {/* Main Letterhead Canvas */}
      <div className="relative z-10 pl-7 sm:pl-11 pr-4 sm:pr-10 pt-6 sm:pt-8 pb-0 flex flex-col justify-between min-h-[1040px]">
        <div className="space-y-4">
          {/* Top Letterhead Header */}
          <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-3 border-b border-slate-200">
            <div className="space-y-1.5 min-w-0">
              <img
                src={slip.companyLogo || "/logo/vis-logo.png"}
                alt={slip.companyName || "Vibrantick Infotech Solutions"}
                className="h-12 sm:h-14 object-contain"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = "/logo/vis-logo.png";
                }}
              />
              <div>
                <p className="text-sm font-extrabold tracking-wide uppercase text-[#13385a]">
                  {slip.companyName || "VIBRANTICK INFOTECH SOLUTIONS"}
                </p>
                <p className="text-[11px] text-slate-600 leading-snug">
                  {slip.companyAddressLine1 ||
                    "Office No. 36, Second Floor, D-185, Phase 8B,"}
                  <br />
                  {slip.companyAddressLine2 ||
                    "Industrial Area, Sector 74, Sahibzada Ajit Singh Nagar (Mohali), Punjab-160055"}
                </p>
              </div>
            </div>

            {slip.showIsoBadge && (
              <div className="sm:ml-auto border border-[#1d6fb8] rounded-md px-3 py-2 bg-white/95 max-w-[235px] shrink-0">
                <img
                  src="/logo/msme-iso-badge.png"
                  alt="MSME & ISO 9001 Certified"
                  className="h-9 sm:h-10 w-full object-contain"
                />
                <div className="border-t border-[#1d6fb8]/40 mt-1.5 pt-1 text-left">
                  <p className="text-[9px] font-semibold tracking-wider uppercase text-slate-600 leading-none">
                    Registration No.
                  </p>
                  <p className="text-xs sm:text-[13px] font-bold tracking-wide text-[#13385a] leading-tight mt-0.5">
                    {slip.registrationNumber || "PB-10-0061345"}
                  </p>
                </div>
              </div>
            )}
          </header>

          {/* Salary Slip Heading & Month/Days Bar */}
          <div className="rounded-lg border border-slate-300 overflow-hidden">
            <div className="bg-[#13385a] text-white px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
              <h2 className="text-sm sm:text-base font-bold tracking-tight">
                Salary Slip for Month: {formatMonthYear(slip.payMonth, slip.payYear)}
              </h2>
              <div className="text-[11px] text-sky-100 flex flex-wrap items-center gap-3">
                <span>
                  Slip No: <strong className="font-mono text-white">{slip.slipNumber || "—"}</strong>
                </span>
                <span>
                  Issue Date: <strong className="text-white">{formatSlipDate(slip.issueDate)}</strong>
                </span>
              </div>
            </div>

            <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-[12px]">
              <div className="flex flex-wrap items-center gap-5">
                <span>
                  <strong className="text-slate-700">Month Days :</strong>{" "}
                  <span className="font-semibold text-slate-900">{slip.totalDays}</span>
                </span>
                <span>
                  <strong className="text-slate-700">Present Days :</strong>{" "}
                  <span className="font-semibold text-slate-900">{slip.paidDays}</span>
                </span>
                {Number(slip.lopDays) > 0 && (
                  <span>
                    <strong className="text-slate-700">LOP Days :</strong>{" "}
                    <span className="font-semibold text-rose-700">{slip.lopDays}</span>
                  </span>
                )}
              </div>

              {(slip.departmentName || slip.panNumber) && (
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                  {slip.departmentName && (
                    <span>
                      Dept: <strong className="text-slate-800">{slip.departmentName}</strong>
                    </span>
                  )}
                  {slip.panNumber && (
                    <span>
                      PAN: <strong className="font-mono text-slate-800">{slip.panNumber}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Employee & Bank Details Grid matching company layout */}
            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-[12px] bg-white">
              <div className="p-3.5 space-y-1.5">
                <DetailRow label="Employee Name" value={slip.employeeName || "—"} bold />
                <DetailRow label="Father’s Name" value={slip.fatherName || "—"} />
                <DetailRow label="Bank A/c No" value={slip.bankAccountNumber || "—"} mono />
                <DetailRow label="Bank Name" value={slip.bankName || "—"} />
                {slip.bankIfscCode && (
                  <DetailRow label="IFSC Code" value={slip.bankIfscCode} mono />
                )}
              </div>

              <div className="p-3.5 space-y-1.5">
                <DetailRow label="Code" value={slip.employeeCode || "—"} mono bold />
                <DetailRow
                  label="DOJ"
                  value={formatSlipDateShortMonth(slip.joiningDate)}
                />
                <DetailRow label="Designation" value={slip.designation || "—"} />
                <DetailRow label="DOB" value={formatSlipDateShortMonth(slip.dateOfBirth)} />
                {(slip.paymentReference || slip.paymentMethod) && (
                  <DetailRow
                    label="Payment Mode"
                    value={
                      slip.paymentReference
                        ? `${PAYMENT_METHOD_LABELS[slip.paymentMethod]} (${slip.paymentReference})`
                        : PAYMENT_METHOD_LABELS[slip.paymentMethod]
                    }
                  />
                )}
              </div>
            </div>
          </div>

          {/* Earnings & Deductions Table with Scale Column */}
          <div className="rounded-lg border border-slate-300 overflow-hidden">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-[#13385a] text-[11px] font-bold uppercase tracking-wider">
                  <th className="py-2.5 px-3 border-r border-slate-200 w-[26%]">Earnings</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right w-[11%]">
                    Scale
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-300 text-right w-[13%]">
                    Amount
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-200 w-[26%]">Deductions</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right w-[11%]">
                    Scale
                  </th>
                  <th className="py-2.5 px-3 text-right w-[13%]">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {Array.from({ length: maxRows }).map((_, idx) => {
                  const earn = earnings[idx];
                  const ded = deductions[idx];
                  return (
                    <tr key={idx} className="bg-white">
                      <td className="py-2 px-3 border-r border-slate-200 font-medium text-slate-800">
                        {earn ? earn.label : ""}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right tabular-nums text-slate-600">
                        {earn ? (earn.scale?.trim() || "—") : ""}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-300 text-right tabular-nums font-semibold text-slate-900">
                        {earn ? formatDecimalAmount(earn.amount) : ""}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 font-medium text-slate-800">
                        {ded ? ded.label : ""}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right tabular-nums text-slate-600">
                        {ded ? (ded.scale?.trim() || "NA") : ""}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-semibold text-slate-900">
                        {ded
                          ? ded.amount === 0
                            ? "0"
                            : formatDecimalAmount(ded.amount)
                          : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 border-t border-slate-300 font-bold text-slate-900">
                  <td colSpan={2} className="py-2.5 px-3 border-r border-slate-200">
                    Gross Earnings
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-300 text-right tabular-nums text-emerald-700">
                    {symbol}
                    {formatDecimalAmount(totals.grossEarnings)}
                  </td>
                  <td colSpan={2} className="py-2.5 px-3 border-r border-slate-200">
                    Total Deductions
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-rose-700">
                    {symbol}
                    {formatDecimalAmount(totals.totalDeductions)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Net Pay & In Words Box */}
          <div className="rounded-lg border-2 border-[#13385a] bg-[#13385a]/[0.04] px-4 py-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Net Pay :
              </span>
              <span className="text-lg sm:text-xl font-extrabold text-[#13385a] tabular-nums">
                {symbol}
                {formatDecimalAmount(totals.netPay)}
              </span>
            </div>
            <div className="text-xs text-slate-800">
              <span className="font-bold">In Words :</span> {amountInWordsINR(totals.netPay)}
            </div>
          </div>

          {/* Computer-Generated Notice & Optional Signature */}
          <div className="pt-2 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 break-inside-avoid">
            <p className="text-[11px] font-medium text-slate-700">
              {slip.notes?.trim() ||
                "This is a computer-generated sheet and does not require a signature."}
            </p>

            {showSignatureBlock && (
              <div className="text-right shrink-0">
                {slip.signatureDataUrl ? (
                  <div className="inline-flex flex-col items-end gap-1">
                    <img
                      src={slip.signatureDataUrl}
                      alt="Authorized Signature"
                      className="max-h-16 max-w-[200px] object-contain"
                    />
                    <p className="text-[11px] font-semibold text-[#13385a]">
                      {slip.signatoryName}
                      {slip.signatoryDesignation ? ` — ${slip.signatoryDesignation}` : ""}
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] font-semibold text-[#13385a]">
                    {slip.signatoryName}
                    {slip.signatoryDesignation ? ` — ${slip.signatoryDesignation}` : ""}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Vibrantick Letterhead Footer */}
        <footer className="relative -ml-7 sm:-ml-11 -mr-4 sm:-mr-10 mt-4 pt-4">
          <div className="flex items-end justify-between gap-3">
            <div className="relative flex items-center justify-center w-20 sm:w-24 h-20 sm:h-24 bg-[#3d70a4] rounded-tr-[40px] shrink-0 pl-4">
              <VibrantickWingSvg className="w-10 h-10 sm:w-12 sm:h-12 text-white" />
            </div>

            <div className="pb-4 flex items-center gap-1.5 text-[11px] text-slate-800 font-medium">
              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-white">
                <span className="bg-[#1877f2] px-1 py-0.5 rounded-[2px]">f</span>
                <span className="bg-[#e1306c] px-1 py-0.5 rounded-[2px]">ig</span>
                <span className="bg-[#1da1f2] px-1 py-0.5 rounded-[2px]">t</span>
                <span className="bg-[#0a66c2] px-1 py-0.5 rounded-[2px]">in</span>
              </span>
              <span>{slip.companyWebsite || "www.vibrantick.com"}</span>
            </div>

            <div className="flex items-end gap-2">
              <div className="pb-3 pr-1 space-y-1 text-[10px] sm:text-[11px] text-slate-800">
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#0f2942] text-white shrink-0">
                    <Phone className="w-2.5 h-2.5" />
                  </span>
                  <span>{slip.companyPhone1 || "+91 98704-43528"}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#0f2942] text-white shrink-0">
                    <Phone className="w-2.5 h-2.5" />
                  </span>
                  <span>{slip.companyPhone2 || "+91 93045-73965"}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#0f2942] text-white shrink-0">
                    <Mail className="w-2.5 h-2.5" />
                  </span>
                  <span>{slip.companyEmail || "info@vibrantick.com"}</span>
                </div>
                <div className="flex items-start gap-1.5 max-w-[260px]">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#0f2942] text-white shrink-0 mt-0.5">
                    <MapPin className="w-2.5 h-2.5" />
                  </span>
                  <span className="leading-tight">
                    {slip.companyAddressLine1 ||
                      "Office No. 36, Second Floor, D-185, Phase 8B,"}
                    <br />
                    {slip.companyAddressLine2 ||
                      "Industrial Area, Sector 74, Sahibzada Ajit Singh Nagar (Mohali), Punjab-160055"}
                  </span>
                </div>
              </div>

              <div
                aria-hidden="true"
                className="w-6 sm:w-8 h-24 sm:h-28 bg-[#0b243b] rounded-tl-[24px] shrink-0"
              />
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  bold = false,
  mono = false,
}: {
  label: string;
  value: string;
  bold?: boolean;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="font-semibold text-slate-600 shrink-0">{label} :</span>
      <span
        className={`text-right truncate ${mono ? "font-mono" : ""} ${
          bold ? "font-bold text-slate-900" : "font-medium text-slate-800"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function VibrantickWingSvg({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="currentColor"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M22 14C20 27 25 40 36 48C29 37 28 24 31 13C27 20 25 26 22 14Z" />
      <path d="M78 14C80 27 75 40 64 48C71 37 72 24 69 13C73 20 75 26 78 14Z" />
      <path d="M12 28C15 41 25 52 38 56C27 49 21 38 19 25C17 31 15 34 12 28Z" />
      <path d="M88 28C85 41 75 52 62 56C73 49 79 38 81 25C83 31 85 34 88 28Z" />
      <path d="M16 48C24 59 35 64 45 64C35 59 27 52 22 42C20 46 18 48 16 48Z" />
      <path d="M84 48C76 59 65 64 55 64C65 59 73 52 78 42C80 46 82 48 84 48Z" />
      <path d="M50 32C46 42 46 54 50 72C54 54 54 42 50 32Z" />
      <path d="M40 76L50 90L60 76C54 78 46 78 40 76Z" />
    </svg>
  );
}
