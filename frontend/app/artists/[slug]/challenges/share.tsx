"use client";
import { useState } from "react";
export default function Share({ text, url }: { text: string; url: string }) {
  const [message, set] = useState("");
  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ text, url });
        return;
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text + " " + url);
      set("Copied for sharing");
    } catch {
      set("Select and copy the link below.");
    }
  }
  return (
    <div>
      <button
        className="my-2 rounded-full bg-amber-200 px-5 py-2 font-bold text-black"
        type="button"
        onClick={share}
      >
        Share invite
      </button>
      <p role="status">{message}</p>
    </div>
  );
}
