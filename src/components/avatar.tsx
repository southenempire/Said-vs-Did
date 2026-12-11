"use client";
import { useState } from "react";

/**
 * A caller's profile picture from their X (or Telegram) handle via unavatar.io,
 * with their initials if it can't load. Decorative: the handle is always shown next to it.
 */
export function Avatar({ handle, size = 44, platform = "x", fallback }: { handle: string | null; size?: number; platform?: "x" | "telegram"; fallback?: string }) {
  const [ok, setOk] = useState(!!handle);
  const label = (fallback ?? handle ?? "?").replace(/^@/, "").slice(0, 2).toUpperCase();
  const box: React.CSSProperties = { width: size, height: size, flex: "0 0 auto", borderRadius: "50%" };
  if (!ok || !handle)
    return (
      <div aria-hidden="true" className="display" style={{ ...box, background: "#2B4BFF", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: Math.round(size * 0.4) }}>
        {label}
      </div>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://unavatar.io/${platform}/${encodeURIComponent(handle.replace(/^@/, ""))}?fallback=false`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      style={{ ...box, objectFit: "cover", background: "var(--soft)", display: "block" }}
      onError={() => setOk(false)}
      // The image can fail before React hydrates and attaches onError, so check it on mount too.
      ref={(el) => { if (el && el.complete && el.naturalWidth === 0) setOk(false); }}
    />
  );
}
