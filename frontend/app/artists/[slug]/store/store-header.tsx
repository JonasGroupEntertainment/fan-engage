import Image from "next/image";
import { enabled } from "@/lib/store-data";

const frame =
  "relative isolate flex min-h-72 flex-col justify-end overflow-hidden rounded-3xl border border-amber-100/20 " +
  "bg-gradient-to-br from-[#522136] via-[#301b45] to-[#10162a] p-7";

type Artist = {
  name: string;
  hero_image: string | null;
  hero_focal_x: number | null;
  hero_focal_y: number | null;
};

export function StoreHeader({ artist }: { artist: Artist }) {
  return (
    <header className={frame}>
      {artist.hero_image && (
        <Image
          unoptimized
          fill
          alt=""
          src={artist.hero_image}
          style={{
            objectPosition: (artist.hero_focal_x ?? 50) + "% " + (artist.hero_focal_y ?? 50) + "%",
          }}
          className="-z-20 object-cover"
        />
      )}
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/50 to-transparent" />
      <p className="text-xs uppercase tracking-[.25em] text-amber-200">
        {artist.name} · Fan store
      </p>
      <h1 className="my-3 text-3xl font-bold">Limited editions</h1>
      {enabled() ? (
        <p>
          One per member per edition. Checkout holds your item for up to 35
          minutes. All prices in USD.
        </p>
      ) : (
        <p>Checkout is closed. Previous purchases remain below.</p>
      )}
    </header>
  );
}
