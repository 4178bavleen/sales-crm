export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

export type PwaInstallSnapshot = {
  canInstall: boolean;
  standalone: boolean;
  justInstalled: boolean;
};

type UpdateListener = (registration: ServiceWorkerRegistration) => void;
type InstallListener = () => void;

const updateListeners = new Set<UpdateListener>();
const installListeners = new Set<InstallListener>();

let waitingRegistration: ServiceWorkerRegistration | null = null;
let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
let standaloneState = isStandaloneMode();
let justInstalledState = false;
let snapshotCache: PwaInstallSnapshot = {
  canInstall: false,
  standalone: standaloneState,
  justInstalled: false,
};

let swInitialized = false;
let installListenersInitialized = false;

function refreshSnapshot() {
  const nextCanInstall = Boolean(deferredInstallPrompt) && !standaloneState;
  if (
    snapshotCache.canInstall === nextCanInstall &&
    snapshotCache.standalone === standaloneState &&
    snapshotCache.justInstalled === justInstalledState
  ) {
    return;
  }
  snapshotCache = {
    canInstall: nextCanInstall,
    standalone: standaloneState,
    justInstalled: justInstalledState,
  };
  for (const listener of installListeners) {
    listener();
  }
}

export function initPwaInstallListeners() {
  if (installListenersInitialized || typeof window === "undefined") return;
  installListenersInitialized = true;

  standaloneState = isStandaloneMode();
  refreshSnapshot();

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event as BeforeInstallPromptEvent;
    justInstalledState = false;
    refreshSnapshot();
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    standaloneState = true;
    justInstalledState = true;
    refreshSnapshot();
  });

  const mediaQuery = window.matchMedia?.("(display-mode: standalone)");
  mediaQuery?.addEventListener?.("change", (event) => {
    standaloneState = event.matches || isStandaloneMode();
    if (standaloneState) {
      deferredInstallPrompt = null;
    }
    refreshSnapshot();
  });
}

// Start listening immediately so beforeinstallprompt is never missed before mount.
initPwaInstallListeners();

export function getPwaInstallSnapshot(): PwaInstallSnapshot {
  return snapshotCache;
}

export function subscribePwaInstall(listener: InstallListener): () => void {
  initPwaInstallListeners();
  installListeners.add(listener);
  return () => {
    installListeners.delete(listener);
  };
}

export async function promptPwaInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const promptEvent = deferredInstallPrompt;
  if (!promptEvent) return "unavailable";

  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    deferredInstallPrompt = null;
    if (choice.outcome === "accepted") {
      justInstalledState = true;
    }
    refreshSnapshot();
    return choice.outcome;
  } catch {
    deferredInstallPrompt = null;
    refreshSnapshot();
    return "unavailable";
  }
}

export function isAppleMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIosUa = /iphone|ipad|ipod/i.test(ua);
  const isIpadOs = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return isIosUa || isIpadOs;
}

export function subscribeSwUpdate(listener: UpdateListener): () => void {
  updateListeners.add(listener);
  if (waitingRegistration) {
    listener(waitingRegistration);
  }
  return () => {
    updateListeners.delete(listener);
  };
}

function notifyUpdate(registration: ServiceWorkerRegistration) {
  waitingRegistration = registration;
  for (const listener of updateListeners) {
    listener(registration);
  }
}

export function applySwUpdate(registration?: ServiceWorkerRegistration | null) {
  const target = registration ?? waitingRegistration;
  if (!target?.waiting) return;
  target.waiting.postMessage({ type: "SKIP_WAITING" });
}

export function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

export function registerServiceWorker() {
  if (swInitialized) return;
  swInitialized = true;

  initPwaInstallListeners();

  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }

  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((registration) => {
        if (registration.waiting) {
          notifyUpdate(registration);
        }

        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              notifyUpdate(registration);
            }
          });
        });
      })
      .catch((err) => {
        console.warn("[PWA] Service worker registration failed:", err);
      });
  });
}
