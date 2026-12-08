import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  analyticsPageView,
  asFoundingNumber,
  checkoutEventParams,
  foundingClaimAwarded,
  gaConsentState,
  gaMeasurementId,
  purchaseDedupeKey,
  purchaseEventParams,
  sanitizeGaParams,
} from "./ga.ts";

function readRepo(relFromHere: string): string {
  return readFileSync(fileURLToPath(new URL(relFromHere, import.meta.url)), "utf8");
}

describe("GA measurement id", () => {
  it("accepts a GA4 id and ignores anything else", () => {
    assert.equal(gaMeasurementId("G-DD329WBVF7"), "G-DD329WBVF7");
    assert.equal(gaMeasurementId("  G-ABC123  "), "G-ABC123");
    assert.equal(gaMeasurementId(""), null);
    assert.equal(gaMeasurementId("UA-123"), null);
    assert.equal(gaMeasurementId("G-not valid"), null);
    assert.equal(gaMeasurementId("G-abc123"), null);
  });
});

describe("consent mode", () => {
  it("denies analytics and ads until Accept, then grants analytics only", () => {
    const denied = gaConsentState(false);
    assert.equal(denied.analytics_storage, "denied");
    assert.equal(denied.ad_storage, "denied");
    assert.equal(denied.ad_user_data, "denied");
    assert.equal(denied.ad_personalization, "denied");

    const granted = gaConsentState(true);
    assert.equal(granted.analytics_storage, "granted");
    assert.equal(granted.ad_storage, "denied");
    assert.equal(granted.ad_user_data, "denied");
    assert.equal(granted.ad_personalization, "denied");
  });
});

describe("parameter scrubbing", () => {
  it("drops emails, phones, names, and user ids", () => {
    const clean = sanitizeGaParams({
      method: "email",
      email: "fan@example.com",
      first_name: "Ada",
      phone: "+16155551212",
      user_id: "abc",
      fan_id: "abc",
      note: "hello fan@example.com",
      page_path: "/premium",
      value: 10,
    });
    assert.deepEqual(clean, { method: "email", page_path: "/premium", value: 10 });
  });

  it("strips personal query params from page locations", () => {
    const view = analyticsPageView(
      "https://www.fanengagepro.com/signup?email=fan@example.com&next=/premium&phone=6155551212",
    );
    assert.equal(view?.page_path, "/signup?next=%2Fpremium");
    assert.equal(view?.page_location.includes("fan@example.com"), false);
    assert.equal(view?.page_location.includes("6155551212"), false);
  });
});

describe("funnel event params", () => {
  it("records checkout as dollars without a fan id", () => {
    assert.deepEqual(
      checkoutEventParams({ billingPeriod: "monthly", valueCents: 1000, trial: true }),
      { currency: "USD", value: 10, billing_period: "monthly", trial: "yes" },
    );
    assert.equal(checkoutEventParams({ billingPeriod: "weekly", valueCents: 1000, trial: false }), null);
  });

  it("records purchase from the Stripe session id and USD cents", () => {
    const params = purchaseEventParams({
      sessionId: "cs_test_abc123",
      amountTotal: 9900,
      currency: "usd",
      billingPeriod: "annual",
    });
    assert.deepEqual(params, {
      transaction_id: "cs_test_abc123",
      currency: "USD",
      value: 99,
      billing_period: "annual",
    });
    assert.equal(params && "email" in params, false);
    assert.equal(purchaseEventParams({
      sessionId: "not-a-session",
      amountTotal: 100,
      currency: "usd",
      billingPeriod: "monthly",
    }), null);
    assert.equal(purchaseDedupeKey("cs_test_abc123"), "fanengage_ga_purchase:cs_test_abc123");
  });

  it("treats a founding number as new only the first time it is awarded", () => {
    assert.equal(foundingClaimAwarded(null, 4), true);
    assert.equal(foundingClaimAwarded(asFoundingNumber(undefined), 1), true);
    assert.equal(foundingClaimAwarded(4, 4), false);
    assert.equal(foundingClaimAwarded(null, null), false);
    assert.equal(foundingClaimAwarded(null, 0), false);
  });
});

describe("GA wiring", () => {
  const layout = readRepo("../../app/layout.tsx");
  const config = readRepo("../../next.config.ts");
  const browser = readRepo("./ga-browser.ts");
  const banner = readRepo("../../components/cookie-banner.tsx");
  const footer = readRepo("../../components/footer.tsx");
  const signup = readRepo("../../app/signup/signup-form.tsx");
  const onboard = readRepo("../../app/api/fan-engage/onboard/route.ts");
  const wizard = readRepo("../../app/onboarding/onboarding-wizard.tsx");
  const follow = readRepo("../../app/artists/[slug]/follow-button.tsx");
  const checkout = readRepo("../../app/premium/checkout-form.tsx");
  const welcome = readRepo("../../app/premium/welcome/page.tsx");

  it("keeps Vercel analytics and loads GA only from the root layout", () => {
    assert.match(layout, /<Analytics \/>/);
    assert.match(layout, /<SpeedInsights \/>/);
    assert.match(layout, /<GoogleAnalytics \/>/);
  });

  it("allows the GA script and collection hosts in CSP", () => {
    assert.match(config, /script-src[^"]*https:\/\/\*\.googletagmanager\.com/);
    assert.match(config, /script-src[^"]*https:\/\/\*\.google-analytics\.com/);
    assert.match(config, /connect-src[^"]*https:\/\/\*\.google-analytics\.com/);
    assert.match(config, /connect-src[^"]*https:\/\/\*\.analytics\.google\.com/);
    assert.match(config, /connect-src[^"]*https:\/\/analytics\.google\.com/);
    assert.match(config, /googletagmanager\.com https:/);
  });

  it("defaults consent to denied and loads gtag only after that default", () => {
    const consentAt = browser.indexOf('gtag?.("consent", "default"');
    const configAt = browser.indexOf('gtag?.("config"');
    assert.ok(consentAt > -1 && configAt > consentAt);
    assert.match(browser, /GA_CONSENT_DENIED/);
    assert.match(browser, /send_page_view: true/);
    assert.match(browser, /analyticsPageView\(window.location.href\)/);
    assert.match(browser, /allow_google_signals: false/);
    assert.match(browser, /googletagmanager\.com\/gtag\/js/);
    assert.match(browser, /hasAcceptedCookieConsent\(\)/);
  });

  it("mentions analytics on the banner and offers Cookie settings later", () => {
    assert.match(banner, /Google Analytics/);
    assert.match(banner, /essential cookies/);
    assert.match(banner, /referral cookie/);
    assert.match(footer, /CookieSettings/);
  });

  it("fires the funnel events without sending the fan's email", () => {
    assert.match(signup, /trackGaEvent\("sign_up", \{ method: "email" \}\)/);
    assert.match(onboard, /foundingClaimed: foundingClaimedNow\(\)/);
    assert.match(wizard, /trackGaEvent\("founding_claim", \{ method: "onboarding" \}\)/);
    assert.match(follow, /trackGaEvent\("founding_claim", \{ method: "follow" \}\)/);
    assert.match(checkout, /trackGaEvent\("begin_checkout", params\)/);
    assert.match(welcome, /<PurchaseEvent/);
    assert.doesNotMatch(welcome, /customerEmail=\{/);
    assert.doesNotMatch(checkout, /trackGaEvent\([\s\S]*email/);
  });
});
