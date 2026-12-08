"use client";

import { hasAcceptedCookieConsent } from "@/components/cookie-banner";
import {
  analyticsPageView,
  GA_CONSENT_DENIED,
  gaConsentState,
  gaMeasurementId,
  isGaEventName,
  sanitizeGaParams,
  type GaEventName,
} from "@/lib/analytics/ga";

type Gtag = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

const queue: Array<{ name: GaEventName; params: Record<string, string | number> }> = [];
let loadedFor: string | null = null;

function disableFlag(measurementId: string): string {
  return `ga-disable-${measurementId}`;
}

function clearGaCookies(): void {
  const host = window.location.hostname;
  const names = document.cookie
    .split(";")
    .map((part) => part.split("=")[0]?.trim() ?? "")
    .filter((name) => name === "_ga" || name.startsWith("_ga_"));
  const domains = new Set<string>([host, `.${host}`]);
  const parts = host.split(".");
  if (parts.length >= 2) domains.add(`.${parts.slice(-2).join(".")}`);
  for (const name of names) {
    document.cookie = `${name}=; path=/; max-age=0`;
    for (const domain of domains) {
      document.cookie = `${name}=; path=/; max-age=0; domain=${domain}`;
    }
  }
}

function installGtag(): void {
  window.dataLayer = window.dataLayer ?? [];
  if (window.gtag) return;
  window.gtag = function gtag() {
    // Google reads the Arguments object, matching the official snippet.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments);
  };
}

function flushQueue(): void {
  if (!window.gtag) return;
  while (queue.length > 0) {
    const next = queue.shift();
    if (!next) break;
    window.gtag("event", next.name, { ...next.params, transport_type: "beacon" });
  }
}

/**
 * Load gtag.js only after Accept. Consent defaults are denied, then
 * analytics_storage is granted, before config runs. Decline clears the
 * analytics cookies and updates consent; a later page load does not
 * insert the script again.
 */
export function syncGoogleAnalytics(measurementId: string, accepted: boolean): void {
  try {
    syncGoogleAnalyticsUnsafe(measurementId, accepted);
  } catch {
    // A tag failure must not break the page.
  }
}

function syncGoogleAnalyticsUnsafe(measurementId: string, accepted: boolean): void {
  const flag = disableFlag(measurementId);
  if (!accepted) {
    (window as unknown as Record<string, boolean>)[flag] = true;
    window.gtag?.("consent", "update", GA_CONSENT_DENIED);
    clearGaCookies();
    queue.length = 0;
    return;
  }

  (window as unknown as Record<string, boolean>)[flag] = false;
  installGtag();
  if (loadedFor !== measurementId) {
    window.gtag?.("consent", "default", {
      ...GA_CONSENT_DENIED,
      ads_data_redaction: true,
      url_passthrough: false,
    });
    window.gtag?.("consent", "update", gaConsentState(true));
    window.gtag?.("js", new Date());
    const view = analyticsPageView(window.location.href);
    window.gtag?.("config", measurementId, {
      send_page_view: true,
      ...(view
        ? { page_path: view.page_path, page_location: view.page_location }
        : {}),
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    loadedFor = measurementId;
    if (!document.getElementById("ga4-loader")) {
      const script = document.createElement("script");
      script.id = "ga4-loader";
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
      document.head.appendChild(script);
    }
  } else {
    window.gtag?.("consent", "update", gaConsentState(true));
  }
  flushQueue();
}

export function trackGaEvent(name: GaEventName, params: Record<string, unknown> = {}): void {
  try {
    trackGaEventUnsafe(name, params);
  } catch {
    // A tag failure must not block signup, follow, or checkout.
  }
}

function trackGaEventUnsafe(name: GaEventName, params: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  if (!isGaEventName(name)) return;
  if (!gaMeasurementId()) return;
  if (!hasAcceptedCookieConsent()) return;
  const clean = sanitizeGaParams(params);
  if (name === "purchase" && typeof clean.transaction_id !== "string") return;
  if (name === "sign_up" && clean.method !== "email") return;
  if (name === "founding_claim" && clean.method !== "onboarding" && clean.method !== "follow") {
    return;
  }
  if (window.gtag && loadedFor) {
    window.gtag("event", name, { ...clean, transport_type: "beacon" });
    return;
  }
  queue.push({ name, params: clean });
}
