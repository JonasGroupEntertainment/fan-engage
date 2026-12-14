import { collection } from "@/lib/pilot";
import { usd } from "@/lib/store";
import { EditionArt } from "@/components/edition-art";
import Link from "next/link";

export function Pilot() {
  return (
    <section className="space-y-4 rounded-3xl border border-amber-200/30 bg-slate-950 p-5">
      <p className="uppercase tracking-widest text-amber-200">
        RaeLynn · Private planning
      </p>
      <h2 className="text-2xl font-bold">On the road collection</h2>
      <p>
        Illustrative drafts only. Pricing, artwork, costs and capacity need
        approval. Estimates assume all units sell with no refunds. These
        concepts are excluded from store results.
      </p>
      <div className="grid gap-4 lg:grid-cols-3">
        {collection.map((p) => (
          <article
            className="space-y-3 rounded-2xl bg-white/5 p-4"
            key={p.kind}
          >
            <EditionArt kind={p.kind} />
            <h3 className="text-lg font-semibold">{p.title}</h3>
            <p className="whitespace-pre-line">{p.contents}</p>
            <p>
              {p.units} × {usd(p.price)} · {usd(p.units * p.price)} gross
            </p>
            <p>
              {usd(p.cost + p.fee)} per sale · {usd(p.fixed)} setup
            </p>
            <p className="text-emerald-200">
              {usd((p.price - p.cost - p.fee) * p.units - p.fixed)} estimated
              contribution
            </p>
            <p>{p.needs}</p>
            <Link
              className="inline-block underline"
              href={"?concept=" + p.kind + "#builder"}
            >
              Use as starting point
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}
