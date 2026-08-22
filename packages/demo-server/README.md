# @unbundled/demo-server

Servidor Express de ejemplo para probar el flujo x402 de Unbundled contra el programa Anchor desplegado en Devnet (`3AxNSzRxMNrdWARCFyCm5Tq2jzYV5KJdMuFSBGVyQACY`). Paquete privado, no se publica — es tooling de demo, no parte del SDK.

## Setup (una sola vez)

```bash
pnpm --filter @unbundled/demo-server run setup-devnet-demo
```

Gasta SOL real de tu wallet local (`~/.config/solana/id.json`) en Devnet: crea un mint de prueba, token accounts para treasury/recipient/dev-wallet/buyer, mintea tokens de prueba, y registra el recurso `weather-api-v3` (split 80/20, `access_duration` de 60s). Escribe `demo.config.json` con `{ "owner": "<pubkey>" }` (gitignored). Routes live in `src/index.ts`.

El slug es `v3` porque agregar la expiración cambió el layout de las cuentas y Anchor no hace `realloc` fuera de `init`: el `ResourcePDA` de `weather-api-v2` ya no decodifica. Hoy `close_resource` permite cerrar y re-registrar el mismo slug; el demo sigue en `v3` para no romper el recurso ya desplegado.

## Levantar el server

```bash
pnpm --filter @unbundled/demo-server dev
```

- Swagger UI: http://localhost:3000/docs
- OpenAPI spec (importable en Postman vía Import → Link): http://localhost:3000/openapi.json
- Protected routes (declared in `src/index.ts`, listed on discovery):
  - `GET /weather` (slug `weather-api-v3`)
  - `GET /test-weather` (slug `test-weather-api`)
  - `GET /weather-api` (slug `weather-api`)

To add another dummy endpoint: add a `protect("/path", "dashboard-slug")` line and restart. Create the same slug in the dashboard; set endpoint URL to `{PUBLIC_ORIGIN}/path`.

## Probar el flujo completo

**Importante:** Postman y Swagger UI pueden *ver* el 402 y el 200, pero no pueden *pagar* — firmar una transacción Solana no es algo que sepan hacer. Para completar el pago real:

```bash
pnpm --filter @unbundled/demo-server run pay-and-fetch
```

Esto simula lo que hará el futuro paquete `agent/`, y recorre el ciclo de vida completo del acceso:

1. `GET /weather` sin pagar devuelve **402** con `reason: "no_receipt"`.
2. Arma y envía `purchase_resource` con la wallet buyer generada en el setup.
3. Reintenta con el header `X-PAYMENT` y devuelve **200**.
4. Espera ~65s a que venza el acceso, y el mismo header ahora devuelve **402** con `reason: "access_expired"` — apuntando a `renew_access`, no a `purchase_resource`.
5. Envía `renew_access`, que cobra el precio de nuevo con el mismo split y extiende `expires_at`.
6. El mismo header vuelve a devolver **200**, sin haber creado un `ReceiptPDA` nuevo.

Al final imprime `total_purchases` (compradores únicos, queda en 1) y `total_renewals` (sube a 1), que es la diferencia que hace que el ingreso sea recurrente en vez de una sola vez.

### El acceso vence, y eso cambia la verificación

Antes bastaba con que el `ReceiptPDA` existiera. Ahora hay que deserializarlo y comparar `expires_at` contra el reloj, así que la verificación sigue costando **un solo** `getAccountInfo` sin gas, pero deja de ser un simple chequeo de existencia. `expires_at == 0` significa acceso perpetuo (el recurso se registró con `access_duration == 0`), y en ese caso `renew_access` falla a propósito: cobrar sin extender nada sería quedarse con el pago a cambio de nada.

El demo server corre con `clockSkewGraceSeconds: 0` porque el recurso vence en 60s y el default de 120s lo taparía por completo. En producción se deja el default, que existe para no rechazar accesos que on-chain siguen vigentes cuando el reloj del servidor está unos segundos adelantado. Si levantás el server con otro valor, pasale el mismo al script vía `DEMO_GRACE_SECONDS` para que sepa cuánto esperar.
