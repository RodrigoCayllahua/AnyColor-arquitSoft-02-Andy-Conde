# 06. Sprint 3 – Integración y despliegue

## 1. Integración: pago de citas en modo de prueba (sandbox)

Flujo completo que conecta todos los componentes:

```text
Aplicación web ─► API (NestJS) ─► PostgreSQL (cita y pago)
      │                │
      │                └─► Pasarela de pago (simulada o Mercado Pago de prueba)
      └──── la clienta vuelve a la web ─► la API confirma el pago con la pasarela
```

1. La clienta reserva una cita (bloqueo de 5 min en Redis + guardado en PostgreSQL).
2. En **Mis citas** pulsa **Pagar S/ 35.00**.
3. La API crea el pago (el monto sale del servicio, nunca del navegador) y devuelve la URL de la pasarela.
4. La clienta paga en la pasarela de prueba. **No se cobra dinero real.**
5. Al volver, la API **consulta a la pasarela** el estado real y la cita queda **Pagada**.

### Modos de la pasarela (`PAGOS` en el `.env` de la API)

| Modo | Para qué | Qué se necesita |
|---|---|---|
| `simulado` (por defecto) | Clase y compañeros: botones "Aprobar" o "Rechazar" | Nada |
| `mercadopago` | Mercado Pago real en modo de prueba, con tarjetas de prueba | `MP_ACCESS_TOKEN` de **prueba** |

### Activar Mercado Pago de prueba

1. Crear una cuenta en Mercado Pago Developers (Perú) y una aplicación de tipo **Checkout Pro**.
2. Copiar el **Access Token de prueba** (sección *Credenciales de prueba*).
3. En `tecnologia/anycolor-api/.env`: `PAGOS=mercadopago` y `MP_ACCESS_TOKEN=<token de prueba>`. **Nunca** se sube a GitHub.
4. Pagar con las tarjetas de prueba publicadas por Mercado Pago (titular `APRO` = aprobado, `OTHE` = rechazado).

### Seguridad del pago

| Regla | Dónde |
|---|---|
| Solo la dueña puede pagar su cita (403 si no) | `pagos/aplicacion/pagos.casos-uso.ts` |
| El monto lo fija el servidor desde el servicio | `IniciarPagoCasoUso` |
| Si el monto cobrado no coincide, no se aprueba | `VerificarPagoCasoUso` |
| Una cita no se paga dos veces (índice único en PostgreSQL) | `db/01-esquema.sql` → `un_pago_aprobado_por_cita` |
| El aviso (webhook) no se cree: siempre se consulta a Mercado Pago | `PagosController.aviso` |
| El token de Mercado Pago solo está en `.env` | `.env.example` |

### Endpoints nuevos (también en Swagger, grupo **Pagos**)

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/pagos` | Clienta: inicia el pago de su cita |
| POST | `/pagos/verificar` | Clienta: confirma el estado con la pasarela |
| POST | `/pagos/simulado/{pagoId}` | Clienta, solo en modo simulado |
| POST | `/pagos/webhook` | Público: aviso de Mercado Pago |

Pruebas: 5 unitarias (`src/pagos/pagos.spec.ts`) y 1 e2e del flujo completo.

## 2. Despliegue (plan)

| Componente | Plataforma | Plan |
|---|---|---|
| Aplicación web (Next.js) | Vercel | Gratis |
| API (NestJS en Docker) | Render | Gratis (se duerme tras 15 min sin uso) |
| PostgreSQL | Neon | Gratis |
| Redis | Upstash | Gratis |

El procedimiento paso a paso y las URL públicas se agregan al publicar.
