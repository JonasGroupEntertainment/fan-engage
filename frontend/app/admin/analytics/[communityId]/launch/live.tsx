"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
export default function Live() {
  const router = useRouter();
  const [auto, toggle] = useState(true);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 60000);
    return () => clearInterval(t);
  }, [auto, router]);
  return (
    <div className="flex flex-wrap gap-4 text-sm">
      <label>
        <input
          type="checkbox"
          checked={auto}
          onChange={(e) => toggle(e.target.checked)}
        />{" "}
        Refresh every minute while visible
      </label>
      <button className="underline" onClick={() => router.refresh()}>
        Refresh now
      </button>
    </div>
  );
}
