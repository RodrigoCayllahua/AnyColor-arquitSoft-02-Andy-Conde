# AnyColor Salón – Arquitectura de Software

[![CI](https://github.com/RodrigoCayllahua/AnyColor-arquitSoft-02-Andy-Conde/actions/workflows/ci.yml/badge.svg)](https://github.com/RodrigoCayllahua/AnyColor-arquitSoft-02-Andy-Conde/actions/workflows/ci.yml)

| | |
|---|---|
| **Curso** | IS-488 Arquitectura de Software |
| **Estudiante** | Conde Cayllahua, Andy Rodrigo |
| **Docente** | Ing. Lizbeth Jaico Quispe |
| **Proyecto** | Sistema Web Multisede para la Gestión Operativa, Reserva Concurrente de Citas y Control de Ventas en Salones de Belleza |
| **Periodo** | 2026-II · Primer sprint (arquitectura) y segundo sprint (implementación) |

> **Demo en línea:** [anycolor-salon.vercel.app](https://anycolor-salon.vercel.app) · API: [anycolor-api.onrender.com/api/docs](https://anycolor-api.onrender.com/api/docs)

AnyColor Salón es un sistema web para cadenas de salones de belleza con varias sedes. Hoy esos salones agendan por WhatsApp y cuadernos; el sistema centraliza **citas, caja (POS), inventario, personal con comisiones y reportes**. Su reto principal es **evitar cruces de horario** cuando muchas clientas reservan a la vez.

---

## ¿Dónde encuentro…?

| Busco | Documento |
|---|---|
| El problema del negocio | [00 · Necesidad del negocio](docs/01-analisis-de-sistema/00-necesidad-del-negocio.md) |
| Los actores (usuarios y sistemas externos) | [01 · Actores](docs/01-analisis-de-sistema/01-actores.md) |
| Las historias de usuario (HU01 a HU40, con las de fase 2) | [02 · Historias de usuario](docs/01-analisis-de-sistema/02-historias-del-usuario.md) |
| Los requisitos funcionales (RF01 a RF52) | [03 · Requisitos funcionales](docs/01-analisis-de-sistema/03-requisitos-funcionales.md) |
| **Los atributos de calidad** | [04 · Atributos de calidad](docs/01-analisis-de-sistema/04-atributos-de-calidad.md) |
| **Los atributos de calidad medibles (escenarios)** | [08 · Escenarios de atributos de calidad](docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md) |
| Las restricciones | [05 · Restricciones](docs/01-analisis-de-sistema/05-restricciones.md) |
| Los drivers arquitectónicos | [06 · Drivers arquitectónicos](docs/01-analisis-de-sistema/06-driver-arquitectonicos.md) |
| Las decisiones (ADR) | [07 · Decisiones arquitectónicas](docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) |
| Los módulos del sistema | [Componentes arquitectónicos](docs/02-arquitectura-software/componentes-arquitectonicos.md) · [C4 nivel 3](docs/04-modelo-c4/Nivel3-Diagrama-de-Componentes.md) |
| Cómo se manejan las citas sin cruces | [Diseño interno del módulo Citas](docs/03-diseño-de-software/diseño-interno/diseño-interno-de-modulos.md) · [C4 nivel 4](docs/04-modelo-c4/Nivel4-DiagramadeCodigo.md) |
| El estilo arquitectónico | [Estilo: monolito modular + aplicación web](docs/02-arquitectura-software/estilo-arquitectonico.md) |
| El enfoque arquitectónico | [Enfoque: Clean Architecture](docs/02-arquitectura-software/enfoque-arquitectonico.md) |
| Los patrones y principios SOLID | [Patrones](docs/03-diseño-de-software/diseño-interno/patrones-de-diseño.md) · [SOLID](docs/03-diseño-de-software/diseño-interno/principios-de-diseño.md) |
| El modelo C4 | [Nivel 1](docs/04-modelo-c4/Nivel1-DiagramadeContextodelSistema.md) · [Nivel 2](docs/04-modelo-c4/Nivel2-DiagramadeContenedores.md) · [Nivel 3](docs/04-modelo-c4/Nivel3-Diagrama-de-Componentes.md) · [Nivel 4](docs/04-modelo-c4/Nivel4-DiagramadeCodigo.md) |
| **Sprint 2: resumen de la implementación** | [05 · Implementación](docs/05-implementacion-sprint2/README.md) |
| Especificaciones SDD (criterios de aceptación y tareas) | [01 · Especificaciones SDD](docs/05-implementacion-sprint2/01-especificaciones-sdd.md) |
| Los endpoints REST y Swagger | [02 · API REST y Swagger](docs/05-implementacion-sprint2/02-api-rest-swagger.md) · al ejecutarlo en tu PC: `http://localhost:3001/api/docs` |
| Base de datos y caché | [03 · Base de datos y caché](docs/05-implementacion-sprint2/03-base-de-datos-y-cache.md) |
| Pruebas, cobertura y CI | [04 · Pruebas y cobertura](docs/05-implementacion-sprint2/04-pruebas-y-cobertura.md) · [ci.yml](.github/workflows/ci.yml) |
| **Validación de atributos de calidad (k6, Postman)** | [05 · Validación](docs/05-implementacion-sprint2/05-validacion-atributos-calidad.md) · [resultados](tecnologia/anycolor-api/pruebas-carga/resultados/) |
| Cómo ejecutar el sistema | [06 · Cómo ejecutar](docs/05-implementacion-sprint2/06-como-ejecutar.md) |
| **Sprint 3: pagos sandbox y despliegue** | [06 · Integración y despliegue](docs/06-sprint3-integracion-despliegue/README.md) |
| **Fase 1: reservas con varios servicios y tiempo real (contrato)** | [03 · API de reservas](docs/06-sprint3-integracion-despliegue/03-api-fase1-reservas.md) |
| **Fase 1: ventas, caja, personal, clientas, asistencia y reportes (contrato)** | [04 · API de gestión](docs/06-sprint3-integracion-despliegue/04-api-fase1-gestion.md) |
| **Fase 1: especificaciones SDD (SPEC-07 a SPEC-13)** | [05 · SDD de la fase 1](docs/06-sprint3-integracion-despliegue/05-especificaciones-sdd-fase1.md) |
| La propuesta v4 y su historial de versiones | [propuesta/](propuesta/) · [Historial](propuesta/HISTORIAL-VERSIONES.md) |
| **La seguridad (OWASP, rate limiting, secretos)** | [07 · Auditoría de seguridad](docs/05-implementacion-sprint2/07-seguridad.md) |
| El backend (API NestJS) | [tecnologia/anycolor-api](tecnologia/anycolor-api/) |
| La aplicación web (Next.js) | [tecnologia/anycolor-web](tecnologia/anycolor-web/) |
| El núcleo del sprint 1 | [tecnologia/anycolor-core](tecnologia/anycolor-core/) |
| La propuesta (Word) | [propuesta/](propuesta/) |
| La presentación | [presentacion/](presentacion/) |

---

## Arquitectura en una mirada

![Diagrama de contexto](img/nivel1-contexto.png)

| Decisión | Qué elegimos | Por qué |
|---|---|---|
| Estilo | Monolito modular + aplicación web | Venta, inventario y comisión se guardan en una sola transacción; equipo pequeño |
| Enfoque | Clean Architecture en cada módulo | Las reglas del salón no dependen de la base de datos ni de los proveedores |
| Comunicación | API REST con JSON sobre HTTPS | El frontend y el backend se despliegan por separado |
| Datos | PostgreSQL (fuente de verdad) + Redis (bloqueo de 5 min y caché) | Cero citas cruzadas aunque reserven muchas clientas a la vez |
| Escala | API sin estado detrás de un balanceador | Soportar más de 10 000 usuarios en campañas |

**Módulos (8):** Usuarios y Sedes · Catálogo · Citas · POS y Caja · Inventario · Personal y Comisiones · Reportes · Notificaciones.

---

## Estructura del repositorio

```text
docs/
├── 01-analisis-de-sistema/       00 a 08: problema, actores, HU, RF, calidad, restricciones, drivers, ADR, escenarios
├── 02-arquitectura-software/     arquitectura inicial, componentes, enfoque y estilo
├── 03-diseño-de-software/
│   └── diseño-interno/           diseño interno de módulos, patrones y principios SOLID
├── 04-modelo-c4/                 niveles 1 a 4 del modelo C4
├── 05-implementacion-sprint2/    SDD, API y Swagger, base de datos y caché, pruebas, validación de calidad
└── 06-sprint3-integracion-despliegue/  pagos sandbox, despliegue, contratos de la fase 1 y su SDD
img/                              diagramas PNG (img/fuentes: draw.io y SVG editables)
tecnologia/anycolor-api/          backend NestJS: Clean Architecture, Swagger, Redis, Docker, pruebas k6 y Postman
tecnologia/anycolor-web/          aplicación web Next.js (reservar, mis citas, panel del personal)
tecnologia/anycolor-core/         núcleo Clean Architecture del sprint 1 con pruebas
.github/workflows/ci.yml          integración continua (lint, pruebas, cobertura, build)
propuesta/                        propuesta del proyecto v1 a v4 + historial de versiones
presentacion/                     diapositivas del primer y segundo sprint
```

## Configuración y secretos

Las claves (JWT, base de datos, y más adelante Mercado Pago o AWS) **nunca** se escriben en el código ni en este README. Cada proyecto trae un `.env.example` con nombres de variables y valores de ejemplo; se copia como `.env`, que está en `.gitignore` y no se sube a GitHub. Detalle en [07 · Auditoría de seguridad](docs/05-implementacion-sprint2/07-seguridad.md).

## Ejecutar las pruebas del núcleo

```bash
cd tecnologia/anycolor-core
npm install
npm run pruebas      # 16 pruebas: citas concurrentes, expiración de 5 min, POS idempotente, inventario
```
