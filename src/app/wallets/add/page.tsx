import { Suspense } from "react";
import { AddWallet } from "@/components/add-wallet";

export const metadata = { title: "Add a wallet · Said vs Did" };

export default function AddWalletPage({ searchParams }: PageProps<"/wallets/add">) {
  return (
    <div className="pagebg">
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "48px max(5vw,16px) 72px", display: "grid", gap: 24 }}>
        <div>
          <h1 className="display" style={{ margin: 0, fontSize: 48, lineHeight: 1.05, fontWeight: 700 }}>Add a wallet, with its source</h1>
          <p style={{ margin: "12px 0 0", fontSize: 17, color: "var(--mute)", maxWidth: 620 }}>
            A wallet counts for an influencer only with a public link that shows it. Their own post and SNS are checked on the spot; anything else is reviewed by a person first.
          </p>
        </div>
        <Suspense fallback={null}>
          <Form searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/wallets/add">["searchParams"] }) {
  const sp = await searchParams;
  const h = typeof sp.h === "string" ? sp.h.replace(/[^A-Za-z0-9_]/g, "").slice(0, 32) : "";
  return <AddWallet initialHandle={h} />;
}
