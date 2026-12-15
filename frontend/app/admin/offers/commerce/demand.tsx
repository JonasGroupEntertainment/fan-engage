import {
  categories,
  outlook,
  type Edition,
  type Interest,
} from "@/lib/demand";
import { gallery } from "@/lib/demand-data";
import { usd, restricted, kinds, type Order } from "@/lib/store";
import { Gallery } from "@/components/store-gallery";
import { LocalTime } from "@/components/local-time";
import { generalAccessAt } from "@/lib/store-window";
import { displaySettings } from "./actions";

export function Follows({ signals }: { signals: Interest[] | null }) {
  return (
    <section className="rounded-2xl border border-cyan-200/20 p-5">
      <h2 className="text-xl font-semibold">What fans want</h2>
      <p className="my-2">
        Category follows measure interest before inventory is committed. Fans
        can follow multiple categories.
      </p>
      {signals ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {kinds.map((k) => (
            <div className="rounded-xl bg-white/5 p-3" key={k}>
              {categories[k]}
              <p className="text-2xl">
                {signals.filter((s) => s.target === k).length}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p>Interest counts unavailable.</p>
      )}
    </section>
  );
}
export async function Planning({
  p,
  signals,
  rows,
}: {
  p: Edition;
  signals: Interest[] | null;
  rows: Order[];
}) {
  const o = p.offer;
  const report = signals ? outlook(p, signals, rows, +new Date()) : null;
  const photos = await gallery(p.photos, p.community_id, p.offer_id);
  return (
    <>
      {photos.length > 0 && (
        <div className="max-w-sm">
          <Gallery urls={photos} title={o.title} />
        </div>
      )}
      {p.early_access && o.active && (
        <p>
          Superfans first · General access{" "}
          <LocalTime iso={generalAccessAt(o.starts_at)} />
        </p>
      )}
      {!o.active && p.preview_visible && (
        <p className="text-amber-200">Preview enabled · Checkout closed</p>
      )}
      {report && (
        <div className="rounded-xl bg-white/5 p-4">
          <p>
            {report.saved} wishlist saves · {report.converted} with retained
            purchases · {report.remaining} without a purchase
          </p>
          {report.active && report.remaining > 0 && (
            <>
              <p className="my-2">
                Additional sales scenarios, capped at available stock.
                Assumptions only. Expected units may be fractional.
              </p>
              {report.scenarios.map((s) => (
                <p key={s.rate}>
                  {s.rate}% conversion · {s.units.toFixed(2)} units ·{" "}
                  {usd(s.revenue)} sales · {usd(s.gain)} incremental
                  contribution
                </p>
              ))}
              {report.remaining > o.inventory && (
                <p>
                  More interested fans than available units. Review supply
                  before launch.
                </p>
              )}
            </>
          )}
        </div>
      )}
      {!o.active && (
        <details>
          <summary className="cursor-pointer py-2 text-cyan-200">
            Gallery, public preview and access
          </summary>
          <form
            className="grid gap-3"
            action={displaySettings.bind(null, p.community_id, o.id)}
          >
            <label>
              Add one approved product image · JPEG, PNG or WebP up to 750 KB ·{" "}
              {p.photos?.length ?? 0}/4
              <input
                className="block w-full"
                name="photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
              />
            </label>
            {!!p.photos?.length && (
              <label>
                <input name="clear" type="checkbox" /> Remove existing gallery
                photos
              </label>
            )}
            {!restricted(p) && (
              <label>
                <input
                  type="checkbox"
                  name="early"
                  defaultChecked={p.early_access}
                />{" "}
                Reserve the first 24 hours from the scheduled opening for
                Superfans. If the opening time has passed when you publish, the
                24 hours start when you publish. Schedule at least a day of additional selling time
                for everyone else.
              </label>
            )}
            <label>
              <input
                type="checkbox"
                name="preview"
                defaultChecked={p.preview_visible}
              />{" "}
              Show this edition, price and photos to eligible store visitors
              while offline. Fans can save it without buying.
            </label>
            <button className="rounded-xl bg-cyan-100 p-2 font-bold text-black">
              Save display settings
            </button>
          </form>
        </details>
      )}
    </>
  );
}
