import LocalDateTimeField from "@/components/local-datetime-field";
import type { collection } from "@/lib/pilot";
import { kinds } from "@/lib/store";
import { createDrop } from "./actions";
import { button, field } from "./styles";

type Sample = (typeof collection)[number] | undefined;

function DescriptionFields({ sample }: { sample: Sample }) {
  return (
    <>
      <label>
        Product type
        <select name="kind" defaultValue={sample?.kind} className={field}>
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <label>
        Title
        <input required maxLength={100} name="title" defaultValue={sample?.title} className={field} />
      </label>
      <label className="sm:col-span-2">
        <input type="checkbox" name="exclusive" defaultChecked={sample?.kind === "vip"} /> Superfan purchase only ·
        Fixed at creation and shown to fans as Superfan only. Requires 7 active days in 90. Premium still required
        for physical items.
      </label>
      <label className="sm:col-span-2">
        Public description · List each bundle component on a separate line
        <textarea
          required
          name="contents"
          defaultValue={sample?.contents}
          rows={3}
          maxLength={1500}
          className={field}
        />
      </label>
      <label>
        Edition size or seats
        <input
          required
          name="units"
          defaultValue={sample?.units}
          type="number"
          min={1}
          max={1000000}
          className={field}
        />
      </label>
    </>
  );
}

function MoneyFields({ sample }: { sample: Sample }) {
  return (
    <>
      {[
        ["price", "Price including US shipping"],
        ["cost", "Unit cost including delivery"],
        ["fee", "Estimated fees per sale"],
        ["fixed", "Setup budget"],
      ].map(([key, title]) => (
        <label key={key}>
          {title} (USD)
          <input
            required
            name={key}
            defaultValue={sample ? sample[key as "price" | "cost" | "fee" | "fixed"] / 100 : undefined}
            type="number"
            step="0.01"
            min={key === "price" ? 1 : 0}
            max="999999.99"
            className={field}
          />
        </label>
      ))}
    </>
  );
}

function ScheduleAndDeliveryFields() {
  return (
    <>
      <label>
        Opens (your local time) · Blank for immediate start
        <LocalDateTimeField name="start" className={field} />
      </label>
      <label>
        Sales close (your local time)
        <LocalDateTimeField name="end" required className={field} />
      </label>
      <label>
        VIP event (your local time)
        <LocalDateTimeField name="event" className={field} />
      </label>
      <label>
        Private VIP instructions
        <textarea name="instructions" maxLength={2000} className={field} />
      </label>
      <label>
        Digital edition PDF · 750 KB maximum
        <input type="file" name="asset" accept="application/pdf" className={field} />
      </label>
    </>
  );
}

/** The form that saves a new edition as an unpublished draft. */
export function Builder({ slug, sample }: { slug: string; sample: Sample }) {
  return (
    <details id="builder" open={!!sample} className="rounded-2xl border border-white/20 p-5">
      <summary className="cursor-pointer text-lg font-bold">Create a limited edition</summary>
      <form action={createDrop.bind(null, slug)} className="mt-4 grid gap-4 sm:grid-cols-2">
        <DescriptionFields sample={sample} />
        <MoneyFields sample={sample} />
        <ScheduleAndDeliveryFields />
        <p>
          One unit per member. Bundles reserve a complete prepacked set. Use a separate edition for different sizes.
          Price, supply, contents and dates are fixed at creation.
        </p>
        <button className={button}>Save unpublished draft</button>
      </form>
    </details>
  );
}
