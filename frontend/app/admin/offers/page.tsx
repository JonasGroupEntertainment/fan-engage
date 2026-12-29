import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Offer } from "@/lib/data/types";
import NewOfferForm from "./new-offer-form";
import OfferActiveToggle from "./offer-active-toggle";
import { requireAdminPage } from "@/lib/admin-page";
import { adminCommunityScope, scopedTo, type AdminScope } from "@/lib/admin-scope";

/** Offers for the caller's scope, newest first. */
async function listOffers(scope: AdminScope): Promise<Offer[]> {
  if (scope.kind === "none") return [];
  try {
    const admin = createAdminClient();
    const { data } = await scopedTo(
      admin.from("offers").select("*").not("slug","like","fan-drop-%"),
      "community_id",
      scope,
    ).order("created_at", { ascending: false });
    return (data ?? []) as Offer[];
  } catch {
    return [];
  }
}

export default async function AdminOffersPage() {
  const ctx = await requireAdminPage();
  const offers = await listOffers(adminCommunityScope(ctx));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold" style={{ fontFamily: "var(--font-display)" }}>
            Offers
          </h1>
          <Link className="my-3 inline-block rounded-full bg-amber-200 px-4 py-2 font-bold text-black" href="/admin/offers/commerce">Fan commerce · Inventory and profit →</Link>
          <p className="mt-2 text-sm text-white/60">
            Active offers appear on the marketplace. Inactive ones are hidden but not deleted.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-black/30 p-5">
        <h2 className="text-sm uppercase tracking-wide text-white/60">Add a new offer</h2>
        <NewOfferForm />
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/10">
        <table className="w-full text-sm">
          <thead className="bg-black/40 text-left text-xs uppercase tracking-wide text-white/50">
            <tr>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Min tier</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Active</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {offers.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-white/50">
                  No offers yet — create one above.
                </td>
              </tr>
            )}
            {offers.map((o) => (
              <tr key={o.id} className="border-t border-white/5">
                <td className="px-4 py-3">{o.title}</td>
                <td className="px-4 py-3 capitalize">{o.category}</td>
                <td className="px-4 py-3 capitalize">{o.min_tier}</td>
                <td className="px-4 py-3">
                  {o.price_points
                    ? `${o.price_points} pts`
                    : o.price_cents != null
                      ? `$${(o.price_cents / 100).toFixed(2)}`
                      : "—"}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-1 text-xs ${
                      o.active ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-white/50"
                    }`}
                  >
                    {o.active ? "active" : "hidden"}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <OfferActiveToggle id={o.id} active={o.active} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
