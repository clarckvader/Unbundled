import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(__dirname, "..", "demo.config.json");

export type DemoConfig = {
  /** Wallet whose ResourcePDAs this server looks up (must match dashboard Phantom). */
  owner: string;
};

export function loadDemoConfig(): DemoConfig {
  try {
    const parsed = JSON.parse(readFileSync(CONFIG_PATH, "utf-8")) as Partial<DemoConfig>;
    const owner = parsed.owner?.trim();
    if (!owner) {
      throw new Error(`${CONFIG_PATH} must contain { "owner": "<publisher pubkey>" }.`);
    }
    return { owner };
  } catch (error) {
    if (error instanceof Error && error.message.includes("must contain")) {
      throw error;
    }
    throw new Error(
      `Missing ${CONFIG_PATH}. Set { "owner": "<your Phantom pubkey>" } ` +
        "or run setup-devnet-demo to write one.",
    );
  }
}
