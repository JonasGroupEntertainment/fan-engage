/**
 * Google Analytics 4 helpers that do not touch the browser.
 * The measurement ID is public (NEXT_PUBLIC_). When it is missing or
 * malformed, nothing loads — preview and local stay quiet.
 */

export const GA_MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]+$/;

/** Consent Mode v2. Ads stay denied. Analytics flips only after Accept. */
export const GA_CONSENT_DENIED = {
  analytics_storage: "denied",
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
} as const;

export type GaConsentState = {
  analytics_storage: "granted" | "denied";
  ad_storage: "denied";
  ad_user_data: "denied";
  ad_personalization: "denied";
};

const GA_EVENTS = ["sign_up", "founding_claim", "begin_checkout", "purchase"] as const;
export type GaEventName = (typeof GA_EVENTS)[number];

const BLOCKED_PARAM_KEYS = /email|e-mail|phone|mobile|name|user_id|userid|fan_id|address|birth/i;
const EMAIL_VALUE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const PHONE_VALUE = /^\+?[0-9][0-9\s().-]{7,}$/;

export function gaMeasurementId(raw?: string | null): string | null {
  const value = (raw ?? process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "").trim();
  return GA_MEASUREMENT_ID_PATTERN.test(value) ? value : null;
}

export function gaConsentState(accepted: boolean): GaConsentState {
  if (!accepted) return { ...GA_CONSENT_DENIED };
  return { ...GA_CONSENT_DENIED, analytics_storage: "granted" };
}

export function isGaEventName(name: string): name is GaEventName {
  return (GA_EVENTS as readonly string[]).includes(name);
}

/** Drop anything that could carry an email, phone, or name. */
export function sanitizeGaParams(
  params: Record<string, unknown>,
): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (BLOCKED_PARAM_KEYS.test(key)) continue;
    if (typeof value === "number" && Number.isFinite(value)) {
      out[key] = value;
      continue;
    }
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 200) continue;
    if (EMAIL_VALUE.test(trimmed) || PHONE_VALUE.test(trimmed)) continue;
    out[key] = trimmed;
  }
  return out;
}

const SENSITIVE_QUERY = /email|e-mail|phone|mobile|name|token|password|secret/i;

/** Page path for a hit, with query values that could be personal removed. */
export function analyticsPageView(
  href: string,
  originFallback = "https://www.fanengagepro.com",
): { page_path: string; page_location: string } | null {
  let url: URL;
  try {
    url = new URL(href, originFallback);
  } catch {
    return null;
  }
  for (const key of [...url.searchParams.keys()]) {
    if (SENSITIVE_QUERY.test(key)) url.searchParams.delete(key);
  }
  const page_path = `${url.pathname}${url.search}`;
  return { page_path, page_location: `${url.origin}${page_path}` };
}

export function asFoundingNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** True only when this request awarded a number that was not already there. */
export function foundingClaimAwarded(
  before: number | null,
  after: number | null,
): boolean {
  const had = before != null && before >= 1;
  const has = after != null && after >= 1;
  return !had && has;
}

export function checkoutEventParams(input: {
  billingPeriod: string;
  valueCents: number;
  trial: boolean;
}): Record<string, string | number> | null {
  if (input.billingPeriod !== "monthly" && input.billingPeriod !== "annual") return null;
  if (!Number.isFinite(input.valueCents) || input.valueCents < 0) return null;
  return {
    currency: "USD",
    value: input.valueCents / 100,
    billing_period: input.billingPeriod,
    trial: input.trial ? "yes" : "no",
  };
}

export function purchaseEventParams(input: {
  sessionId: string;
  amountTotal: number | null;
  currency: string | null;
  billingPeriod: string | null;
}): Record<string, string | number> | null {
  if (!/^cs_[A-Za-z0-9_]+$/.test(input.sessionId)) return null;
  const currency = (input.currency ?? "usd").trim().toLowerCase();
  const params: Record<string, string | number> = {
    transaction_id: input.sessionId,
  };
  if (/^[a-z]{3}$/.test(currency)) params.currency = currency.toUpperCase();
  if (
    currency === "usd" &&
    input.amountTotal != null &&
    Number.isFinite(input.amountTotal)
  ) {
    params.value = Math.round(input.amountTotal) / 100;
  }
  if (input.billingPeriod === "monthly" || input.billingPeriod === "annual") {
    params.billing_period = input.billingPeriod;
  }
  return params;
}

export function purchaseDedupeKey(sessionId: string): string {
  return `fanengage_ga_purchase:${sessionId}`;
}
