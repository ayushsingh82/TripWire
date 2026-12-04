import type { Metadata } from "next";
import { Inter_Tight } from "next/font/google";
import "./globals.css";

const interTight = Inter_Tight({ subsets: ["latin"], variable: "--font-inter-tight", display: "swap" });

const DESCRIPTION =
  "Agents get wallets, but a prompt is not a guardrail. Tripwire puts TapeOut circuits on X Layer in front of the money: they decide, and the rule author earns per check.";

export const metadata: Metadata = {
  title: "Tripwire: onchain guardrails for AI agents",
  description: DESCRIPTION,
  openGraph: { title: "Tripwire: onchain guardrails for AI agents", description: DESCRIPTION, siteName: "Tripwire", type: "website" },
  twitter: { card: "summary", title: "Tripwire: onchain guardrails for AI agents", description: DESCRIPTION },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={interTight.variable}>
      <body>{children}</body>
    </html>
  );
}
