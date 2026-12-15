"use client";

import { useSyncExternalStore } from "react";
import { formatLocalTime, utcTimeLabel } from "@/lib/dates/local-time-label";

const subscribeToNothing = () => () => {};

/**
 * Shows a stored instant in the viewer's own time zone, for example
 * "Sat, Dec 19, 7:00 PM CST".
 *
 * The server cannot know the viewer's zone, so the server HTML and the
 * first client render both carry the same UTC label. React then swaps in
 * the local time, which avoids a hydration mismatch.
 */
export function LocalTime({ iso }: { iso: string }) {
  const label = useSyncExternalStore(
    subscribeToNothing,
    () => formatLocalTime(iso),
    () => utcTimeLabel(iso),
  );
  return <time dateTime={iso}>{label}</time>;
}
