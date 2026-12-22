import { useCallback, useState, useSyncExternalStore } from "react";
import {
  getPwaInstallSnapshot,
  promptPwaInstall,
  subscribePwaInstall,
} from "./pwa";

/**
 * Reactive hook for PWA installability and triggering the native install prompt.
 */
export function usePwaInstall() {
  const snapshot = useSyncExternalStore(
    subscribePwaInstall,
    getPwaInstallSnapshot,
    getPwaInstallSnapshot
  );
  const [installing, setInstalling] = useState(false);

  const install = useCallback(async () => {
    if (installing) return "unavailable" as const;
    setInstalling(true);
    try {
      return await promptPwaInstall();
    } finally {
      setInstalling(false);
    }
  }, [installing]);

  return {
    ...snapshot,
    installing,
    install,
  };
}
