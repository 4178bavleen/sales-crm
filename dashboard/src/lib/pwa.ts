export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

type UpdateListener = (registration: ServiceWorkerRegistration) => void;

const updateListeners = new Set<UpdateListener>();
let waitingRegistration: ServiceWorkerRegistration | null = null;
let initialized = false;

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
  if (initialized) return;
  initialized = true;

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
