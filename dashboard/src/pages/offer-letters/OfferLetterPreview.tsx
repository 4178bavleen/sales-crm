import { Mail, MapPin, Phone } from "lucide-react";
import {
  EMPLOYMENT_WORK_TYPE_LABELS,
  formatOfferDateNumeric,
  interpolateOfferText,
} from "../../lib/offerLetters";
import type { OfferLetterData } from "../../types/offerLetter";

interface OfferLetterPreviewProps {
  letter: OfferLetterData;
}

export default function OfferLetterPreview({ letter }: OfferLetterPreviewProps) {
  const isIntern = letter.letterType === "INTERN";
  const isPromotion = letter.letterType === "PROMOTION";
  const isRevision = letter.letterType === "SALARY_REVISION";
  const isOfferLetter = letter.letterType === "EMPLOYEE" || isIntern;
  const candidate = letter.candidateName.trim() || "[Candidate Name]";
  const designation = letter.designation.trim() || "[Designation]";
  const reportingManager = letter.reportingManager.trim() || "[Reporting Manager]";
  const duration = letter.duration.trim() || "[Duration]";
  const employmentType = EMPLOYMENT_WORK_TYPE_LABELS[letter.employmentType] || "On Site";
  const joiningDate = formatOfferDateNumeric(letter.joiningDate);
  const issueDate = formatOfferDateNumeric(letter.issueDate);
  const salaryRaw = String(Math.round(letter.salaryAmount || 0));

  const enabledClauses = letter.clauses.filter(
    (c) => c.enabled && (c.title.trim() || c.content.trim() || (c.bullets && c.bullets.length > 0)),
  );

  return (
    <div className="relative bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden print:rounded-none print:border-none print:shadow-none">
      {/* Left Vertical Navy Stripe (Exact Vibrantick Letterhead Style) */}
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
        <div>
          {/* Top Letterhead Header */}
          <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6">
            <div className="shrink-0">
              <img
                src={letter.companyLogo || "/logo/vis-logo.png"}
                alt={letter.companyName || "Vibrantick Infotech Solutions"}
                className="h-14 sm:h-18 object-contain"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = "/logo/vis-logo.png";
                }}
              />
            </div>

            {letter.showIsoBadge && (
              <div className="sm:ml-auto border border-[#1d6fb8] rounded-md px-3 py-2 bg-white/95 max-w-[235px]">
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
                    {letter.registrationNumber || "PB-10-0061345"}
                  </p>
                </div>
              </div>
            )}
          </header>

          {/* Document Body */}
          <div className="space-y-4 text-[13px] leading-[1.6] text-slate-900">
            {/* Ref No & Date Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 text-[13px]">
              <p>
                <span className="font-medium">Ref No. -</span>{" "}
                <span>{letter.referenceNumber.trim() || "VIS/HR/001"}</span>
              </p>
              <p>
                <span className="font-medium">Date -</span> <span>{issueDate}</span>
              </p>
            </div>

            {/* Greeting */}
            <p>
              Dear <strong className="font-bold">{candidate}</strong>,
            </p>

            {/* Opening Paragraph */}
            {isOfferLetter ? (
              <p>
                We are pleased to inform you that you have been appointed to the position of{" "}
                <strong className="font-bold">{designation}</strong> at{" "}
                {letter.companyName || "Vibrantick Infotech Solutions"}. We are delighted to
                extend this offer to you based on the terms and conditions outlined below:
              </p>
            ) : isPromotion ? (
              <p>
                We are pleased to inform you that, in recognition of your dedication and
                performance at {letter.companyName || "Vibrantick Infotech Solutions"}, you
                have been promoted to the position of{" "}
                <strong className="font-bold">{designation}</strong> with effect from{" "}
                <strong className="font-bold">{joiningDate}</strong>.
              </p>
            ) : (
              <p>
                In appreciation of your continued contribution and performance at{" "}
                {letter.companyName || "Vibrantick Infotech Solutions"}, we are pleased to
                inform you of your salary revision effective{" "}
                <strong className="font-bold">{joiningDate}</strong>.
              </p>
            )}

            {/* Core Numbered Items 1-4 */}
            <div className="space-y-2.5 pt-0.5">
              <p>
                <strong className="font-bold">1. Designation:</strong> {designation}
              </p>
              <p>
                <strong className="font-bold">
                  {isPromotion || isRevision ? "2. Effective Date:" : "2. Date of Joining:"}
                </strong>{" "}
                {joiningDate}
              </p>
              <p>
                <strong className="font-bold">3. Place of posting and assignment:</strong>{" "}
                You will be working as <strong className="font-bold">{designation}</strong>{" "}
                for {letter.companyName || "Vibrantick Infotech Solutions"}. Your employment
                type will be <strong className="font-bold">{employmentType}</strong>.
              </p>
              <p>
                <strong className="font-bold">
                  {isPromotion || isRevision ? "4. Revised Compensation:" : "4. Compensation:"}
                </strong>{" "}
                Rs. {salaryRaw}
                {letter.salaryPeriod === "ANNUAL" ? " per annum" : ""}
              </p>
            </div>

            {/* INTERN SPECIFIC BODY */}
            {isIntern ? (
              <div className="space-y-4 pt-1">
                <p>{interpolateOfferText(letter.termsHeading, letter)}</p>

                <ul className="list-disc pl-7 space-y-2.5">
                  {enabledClauses.map((clause, index) => {
                    // Highlight key dynamic tokens cleanly on the first two internship bullets
                    if (
                      clause.id === "intern-1" ||
                      (index === 0 && clause.content.includes("{{reportingManager}}"))
                    ) {
                      return (
                        <li key={clause.id || index} className="break-inside-avoid">
                          You are being hired as a{" "}
                          <strong className="font-bold">{designation}</strong> and{" "}
                          <strong className="font-bold">{reportingManager}</strong> will be
                          your Reporting Manager during the internship. You will be
                          responsible for completing tasks and responsibilities assigned by
                          your mentor.
                        </li>
                      );
                    }
                    if (
                      clause.id === "intern-2" ||
                      (index === 1 && clause.content.includes("{{duration}}"))
                    ) {
                      return (
                        <li key={clause.id || index} className="break-inside-avoid">
                          Your internship will commence on{" "}
                          <strong className="font-bold">{joiningDate}</strong> and will be
                          for a duration of <strong className="font-bold">{duration}</strong>.
                          During this period, you are expected to devote your time and
                          efforts solely to work. You must inform your mentor in advance
                          about any forthcoming events so that work can be planned
                          accordingly. This internship will be{" "}
                          <strong className="font-bold">{employmentType}</strong>, and
                          regular catch-up meetings will be scheduled with your mentor to
                          discuss work progress and overall experience.
                        </li>
                      );
                    }
                    return (
                      <li
                        key={clause.id || index}
                        className="break-inside-avoid whitespace-pre-line"
                      >
                        {interpolateOfferText(clause.content, letter)}
                      </li>
                    );
                  })}
                </ul>

                {/* Internship Stipend Clause Section */}
                {letter.stipendClauses.length > 0 && (
                  <div className="space-y-2.5 pt-2 break-inside-avoid">
                    <p className="font-bold text-slate-900">
                      {letter.stipendSectionTitle || "Internship Stipend Clause:"}
                    </p>
                    <ul className="list-disc pl-7 space-y-2.5">
                      {letter.stipendClauses.map((item, idx) => (
                        <li key={idx} className="break-inside-avoid">
                          {interpolateOfferText(item, letter)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Intern Closing & Acceptance */}
                <div className="space-y-3.5 pt-2 break-inside-avoid">
                  <p className="font-bold">{letter.closingSalutation || "Sincerely,"}</p>
                  <p className="font-bold">
                    {letter.companyName || "Vibrantick Infotech Solutions"}
                  </p>
                  <p>{interpolateOfferText(letter.acceptanceNote, letter)}</p>
                </div>
              </div>
            ) : (
              /* EMPLOYEE / PROMOTION / SALARY REVISION BODY */
              <div className="space-y-4 pt-1">
                {letter.letterType === "EMPLOYEE" && (
                  <p>{interpolateOfferText(letter.employeeSubIntro, letter)}</p>
                )}

                <p className="font-bold text-slate-900">
                  {interpolateOfferText(letter.termsHeading, letter)}
                </p>

                <div className="space-y-3.5">
                  {enabledClauses.map((clause, idx) => (
                    <div key={clause.id || idx} className="space-y-1.5 break-inside-avoid">
                      {clause.title && (
                        <p className="font-bold text-slate-900">{clause.title}</p>
                      )}
                      {clause.content && (
                        <p className="whitespace-pre-line">
                          {interpolateOfferText(clause.content, letter)}
                        </p>
                      )}
                      {clause.bullets && clause.bullets.length > 0 && (
                        <ul className="list-disc pl-7 space-y-1.5">
                          {clause.bullets.map((b, bIdx) => (
                            <li key={bIdx}>{interpolateOfferText(b, letter)}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>

                {/* Employee Acceptance & Closing */}
                <div className="space-y-3.5 pt-2 break-inside-avoid">
                  <p>{interpolateOfferText(letter.acceptanceNote, letter)}</p>
                  <p>{interpolateOfferText(letter.closingSalutation, letter)}</p>
                  {letter.closingDepartment && (
                    <p>{interpolateOfferText(letter.closingDepartment, letter)}</p>
                  )}
                  <p className="font-bold">
                    {letter.companyName || "Vibrantick Infotech Solutions"}
                  </p>
                </div>
              </div>
            )}

            {/* Signature / Stamp Block */}
            <div className="pt-4 pb-8 break-inside-avoid">
              {letter.signatureDataUrl ? (
                <div className="inline-flex flex-col items-start gap-1">
                  <img
                    src={letter.signatureDataUrl}
                    alt="Authorized Signature"
                    className="max-h-20 max-w-[240px] object-contain"
                  />
                  {letter.signatoryName &&
                    letter.signatoryName !== "Auth. Signatory" && (
                      <p className="text-[11px] font-semibold text-[#13385a]">
                        {letter.signatoryName}
                        {letter.signatoryDesignation
                          ? ` — ${letter.signatoryDesignation}`
                          : ""}
                      </p>
                    )}
                </div>
              ) : (
                <div className="inline-block -rotate-2 px-3 py-2 text-[#1d4e89] select-none">
                  <p className="text-[10px] font-semibold">
                    For {letter.companyName || "Vibrantick Infotech Solutions"}
                  </p>
                  <p className="text-xs italic text-slate-400 py-1.5">
                    [Upload Signature]
                  </p>
                  <p className="text-[10px] font-semibold">
                    {letter.signatoryDesignation || "Auth. Signatory"}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Vibrantick Letterhead Footer */}
        <footer className="relative -ml-7 sm:-ml-11 -mr-4 sm:-mr-10 mt-4 pt-4">
          <div className="flex items-end justify-between gap-3">
            {/* Bottom-Left Curved Steel-Blue Emblem Corner */}
            <div className="relative flex items-center justify-center w-20 sm:w-24 h-20 sm:h-24 bg-[#3d70a4] rounded-tr-[40px] shrink-0 pl-4">
              <VibrantickWingSvg className="w-10 h-10 sm:w-12 sm:h-12 text-white" />
            </div>

            {/* Bottom-Center Website */}
            <div className="pb-4 flex items-center gap-1.5 text-[11px] text-slate-800 font-medium">
              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-white">
                <span className="bg-[#1877f2] px-1 py-0.5 rounded-[2px]">f</span>
                <span className="bg-[#e1306c] px-1 py-0.5 rounded-[2px]">ig</span>
                <span className="bg-[#1da1f2] px-1 py-0.5 rounded-[2px]">t</span>
                <span className="bg-[#0a66c2] px-1 py-0.5 rounded-[2px]">in</span>
              </span>
              <span>{letter.companyWebsite || "www.vibrantick.com"}</span>
            </div>

            {/* Bottom-Right Contact Details + Dark Corner Accent */}
            <div className="flex items-end gap-2">
              <div className="pb-3 pr-1 space-y-1 text-[10px] sm:text-[11px] text-slate-800">
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#0f2942] text-white shrink-0">
                    <Phone className="w-2.5 h-2.5" />
                  </span>
                  <span>{letter.companyPhone1 || "+91 98704-43528"}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#0f2942] text-white shrink-0">
                    <Phone className="w-2.5 h-2.5" />
                  </span>
                  <span>{letter.companyPhone2 || "+91 93045-73965"}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#0f2942] text-white shrink-0">
                    <Mail className="w-2.5 h-2.5" />
                  </span>
                  <span>{letter.companyEmail || "info@vibrantick.com"}</span>
                </div>
                <div className="flex items-start gap-1.5">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#0f2942] text-white shrink-0 mt-0.5">
                    <MapPin className="w-2.5 h-2.5" />
                  </span>
                  <span className="leading-tight">
                    {letter.companyAddressLine1 || "36, D-185, Sector 74"}
                    <br />
                    {letter.companyAddressLine2 || "Phase 8B, Mohali (Pb.)"}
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

function VibrantickWingSvg({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="currentColor"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M22 14C20 27 25 40 36 48C29 37 28 24 31 13C27 20 25 26 22 14Z" />
      <path d="M35 16C34 31 40 43 49 51C42 38 41 26 44 17C40 23 38 27 35 16Z" />
      <path d="M84 13C66 28 53 45 48 64C45 73 46 82 49 88C54 78 60 66 71 57C64 60 58 63 55 66C59 53 68 41 81 30C74 34 68 38 64 42C70 30 78 21 84 13Z" />
      <path d="M16 40C20 53 28 63 39 70C35 61 31 53 29 44C25 48 21 46 16 40Z" />
    </svg>
  );
}
