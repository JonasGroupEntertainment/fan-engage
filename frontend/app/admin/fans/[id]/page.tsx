import Link from "next/link";
import { notFound } from "next/navigation";
import { adminSuspendFanAction } from "@/app/admin/community/actions";
import ModerationButton from "@/app/admin/community/moderation-button";
import { requireAdminPage } from "@/lib/admin-page";
import { adminCommunityScope } from "@/lib/admin-scope";
import { loadFanDetail } from "@/lib/admin-fans";

export const dynamic = "force-dynamic";

export default async function AdminFanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireAdminPage();
  const { id } = await params;
  const data = await loadFanDetail(id, adminCommunityScope(ctx));
  if (!data) notFound();
  const { fan, ledger, badges, posts, comments, entries, referrals } = data;

  return (
    <div className="space-y-6">
      <Link href="/admin/fans" className="text-xs text-white/60 hover:text-white">
        ← Back to fans
      </Link>

      {/* Header */}
      <section className="glass-card flex flex-wrap items-start gap-4 p-6">
        {fan.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={fan.avatar_url as string}
            alt=""
            className="h-16 w-16 rounded-full border border-white/10 object-cover"
          />
        ) : (
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-aurora to-ember text-xl font-bold">
            {(fan.first_name?.[0] ?? fan.email?.[0] ?? "F").toString().toUpperCase()}
          </span>
        )}
        <div className="flex-1 space-y-1">
          <h1
            className="text-2xl font-semibold"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {fan.first_name ?? "Unnamed fan"}
          </h1>
          <p className="text-sm text-white/70">{fan.email}</p>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-white/10 px-2 py-0.5">
              Tier: <span className="font-semibold capitalize">{fan.current_tier}</span>
            </span>
            <span className="rounded-full bg-white/10 px-2 py-0.5">
              {(fan.total_points ?? 0).toLocaleString()} pts
            </span>
            {fan.city && (
              <span className="rounded-full bg-white/10 px-2 py-0.5">{fan.city}</span>
            )}
            {fan.suspended && (
              <span className="rounded-full bg-rose-500/30 px-2 py-0.5 text-rose-200">
                Suspended
              </span>
            )}
          </div>
        </div>
        {/* The suspend flag covers every community, so only super admins change it. */}
        {ctx.isSuperAdmin && (
          <ModerationButton
            action={adminSuspendFanAction}
            fields={{
              fan_id: fan.id as string,
              suspend: fan.suspended ? "false" : "true",
            }}
            label={fan.suspended ? "Unsuspend" : "Suspend"}
            confirmMessage={
              fan.suspended
                ? "Lift the suspension on this fan?"
                : "Suspend this fan? They won't be able to post, comment, or earn or spend points until unsuspended."
            }
            className={`rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-50 ${
              fan.suspended
                ? "bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                : "bg-rose-500/20 text-rose-200 hover:bg-rose-500/30"
            }`}
          />
        )}
      </section>

      {/* KPIs */}
      <section className="grid gap-3 sm:grid-cols-4">
        {[
          { l: "Badges", v: badges.length },
          { l: "Posts", v: posts.length },
          { l: "Comments", v: comments.length },
          { l: "Referrals", v: referrals.length },
        ].map((k) => (
          <div key={k.l} className="rounded-2xl border border-white/10 bg-black/30 p-4">
            <p className="text-xs uppercase tracking-wide text-white/60">{k.l}</p>
            <p className="mt-1 text-2xl font-semibold">{k.v}</p>
          </div>
        ))}
      </section>

      {/* Badges */}
      <section className="rounded-2xl border border-white/10 bg-black/20 p-4">
        <p className="mb-3 text-sm font-semibold">Badges earned</p>
        {badges.length === 0 ? (
          <p className="text-xs text-white/50">No badges yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {badges.map((b) => {
              const meta = Array.isArray(b.badges) ? b.badges[0] : b.badges;
              return (
                <span
                  key={b.badge_slug as string}
                  className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs"
                >
                  <span>{(meta?.icon as string) ?? "🏅"}</span>
                  <span>{(meta?.name as string) ?? b.badge_slug}</span>
                </span>
              );
            })}
          </div>
        )}
      </section>

      {/* Ledger */}
      <section className="rounded-2xl border border-white/10 bg-black/20 p-4">
        <p className="mb-3 text-sm font-semibold">Points ledger · {ledger.length}</p>
        {ledger.length === 0 ? (
          <p className="text-xs text-white/50">No ledger entries.</p>
        ) : (
          <div className="divide-y divide-white/5">
            {ledger.map((l, i) => (
              <div key={i} className="flex items-start justify-between gap-3 py-2 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="text-white/80">{l.note ?? l.source}</p>
                  <p className="text-white/50">
                    {new Date(l.created_at as string).toLocaleString()} · {l.source}
                  </p>
                </div>
                <p
                  className={
                    (l.delta as number) >= 0
                      ? "font-semibold text-emerald-300"
                      : "font-semibold text-rose-300"
                  }
                >
                  {(l.delta as number) >= 0 ? "+" : ""}
                  {l.delta as number} pts
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Activity */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
          <p className="mb-2 text-sm font-semibold">Posts · {posts.length}</p>
          <div className="space-y-2 text-xs text-white/70">
            {posts.length === 0 && <p className="text-white/50">None.</p>}
            {posts.map((p) => (
              <p key={p.id as string} className="line-clamp-2">
                <span className="text-white/50">/{p.artist_slug as string} · {p.kind as string}</span>{" "}
                {p.body as string}
              </p>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
          <p className="mb-2 text-sm font-semibold">Comments · {comments.length}</p>
          <div className="space-y-2 text-xs text-white/70">
            {comments.length === 0 && <p className="text-white/50">None.</p>}
            {comments.map((c) => (
              <p key={c.id as string} className="line-clamp-2">{c.body as string}</p>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
          <p className="mb-2 text-sm font-semibold">Challenge entries · {entries.length}</p>
          <div className="space-y-2 text-xs text-white/70">
            {entries.length === 0 && <p className="text-white/50">None.</p>}
            {entries.map((e) => (
              <p key={e.id as string} className="line-clamp-2">{(e.body as string) ?? "(image only)"}</p>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
