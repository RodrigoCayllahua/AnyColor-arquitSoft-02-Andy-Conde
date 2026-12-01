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
| `mercadopago` | Mercado Pago **Checkout Pro**: redirige a la página de Mercado Pago | `MP_ACCESS_TOKEN` de **prueba** |
| `mercadopago_api` | Mercado Pago **Checkout API**: la tarjeta se escribe en nuestra web (Card Payment Brick) | `MP_ACCESS_TOKEN` en la API y `NEXT_PUBLIC_MP_PUBLIC_KEY` en la web. Ver [06-checkout-api-mercadopago.md](06-checkout-api-mercadopago.md) |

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
| GET | `/pagos/{pagoId}/tarjeta` | Clienta: monto y correo para el formulario de tarjeta (Checkout API) |
| POST | `/pagos/{pagoId}/tarjeta` | Clienta: cobra con el token del Card Payment Brick (Checkout API) |
| POST | `/pagos/webhook` | Público: aviso de Mercado Pago |

Pruebas: 5 unitarias (`src/pagos/pagos.spec.ts`) y 1 e2e del flujo completo.

## 2. Despliegue

### URL públicas

| Componente | Dirección |
|---|---|
| **Aplicación web** | https://anycolor-salon.vercel.app |
| **API REST** | https://anycolor-api.onrender.com/api/v1 |
| **Swagger (documentación)** | https://anycolor-api.onrender.com/api/docs |

### Plataformas y componentes desplegados

| Componente | Plataforma | Servicio | Región | Plan |
|---|---|---|---|---|
| Aplicación web (Next.js) | Vercel | Proyecto `anycolor-salon` | Global (CDN) | Hobby, gratis |
| API REST (NestJS en Docker) | Render | Web Service `anycolor-api` | Ohio (EE. UU.) | Free |
| Redis 7 (bloqueos, caché, límites) | Render | Key Value `anycolor-redis` | Ohio | Free |
| PostgreSQL 16 | Neon | Proyecto `anycolor` | AWS us-east-2 (Ohio) | Free |

```text
Clienta (celular) ──HTTPS──► Vercel: aplicación web
                                 │ fetch + JWT
                                 ▼
                         Render: API NestJS ──► Render: Redis
                                 │
                                 ▼
                         Neon: PostgreSQL
```

API y base de datos están en la misma región (Ohio) para responder más rápido. En el plan gratis, la API se duerme tras 15 minutos sin uso y la primera visita tarda unos 50 segundos.

### Diagrama de despliegue

![Diagrama de despliegue de AnyColor Salón](../../img/despliegue-sprint3.png)

> Fuente editable: [`img/fuentes/despliegue-sprint3.drawio`](../../img/fuentes/despliegue-sprint3.drawio). Los niveles C4 actualizados están en [04-modelo-c4](../04-modelo-c4/README.md).

### Procedimiento de despliegue

1. **Base de datos (Neon):** crear el proyecto `anycolor`, copiar la cadena de conexión y crear las tablas desde la PC:
   ```powershell
   $env:DATABASE_URL='<cadena de Neon>'; npm run db:iniciar; Remove-Item Env:DATABASE_URL
   ```
2. **API y Redis (Render):** *New → Blueprint* con este repositorio. Render lee [`render.yaml`](../../render.yaml), construye el `Dockerfile` y crea Redis. En el panel se escriben `DATABASE_URL`, `URL_FRONTEND`, `URL_WEB` y `URL_API_PUBLICA`. `JWT_SECRETO` lo genera Render.
3. **Web (Vercel):** importar el repositorio, *Root Directory* = `tecnologia/anycolor-web` y variable `NEXT_PUBLIC_API_URL=https://anycolor-api.onrender.com/api/v1`. Dominio: `anycolor-salon.vercel.app`.

### Integración continua y despliegue continuo

- Cada `push` a `main` ejecuta GitHub Actions (lint, pruebas, cobertura, auditoría de dependencias).
- Render y Vercel vuelven a desplegar automáticamente la última versión de `main`.
- Los secretos (cadena de Neon, `JWT_SECRETO`, token de Mercado Pago) solo están en los paneles de Render y Vercel, nunca en GitHub.

### Usuarias de prueba

Clave `AnyColor2026`: `ana@correo.com`, `bea@correo.com` (clientas) y `linda@anycolor.pe` (administradora de la sede Surco).

## 3. Documentos de la fase 1

| Documento | Contenido |
|---|---|
| [02 · API de gestión](02-api-gestion.md) | Contrato de la gestión del salón del sprint 3 |
| [03 · API de reservas](03-api-fase1-reservas.md) | Reservas con varios servicios, tiempo real (SSE) y agenda conectada |
| [04 · API de gestión de la fase 1](04-api-fase1-gestion.md) | Ventas, caja, personal, clientas, asistencia y reportes |
| [05 · Especificaciones SDD de la fase 1](05-especificaciones-sdd-fase1.md) | SPEC-07 a SPEC-13 con criterios Dado / Cuando / Entonces |
