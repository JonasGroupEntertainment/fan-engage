"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { parseCookieConsentChoice } from "@/lib/prompt-slot";
import {
  readCookieConsentSnapshot,
  setCookieConsentChoice,
  subscribeCookieConsent,
} from "@/components/cookie-banner";

/**
 * Footer control so a visitor can change Accept / Decline after the banner
 * is gone. Google Analytics follows that choice.
 */
export default function CookieSettings() {
  const raw = useSyncExternalStore(
    subscribeCookieConsent,
    readCookieConsentSnapshot,
    () => null,
  );
  const choice = parseCookieConsentChoice(raw);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const status =
    choice === "accept"
      ? "Google Analytics is on. Decline turns it off."
      : choice === "decline"
        ? "Google Analytics is off. Accept turns it on."
        : "You have not chosen yet. Accept allows Google Analytics. Decline keeps essential cookies only.";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-xs text-white/50 hover:text-white"
      >
        Cookie settings
      </button>
      {open ? (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="fixed inset-x-0 z-50 border-t border-white/15 bg-slate-950/95 px-4 py-3 shadow-[0_-8px_24px_rgba(0,0,0,0.35)] outline-none"
          style={{ bottom: "var(--tab-bar-h, 0px)" }}
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p id={titleId} className="text-sm font-semibold text-white">
                Cookie settings
              </p>
              <p className="mt-1 text-xs leading-snug text-white/75">{status}</p>
            </div>
            <div className="flex shrink-0 items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full px-3 py-1.5 text-xs text-white/60 hover:text-white"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setCookieConsentChoice("decline");
                  setOpen(false);
                }}
                className="rounded-full border border-white/20 px-3 py-1.5 text-xs text-white/70 hover:bg-white/10 hover:text-white"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={() => {
                  setCookieConsentChoice("accept");
                  setOpen(false);
                }}
                className="rounded-full bg-gradient-to-r from-aurora to-ember px-3 py-1.5 text-xs font-semibold text-white"
              >
                Accept
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
