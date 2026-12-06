"use client";
import { useState } from "react";

export function CopyLink({ path, label = "Copy link" }: { path: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(new URL(path, location.origin).toString());
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          /* clipboard blocked: nothing to do */
        }
      }}
      style={{ minHeight: 48, padding: "0 20px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--ink)", font: "600 15px var(--font-inter), sans-serif", cursor: "pointer" }}
    >
      <span role="status">{done ? "Copied" : label}</span>
    </button>
  );
}
