import { createAdminClient } from "@/lib/supabase/admin";
import { usd } from "@/lib/store";
import { rate } from "@/lib/rate";
import { withoutTestCampaigns } from "@/lib/fan-growth";
import type { Board } from "@/lib/artist-invites";
type Row = {
  campaign: string;
  channel: string;
  medium: string;
  visits: number;
  joins: number;
  buyers: number;
  sales: number;
};
export default async function Funnel({
  slug,
  days,
}: {
  slug: string;
  days: number;
}) {
  const db = createAdminClient();
  const [report, crew] = await Promise.all([
    db.rpc("artist_source_sales", { artist_key: slug, lookback: days }),
    db.rpc("artist_ambassador_rank", { artist_key: slug, viewer: null }),
  ]);
  const rows = Array.isArray(report.data) ? withoutTestCampaigns(report.data as Row[]) : null,
    team = crew.data as Board | null;
  return (
    <section className="space-y-3 rounded-3xl border border-cyan-200/20 p-5 text-sm">
      <h2 className="text-xl font-bold">From first visit to store purchase</h2>
      <p>
        {team
          ? team.members +
            " active ambassadors · " +
            team.joins +
            " qualifying joins this month (UTC)"
          : "Ambassador counts unavailable"}
      </p>
      <p>
        Visits in the past {days} days, counting a browser once per link every
        seven days. Test campaigns starting with pilot_qa_ are left out. Credit goes to the last tracked visit before enrollment,
        within seven days, whatever the membership status is today. Sales are
        paid store orders placed at any time after joining, up to today, less
        refunds. Buyers retain a positive payment. In-app purchases outside
        the store and other revenue streams are not included.
      </p>
      {!rows ? (
        <p>Campaign results unavailable.</p>
      ) : !rows.length ? (
        <p>No visits recorded for this period.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left">
            <thead>
              <tr>
                {[
                  "Campaign / placement",
                  "Source",
                  "Visits",
                  "Joins",
                  "Join rate",
                  "Buyers",
                  "Sales",
                  "Sales / visit",
                ].map((h) => (
                  <th className="p-2" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  className="border-t border-white/15"
                  key={[r.channel, r.campaign, r.medium].join("/")}
                >
                  <th className="p-2">{r.campaign}</th>
                  <td>
                    {r.channel} / {r.medium}
                  </td>
                  <td>{r.visits}</td>
                  <td>{r.joins}</td>
                  <td>{rate(r.joins, r.visits, "visits")}</td>
                  <td>{r.buyers}</td>
                  <td>{usd(r.sales)}</td>
                  <td>{usd(Math.round(r.sales / r.visits))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
