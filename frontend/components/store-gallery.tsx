"use client";
import { useState } from "react";
import Image from "next/image";
export function Gallery({ urls, title }: { urls: string[]; title: string }) {
  const [index, select] = useState(0);
  return (
    <div className="space-y-2">
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-black/30">
        <Image
          unoptimized
          fill
          src={urls[index] ?? urls[0]}
          alt={title + " · View " + (index + 1)}
          className="object-contain"
        />
      </div>
      {urls.length > 1 && (
        <div className="flex gap-2">
          {urls.map((src, i) => (
            <button
              type="button"
              className="relative size-14 overflow-hidden rounded-lg border-2 aria-pressed:border-amber-200"
              key={src}
              aria-label={"View photo " + (i + 1)}
              aria-pressed={i === index}
              onClick={() => select(i)}
            >
              <Image
                unoptimized
                fill
                src={src}
                alt=""
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
