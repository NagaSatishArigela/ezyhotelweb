"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { EzButton } from "@/components/ui/ez-button";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const noop = () => () => {};

/** iPhone and iPad Safari have no install prompt: guests add the site from the Share menu. */
function useIosBrowser(): boolean {
  return useSyncExternalStore(
    noop,
    () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator as Navigator & { standalone?: boolean }).standalone,
    () => false,
  );
}

function useStandalone(): boolean {
  return useSyncExternalStore(
    noop,
    () => window.matchMedia?.("(display-mode: standalone)").matches === true,
    () => false,
  );
}

function useInstallPrompt(): [InstallPromptEvent | null, (e: InstallPromptEvent | null) => void] {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => setPromptEvent(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return [promptEvent, setPromptEvent];
}

/**
 * "Add to home screen": the browser's install prompt where it has one, the
 * Share-menu steps on iPhone, and nothing once installed.
 */
export function InstallAppButton({ className = "mt-4" }: { className?: string }) {
  const [promptEvent, setPromptEvent] = useInstallPrompt();
  const ios = useIosBrowser();
  const standalone = useStandalone();

  if (standalone) return null;
  if (ios) return <p className={`${className} text-sm text-muted`}>On iPhone, tap Share, then Add to Home Screen.</p>;
  if (!promptEvent) return null;

  return (
    <EzButton
      variant="secondary"
      className={className}
      onClick={async () => {
        await promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        if (outcome === "accepted") setPromptEvent(null);
      }}
    >
      Add to home screen
    </EzButton>
  );
}

/** The pass's "Keep EzyHotels on your phone", shown only where the site can be added. */
export function KeepOnPhone() {
  const [promptEvent] = useInstallPrompt();
  const ios = useIosBrowser();
  const standalone = useStandalone();
  if (standalone || (!ios && !promptEvent)) return null;
  return (
    <section className="border-t border-line pt-5" aria-labelledby="keep-title">
      <h2 id="keep-title" className="text-lg font-extrabold text-ink">
        Keep EzyHotels on your phone
      </h2>
      <p className="mt-1 text-ink">Add it to your home screen to open your passes in one tap. No app store needed.</p>
      <InstallAppButton className="mt-3" />
    </section>
  );
}
