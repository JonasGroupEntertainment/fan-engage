/**
 * Labels for showing a stored instant to a person.
 *
 * The server cannot know the viewer's zone, so a page first renders
 * `utcTimeLabel` (the same text on every runtime) and the browser then
 * swaps in `formatLocalTime`, which uses the viewer's own zone.
 *
 * Pure: no React, no `@/` imports, so node tests can load it.
 */

export const TIME_UNAVAILABLE = "Time unavailable";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

function toDate(iso: string | null | undefined): Date | null {
  const raw = (iso ?? "").trim();
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function yearInZone(date: Date, timeZone: string | undefined): string {
  return new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone }).format(date);
}

/**
 * "Sat, Dec 19, 7:00 PM CST" in `timeZone`, or in the runtime's own zone
 * when none is given. The year is added when it differs from the current
 * year, so a date next January is not mistaken for this one.
 */
export function formatLocalTime(
  iso: string | null | undefined,
  options: { timeZone?: string; now?: number } = {},
): string {
  const date = toDate(iso);
  if (!date) return TIME_UNAVAILABLE;
  const { timeZone } = options;
  const today = new Date(options.now ?? Date.now());
  const isOtherYear = yearInZone(date, timeZone) !== yearInZone(today, timeZone);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(isOtherYear ? { year: "numeric" as const } : {}),
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
    timeZone,
  }).format(date);
}

/**
 * "Sun, Dec 20, 2026, 1:00 AM UTC". Built by hand, without Intl, so the
 * server and every browser produce exactly the same characters and the
 * first client render matches the server HTML.
 */
export function utcTimeLabel(iso: string | null | undefined): string {
  const date = toDate(iso);
  if (!date) return TIME_UNAVAILABLE;
  const hour24 = date.getUTCHours();
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  const meridiem = hour24 < 12 ? "AM" : "PM";
  const day = `${WEEKDAYS[date.getUTCDay()]}, ${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
  return `${day}, ${date.getUTCFullYear()}, ${hour12}:${minutes} ${meridiem} UTC`;
}
