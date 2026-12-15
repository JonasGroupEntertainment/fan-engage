/**
 * Tells a database that has not had the latest store update applied apart
 * from an ordinary failure, so the admin page can say which it is.
 *
 * Pure: no React, no `@/` imports, so node tests can load it.
 */

/** Error codes for a column or function that does not exist yet. */
const PENDING_UPDATE_CODES: ReadonlySet<string> = new Set([
  "42703", // Postgres: undefined column
  "42883", // Postgres: undefined function
  "PGRST202", // API: function not found
  "PGRST204", // API: column not found
]);

/** True when the error means the store's database update is still to be applied. */
export function isDatabaseUpdatePending(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && PENDING_UPDATE_CODES.has(code);
}
