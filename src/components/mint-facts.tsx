import { getMintFacts } from "@/lib/mint-facts";

// Read live from the mint account, so it is not part of the hashed receipt.
export async function MintFactsRow({ mint }: { mint: string }) {
  const m = await getMintFacts(mint);
  if (!m) return null;
  return (
    <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", fontSize: 13 }} aria-label="What the token's issuer can do">
      <span style={{ color: "var(--mute)" }}>Token now · {m.program}:</span>
      {m.facts.map((f) => (
        <span
          key={f.label}
          title={f.detail}
          style={{ padding: "2px 8px", borderRadius: 999, border: `1px solid ${f.risk ? "var(--did)" : "var(--line, #ccc)"}`, color: f.risk ? "var(--did)" : "var(--mute)", overflowWrap: "anywhere" }}
        >
          {f.label}
        </span>
      ))}
    </div>
  );
}
