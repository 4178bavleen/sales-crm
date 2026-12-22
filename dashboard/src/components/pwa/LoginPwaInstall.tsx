import { useState } from "react";
import { CheckCircle2, Download, Info, X } from "lucide-react";
import { isAppleMobileDevice } from "../../lib/pwa";
import { usePwaInstall } from "../../lib/usePwaInstall";

/**
 * Compact PWA download/install card displayed on the login page.
 * Triggers the native browser install prompt when available, or shows
 * browser-specific install steps when the native prompt isn't exposed.
 */
export default function LoginPwaInstall() {
  const { canInstall, standalone, justInstalled, installing, install } = usePwaInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (standalone && !justInstalled) {
    return null;
  }

  if (justInstalled) {
    return (
      <div
        role="status"
        className="login-pwa-install mt-6 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 text-left"
      >
        <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-emerald-900">
            App installed
          </p>
          <p className="text-[11.5px] text-emerald-700">
            Launch Vibrantick Sales CRM anytime from your desktop or home screen.
          </p>
        </div>
      </div>
    );
  }

  const isAppleMobile = isAppleMobileDevice();

  async function handleAction() {
    if (canInstall) {
      const outcome = await install();
      if (outcome === "unavailable") {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide((prev) => !prev);
  }

  return (
    <div className="login-pwa-install mt-6 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 transition-colors">
      <div className="flex items-center gap-3">
        <img
          src="/icons/icon-192.png"
          alt="Vibrantick Sales CRM"
          className="h-9 w-9 rounded-lg border border-slate-200/80 bg-white object-contain shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-slate-900 truncate">
            Download Sales CRM App
          </p>
          <p className="text-[11.5px] text-slate-500 truncate">
            Install for faster desktop &amp; mobile access
          </p>
        </div>
        <button
          type="button"
          disabled={installing}
          onClick={handleAction}
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-[12px] font-semibold text-blue-700 hover:bg-blue-100 hover:border-blue-300 transition-colors shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={2.1} />
          <span>{installing ? "Installing..." : "Install App"}</span>
        </button>
      </div>

      {showGuide && (
        <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11.5px] text-slate-600 leading-relaxed">
          <Info className="h-3.5 w-3.5 text-blue-600 shrink-0 mt-0.5" />
          <p className="flex-1">
            {isAppleMobile
              ? 'On iPhone or iPad, tap the Share button in Safari, then choose "Add to Home Screen".'
              : 'Click the Install icon in your browser address bar, or open the browser menu (⋮) and select "Install Vibrantick Sales CRM".'}
          </p>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            aria-label="Close install instructions"
            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
