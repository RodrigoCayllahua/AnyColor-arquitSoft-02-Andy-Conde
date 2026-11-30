# Nivel 3 · Diagrama de componentes

> **Proyecto:** AnyColor Salón · **Contenedor detallado:** API AnyColor
> **Modelo:** C4 · Nivel 3 de 4 · **Versión:** 4.0 (Sprint 3, arquitectura desplegada)

---

## 1. Objetivo

Abrir el contenedor **API AnyColor** del nivel 2 y mostrar sus **componentes**: los módulos del monolito modular, la responsabilidad de cada uno y cómo se relacionan entre sí y con la base de datos, Redis y los sistemas externos.

| Aspecto | Descripción |
|---|---|
| Pregunta que responde | ¿Cómo se divide el backend por dentro y qué hace cada parte? |
| Audiencia | Arquitectos y desarrolladores |
| Qué es un componente | Un grupo de funcionalidades con una responsabilidad clara, accesible mediante una interfaz. En este proyecto cada **módulo** del monolito es un componente |
| Nivel anterior | [Nivel2-DiagramadeContenedores.md](Nivel2-DiagramadeContenedores.md) |
| Siguiente nivel | [Nivel4-DiagramadeCodigo.md](Nivel4-DiagramadeCodigo.md) |

---

## 2. Diagrama

![Diagrama de componentes de la API AnyColor](../../img/nivel3-componentes.png)

> Archivo editable: [`img/fuentes/nivel3-componentes.drawio`](../../img/fuentes/nivel3-componentes.drawio)

---

## 3. Qué cambió respecto al sprint 1

- De 8 a **9 módulos**: Usuarios y Sedes pasa a **Auth**; aparecen **Pagos** y **Auditoría**; POS y Caja es **Ventas**; Personal y Comisiones es **Personal**.
- **Notificaciones** y los workers no se implementaron.
- Hoy Pagos confirma el pago de la cita.
- La API REST incorpora rate limiting y Swagger.

---

## 4. Componentes

| Componente | Responsabilidad |
|---|---|
| **API REST** | Controladores y guards: rutas `/api/v1`, JWT + RBAC por sede, rate limiting, validación y Swagger |
| **Auth** | Registro, inicio de sesión, JWT y roles por sede |
| **Catálogo** | Sedes, servicios, ofertas y caché del catálogo en Redis |
| **Citas** | Disponibilidad, bloqueo de 5 min en Redis, confirmación y estados |
| **Pagos** | Pago de citas con la pasarela (simulada o Mercado Pago de prueba) y webhook |
| **Ventas** | Ventas idempotentes y cobro en caja |
| **Inventario** | Stock por sede, ajustes y alertas |
| **Reportes** | Indicadores por sede y consolidados |
| **Personal** | Personal, turnos y comisiones |
| **Auditoría** | Registro de acciones sensibles |

### Relaciones

| Origen | Destino | Descripción | Tipo |
|---|---|---|---|
| Aplicación web | API REST | Llama a la API | HTTPS/JSON |
| API REST | Auth | Valida JWT, rol y sede | Llamada en memoria |
| API REST | Módulos de negocio | Invoca los casos de uso | Llamada en memoria |
| Pagos | Citas | Confirma el pago de la cita | Llamada en memoria |
| Citas | Catálogo | Consulta la duración del servicio | Llamada en memoria |
| Ventas | Inventario | Descuenta stock en la misma transacción | Llamada en memoria |
| Ventas | Personal | Registra la comisión | Llamada en memoria |
| Citas | Redis | Bloqueo de 5 min (`SET NX`) | TCP |
| Catálogo | Redis | Caché del catálogo | TCP |
| Pagos | Pasarela de pagos | Crea el pago y recibe el aviso | HTTPS/REST |
| Todos los módulos | PostgreSQL | Cada módulo lee y escribe solo sus tablas | SQL |

---

## 6. Reglas del monolito modular

| # | Regla | Motivo |
|---|---|---|
| 1 | Todos los componentes se despliegan juntos en el contenedor API AnyColor | Es un monolito: un solo proceso y un solo despliegue |
| 2 | Un módulo usa a otro solo a través de su API pública (`index.ts`) o de un evento | Un cambio interno no rompe a los demás |
| 3 | Un módulo no lee ni escribe las tablas de otro módulo | Mantiene la independencia de los datos |
| 4 | Cada sistema externo se integra en un único módulo | La integración queda en un solo lugar y es fácil de reemplazar |
| 5 | Cada módulo se organiza por dentro con Clean Architecture | Las reglas del salón no dependen de la tecnología (ver nivel 4) |
