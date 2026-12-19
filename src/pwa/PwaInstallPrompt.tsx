import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

function isStandalone(): boolean {
  const safariNavigator = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || safariNavigator.standalone === true;
}

function isIosSafari(): boolean {
  const userAgent = navigator.userAgent;
  const isIosDevice = /iPad|iPhone|iPod/i.test(userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isIosBrowserOtherThanSafari = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(userAgent);
  return isIosDevice && !isIosBrowserOtherThanSafari && /Safari/i.test(userAgent) && !isStandalone();
}

export default function PwaInstallPrompt() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [prompting, setPrompting] = useState(false);

  useEffect(() => {
    if (isStandalone()) {
      setInstalled(true);
      return;
    }

    setShowIosHint(isIosSafari());

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
      setShowIosHint(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const showBanner = !installed && !dismissed && (installEvent !== null || showIosHint);
  if (!showBanner) return null;

  const installApp = async () => {
    if (!installEvent || prompting) return;
    setPrompting(true);
    try {
      await installEvent.prompt();
      await installEvent.userChoice;
    } catch {
      setDismissed(true);
    } finally {
      setPrompting(false);
      setInstallEvent(null);
    }
  };

  return (
    <section className="pwa-install-banner fixed z-[70] mx-auto" aria-label="Install Digital Class" aria-live="polite">
      <div className="flex items-center gap-3 rounded-xl border border-border bg-background/95 p-3 shadow-lg backdrop-blur">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground" aria-hidden="true">
          <Download className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Digital Class</p>
          {showIosHint ? (
            <p className="text-xs leading-5 text-muted-foreground">Tap Share, then Add to Home Screen</p>
          ) : (
            <p className="text-xs leading-5 text-muted-foreground">Add the app to your home screen</p>
          )}
        </div>
        {installEvent && (
          <Button type="button" onClick={() => void installApp()} disabled={prompting} className="h-11 shrink-0 px-4">
            Install App
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-11 w-11 shrink-0"
          aria-label="Dismiss install message"
          onClick={() => setDismissed(true)}
        >
          <X className="size-4" />
        </Button>
      </div>
    </section>
  );
}