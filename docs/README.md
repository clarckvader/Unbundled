# Unbundled docs (Mintlify)

Markdown/MDX source for the builder documentation site.

## Local preview

```bash
npm i -g mint
cd docs
mint dev
```

## Deploy

1. Create a project at [app.mintlify.com](https://app.mintlify.com) and connect `clarckvader/Unbundled`.
2. Git Settings → enable monorepo / subdirectory → path `/docs` (no trailing slash).
3. Push to `main`; Mintlify redeploys from this folder.
4. Put the resulting URL into `NEXT_PUBLIC_DOCS_URL` on the landing Render service.
