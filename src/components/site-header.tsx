"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useSyncExternalStore } from "react";
import { ConnectWallet } from "./connect-wallet";

function subscribe(cb: () => void) {
  const o = new MutationObserver(cb);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => o.disconnect();
}
const isDark = () => document.documentElement.classList.contains("dark");

export function SiteHeader() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const toggle = () => {
    const d = !isDark();
    document.documentElement.classList.toggle("dark", d);
    try { localStorage.setItem("svd-theme", d ? "dark" : "light"); } catch {}
  };
  return (
    <header className="hdr" style={{ borderBottom: "1px solid var(--line)" }}>
      <Link href="/" className="hdr-logo" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "var(--ink)" }}>
        <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><rect x="2" y="2" width="24" height="24" rx="6" style={{ fill: "var(--ink)" }} /><path d="M8 11h7M8 17h12" style={{ stroke: "var(--surface)" }} strokeWidth="2.4" strokeLinecap="round" /><circle cx="20" cy="11" r="2.2" fill="#FF6A13" /></svg>
        <span className="display" style={{ fontWeight: 700, fontSize: 20 }}>Said vs Did</span>
      </Link>
      <nav aria-label="Main" className="hdr-links">
        <Suspense fallback={<NavLinks path={null} />}>
          <ActiveNav />
        </Suspense>
      </nav>
      <div className="hdr-tools">
        <button type="button" className="lift" onClick={toggle} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} aria-pressed={dark} style={{ width: 44, height: 44, flex: "0 0 auto", borderRadius: 10, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--ink)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
          {dark ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" /></svg>
          )}
        </button>
        <ConnectWallet />
      </div>
    </header>
  );
}

const nav = [
  { href: "/", label: "Check a call" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/scorecards", label: "Scorecards" },
];

// The pathname is request data on dynamic routes, so the active state streams in.
function ActiveNav() {
  return <NavLinks path={usePathname()} />;
}

function NavLinks({ path }: { path: string | null }) {
  return (
    <>
        {nav.map((n) => {
          const on = path != null && (n.href === "/" ? path === "/" || path.startsWith("/receipt") || path.startsWith("/r/") : path.startsWith(n.href));
          // Each board draws its active tab a little differently: the story keeps it quiet
          // (ink, no fill), scorecards fill with --line, the rest with --soft.
          const story = path != null && /^\/r\/[^/]+\/story/.test(path);
          const fill = !on || story ? "transparent" : n.href === "/scorecards" ? "var(--line)" : "var(--soft)";
          return (
            <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className="hdr-link" style={{ borderRadius: 8, textDecoration: "none", whiteSpace: "nowrap", color: on ? "var(--ink)" : "var(--mute)", fontWeight: on && !story ? 600 : 400, background: fill }}>
              {n.label}
            </Link>
          );
        })}
    </>
  );
}
