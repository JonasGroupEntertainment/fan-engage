"use client";

import Link from "next/link";
import { Suspense, useSyncExternalStore, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

export const COOKIE_CONSENT_STORAGE_KEY = "fanengage_cookie_consent";
export const COOKIE_CONSENT_EVENT = "fanengage-cookie-consent";
/** Referral cookie. Cleared when a fan declines. Google Analytics cookies are separate. */
export const REFERRAL_COOKIE_NAME = "fanengage_ref";

/** Same-tab writes dispatch COOKIE_CONSENT_EVENT. Other tabs use `storage`. */
export function subscribeCookieConsent(onStoreChange: () => void) {
  window.addEventListener(COOKIE_CONSENT_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(COOKIE_CONSENT_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export function readCookieConsentSnapshot(): string | null {
  try {
    return window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getServerSnapshot(): string | null {
  return null;
}

/** Persist Accept or Decline and tell listeners (analytics, referral cookie). */
export function setCookieConsentChoice(choice: "accept" | "decline") {
  try {
    window.localStorage.setItem(
      COOKIE_CONSENT_STORAGE_KEY,
      JSON.stringify({ choice, at: new Date().toISOString() }),
    );
  } catch {
    /* ignore */
  }
  if (choice === "decline") {
    document.cookie = `${REFERRAL_COOKIE_NAME}=; path=/; max-age=0`;
  }
  window.dispatchEvent(new Event(COOKIE_CONSENT_EVENT));
}

export function hasAcceptedCookieConsent(): boolean {
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { choice?: string };
    return parsed.choice === "accept";
  } catch {
    return false;
  }
}

export default function CookieBanner() {
  return (
    <Suspense fallback={null}>
      <CookieBannerInner />
    </Suspense>
  );
}

function CookieBannerInner() {
  const stored = useSyncExternalStore(
    subscribeCookieConsent,
    readCookieConsentSnapshot,
    getServerSnapshot,
  );
  const [dismissed, setDismissed] = useState(false);
  const pathname = usePathname() ?? "";

  // Don't compete with primary CTAs on form-heavy routes. The banner used to
  // cover Submit / Turnstile. Suppress on these routes including
  // /signup?invite= — attribution still writes after Accept on /invite.
  const HIDE_ON = [
    "/for-artists/apply",
    "/signup",
    "/login",
    "/forgot-password",
    "/reset-password",
    "/onboarding",
    "/auth",
  ];
  const hiddenForRoute = HIDE_ON.some((prefix) => pathname.startsWith(prefix));

  const shown = stored === null && !dismissed && !hiddenForRoute;

  function accept() {
    setCookieConsentChoice("accept");
    setDismissed(true);
  }

  function decline() {
    setCookieConsentChoice("decline");
    setDismissed(true);
  }

  if (!shown) return null;

  return (
    <>
      {/* In-flow copy of the bar. It is not shown; it makes the page tall
          enough that the last content can scroll above the fixed bar. */}
      <div aria-hidden className="invisible pointer-events-none" data-cookie-banner-spacer>
        <BannerSurface>
          <BannerBody onAccept={accept} onDecline={decline} />
        </BannerSurface>
      </div>
      {/* z-30 sits under the sticky header (z-40), so an open menu's Sign in
          and Join stay on top. bottom clears the phone tab bar. */}
      <div
        role="region"
        aria-label="Cookie choices"
        data-cookie-banner
        className="fixed inset-x-0 z-30"
        style={{ bottom: "var(--tab-bar-h,0px)" }}
      >
        <BannerSurface>
          <BannerBody onAccept={accept} onDecline={decline} />
        </BannerSurface>
      </div>
    </>
  );
}

function BannerSurface({ children }: { children: ReactNode }) {
  return (
    <div className="border-t border-white/15 bg-slate-950/95 px-3 pt-2 shadow-[0_-8px_24px_rgba(0,0,0,0.35)] backdrop-blur pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4">
      {children}
    </div>
  );
}

function BannerBody({
  onAccept,
  onDecline,
}: {
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <p className="min-w-0 text-xs leading-snug text-white/90 sm:text-sm">
        <span className="sm:hidden">
          We use essential cookies. Accept to also allow a referral cookie
          that credits your inviter, and Google Analytics.{" "}
        </span>
        <span className="hidden sm:inline">
          Fan Engage uses essential cookies for sign-in and basic platform
          features. If you arrive via an invite link, we also set a referral
          cookie after you accept so we can credit your inviter. Accept also
          allows Google Analytics cookies, which measure how the site is used.
          Decline keeps it to essential cookies only. Change this anytime from
          Cookie settings in the footer.{" "}
        </span>
        See our{" "}
        <Link href="/cookie-policy" className="text-aurora underline">
          Cookie Policy
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="text-aurora underline">
          Privacy Policy
        </Link>
        .
      </p>
      <div className="flex shrink-0 items-center justify-end gap-2">
        <button
          type="button"
          onClick={onDecline}
          className="rounded-full border border-white/20 px-3 py-1.5 text-xs text-white/70 hover:bg-white/10 hover:text-white"
        >
          Decline
        </button>
        <button
          type="button"
          onClick={onAccept}
          className="rounded-full bg-gradient-to-r from-aurora to-ember px-3 py-1.5 text-xs font-semibold text-white"
        >
          Accept
        </button>
      </div>
    </div>
  );
}
