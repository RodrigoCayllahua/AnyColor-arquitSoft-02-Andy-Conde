# Nivel 2 · Diagrama de contenedores

> **Proyecto:** AnyColor Salón
> **Modelo:** C4 · Nivel 2 de 4 · **Versión:** 4.0 (Sprint 3, arquitectura desplegada)

---

## 1. Objetivo

Abrir la caja «AnyColor Salón» del nivel 1 y mostrar los **contenedores** que la forman: las aplicaciones y almacenes de datos que se ejecutan por separado, la tecnología de cada uno y cómo se comunican.

| Aspecto | Descripción |
|---|---|
| Pregunta que responde | ¿De qué piezas ejecutables se compone el sistema y con qué tecnología? |
| Audiencia | Arquitectos, desarrolladores, operaciones |
| Qué es un contenedor | Algo que se ejecuta o almacena datos de forma independiente: una aplicación web, una API, una base de datos (no es lo mismo que un contenedor Docker) |
| Nivel anterior | [Nivel1-DiagramadeContextodelSistema.md](Nivel1-DiagramadeContextodelSistema.md) |
| Siguiente nivel | [Nivel3-Diagrama-de-Componentes.md](Nivel3-Diagrama-de-Componentes.md) |

---

## 2. Diagrama

![Diagrama de contenedores de AnyColor Salón](../../img/nivel2-contenedores.png)

> Archivo editable: [`img/fuentes/nivel2-contenedores.drawio`](../../img/fuentes/nivel2-contenedores.drawio)

---

## 3. Qué cambió respecto al sprint 1

- Se retiraron los **workers (BullMQ)**, la **réplica de lectura** y el **almacenamiento de objetos**: no se implementaron.
- Redis cumple tres funciones: bloqueo de 5 minutos, caché del catálogo y contadores del límite de peticiones.
- Cada contenedor tiene ya su plataforma real: Vercel, Render y Neon.
- El frontend usa Next.js 15 y la API se empaqueta en Docker.

---

## 4. Contenedores

| Contenedor | Tecnología | Plataforma | Responsabilidad |
|---|---|---|---|
| **Aplicación web** | Next.js 15 · React | Vercel (CDN global) | Sitio de clientas y sistema de gestión por módulos |
| **API AnyColor** | NestJS · Docker | Render, Web Service (Ohio) | API REST con Swagger en `/api/docs`; monolito modular con Clean Architecture (Auth, Catálogo, Citas, Pagos, Ventas, Inventario, Reportes, Personal, Auditoría); JWT + RBAC por sede y rate limiting |
| **Redis** | Redis 7 | Render Key Value (Ohio) | Bloqueo de 5 min con `SET NX`, caché del catálogo y contadores de límite; no es fuente de verdad |
| **PostgreSQL** | PostgreSQL 16 | Neon, AWS us-east-2 | Una sola base con filas por `sede_id`; `EXCLUDE` anti-cruces y `stock >= 0` |

### Relaciones

| Origen | Destino | Descripción | Protocolo |
|---|---|---|---|
| Clienta y personal | Aplicación web | Usan la aplicación desde el navegador | HTTPS |
| Aplicación web | API AnyColor | Llama a la API | HTTPS/JSON + JWT |
| API AnyColor | PostgreSQL | Lee y escribe | SQL sobre TCP con SSL |
| API AnyColor | Redis | Bloquea, cachea y limita | TCP |
| API AnyColor | Pasarela de pagos | Crea el pago y recibe el aviso (webhook) | HTTPS/REST |
| Aplicación web | WhatsApp y Google Maps | Enlaces de contacto y ubicación | HTTPS |

Vista de despliegue: [diagrama de despliegue](../06-sprint3-integracion-despliegue/README.md#diagrama-de-despliegue).

---

## 5. Decisiones arquitectónicas reflejadas

| Decisión | Alternativa descartada | Motivo | ADR |
|---|---|---|---|
| Un único contenedor de backend (monolito modular) | Microservicios | Venta, inventario, caja y comisión necesitan transacción local; equipo pequeño | ADR-001 |
| API sin estado replicada | Sesión en memoria del servidor | Permite agregar instancias en campañas (DA02) | ADR-001, ADR-005 |
| Frontend separado (aplicación web + API REST) | Páginas generadas en el servidor | Frontend y backend evolucionan y se despliegan por separado | ADR-010 |
| PostgreSQL como fuente de verdad | Base de datos NoSQL | Citas, ventas, caja y stock necesitan transacciones y la restricción `EXCLUDE` | ADR-003 |
| Redis para bloqueos y caché | Bloquear solo en la base de datos | `SET NX PX` es atómico y rápido; reduce la contención en PostgreSQL | ADR-004 |

---

## 6. Seguridad entre contenedores

| Comunicación | Medida |
|---|---|
| Navegador → aplicación web y API | HTTPS/TLS |
| Aplicación web → API | Token JWT con rol y `sedeId` en cada petición; CORS limitado a la URL de la web |
| API → PostgreSQL | Conexión con SSL (`sslmode=require`); cadena de conexión solo en variables de entorno de Render |
| API → Redis | Solo accesible desde los servicios de Render |
| API → pasarela | Token de pagos solo en el servidor; el monto lo fija la API |
