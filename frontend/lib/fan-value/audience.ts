import { segments, type Fan, type Segment } from "./types.ts";

export const PAGE_SIZE = 20;

type Listed = Pick<
  Fan,
  "labels" | "consent" | "days" | "recent" | "prior" | "value"
>;

/** Fans in a segment, optionally only those with a recorded email opt-in. */
function inSegment<T extends Listed>(
  fans: T[],
  segment: Segment,
  consent: boolean,
) {
  return fans.filter((f) => f.labels.has(segment) && (!consent || f.consent));
}

/** How many fans each segment holds under the current opt-in filter. */
export function segmentCounts(fans: Listed[], consent: boolean) {
  return segments.map((key) => ({
    key,
    count: inSegment(fans, key, consent).length,
  }));
}

function signalWeight(label?: string) {
  return label === "Saved edition" ? 3 : label === "Category follow" ? 2 : 1;
}

/** Orders two fans of the same segment, strongest signal first. */
function compareInSegment(segment: Segment, a: Listed, b: Listed) {
  if (segment === "Rising Superfans")
    return b.days - a.days || b.recent - a.recent;
  if (segment === "Cooling off") return b.prior - a.prior;
  if (segment === "Repeat buyers") return b.value - a.value;
  return (
    signalWeight(b.labels.get(segment)) - signalWeight(a.labels.get(segment)) ||
    b.recent - a.recent
  );
}

/** The fans listed for a segment, in display order. */
export function segmentMatches<T extends Listed>(
  fans: T[],
  segment: Segment,
  consent: boolean,
) {
  return inSegment(fans, segment, consent).sort((a, b) =>
    compareInSegment(segment, a, b),
  );
}

/** The requested page clamped to the pages available for `count` rows. */
export function paginate(count: number, requested: string | undefined) {
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE)),
    page = Math.min(
      pages,
      Math.max(1, Number.parseInt(requested ?? "1", 10) || 1),
    );
  return { page, pages };
}

/** Link to a segment's list on the value page under `root`. */
export function segmentHref(
  root: string,
  segment: Segment,
  consent: boolean,
  page = 1,
) {
  return (
    root +
    "/value?segment=" +
    encodeURIComponent(segment) +
    "&page=" +
    page +
    (consent ? "&consent=yes" : "") +
    "#audience"
  );
}
