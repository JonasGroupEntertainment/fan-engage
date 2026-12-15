/**
 * Strict reader for the instant a form posts after the browser has
 * converted a datetime-local value (see datetime-local.ts).
 *
 * Only a full UTC instant is accepted: "YYYY-MM-DDTHH:mm:ss.sssZ", with
 * the milliseconds optional. A value with no zone is refused, never read
 * as UTC, because that is how a time typed in one zone ends up stored
 * hours away.
 *
 * Pure: no React, no `@/` imports, so node tests can load it.
 */

const UTC_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

/** Milliseconds since the epoch, or null when the value is not a real UTC instant. */
export function isoInstantToMs(value: string | null | undefined): number | null {
  const raw = (value ?? "").trim();
  if (!UTC_INSTANT.test(raw)) return null;
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) return null;
  // Date.parse rolls "Feb 30" over to March. Refuse anything that does not
  // read back as the same calendar date and time.
  const normalized = raw.includes(".") ? raw : raw.replace("Z", ".000Z");
  return new Date(ms).toISOString() === normalized ? ms : null;
}
