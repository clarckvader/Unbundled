# @unbundled/landing

Marketing site for Unbundled (builders-first). Next.js App Router, no backend.

## Dev

```bash
# from monorepo root
cp packages/landing/.env.example packages/landing/.env.local
pnpm --filter @unbundled/landing dev
```

Open http://localhost:3000

| Env | Purpose |
|---|---|
| `NEXT_PUBLIC_DOCS_URL` | Mintlify docs URL |
| `NEXT_PUBLIC_DASHBOARD_URL` | Publisher dashboard |
| `NEXT_PUBLIC_GITHUB_URL` | GitHub repo |

## Deploy (Render)

See root `render.yaml` service `unbundled-landing`. Set the env vars above before the first build (`NEXT_PUBLIC_*` is inlined at build time).
