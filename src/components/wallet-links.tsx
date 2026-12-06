// "Open in Phantom / Solflare" links for phones with no injected wallet.
export function WalletLinks({ links }: { links: { name: string; href: string }[] }) {
  if (!links.length) return null;
  return (
    <span style={{ display: "flex", gap: 12, marginTop: 6 }}>
      {links.map((l) => (
        <a key={l.name} href={l.href} style={{ color: "inherit", fontWeight: 600, textDecoration: "underline" }}>Open in {l.name}</a>
      ))}
    </span>
  );
}
