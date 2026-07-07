# @unbundled/x402-solana

SDK open source que combina el protocolo de pagos [x402](https://github.com/coinbase/x402) con un programa Anchor en Solana para resolver dos problemas que x402 no cubre de forma nativa:

1. **Proof-of-purchase persistente on-chain** — un PDA inmutable que registra que una wallet ya pagó por un recurso, consultable sin servidor intermediario.
2. **Revenue split multi-wallet automático** — reparto de ingresos (ej. 80% autor / 20% plataforma) ejecutado dentro de la misma instrucción de compra.

Cliente primario: **agentes de IA autónomos** que firman transacciones programáticamente. Wallets humanas (Phantom, Backpack) son un caso de uso secundario soportado.

> Detalles de arquitectura, convenciones y decisiones de producto viven en [claude.md](./claude.md).

## Estructura del monorepo

```
packages/
  anchor/   # Programa Solana (Rust / Anchor v1)
  next/     # Middleware para Next.js (Edge Runtime) — pendiente
  agent/    # Cliente para agentes de IA — pendiente
  core/     # Tipos compartidos, schemas Zod — pendiente
```

## Requisitos

- Rust + [Solana CLI](https://docs.anza.xyz/cli/install)
- [Anchor CLI](https://www.anchor-lang.com/docs/installation) v1.x (vía `avm`)
- Node.js + pnpm (`corepack enable`)

## Comandos

```bash
pnpm install                 # instala todo el monorepo
pnpm build                   # build de todos los paquetes (Turborepo)
pnpm test                    # tests de todos los paquetes

pnpm --filter anchor build   # build del programa Anchor
pnpm --filter anchor test    # tests del programa Anchor (LiteSVM)

# dentro de packages/anchor
anchor build
anchor test
anchor deploy --provider.cluster devnet
```

## Estado

Proyecto en construcción activa. Ver la sección "Estado actual" en [claude.md](./claude.md) para el detalle de qué existe y qué falta.

## Licencia

Por definir.
