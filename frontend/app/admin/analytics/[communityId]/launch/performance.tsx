import { type Plan, type Result, windows } from "@/lib/launch";
import { usd } from "@/lib/store";
export default function Performance({
  plan,
  rows,
  now,
}: {
  plan: Plan;
  rows: Result[] | null;
  now: number;
}) {
  if (!plan.launch_at || Date.parse(plan.launch_at) > now)
    return (
      <p>
        Reporting opens at the scheduled time. Earlier activity stays outside
        these results.
      </p>
    );
  if (!rows || rows.length !== 4)
    return <p>Launch results unavailable. No estimates substituted.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-left text-sm">
        <thead>
          <tr>
            {["Window", "Visits", "Joins", "Buyers", "Net sales"].map((k) => (
              <th key={k} className="p-3">
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {windows.map((n) => {
            const row = rows.find((r) => r.n === n);
            if (!row) return null;
            const closed = now >= Date.parse(plan.launch_at!) + n * 86400000;
            return (
              <tr className="border-t border-white/10" key={n}>
                <th className="p-3">
                  {n === 1 ? "24 hours" : n + " days"}
                  <span className="block text-xs font-normal text-white/60">
                    {closed ? "Elapsed" : "In progress"}
                  </span>
                </th>
                {(["visits", "joins", "buyers", "sales"] as const).map((k) => {
                  const target = plan.targets[k + n],
                    val = row[k],
                    fmt = (v: number) => (k === "sales" ? usd(v) : String(v));
                  return (
                    <td key={k} className="p-3">
                      {fmt(val)}
                      {target ? (
                        <>
                          <span className="text-white/60">
                            {" "}
                            / {fmt(target)}
                          </span>
                          <progress
                            aria-label={n + " days " + k}
                            className="block w-24 accent-amber-200"
                            value={Math.min(target, val)}
                            max={target}
                          />
                        </>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
