import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Download, RefreshCw, WifiOff, X } from "lucide-react";
import { applySwUpdate, subscribeSwUpdate } from "../../lib/pwa";
import { usePwaInstall } from "../../lib/usePwaInstall";

const INSTALL_DISMISSED_KEY = "salesflow.pwa.installDismissed";

function readInstallDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(INSTALL_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export default function PwaPrompts() {
  const { pathname } = useLocation();
  const { canInstall, standalone, installing, install } = usePwaInstall();

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [dismissed, setDismissed] = useState(readInstallDismissed);
  const [updateRegistration, setUpdateRegistration] =
    useState<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const unsubscribeUpdate = subscribeSwUpdate((reg) => {
      setUpdateRegistration(reg);
    });

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      unsubscribeUpdate();
    };
  }, []);

  const handleDismissInstall = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(INSTALL_DISMISSED_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  // The login page renders its own inline PWA install card, so avoid duplicating it here.
  const isLoginRoute = pathname === "/login";
  const showInstall = canInstall && !dismissed && !standalone && !isLoginRoute;
  const showUpdate = Boolean(updateRegistration);

  if (isOnline && !showInstall && !showUpdate) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-end gap-2.5 px-4 print:hidden">
      {!isOnline && (
        <div
          role="status"
          className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900 shadow-lg"
        >
          <WifiOff className="h-4 w-4 text-amber-600 shrink-0" />
          <span>You are offline. Live CRM updates will resume when reconnected.</span>
        </div>
      )}

      {showUpdate && (
        <div
          role="status"
          className="pointer-events-auto flex items-center gap-3 rounded-xl border border-blue-200 bg-white px-4 py-3 text-xs shadow-xl"
        >
          <RefreshCw className="h-4 w-4 text-[#1d61e7] shrink-0" />
          <div className="text-slate-700">
            <span className="font-semibold text-slate-900">Update available.</span> Reload to use
            the latest version.
          </div>
          <button
            type="button"
            onClick={() => applySwUpdate(updateRegistration)}
            className="rounded-lg bg-[#1d61e7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1853c7] transition cursor-pointer"
          >
            Reload
          </button>
        </div>
      )}

      {showInstall && (
        <div
          role="region"
          aria-label="Install app"
          className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl max-w-sm"
        >
          <img
            src="/icons/icon-192.png"
            alt="Vibrantick Sales CRM"
            className="h-10 w-10 rounded-xl border border-slate-100 object-contain shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-900 truncate">
              Install Vibrantick Sales CRM
            </p>
            <p className="text-[11px] text-slate-500">
              Launch faster as a desktop or mobile app
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={installing}
              onClick={() => void install()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1d61e7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1853c7] transition cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{installing ? "Installing..." : "Install"}</span>
            </button>
            <button
              type="button"
              aria-label="Dismiss install prompt"
              onClick={handleDismissInstall}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
