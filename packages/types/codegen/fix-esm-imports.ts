/**
 * Codama emits extensionless relative imports (`./accounts`, `../pdas`).
 * Node ESM requires explicit file URLs (`./accounts/index.js`, `../pdas/index.js`).
 * Rewrite every relative import/export in `src/generated` after codegen.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const generatedRoot = path.join(__dirname, "..", "src", "generated");

const IMPORT_RE =
  /(?<=(?:from|import)\s+["'])(\.[^"']+)(?=["'])|(?<=(?:export\s+\*\s+from)\s+["'])(\.[^"']+)(?=["'])/g;

function listTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listTsFiles(full));
    else if (name.endsWith(".ts")) out.push(full);
  }
  return out;
}

function resolveEsmSpecifier(fromFile: string, specifier: string): string {
  if (!specifier.startsWith(".")) return specifier;
  if (specifier.endsWith(".js") || specifier.endsWith(".json")) return specifier;

  const base = path.resolve(path.dirname(fromFile), specifier);

  if (existsSync(base) && statSync(base).isDirectory()) {
    return `${specifier}/index.js`;
  }
  if (existsSync(`${base}.ts`) || existsSync(`${base}.js`)) {
    return `${specifier}.js`;
  }
  // Fallback: Codama barrels are always directories with index.ts
  if (existsSync(path.join(base, "index.ts"))) {
    return `${specifier}/index.js`;
  }
  return `${specifier}.js`;
}

function rewriteFile(file: string): boolean {
  const source = readFileSync(file, "utf8");
  const next = source.replace(IMPORT_RE, (match) => resolveEsmSpecifier(file, match));
  if (next === source) return false;
  writeFileSync(file, next);
  return true;
}

let changed = 0;
for (const file of listTsFiles(generatedRoot)) {
  if (rewriteFile(file)) changed += 1;
}

console.log(`Fixed ESM imports in ${changed} generated file(s)`);
