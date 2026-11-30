# Nivel 1 · Diagrama de contexto del sistema

> **Proyecto:** AnyColor Salón
> **Modelo:** C4 · Nivel 1 de 4 · **Versión:** 4.0 (Sprint 3, arquitectura desplegada)

---

## 1. Objetivo

Mostrar **AnyColor Salón como una sola caja**: quiénes lo usan y con qué sistemas externos se comunica. Es la vista de mayor nivel y la primera que se presenta a cualquier persona, técnica o no.

| Aspecto | Descripción |
|---|---|
| Pregunta que responde | ¿Qué es el sistema, quién lo usa y con quién se integra? |
| Audiencia | Todos: dueño del salón, docentes, equipo de desarrollo, operaciones |
| Qué **no** muestra | Tecnologías, servidores, bases de datos ni módulos internos |
| Siguiente nivel | [Nivel2-DiagramadeContenedores.md](Nivel2-DiagramadeContenedores.md) |

---

## 2. Diagrama

![Diagrama de contexto de AnyColor Salón](../../img/nivel1-contexto.png)

> Archivo editable: [`img/fuentes/nivel1-contexto.drawio`](../../img/fuentes/nivel1-contexto.drawio)

---

## 3. Qué cambió respecto al sprint 1

| Antes (diseño) | Ahora (implementado y desplegado) |
|---|---|
| Cinco personas separadas | Dos grupos: **Clienta** y **Personal del salón** (super admin, admin de sede, cajera y estilista); el rol define lo que ve cada quien |
| Mensajería (WhatsApp API o correo), almacenamiento de objetos y PSE SUNAT | Quedaron fuera del alcance: hoy WhatsApp es un **enlace wa.me** y no hay almacenamiento externo ni facturación electrónica |
| Pasarela de pagos genérica | Pasarela con adaptador: modo **simulado** (sandbox propio) o **Mercado Pago Checkout Pro** en modo de prueba, con webhook |
| No existían | **Google Maps** (enlace «Cómo llegar») y **GitHub + GitHub Actions** (CI y disparo del despliegue) |

---

## 4. Personas y sistemas

| Elemento | Tipo | Descripción |
|---|---|---|
| **Clienta** | Persona | Reserva, cancela, paga y consulta sus citas desde el celular o la computadora |
| **Personal del salón** | Persona | Super admin, admin de sede, cajera y estilista; gestionan citas, ventas, inventario y reportes según su rol |
| **AnyColor Salón** | Sistema en alcance | Sitio de clientas y sistema de gestión por módulos (https://anycolor-salon.vercel.app) |
| **Pasarela de pagos** | Externo | Simulada o Mercado Pago (prueba) |
| **WhatsApp** | Externo | Enlace de contacto `wa.me` |
| **Google Maps** | Externo | Enlace «Cómo llegar» a cada sede |
| **GitHub + GitHub Actions** | Externo | Código, CI (lint, pruebas, cobertura, `npm audit`) y despliegue automático en Render y Vercel |

---

## 5. Relaciones

| Origen | Destino | Descripción | Protocolo |
|---|---|---|---|
| Clienta | AnyColor Salón | Reserva y paga citas | HTTPS |
| Personal del salón | AnyColor Salón | Gestiona su sede según su rol | HTTPS |
| AnyColor Salón | Pasarela de pagos | Solicita cobros y recibe avisos | HTTPS/REST |
| AnyColor Salón | WhatsApp | Enlace de contacto | HTTPS |
| AnyColor Salón | Google Maps | Enlace de ubicación | HTTPS |
| GitHub + Actions | AnyColor Salón | Despliega la última versión de `main` | Integración con Render y Vercel |

---

## 6. Decisiones y supuestos

| # | Decisión o supuesto | Motivo |
|---|---|---|
| 1 | Los sistemas externos se integran mediante sus API o enlaces | Es lo que ofrecen los proveedores; no se accede a sus bases de datos |
| 2 | AnyColor **no almacena datos de tarjeta** | Solo se guarda el identificador de la transacción (RC09) |
| 3 | Toda la información pertenece a una sede | Aislamiento multisede (RC02, ADR-005) |
| 4 | Los sistemas externos no se modifican | Son de terceros; AnyColor se adapta a ellos con el patrón Adapter (ADR-006) |

### Fuera de alcance por ahora

| Tema | Detalle |
|---|---|
| Mensajería automática | Hoy solo hay enlace `wa.me`; los recordatorios por WhatsApp o correo quedan para una etapa futura |
| Facturación electrónica | Se elegirá el proveedor PSE cuando el negocio decida emitir comprobantes SUNAT |
