# @unbundled/demo-server

Servidor Express de ejemplo para probar el flujo x402 de Unbundled contra el programa Anchor desplegado en Devnet (`3AxNSzRxMNrdWARCFyCm5Tq2jzYV5KJdMuFSBGVyQACY`). Paquete privado, no se publica — es tooling de demo, no parte del SDK.

## Setup (una sola vez)

```bash
pnpm --filter @unbundled/demo-server run setup-devnet-demo
```

Gasta SOL real de tu wallet local (`~/.config/solana/id.json`) en Devnet: crea un mint de prueba, token accounts para treasury/recipient/dev-wallet/buyer, mintea tokens de prueba, y registra el recurso `weather-api` (split 80/20). Escribe `demo.config.json` (gitignored).

## Levantar el server

```bash
pnpm --filter @unbundled/demo-server dev
```

- Swagger UI: http://localhost:3000/docs
- OpenAPI spec (importable en Postman vía Import → Link): http://localhost:3000/openapi.json
- Ruta protegida: `GET http://localhost:3000/weather`

## Probar el flujo completo

**Importante:** Postman y Swagger UI pueden *ver* el 402 y el 200, pero no pueden *pagar* — firmar una transacción Solana no es algo que sepan hacer. Para completar el pago real:

```bash
pnpm --filter @unbundled/demo-server run pay-and-fetch
```

Esto simula lo que hará el futuro paquete `agent/`: pega a `/weather` sin pagar (402), arma y envía `purchase_resource` con la wallet buyer generada en el setup, y reintenta con el header `X-PAYMENT` correcto (200). El header queda impreso al final — podés copiarlo y pegarle a `/weather` con Postman/curl para confirmar que el acceso persiste sin volver a pagar (gracias al `ReceiptPDA`).
