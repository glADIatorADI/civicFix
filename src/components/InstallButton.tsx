"use client";
import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Shows "Install app" on Android/desktop Chrome; on iPhone explains Add to Home Screen. */
export function InstallButton() {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    if (standalone) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const t = setTimeout(() => setIos(isIos), 0);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      clearTimeout(t);
    };
  }, []);

  if (evt)
    return (
      <button
        type="button"
        className="btn-ghost w-full"
        onClick={async () => {
          await evt.prompt();
          setEvt(null);
        }}
      >
        📲 Install CivicFix on this phone
      </button>
    );
  if (ios) return <p className="text-xs text-black/50">📲 To install: tap Share, then “Add to Home Screen”.</p>;
  return null;
}
