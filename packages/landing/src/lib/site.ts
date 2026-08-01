export const site = {
  docsUrl: process.env.NEXT_PUBLIC_DOCS_URL ?? "https://unbundled.mintlify.app",
  dashboardUrl:
    process.env.NEXT_PUBLIC_DASHBOARD_URL ??
    "https://unbundled-dashboard.onrender.com",
  githubUrl:
    process.env.NEXT_PUBLIC_GITHUB_URL ??
    "https://github.com/clarckvader/Unbundled",
  programId: "3AxNSzRxMNrdWARCFyCm5Tq2jzYV5KJdMuFSBGVyQACY",
  npmExpress: "@20thcenturyboys/unbundled-x402-express",
  npmCore: "@20thcenturyboys/unbundled-x402-core",
  npmTypes: "@20thcenturyboys/unbundled-x402-types",
} as const;
