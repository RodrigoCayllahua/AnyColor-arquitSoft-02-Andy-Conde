# 06. Pago con tarjeta en la web: Mercado Pago Checkout API

## 1. Por qué

Con **Checkout Pro** (`PAGOS=mercadopago`) la clienta sale a la página de Mercado Pago y escribe su correo.
En modo de prueba eso falla con *"No puedes pagar con un e-mail corporativo de Mercado Libre"*.

Con **Checkout API** (`PAGOS=mercadopago_api`):

- la clienta escribe su tarjeta **dentro de AnyColor**, en el **Card Payment Brick** de Mercado Pago;
- el **correo del pagador lo envía la API**: es el de la clienta con sesión iniciada, no se escribe;
- el **monto sale de nuestra base de datos**, nunca del navegador.

## 2. Flujo

```text
Clienta ─► Mis citas: "Pagar" ─► POST /pagos ─► urlPago = /pago/tarjeta?pagoId=...
   │
   ├─► GET /pagos/{pagoId}/tarjeta ─► monto (BD) + correo (sesión)
   ├─► Card Payment Brick (iframes de Mercado Pago) ─► token de un solo uso
   ├─► POST /pagos/{pagoId}/tarjeta { token, payment_method_id, issuer_id, installments, identification }
   │        └─► API ─► POST https://api.mercadopago.com/v1/payments
   │                     transaction_amount = monto de la BD
   │                     payer.email        = correo de la clienta
   │                     external_reference = pagoId
   │                     notification_url   = URL_API_PUBLICA/api/v1/pagos/webhook
   │                     X-Idempotency-Key  = pagoId + huella del token
   └─► /pago/resultado ─► aprobado (código AC-XXXXXX) · rechazado (reintentar) · pendiente
Mercado Pago ─► POST /pagos/webhook ─► la API consulta el pago y lo actualiza (igual que Checkout Pro)
```

| Estado en Mercado Pago | Estado del pago en AnyColor |
|---|---|
| `approved` | `aprobado`: se genera el código y los servicios quedan como *adelantado* |
| `rejected`, `cancelled`, `refunded`, `charged_back` | `rechazado`: se puede reintentar |
| `in_process`, `pending` | `pendiente`: lo confirma el webhook |

## 3. Diseño (Clean Architecture)

| Capa | Archivo | Qué hace |
|---|---|---|
| Dominio | `pagos/dominio/pago.ts` | Puerto `PasarelaPagos` con `pagarConTarjeta?` y `urlFormularioTarjeta?` (opcionales) |
| Aplicación | `pagos/aplicacion/pagos.casos-uso.ts` | `DatosTarjetaCasoUso`, `PagarConTarjetaCasoUso` |
| Infraestructura | `pagos/infraestructura/pasarelas.ts` | Nuevo adaptador `PasarelaMercadoPagoApi` (hereda Checkout Pro) |
| Presentación | `pagos/presentacion/pagos.controller.ts` | `GET` y `POST /pagos/{pagoId}/tarjeta`, validación con class-validator |
| Web | `app/(sitio)/pago/tarjeta/page.tsx` | Card Payment Brick, SDK `https://sdk.mercadopago.com/js/v2`, `locale: es-PE` |

- **Caja (`venta_cobros`) no cambia**: el adaptador nuevo hereda `crearCobro` y `consultar` de Checkout Pro, así que el QR de caja sigue funcionando.
- La **pasarela simulada** también implementa `pagarConTarjeta` (token `rechazada` = rechazado), para la prueba e2e sin Mercado Pago.
- La **CSP** de la web (`next.config.ts`) permite solo los dominios oficiales de Mercado Pago.

## 4. Seguridad

| Regla | Dónde |
|---|---|
| El monto nunca viene del cliente (enviar `transaction_amount` da 400) | `PagoTarjetaDto` + `forbidNonWhitelisted` |
| El correo del pagador es el de la sesión | `RepositorioPagos.correoCliente` |
| Solo la dueña paga (403), no se paga dos veces (400) | `pagoParaTarjeta` |
| El token de tarjeta no se guarda ni se registra; la clave de idempotencia usa su huella SHA-256 | `PasarelaMercadoPagoApi` |
| Si el monto cobrado no coincide, no se aprueba | `aplicarResultado` |
| Los datos de la tarjeta nunca pasan por nuestro código (iframes de Mercado Pago) | Card Payment Brick |

## 5. Variables nuevas

| Dónde | Variable | Valor |
|---|---|---|
| Render (API) | `PAGOS` | `mercadopago_api` (ya está en `render.yaml`) |
| Render (API) | `MP_ACCESS_TOKEN` | Access Token de la aplicación *AnyColor Checkout API* (secreto) |
| Render (API) | `URL_API_PUBLICA` | `https://anycolor-api.onrender.com` (para `notification_url`) |
| Render (API) | `MP_CORREO_PAGADOR` | Opcional: correo de un **comprador de prueba**. Con la cuenta vendedora de prueba, Mercado Pago rechaza pagadores con correos de cuentas reales (código 2034) |
| Vercel (web) | `NEXT_PUBLIC_MP_PUBLIC_KEY` | Public Key de la misma aplicación (es pública, pero no va en el código) |

> Se usa la cuenta **vendedora de prueba** de Mercado Pago. Sus credenciales empiezan con `APP_USR-`
> aunque digan "producción": como la cuenta es de prueba, no se cobra dinero real.
> Las variables `NEXT_PUBLIC_*` se fijan al compilar: después de crearla en Vercel hay que **volver a desplegar**.

## 6. Pruebas

- Unitarias: `src/pagos/pagos.spec.ts` (casos de uso) y `src/pagos/infraestructura/pasarelas.spec.ts`
  (adaptador con `fetch` simulado: aprobado, rechazado, en revisión, datos inválidos y error de red).
- e2e: `test/api.e2e-spec.ts` → *pago con tarjeta (Checkout API) con la pasarela simulada*.
- Manual (Perú): Mastercard `5031 7557 3453 0604`, vencimiento `11/30`, CVV `123`, DNI `123456789`.
  Titular `APRO` = aprobado, titular `OTHE` = rechazado.
