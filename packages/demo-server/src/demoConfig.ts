import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(__dirname, "..", "demo.config.json");

export interface DemoConfig {
  owner: string;
  resourceSlug: string;
  mint: string;
  /** Segundos de acceso que otorga cada compra/renovación del recurso demo. */
  accessDuration: number;
  buyerKeypairPath: string;
  recipientKeypairPath: string;
}

export function loadDemoConfig(): DemoConfig {
  try {
    const raw = readFileSync(CONFIG_PATH, "utf-8");
    return JSON.parse(raw) as DemoConfig;
  } catch {
    throw new Error(
      `Missing ${CONFIG_PATH}. Run "pnpm --filter @unbundled/demo-server run setup-devnet-demo" first ` +
        "to register a demo resource on Devnet and generate this file.",
    );
  }
}
