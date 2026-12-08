"use client";

import { useEffect, useSyncExternalStore } from "react";
import { parseCookieConsentChoice } from "@/lib/prompt-slot";
import {
  readCookieConsentSnapshot,
  subscribeCookieConsent,
} from "@/components/cookie-banner";
import { gaMeasurementId } from "@/lib/analytics/ga";
import { syncGoogleAnalytics } from "@/lib/analytics/ga-browser";

/**
 * Renders nothing. When NEXT_PUBLIC_GA_MEASUREMENT_ID is unset, the tag
 * is not loaded. When it is set, gtag.js loads only after Accept.
 * The first page view is the config hit. Later client navigations are
 * left to GA4 enhanced measurement so we do not double-count.
 */
export default function GoogleAnalytics() {
  const measurementId = gaMeasurementId();
  const stored = useSyncExternalStore(
    subscribeCookieConsent,
    readCookieConsentSnapshot,
    () => null,
  );
  const accepted = parseCookieConsentChoice(stored) === "accept";

  useEffect(() => {
    if (!measurementId) return;
    syncGoogleAnalytics(measurementId, accepted);
  }, [accepted, measurementId]);

  return null;
}
