#!/usr/bin/env node
/**
 * Repeatable read-only smoke check for a local Fan Engage Pro build.
 *
 *   npm run smoke
 *   SMOKE_BASE_URL=http://127.0.0.1:3000 npm run smoke
 *
 * Does not sign in, send email or SMS, open checkout, or write data.
 * Start the app first (`npm run start` or `npm run dev`).
 */

const base = (process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");

const checks = [];

function record(name, ok, detail) {
  checks.push({ name, ok, detail });
  const mark = ok ? "PASS" : "FAIL";
  console.log(`${mark}  ${name}${detail ? " — " + detail : ""}`);
}

async function get(path, { redirect = "manual" } = {}) {
  const url = path.startsWith("http") ? path : base + path;
  const started = Date.now();
  const res = await fetch(url, {
    redirect,
    headers: { "user-agent": "fan-engage-smoke" },
  });
  const text = await res.text();
  return { res, text, ms: Date.now() - started, url: res.url || url };
}

function visible(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function main() {
  console.log(`Smoke check against ${base}`);

  const pages = [
    ["/", "Get closer to the artists you love"],
    ["/artists", "RaeLynn"],
    ["/artists/raelynn", "RaeLynn"],
    ["/artists/raelynn/community", "community"],
    ["/login", "Sign in"],
    ["/signup", "Create"],
    ["/premium", "Premium"],
    ["/help", "Fan Engage"],
    ["/legal", "Privacy"],
    ["/sms", "Text alerts"],
  ];

  for (const [path, needle] of pages) {
    try {
      const { res, text, ms } = await get(path, { redirect: "follow" });
      const body = visible(text);
      const ok = res.status === 200 && body.toLowerCase().includes(needle.toLowerCase());
      record(`GET ${path}`, ok, `${res.status} ${ms}ms`);
    } catch (err) {
      record(`GET ${path}`, false, err instanceof Error ? err.message : String(err));
    }
  }

  try {
    const { res, text } = await get("/artists/dan-marshall");
    const body = visible(text);
    const notFound = body.includes("couldn't find that page") || body.includes("404");
    record(
      "unpublished Dan Marshall hub is not a live page",
      notFound && !body.includes("Songwriter at the intersection"),
      `status ${res.status}`,
    );
    record(
      "unpublished Dan Marshall hub returns HTTP 404",
      res.status === 404,
      `status ${res.status}`,
    );
  } catch (err) {
    record("unpublished Dan Marshall hub", false, err instanceof Error ? err.message : String(err));
  }

  try {
    // The store calls redirect() after the root loading UI has started
    // streaming, so the first status can stay 200. Follow the response
    // and require the guest to land on sign-in, with no catalog.
    const { res, text, url } = await get("/artists/raelynn/store", { redirect: "follow" });
    const body = visible(text);
    const landedOnLogin = /\/login/.test(url) || /login\?next=/.test(text);
    const showsCatalog = /Checkout|Add to cart|Buy now/i.test(body);
    record(
      "fan store stays behind sign-in",
      res.status === 200 && landedOnLogin && !showsCatalog,
      `${res.status} ${url}`,
    );
  } catch (err) {
    record("fan store stays behind sign-in", false, err instanceof Error ? err.message : String(err));
  }

  try {
    const { text } = await get("/artists/raelynn");
    const storeLinked = /\/artists\/raelynn\/store/.test(text);
    record("artist hub does not link the fan store", !storeLinked, storeLinked ? "store link present" : "no store link");
  } catch (err) {
    record("artist hub does not link the fan store", false, err instanceof Error ? err.message : String(err));
  }

  try {
    const { text } = await get("/");
    const hrefs = [...text.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    const bad = hrefs.filter((h) => h === "" || h === "#");
    record("home page has no empty or # links", bad.length === 0, bad.length ? bad.join(", ") : `${hrefs.length} links`);
  } catch (err) {
    record("home page links", false, err instanceof Error ? err.message : String(err));
  }

  const failed = checks.filter((c) => !c.ok);
  console.log(`\n${checks.length - failed.length} passed, ${failed.length} failed, ${checks.length} checks`);
  if (failed.length) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
