"use client";

import { useEffect, useState } from "react";
import { rewardWindowLabel } from "@/lib/reward-window";
import type { DropTimingFields } from "@/lib/drops";

export function useRewardWindow({ is_drop, drops_at, expires_at, stock }: DropTimingFields & { stock: number | null }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    if (!is_drop) return;
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      clearTimeout(timer);
      const current = new Date();
      setNow(current);
      const boundary = Math.min(...[drops_at, expires_at]
        .map((value) => value ? Date.parse(value) : NaN)
        .filter((value) => value > current.getTime()));
      if (Number.isFinite(boundary)) {
        timer = setTimeout(update, Math.min(boundary - current.getTime() + 10, 2147483647));
      }
    }
    timer = setTimeout(update, 0);
    window.addEventListener("focus", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", update);
    };
  }, [is_drop, drops_at, expires_at]);

  return rewardWindowLabel({ is_drop, drops_at, expires_at, stock }, now);
}
