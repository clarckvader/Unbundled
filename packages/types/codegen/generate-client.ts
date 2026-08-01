import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rootNodeFromAnchor, type AnchorIdl } from "@codama/nodes-from-anchor";
import { renderVisitor as renderJavaScriptVisitor } from "@codama/renderers-js";
import { createFromRoot } from "codama";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.join(__dirname, "..");

const idlPath = path.join(
  packageRoot,
  "..",
  "anchor",
  "target",
  "idl",
  "x402_solana.json",
);
const anchorIdl = JSON.parse(readFileSync(idlPath, "utf-8")) as AnchorIdl;

const codama = createFromRoot(rootNodeFromAnchor(anchorIdl));

await codama.accept(
  renderJavaScriptVisitor(path.join(packageRoot, "src", "generated"), {
    deleteFolderBeforeRendering: true,
    formatCode: true,
  }),
);

// Node ESM cannot resolve extensionless / directory imports from Codama output.
await import("./fix-esm-imports.ts");

console.log("Codama client generated at src/generated");
