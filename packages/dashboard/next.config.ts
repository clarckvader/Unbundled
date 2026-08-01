import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@20thcenturyboys/unbundled-x402-types",
    "@solana/wallet-adapter-base",
    "@solana/wallet-adapter-react",
    "@solana/wallet-adapter-react-ui",
    "@solana/wallet-adapter-wallets",
  ],
  webpack: (config) => {
    config.externals.push("pino-pretty", "lokijs", "encoding");
    return config;
  },
};

export default nextConfig;
