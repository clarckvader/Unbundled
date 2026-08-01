# @unbundled/dashboard

Publisher dashboard for Unbundled. Next.js App Router frontend with **no backend**:
login = connect Phantom or Backpack; resources are listed and updated via Solana RPC
and signed transactions (`register_resource` / `update_resource`).

## Setup

```bash
# from monorepo root
pnpm install
cp packages/dashboard/.env.example packages/dashboard/.env.local
pnpm --filter @20thcenturyboys/unbundled-x402-types build
pnpm --filter @unbundled/dashboard dev
```

Open http://localhost:3001

Env:

- `NEXT_PUBLIC_NETWORK` — `devnet` (default) or `mainnet-beta`
- `NEXT_PUBLIC_RPC_URL` — RPC endpoint
- `NEXT_PUBLIC_USDC_MINT` — optional override (defaults to Circle USDC on Devnet)

## Deploy on Render

Repo root includes [`render.yaml`](../../render.yaml). The dashboard is **not** on `origin/main` until you commit and push it.

1. Commit and push `packages/dashboard`, `render.yaml`, and related monorepo changes to GitHub (`clarckvader/Unbundled`).
2. In [Render](https://dashboard.render.com): **New → Blueprint** → select the repo (uses `render.yaml`), **or** **New → Web Service**:
   - **Runtime:** Node
   - **Build command:**  
     `corepack enable && pnpm install --frozen-lockfile && pnpm --filter @20thcenturyboys/unbundled-x402-types build && pnpm --filter @unbundled/dashboard build`
   - **Start command:**  
     `pnpm --filter @unbundled/dashboard start`
   - **Instance:** Free is fine for Devnet demos (spins down when idle)
3. Set env vars (Blueprint already sets defaults):

| Key | Example |
|---|---|
| `NODE_VERSION` | `24` |
| `NEXT_PUBLIC_NETWORK` | `devnet` |
| `NEXT_PUBLIC_RPC_URL` | `https://api.devnet.solana.com` |

`NEXT_PUBLIC_*` is inlined at **build** time — change them and trigger a redeploy.

4. After deploy, open the `*.onrender.com` URL, set your wallet to **Devnet**, connect Phantom/Backpack.

Public RPC can rate-limit; if listings fail, point `NEXT_PUBLIC_RPC_URL` at a dedicated Devnet RPC (Helius, etc.) and redeploy.

## What it does

1. Connect wallet (no account / no Clerk)
2. List your `ResourcePDA`s via `getProgramAccounts` + `memcmp` at offset 8
3. Register a resource (slug, mint, price, access duration, endpoint URL, revenue split)
4. Edit price / active / duration / endpoint / split
5. Warn and offer to create ATAs when a recipient is missing one (purchases fail otherwise)
6. Transaction UX: awaiting signature → confirming → success / rejected / failed

## Notes

- Layout follows the Unbundled wireframes (top bar); UI primitives are Shadcn-style.
- Copy deliberately avoids “proxy” and “per-request”: access is duration-based on-chain.
- Protocol fee (2.5%) is shown in the split editor; `total_revenue` is gross.
- Pausing a resource (`active = false`) blocks new purchases on-chain; see `KNOWN_ISSUES.md` #1 for middleware behavior on existing receipts.
