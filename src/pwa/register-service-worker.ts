import { registerSW } from "virtual:pwa-register";
import { shouldRegisterPwa } from "./registration-policy";

function isThisAppsServiceWorker(registration: ServiceWorkerRegistration): boolean {
  const workers = [registration.active, registration.installing, registration.waiting];
  return workers.some((worker) => {
    if (!worker) return false;
    try {
      const script = new URL(worker.scriptURL);
      return script.origin === window.location.origin && script.pathname === "/sw.js";
    } catch {
      return false;
    }
  });
}

function unregisterThisAppsServiceWorker(): void {
  if (!("serviceWorker" in navigator)) return;

  void navigator.serviceWorker
    .getRegistrations()
    .then((registrations) =>
      Promise.allSettled(
        registrations
          .filter(isThisAppsServiceWorker)
          .map((registration) => registration.unregister()),
      ),
    )
    .catch(() => undefined);
}

const shouldRegister = shouldRegisterPwa({
  hostname: window.location.hostname,
  search: window.location.search,
  production: import.meta.env.PROD,
  inIframe: window.self !== window.top,
});

if (shouldRegister) {
  registerSW({ immediate: true });
} else {
  unregisterThisAppsServiceWorker();
}