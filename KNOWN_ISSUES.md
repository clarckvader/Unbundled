# Known issues

Estado al cierre del MVP de expiración y renovación (2026-07-28). Ordenados por
lo que hay que resolver antes de cobrar en mainnet, no por dificultad.

Los números de línea pueden moverse; cada issue cita también el fragmento
relevante para poder ubicarlo igual.

## Bloqueantes para cobrar de verdad

### 1. Desactivar un recurso corta el acceso a suscriptores que ya pagaron

`packages/core/src/protectResource.ts` devuelve 404 en cuanto ve
`active: false`, antes de leer el `ReceiptPDA`:

```rust
if (!maybeResource.exists || !maybeResource.data.active) {
  return notFound();
}
```

Pero `CLAUDE.md` documenta lo contrario: "si es `false`, el middleware
devuelve 404 en vez de 402; los `ReceiptPDA` ya emitidos siguen siendo
válidos".

Con acceso perpetuo la contradicción era casi teórica. Con suscripciones
pagas, un publisher puede cobrar 30 días, poner `active: false` al día 2 y
cortar el acceso sin refund ni proration (no existe instrucción de cierre ni
devolución).

Arreglo: leer el recibo primero y dejar pasar los vigentes aunque el recurso
esté inactivo; `active: false` debe bloquear compras y renovaciones nuevas,
no accesos ya pagados. Alineado con la intención ya documentada.

### 2. `X-PAYMENT` no tiene firma: el acceso es falsificable

El header es `base64(JSON.stringify({ payer }))` sin ninguna prueba de
posesión de esa clave. Cualquiera que conozca el pubkey de un suscriptor
vigente entra gratis. A precios de centavos nadie se molesta; a precios de
licencia es lo primero que se intenta.

Arreglo: firma sobre un nonce/timestamp emitido en el challenge, verificada
en `protectResource()`. Es también lo que va a resolver `agent/`.

### 3. Upgrade authority en una sola keypair local

La authority del programa es `~/.config/solana/id.json` y el treasury es una
constante hardcodeada (`TREASURY` en `constants.rs`) apuntando a una keypair
de Devnet. Ningún publisher enruta ingresos reales por un programa que una
sola máquina puede reemplazar.

Arreglo: multisig (Squads) en la upgrade authority antes de captar volumen,
y evaluar hacer el treasury gobernable en vez de constante.

## Decidir ahora aunque no se use todavía

### 4. `renew_access` no tiene tope de precio

La instrucción no toma argumentos y lee `resource.price` al ejecutar. Con
renovación manual hay consentimiento, pero queda una carrera: entre que el
comprador lee el challenge y la tx aterriza, el publisher puede subir el
precio.

Severidad baja hoy, **bloqueante para autorrenovación por SPL delegate**:
con un allowance delegado, subir el precio permite vaciar la asignación en
una sola renovación. Si se va hacia ahí, `renew_access` necesita un
argumento `max_price`. Conviene agregarlo mientras el IDL ya está rompiendo
compatibilidad y no hay usuarios reales.

## Footguns que puede disparar un publisher

### 5. Un recipient sin ATA traba el recurso entero

`purchase_resource` / `renew_access` no crean ATAs y validan `owner` y
`mint` de cada token account recibida como `remaining_account`. Si
`update_resource` agrega una wallet sin ATA para el mint, **todas** las
compras y renovaciones empiezan a fallar sin señal visible. Ahora además
mata ingreso recurrente a mitad de ciclo, no solo ventas nuevas.

Arreglo: validar existencia del ATA en el dashboard al agregar un recipient,
o ofrecer crearlo en el mismo flujo.

### 6. Pasar un recurso a perpetuo deja atrapados a los suscriptores existentes

Si un recurso con `access_duration > 0` pasa a `0`, los recibos ya emitidos
conservan su `expires_at` y siguen corriendo hacia el vencimiento, pero
`renew_access` empieza a fallar con `AccessNotRenewable` porque valida
`access_duration != 0` sobre el recurso. Se les vence el acceso y no lo
pueden renovar.

## Deuda conocida, aceptable por ahora

### 7. `total_revenue` es bruto e incluye el fee protocolario

`purchase_resource` / `renew_access` suman `price` completo, del que 250 bps
van al treasury. Un dashboard que muestre ese número como "ingreso del
publisher" está inflándolo 2.5%. Decidir si se expone bruto y neto, o si el
fee se muestra explícito en el UI.

### 8. Sin `close_receipt`: el rent del comprador queda bloqueado

`close_resource` ya existe: el owner cierra el `ResourcePDA` y recupera el
rent. Los `ReceiptPDA` no se cierran con eso — cada uno cuesta 0.00182 SOL
que paga el comprador y nadie puede recuperar. Consecuencia de producto: por
debajo de ~$5 de precio el overhead de rent es una fracción absurda del
ticket. Los ejemplos de precio de $0.05 en los wireframes hay que sacarlos.

Si se re-registra el mismo slug, la dirección del `ResourcePDA` es la misma
(seeds `owner + slug`) y los recibos viejos siguen siendo válidos para el
recurso nuevo. No hay `close_receipt` todavía.

### 9. El recibo no se cachea: un `getAccountInfo` por request

Deliberado — cachear un acceso más allá de su `expires_at` sería servir
acceso vencido. Irrelevante a volumen de MVP; es lo primero que duele al
escalar. El TTL correcto sería `min(45s, expires_at - now)`.

### 10. El challenge hardcodea `network: "solana-devnet"`

`packages/core/src/challenge.ts` no lee `config.network`, así que en
mainnet anunciaría la red equivocada. Arreglo de una línea, pero silencioso
y confundiría a cualquier agente que confíe en ese campo.
