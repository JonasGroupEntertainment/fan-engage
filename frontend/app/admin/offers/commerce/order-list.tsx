import { LocalTime } from "@/components/local-time";
import type { Edition } from "@/lib/demand";
import { usd, type Order } from "@/lib/store";
import { reviewOrder } from "./actions";
import { button } from "./styles";

function OrderCard({ slug, r, item }: { slug: string; r: Order; item: Edition | undefined }) {
  return (
    <article className="space-y-2 break-all rounded-xl border border-white/20 p-4">
      <strong>
        {item?.offer.title} · {r.state} · {usd(r.amount - r.refund)}
      </strong>
      <p>
        Order {r.id} · <LocalTime iso={r.created_at} />
      </p>
      {r.intent && <p>Stripe {r.intent}</p>}
      {r.session_id && (
        <form className="flex flex-wrap items-center gap-4" action={reviewOrder.bind(null, slug, r.id)}>
          <button name="operation" value="sync" className="underline">
            Sync payment
          </button>
          {r.state === "paid" && (
            <>
              <label>
                <input type="checkbox" name="confirm" /> Confirm {item?.kind === "vip" ? "VIP admission" : "shipment"}
              </label>
              <button name="operation" value="deliver" className={button}>
                {item?.kind === "vip" ? "Check in" : "Mark shipped"}
              </button>
            </>
          )}
        </form>
      )}
    </article>
  );
}

/** Open and paid orders with the payment sync and delivery controls. */
export function Orders({ slug, products, rows }: { slug: string; products: Edition[]; rows: Order[] }) {
  return (
    <>
      <h2 className="text-xl font-semibold">Orders and VIP check-in</h2>
      <p>
        Match the order number to the purchaser. For US shipments, use the payment reference to retrieve the address in
        Stripe. Process refunds there and sync the order here.
      </p>
      {!rows.length && <p>No open or paid orders.</p>}
      {rows.map((r) => (
        <OrderCard key={r.id} slug={slug} r={r} item={products.find((p) => p.offer_id === r.offer_id)} />
      ))}
    </>
  );
}
