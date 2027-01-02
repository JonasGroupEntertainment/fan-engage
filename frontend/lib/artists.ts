export type Artist = {
  slug: string;
  name: string;
  tagline: string;
  bio: string;
  heroImage: string | null; // fill when Box assets land
  /** Focal-point x coord 0..100; falls back to 50 when not set. */
  heroFocalX?: number;
  /** Focal-point y coord 0..100; falls back to 50 when not set. */
  heroFocalY?: number;
  accentFrom: string; // CSS color literal (e.g. "#f43f5e")
  accentTo: string; // CSS color literal (e.g. "#fbbf24")
  genres: string[];
  upcoming: {
    /** DB-backed event id. Optional for legacy hardcoded fallback entries. */
    id?: string;
    title: string;
    detail: string;
    date: string;
    capacity?: number | null;
    location?: string | null;
    url?: string | null;
    /**
     * Phase 5d: access tier for this event. DB events carry their row's
     * `tier` column ('public' | 'premium'); legacy hardcoded fallback
     * entries leave this undefined and are treated as public.
     */
    tier?: "public" | "premium";
    /** When RSVP opens for everyone. Null/absent means it is open now. */
    rsvpOpensAt?: string | null;
    /** Migration 0090 venue city / state / coordinates. Null or absent when unknown. */
    city?: string | null;
    region?: string | null;
    lat?: number | null;
    lng?: number | null;
  }[];
  merch: { title: string; tier: string; points: string }[];
  social: { label: string; href: string }[];
  /** External merch store URL shown as a CTA until in-app merch is live. */
  merchUrl?: string | null;
};

// Placeholder content for each artist — swap when Box assets are delivered.
// Keep keys stable; marketing can paste final copy here without touching layout.
export const ARTISTS: Record<string, Artist> = {
  raelynn: {
    slug: "raelynn",
    name: "RaeLynn",
    tagline: "Country, heart-first.",
    bio: "Placeholder bio — awaiting final copy from marketing.",
    heroImage: null,
    accentFrom: "#f43f5e",
    accentTo: "#fbbf24",
    genres: ["Country", "Americana"],
    upcoming: [
      { title: "Nashville Listening Party", detail: "Fan Engage members only", date: "Coming soon" },
    ],
    merch: [
      { title: "Phone Wallpaper Pack", tier: "Silver Priority", points: "3,200 pts" },
      { title: "Tour Hoodie", tier: "Bronze+", points: "2,400 pts" },
    ],
    social: [
      { label: "Instagram", href: "https://instagram.com/raelynn" },
      // Official X is @RaeLynn. Do not use raelynnofficial on X (wrong account).
      { label: "X", href: "https://x.com/RaeLynn" },
    ],
    // Official Shopify store (from Carla, 2026-10-12).
    merchUrl: "https://shop.raelynn.com/",
  },
  bailee: {
    slug: "bailee",
    name: "Bailee",
    tagline: "Rising voice, no ceiling.",
    bio: "Placeholder bio — awaiting assets from Box drop.",
    heroImage: null,
    accentFrom: "#8b5cf6",
    accentTo: "#e879f9",
    genres: ["Pop"],
    upcoming: [{ title: "TBD", detail: "Dates to come", date: "—" }],
    merch: [{ title: "Debut EP Bundle", tier: "Bronze+", points: "1,800 pts" }],
    social: [],
  },
  "bailee-madison": {
    slug: "bailee-madison",
    name: "Bailee Madison",
    tagline: "Actress. Artist. Unapologetically herself.",
    bio: 'Bailee Madison is a Fort Lauderdale–born, Nashville-raised actress and emerging music artist with over 20 years in the industry. Known for Bridge to Terabithia, Good Witch (Hallmark, 6 seasons), and Pretty Little Liars: Original Sin (HBO Max), Bailee made her music debut with the single "Kinda Fun" on Red Van Records in 2024. She is managed by Jonas Group Entertainment (music) and TFC Management (acting).',
    heroImage: null,
    heroFocalX: 50,
    heroFocalY: 35,
    accentFrom: "#8b5cf6",
    accentTo: "#e879f9",
    genres: ["Pop", "Indie Pop"],
    upcoming: [
      { title: "Roommates", detail: "Netflix Comedy Film — 2026", date: "Coming 2026" },
      { title: "40 Dates and 40 Nights", detail: "Film — Post-production", date: "TBD" },
    ],
    merch: [
      { title: '"Kinda Fun" Single Bundle', tier: "Bronze+", points: "1,800 pts" },
      { title: "Signed Photo Print", tier: "Silver+", points: "2,800 pts" },
    ],
    social: [
      { label: "Instagram", href: "https://www.instagram.com/baileemadison/" },
      { label: "Twitter / X", href: "https://twitter.com/BaileeMadison" },
    ],
  },
  blake: {
    slug: "blake",
    name: "Blake",
    tagline: "Studio-raw, stadium-ready.",
    bio: "Placeholder bio — awaiting assets from Box drop.",
    heroImage: null,
    accentFrom: "#0ea5e9",
    accentTo: "#34d399",
    genres: ["Country", "Rock"],
    upcoming: [{ title: "TBD", detail: "Dates to come", date: "—" }],
    merch: [{ title: "Tour Poster Set", tier: "Bronze+", points: "1,200 pts" }],
    social: [],
  },
  dan: {
    slug: "dan",
    name: "Dan",
    tagline: "Heartland heart, modern punch.",
    bio: "Placeholder bio — awaiting assets from Box drop.",
    heroImage: null,
    accentFrom: "#64748b",
    accentTo: "#60a5fa",
    genres: ["Country"],
    upcoming: [{ title: "TBD", detail: "Dates to come", date: "—" }],
    merch: [{ title: "Tour Tee", tier: "Bronze+", points: "1,400 pts" }],
    social: [],
  },
  "danger-twins": {
    slug: "danger-twins",
    name: "Danger Twins",
    tagline: "Amy Stroup + Andrew Bissell. Two voices, one frequency.",
    bio: "Placeholder bio — awaiting final copy from marketing.",
    heroImage: null,
    accentFrom: "#ec4899",
    accentTo: "#a855f7",
    genres: ["Indie Pop", "Americana"],
    upcoming: [{ title: "TBD", detail: "Dates to come", date: "—" }],
    merch: [{ title: "Signed Bundle", tier: "Bronze+", points: "1,800 pts" }],
    social: [],
  },
  "dan-marshall": {
    slug: "dan-marshall",
    name: "Dan Marshall",
    tagline: "Songwriter at the intersection of country and story.",
    bio: "Placeholder bio — awaiting final copy from marketing.",
    heroImage: null,
    accentFrom: "#64748b",
    accentTo: "#60a5fa",
    genres: ["Country", "Americana"],
    upcoming: [{ title: "TBD", detail: "Dates to come", date: "—" }],
    merch: [{ title: "Tour Tee", tier: "Bronze+", points: "1,400 pts" }],
    social: [],
  },
  "hunter-hawkins": {
    slug: "hunter-hawkins",
    name: "Hunter Hawkins",
    tagline: "Rising voice. Real stories.",
    bio: "Placeholder bio — awaiting final copy from marketing.",
    heroImage: null,
    accentFrom: "#f59e0b",
    accentTo: "#ef4444",
    genres: ["Country"],
    upcoming: [{ title: "TBD", detail: "Dates to come", date: "—" }],
    merch: [{ title: "Debut Bundle", tier: "Bronze+", points: "1,400 pts" }],
    social: [],
  },
};

/**
 * Public hubs that must not render until bios and imagery are ready.
 * Hunter Hawkins stays unpublished through Q1 2027.
 *
 * The database rows already have `artists.active = false`. The hardcoded
 * map below was still served as a fallback, which kept the placeholder
 * pages live. These slugs 404 instead of redirecting to /artists: the
 * pages are unpublished, not moved, and the directory should not present
 * them as live fan experiences.
 *
 * To bring one back: remove its slug here and set `artists.active = true`
 * once the hub has final copy and imagery. Leaving the slug in this list
 * keeps the page down even if `active` is flipped early.
 */
export const UNPUBLISHED_ARTIST_SLUGS = [
  "danger-twins",
  "dan-marshall",
  "hunter-hawkins",
  // On hold (Kevin, 2026-11-11): nothing for Bailee is public. Both slugs
  // had placeholder hubs live because neither has an active database row,
  // so the loader fell back to the hardcoded records below.
  "bailee",
  "bailee-madison",
  // Old placeholder for Dan Marshall (Kevin, 2026-11-11). The real hub is
  // dan-marshall, above. This slug has no database row at all, so its
  // "Placeholder bio" page was live.
  "dan",
  // Placeholder only (Kevin, 2026-11-11). Its artists row is inactive, so
  // the "Placeholder bio" page was live through the same fallback.
  "blake",
] as const;

export function isUnpublishedArtistSlug(slug: string): boolean {
  return (UNPUBLISHED_ARTIST_SLUGS as readonly string[]).includes(
    slug.toLowerCase(),
  );
}

/**
 * True for `/artists/<unpublished>` and every path under that hub.
 * The root loading UI starts streaming before the page can call
 * `notFound()`, which leaves those responses at HTTP 200. Proxy uses
 * this check so the same URLs can return a real 404.
 */
export function isUnpublishedArtistHubPath(pathname: string): boolean {
  const match = /^\/artists\/([^/]+)(?:\/|$)/.exec(pathname);
  if (!match) return false;
  let slug = match[1];
  try {
    slug = decodeURIComponent(slug);
  } catch {
    return false;
  }
  return isUnpublishedArtistSlug(slug);
}

export function getArtist(slug: string): Artist | null {
  const normalized = slug.toLowerCase();
  if (isUnpublishedArtistSlug(normalized)) return null;
  return ARTISTS[normalized] ?? null;
}

/** Every hardcoded artist record, including unpublished hubs. Admin seed only. */
export function listArtistRecords(): Artist[] {
  return Object.values(ARTISTS);
}

export function listArtists(): Artist[] {
  // amy-stroup is an inactive invite/community pool only — keep it out of
  // this hardcoded map so /artists/amy-stroup is not generated or listed.
  // Unpublished slugs stay in ARTISTS for admin seed copy, but public
  // static params and lookups must not surface the placeholder hubs.
  return listArtistRecords().filter((a) => !isUnpublishedArtistSlug(a.slug));
}

/** Hardcoded hubs used when the database is unreachable. Never includes unpublished slugs. */
export function listFallbackArtists(): Artist[] {
  return listArtists();
}
