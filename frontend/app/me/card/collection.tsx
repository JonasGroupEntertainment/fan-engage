"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { cardPass } from "@/lib/card-pass";
import Edition from "./edition";

export function Collection({ passes, children }: {
  passes: ReturnType<typeof cardPass>[]; children: React.ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const pass = passes[index] ?? passes[0];
  if (!pass) return null;
  return (
    <div className="space-y-4">
      {passes.length > 1 && (
        <label className="block text-sm">Artist edition
          <select className="mt-2 block min-h-11 w-full rounded-xl border border-white/25 bg-slate-950 px-3 text-white"
            value={index} onChange={(e) => setIndex(Number(e.target.value))}>
            {passes.map((item, n) => <option key={n} value={n}>{item.community}</option>)}
          </select>
        </label>
      )}
      <Edition key={pass.community} pass={pass}>{children}</Edition>
      <p className="text-xs text-white/75">Your points and tier apply across artists. Editions change the design only.</p>
    </div>
  );
}

export function ProfileCode({ url }: { url: string }) {
  return (
    <details className="rounded-2xl border border-white/20 p-4">
      <summary className="cursor-pointer py-2 text-center font-semibold">Show public profile QR</summary>
      <div className="mx-auto mt-3 max-w-64 overflow-hidden rounded-xl bg-white">
        <QRCodeSVG value={url} size={256} marginSize={4} level="M" title="Open my public fan profile" className="h-auto w-full" />
      </div>
      <p className="mt-3 text-center text-sm text-white/80">Anyone scanning can open your public profile. This code cannot redeem rewards or grant admission.</p>
    </details>
  );
}
