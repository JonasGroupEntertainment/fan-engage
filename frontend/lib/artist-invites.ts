export const placements = ["entrance", "merch", "screen", "exit"] as const;
export function concertLink(
  base: string,
  slug: string,
  show: string,
  placement: (typeof placements)[number],
) {
  if (
    !/^[a-z0-9][a-z0-9_-]{0,37}$/.test(show) ||
    !placements.includes(placement)
  )
    return null;
  return (
    base.replace(/\/$/, "") +
    "/go/" +
    encodeURIComponent(slug) +
    "?source=concert&campaign=" +
    show +
    "-" +
    placement +
    "&via=qr"
  );
}
export function crewLink(base: string, slug: string, token: string) {
  return (
    base.replace(/\/$/, "") +
    "/go/" +
    encodeURIComponent(slug) +
    "?crew=" +
    encodeURIComponent(token)
  );
}
export function level(score: number) {
  if (score >= 10) return { name: "Headliner", next: null };
  if (score >= 5) return { name: "Backstage", next: 10 };
  if (score >= 1) return { name: "Opening act", next: 5 };
  return { name: "Street team", next: 1 };
}
export type Board = {
  members: number;
  score: number;
  place: number | null;
  joins: number;
};
