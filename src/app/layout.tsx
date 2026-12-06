import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const grotesk = Space_Grotesk({ variable: "--font-grotesk", subsets: ["latin"], weight: ["500", "700"] });
const mono = JetBrains_Mono({ variable: "--font-mono-jb", subsets: ["latin"], weight: ["400", "600"] });

export const metadata: Metadata = {
  title: "Said vs Did",
  description: "They said buy. Here is what their wallet did. Onchain receipts for influencer token calls on Solana. Data by CoinGecko.",
};

// Sets the theme class before paint so dark mode never flashes light.
const themeScript = `try{var v=localStorage.getItem('svd-theme');if(v?v==='dark':matchMedia('(prefers-color-scheme: dark)').matches)document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${grotesk.variable} ${mono.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <SiteHeader />
        {children}
        <footer style={{ borderTop: "1px solid var(--line)", padding: "24px max(5vw,16px)", fontSize: 13, color: "var(--mute)" }}>
          Data provided by <a href="https://www.coingecko.com/en/api">CoinGecko</a> · wallet history by Helius · verdicts state facts only, never labels.
        </footer>
      </body>
    </html>
  );
}
