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
const openapiSpec = JSON.parse(readFileSync(path.join(__dirname, "..", "openapi.json"), "utf-8"));

const demoConfig = loadDemoConfig();
const PORT = Number(process.env.PORT ?? 3000);
const PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN ?? `http://localhost:${PORT}`;

const app = express();

app.get("/openapi.json", (_req, res) => res.json(openapiSpec));
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openapiSpec));

const weatherPath = "/weather";
app.get(
  weatherPath,
  withX402(
    {
      resource: demoConfig.resourceSlug,
      owner: demoConfig.owner,
      // El recurso de la demo vence en 60s para poder mostrar el ciclo completo
      // en una corrida, así que el grace period de 120s por defecto lo taparía
      // por completo. En producción se deja el default.
      clockSkewGraceSeconds: 0,
    },
    { path: weatherPath },
  ),
  (_req, res) => {
    res.json({ forecast: "sunny", tempC: 24 });
  },
);

const attestationSignature = process.env.UNBUNDLED_ATTESTATION_SIGNATURE;
const attestationSignedAt = process.env.UNBUNDLED_ATTESTATION_SIGNED_AT;
mountUnbundledDiscovery(app, {
  origin: PUBLIC_ORIGIN,
  attestation:
    attestationSignature && attestationSignedAt
      ? {
          owner: demoConfig.owner,
          signature: attestationSignature,
          signedAt: Number(attestationSignedAt),
        }
      : undefined,
});

app.listen(PORT, () => {
  console.log(`Unbundled demo server listening on http://localhost:${PORT}`);
  console.log(`Swagger UI:   http://localhost:${PORT}/docs`);
  console.log(`OpenAPI spec: http://localhost:${PORT}/openapi.json`);
  console.log(`Protected route: GET http://localhost:${PORT}/weather`);
  console.log(`Discovery:       GET ${PUBLIC_ORIGIN}/.well-known/unbundled.json`);
});
