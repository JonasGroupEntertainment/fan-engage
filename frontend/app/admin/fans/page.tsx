import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-page";
import { adminCommunityScope } from "@/lib/admin-scope";
import { listTopFans } from "@/lib/admin-fans";

export default async function AdminFansPage() {
  const ctx = await requireAdminPage();
  const fans = await listTopFans(adminCommunityScope(ctx));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold" style={{ fontFamily: "var(--font-display)" }}>
            Fans
          </h1>
          <p className="mt-2 text-sm text-white/60">
            Top {fans.length} fans by total points. Read-only for now — edits happen via Supabase
            directly.
          </p>
        </div>
        {ctx.isSuperAdmin && (
          <Link
            href="/admin/fans/import"
            className="rounded-full bg-gradient-to-r from-aurora to-ember px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
          >
            Import fans CSV →
          </Link>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/10">
        <table className="w-full text-sm">
          <thead className="bg-black/40 text-left text-xs uppercase tracking-wide text-white/50">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Tier</th>
              <th className="px-4 py-3 text-right">Points</th>
              <th className="px-4 py-3">Joined</th>
            </tr>
          </thead>
          <tbody>
            {fans.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-white/50">
                  No fans yet.
                </td>
              </tr>
            )}
            {fans.map((f) => (
              <tr key={f.id} className="border-t border-white/5">
                <td className="px-4 py-3">{f.first_name ?? "—"}</td>
                <td className="px-4 py-3">{f.email ?? "—"}</td>
                <td className="px-4 py-3 capitalize">{f.current_tier}</td>
                <td className="px-4 py-3 text-right">
                  {new Intl.NumberFormat("en-US").format(f.total_points)}
                </td>
                <td className="px-4 py-3 text-white/60">
                  {new Date(f.created_at).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
