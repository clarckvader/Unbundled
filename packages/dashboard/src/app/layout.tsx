import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { WalletProviders } from "@/components/wallet/wallet-providers";
import { AppHeader } from "@/components/wallet/app-header";
import { WrongNetworkBanner } from "@/components/wallet/wrong-network-banner";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Unbundled Dashboard",
  description: "Manage on-chain x402 resources — no backend, wallet is login.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} min-h-screen font-sans`}>
        <WalletProviders>
          <WrongNetworkBanner />
          <AppHeader />
          <main>{children}</main>
          <Toaster richColors position="bottom-right" />
        </WalletProviders>
      </body>
    </html>
  );
}
