import { categories } from "@/lib/demand";
import { kinds } from "@/lib/store";
import { saveInterest } from "./actions";
import type { ShelfItem } from "./shelf";

/** A button that follows or unfollows one category or product. */
export function InterestToggle({
  slug,
  target,
  label,
  saved,
}: {
  slug: string;
  target: string;
  label: string;
  saved: Set<string>;
}) {
  return (
    <form action={saveInterest.bind(null, slug, target, !saved.has(target))}>
      <button
        aria-pressed={saved.has(target)}
        className="rounded-full border border-white/30 px-4 py-2 text-sm aria-pressed:bg-amber-100 aria-pressed:text-black"
      >
        {saved.has(target) ? "✓ " : "+ "}
        {label}
      </button>
    </form>
  );
}

export function Wishlist({
  slug,
  saved,
  unavailable,
  ranked,
}: {
  slug: string;
  saved: Set<string>;
  /** Saved products that are no longer on the shelf. */
  unavailable: string[];
  ranked: ShelfItem[];
}) {
  return (
    <section className="space-y-3 rounded-3xl border border-white/15 bg-white/5 p-5">
      <h2 className="text-xl font-semibold">What would you love to see?</h2>
      <p>
        Follow a category or save an edition for alerts here and in Rewards.
        Tap again to remove. No payment, reservation or email signup.
      </p>
      <div className="flex flex-wrap gap-2">
        {kinds.map((k) => (
          <InterestToggle key={k} slug={slug} target={k} label={categories[k]} saved={saved} />
        ))}
      </div>
      {unavailable.map((id, i) => (
        <InterestToggle key={id} slug={slug} target={id} label={"Remove unavailable save " + (i + 1)} saved={saved} />
      ))}
      {ranked.some((x) => x.alert) && (
        <p className="font-bold text-amber-200">
          Available now ·{" "}
          {ranked
            .filter((x) => x.alert)
            .map((x) => x.p.offer.title)
            .join(" · ")}
        </p>
      )}
    </section>
  );
}
