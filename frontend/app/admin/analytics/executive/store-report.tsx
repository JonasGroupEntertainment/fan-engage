import { catalog, orders } from "@/lib/store-data";
import { interests } from "@/lib/demand-data";
import { outlook } from "@/lib/demand";
import { usd } from "@/lib/store";
import { margin } from "@/lib/pilot";
export default async function StoreReport({
  artists,
}: {
  artists: { slug: string; name: string }[];
}) {
  const now = +new Date();
  async function load(slug: string) {
    const products = await catalog(slug);
    if (!products.length) return null;
    const [signals, rows] = await Promise.all([interests(slug), orders(slug)]);
    if (!signals) throw Error("Missing interest data");
    const reports = products
      .map((p) => outlook(p, signals, rows, now))
      .filter(
        (r, i) =>
          r.active ||
          r.gross ||
          rows.some((o) => o.offer_id === products[i].offer_id && o.paid_at),
      );
    if (!reports.length) return null;
    const sum = (f: (r: (typeof reports)[number]) => number) =>
      reports.reduce((n, r) => n + f(r), 0);
    const sales = sum((r) => r.gross),
      net = sum((r) => r.contribution);
    return [
      String(sum((r) => r.remaining)),
      usd(sum((r) => r.scenarios[1].revenue)),
      usd(sales),
      usd(net),
      margin(net, sales),
      usd(net + sum((r) => r.scenarios[1].gain)),
    ];
  }
  const rows = [];
  for (let i = 0; i < artists.length; i += 4) {
    rows.push(
      ...(await Promise.all(
        artists
          .slice(i, i + 4)
          .map(async (a) => ({
            ...a,
            values: await load(a.slug).catch(() => undefined),
          })),
      )),
    );
  }
  return (
    <section className="space-y-3 rounded-3xl border border-amber-100/20 p-5">
      <h2 className="text-xl font-bold">Artist commerce · Lifetime</h2>
      <p>
        Sales reflect captured payments less refunds. Contribution deducts
        estimated fees, unit costs and setup for visible or purchased editions.
        The scenario adds 25% of unpurchased saves at current prices, capped by
        available units per visible edition. This is a planning assumption. Fans
        can save multiple items.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-left text-sm">
          <thead>
            <tr>
              {[
                "Artist",
                "Unpurchased saves",
                "Potential additional sales",
                "Sales",
                "Contribution",
                "Margin",
                "Scenario contribution",
              ].map((k) => (
                <th className="p-3" key={k}>
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr className="border-t border-white/15" key={r.slug}>
                <th className="p-3">{r.name}</th>
                {r.values ? (
                  r.values.map((v, i) => (
                    <td key={i} className="p-3">
                      {v}
                    </td>
                  ))
                ) : (
                  <td colSpan={6}>
                    {r.values === null
                      ? "No visible editions or purchases"
                      : "Report unavailable"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
