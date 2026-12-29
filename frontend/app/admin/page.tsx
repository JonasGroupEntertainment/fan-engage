import { createAdminClient } from "@/lib/supabase/admin";
import { getAdminContext } from "@/lib/admin";

async function getCounts(scope: string | null) {
  const unavailable = { profiles: null, offers: null, referrals: null, purchases: null };
  try {
    const admin = createAdminClient();
    const count = (table: "offers" | "referrals" | "purchases") => {
      const q = admin.from(table).select("id", { count: "exact", head: true });
      return scope ? q.eq("community_id", scope) : q;
    };
    const profiles = scope
      ? admin.from("fan_community_memberships")
          .select("fan_id", { count: "exact", head: true }).eq("community_id", scope)
      : admin.from("fans").select("id", { count: "exact", head: true });
    const [people, offers, referrals, purchases] = await Promise.all([
      profiles, count("offers"), count("referrals"), count("purchases"),
    ]);
    return {
      profiles: people.error ? null : people.count,
      offers: offers.error ? null : offers.count,
      referrals: referrals.error ? null : referrals.count,
      purchases: purchases.error ? null : purchases.count,
    };
  } catch {
    return unavailable;
  }
}

// Platform-wide aggregates only. Activity and consent are profile attributes,
// so they cannot be attributed to a single community.
async function getAudience() {
  try {
    const admin = createAdminClient();
    const people = () => admin.from("fans")
      .select("id", { count: "exact", head: true })
      .eq("is_internal", false).eq("suspended", false);
    const today = new Date();
    const start = new Date(today);
    start.setUTCDate(start.getUTCDate() - 29);
    const results = await Promise.all([
      people(),
      people().not("consent_accepted_at", "is", null),
      people().gte("last_active_date", start.toISOString().slice(0, 10))
        .lte("last_active_date", today.toISOString().slice(0, 10)),
      people().is("last_active_date", null),
      people().eq("email_opted_in", true)
        .or("email_consent_at.is.null,email_consent_version.is.null"),
      people().eq("sms_opted_in", true)
        .or("sms_consent_at.is.null,sms_consent_version.is.null"),
    ]);
    if (results.some((r) => r.error || r.count == null)) return null;
    const [profiles, terms, recent, unknown, email, sms] = results.map((r) => r.count!);
    return { profiles, terms, recent, unknown, email, sms };
  } catch {
    return null;
  }
}

export default async function AdminOverviewPage() {
  const ctx = await getAdminContext();
  if (!ctx || (!ctx.isSuperAdmin && !ctx.currentCommunityId)) return null;
  const scope = ctx.isSuperAdmin ? null : ctx.currentCommunityId;
  const platform = ctx.isSuperAdmin;
  const [counts, audience] = await Promise.all([
    getCounts(scope), platform ? getAudience() : null,
  ]);
  const cards = [
    { label: scope ? "Memberships" : "All profiles", value: counts.profiles },
    { label: "Offers", value: counts.offers },
    { label: "Referrals", value: counts.referrals },
    { label: "Purchases", value: counts.purchases },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ fontFamily: "var(--font-display)" }}>
          {scope ? "Community overview" : "Platform overview"}
        </h1>
        <p className="mt-2 text-sm text-white/70">
          {scope ? "Totals for the selected community." : "All records, including internal and suspended accounts."}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-white/15 bg-white/5 p-5">
            <p className="text-xs uppercase tracking-wide text-white/70">{c.label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{c.value?.toLocaleString("en-US") ?? "Unavailable"}</p>
          </div>
        ))}
      </div>
      {platform && (
        <section className="rounded-2xl border border-white/15 bg-white/5 p-5" aria-labelledby="audience-heading">
          <h2 id="audience-heading" className="text-xl font-semibold">Audience activity</h2>
          {!audience ? <p className="mt-2">Audience counts unavailable. Try again later.</p> : (
            <>
              <p className="mt-1 text-sm text-white/70">
                {audience.profiles.toLocaleString("en-US")} profiles across all communities, excluding internal and suspended accounts.
                Each row is independent. A blank activity date does not establish how a profile was created.
              </p>
              <dl className="my-5 space-y-4">
                {([
                  ["Terms accepted", audience.terms],
                  ["Active in the last 30 days (UTC)", audience.recent],
                  ["No activity date recorded", audience.unknown],
                ] as const).map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[1fr_auto] gap-2 text-sm">
                    <dt>{label}</dt>
                    <dd className="font-semibold tabular-nums">{value.toLocaleString("en-US")}</dd>
                    <div aria-hidden="true" className="col-span-2 h-2 overflow-hidden rounded-full bg-current/10">
                      <div className="h-full rounded-full bg-fuchsia-400" style={{ width: `${audience.profiles ? Math.min(100, value * 100 / audience.profiles) : 0}%` }} />
                    </div>
                  </div>
                ))}
              </dl>
              <h3 className="font-semibold">Consent records to review</h3>
              <p className="mt-1 text-sm text-white/70">Opted in with a missing timestamp or wording version. A profile can appear in both counts.</p>
              <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold tabular-nums">
                <span>Email · {audience.email.toLocaleString("en-US")}</span>
                <span>SMS · {audience.sms.toLocaleString("en-US")}</span>
              </div>
            </>
          )}
        </section>
      )}
      {/* Quick links to key admin sections */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {([
          { label: "💳 Stripe — financial setup", href: "/admin/stripe/connect", desc: "Pricing, artist payouts, MRR" },
          { label: "🎨 Artists", href: "/admin/artists", desc: "Manage artist communities" },
          { label: "🏆 Campaigns", href: "/admin/campaigns", desc: "Email & SMS blasts" },
          { label: "📥 Import fans", href: "/admin/fans/import", desc: "Upload CSV with email / phone / socials", superAdminOnly: true },
          { label: "📋 Policies", href: "/admin/policies", desc: "ToS, Privacy, Cookie" },
          { label: "🛡️ Moderation", href: "/admin/community", desc: "Review flagged posts & comments" },
        ] as Array<{ label: string; href: string; desc: string; superAdminOnly?: boolean }>)
          .filter((link) => platform || !link.superAdminOnly)
          .map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="rounded-xl border border-white/10 bg-white/5 p-4 hover:bg-white/10 hover:border-white/20 transition"
          >
            <p className="text-sm font-semibold text-white">{link.label}</p>
            <p className="mt-0.5 text-xs text-white/50">{link.desc}</p>
          </a>
        ))}
      </div>
    </div>
  );
}
