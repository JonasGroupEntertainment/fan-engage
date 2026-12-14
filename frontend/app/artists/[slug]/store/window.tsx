"use client";
import { useEffect, useState, type ReactNode } from "react";
import { remaining } from "@/lib/pilot";
export function SaleWindow({
  end,
  initial,
  children,
}: {
  end: string;
  initial: number;
  children: ReactNode;
}) {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const label = remaining(end, now);
  return (
    <>
      <p className="font-semibold text-amber-200">{label}</p>
      {label !== "Closed" && children}
    </>
  );
}
