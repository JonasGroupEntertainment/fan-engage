import { LocalTime } from "@/components/local-time";
import type { Edition } from "@/lib/demand";
import { paidState, physical, usd, type Order } from "@/lib/store";
import { resume } from "./actions";

const button = "rounded-full bg-amber-200 px-5 py-3 font-bold text-black";

function HeldOrder({ slug, o }: { slug: string; o: Order }) {
  if (!o.session_id) return <p>Waiting for checkout confirmation.</p>;
  return (
    <div className="flex flex-wrap gap-3">
      <form action={resume.bind(null, slug, o.id, false)}>
        <button className={button}>Check payment or resume</button>
      </form>
      <form action={resume.bind(null, slug, o.id, true)}>
        <button className="py-3 underline">Release hold</button>
      </form>
    </div>
  );
}

function VipAdmission({ p, o }: { p: Edition; o: Order }) {
  return (
    <>
      {p.event_at && (
        <p>
          <LocalTime iso={p.event_at} />
        </p>
      )}
      <p className="whitespace-pre-wrap break-words">{p.delivery}</p>
      <p>{o.delivered_at ? "Checked in" : "Show your order number at check-in."}</p>
    </>
  );
}

/** One of the fan's own orders, with what they can do next. */
function OrderCard({ slug, root, o, p }: { slug: string; root: string; o: Order; p: Edition }) {
  return (
    <article className="space-y-3 rounded-2xl border border-white/20 p-5">
      <h3 className="font-semibold">
        {p.offer.title} · {o.state} · {usd(o.amount - o.refund)}
      </h3>
      <p className="break-all text-xs">Order {o.id}</p>
      {o.refund > 0 && <p>Refunded {usd(o.refund)}</p>}
      {o.state === "held" && <HeldOrder slug={slug} o={o} />}
      {paidState(o) && p.kind === "digital" && (
        <a
          className="inline-block rounded-full bg-cyan-100 px-4 py-2 text-black"
          href={root + "/store/download/" + o.id}
        >
          Download purchase
        </a>
      )}
      {paidState(o) && p.kind === "vip" && <VipAdmission p={p} o={o} />}
      {paidState(o) && physical(p.kind) && <p>{o.delivered_at ? "Shipped" : "Preparing for shipment"}</p>}
    </article>
  );
}

/** The fan's own orders. An order whose product is no longer in the catalog is left out. */
export function Orders({
  slug,
  root,
  mine,
  products,
}: {
  slug: string;
  root: string;
  mine: Order[];
  products: Edition[];
}) {
  return (
    <>
      {!mine.length && <p>No orders yet.</p>}
      {mine.map((o) => {
        const p = products.find((item) => item.offer_id === o.offer_id);
        if (!p) return null;
        return <OrderCard key={o.id} slug={slug} root={root} o={o} p={p} />;
      })}
    </>
  );
}
