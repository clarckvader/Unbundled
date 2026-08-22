import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  mountUnbundledDiscovery,
  withX402,
} from "@20thcenturyboys/unbundled-x402-express";
import express from "express";
import swaggerUi from "swagger-ui-express";
import { loadDemoConfig } from "./demoConfig.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const openapi = JSON.parse(readFileSync(path.join(__dirname, "..", "openapi.json"), "utf-8"));

const { owner } = loadDemoConfig();
const PORT = Number(process.env.PORT ?? 3000);
const PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN ?? `http://localhost:${PORT}`;

const app = express();

app.get("/openapi.json", (_req, res) => res.json(openapi));
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openapi));

function dummy(slug: string, route: string) {
  return (_req: express.Request, res: express.Response) => {
    res.json({ ok: true, slug, path: route, forecast: "sunny", tempC: 24 });
  };
}

function protect(route: string, slug: string) {
  app.get(route, withX402({ resource: slug, owner }, { path: route }), dummy(slug, route));
}

// Declare routes here. Discovery lists only these.
// Dashboard: create a ResourcePDA with the same slug, endpoint = PUBLIC_ORIGIN + path.
protect("/weather", "weather-api-v3");
protect("/test-weather", "test-weather-api");
protect("/weather-api", "weather-api");

mountUnbundledDiscovery(app, { origin: PUBLIC_ORIGIN });

app.listen(PORT, () => {
  console.log(`Demo server  http://localhost:${PORT}`);
  console.log(`Swagger      http://localhost:${PORT}/docs`);
  console.log(`Discovery    ${PUBLIC_ORIGIN}/.well-known/unbundled.json`);
});
