import Link from "next/link";
import { connection } from "next/server";
import { listCallFacts } from "@/lib/db";
import { summarize } from "@/lib/findings";
import { fmtPct } from "@/lib/format";
import { CgCredit } from "@/components/cg-credit";

// Home page headline: one finding a judge or reader can quote, computed live from
// every stored receipt (one per call, demo wallet left out). Hidden until there is
// enough data to say something.

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function HeadlineFinding() {
  await connection(); // live numbers, read at request time
  let f;
  try {
    f = summarize(await listCallFacts());
  } catch {
    return null;
  }
  if (f.scored < 5) return null;
  return (
    <section aria-labelledby="finding" style={{ marginTop: 56, borderTop: "1px solid var(--ink)", paddingTop: 18 }}>
      <p style={{ margin: "0 0 8px", fontSize: 13, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--mute)" }}>What the receipts say so far</p>
      <h2 id="finding" className="display" style={{ margin: 0, fontWeight: 700, fontSize: "clamp(28px,4vw,46px)", lineHeight: 1.08, letterSpacing: "-0.02em", textWrap: "balance", maxWidth: 900 }}>
        <span style={{ color: "var(--did)" }}>{f.down24} of {f.scored}</span> calls left a follower down 24 hours later.
      </h2>
      <p style={{ margin: "14px 0 0", fontSize: 17, maxWidth: "70ch" }}>
        Buying one minute after the post, the median call was {fmtPct(f.median24)} a day later, across those {plural(f.scored, "call")} from {plural(f.scoredCallers, "caller")}.
        {f.sourced > 0 && (
          <> Where we hold the caller&apos;s sourced wallet ({plural(f.sourced, "call")}), they had bought before posting in {f.boughtBefore} and sold within 24 hours in {f.soldWithin24h}.</>
        )}{" "}
        <Link href="/leaderboard">See every caller</Link>
      </p>
      <p style={{ margin: "10px 0 0", fontSize: 13, color: "var(--mute)" }}>
        <CgCredit suffix="wallet history via Helius · updates as receipts are added" />
      </p>
    </section>
  );
}
