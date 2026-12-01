# 05. Especificaciones SDD de la fase 1

Continúan la numeración de [01 · Especificaciones SDD](../05-implementacion-sprint2/01-especificaciones-sdd.md) (SPEC-01 a SPEC-06). Mismo formato: historia, requisitos, endpoints, criterios **Dado / Cuando / Entonces**, tareas técnicas y prueba. Los contratos completos están en [03 · API de reservas](03-api-fase1-reservas.md) y [04 · API de gestión](04-api-fase1-gestion.md).

| Spec | Funcionalidad | Historias | Requisitos |
|---|---|---|---|
| SPEC-07 | Reserva con varios servicios y estados en vivo | HU14, HU15, HU16 | RF25, RF26, RF27 |
| SPEC-08 | Servicios extra y cobro desde la agenda | HU17, HU18 | RF28, RF29 |
| SPEC-09 | Venta con pagos múltiples y adelanto | HU19, HU20, HU21, HU22, HU23, HU24 | RF30 a RF36 |
| SPEC-10 | Personal y cambio de clave | HU25, HU26, HU27 | RF37, RF38, RF39 |
| SPEC-11 | Clientas con QR y puntos | HU28, HU29, HU30 | RF40, RF41, RF42 |
| SPEC-12 | Asistencia y horas extra | HU31, HU32 | RF43, RF44 |
| SPEC-13 | Reportes | HU33, HU34, HU35 | RF45, RF46, RF47 |

---

## SPEC-07. Reserva con varios servicios y estados en vivo

| | |
|---|---|
| **Historias** | HU14, HU15, HU16 |
| **Requisitos** | RF25, RF26, RF27 |
| **Endpoints** | `GET /citas/disponibilidad`, `POST /citas/bloqueos`, `GET` y `DELETE /citas/bloqueos/mio`, `POST /citas`, `GET /tiempo-real` (SSE) |

**Criterios de aceptación**

1. **Dado** una clienta que elige 2 servicios de 45 y 30 minutos, **cuando** bloquea el horario de las 10:00, **entonces** el bloqueo dura 5 minutos y cubre los turnos de 10:00 y 11:00 de la estilista y del sillón.
2. **Dado** servicios que suman más de 180 minutos o más de 4 servicios, **cuando** intenta bloquear, **entonces** recibe 400; un servicio largo (Balayage de 240 min) no se reserva en línea.
3. **Dado** una estilista que no hace uno de los servicios, **cuando** se intenta reservar, **entonces** se responde 400.
4. **Dado** que otra clienta tiene bloqueado algún turno del rango, **cuando** se intenta bloquear, **entonces** se responde 409 y no se bloquea nada (todo o nada).
5. **Dado** una clienta con un bloqueo vigente, **cuando** refresca la página, **entonces** `GET /citas/bloqueos/mio` devuelve su bloqueo con `expiraEn` y puede continuar; si bloquea otro horario, el anterior se libera.
6. **Dado** una clienta que suelta su bloqueo, **cuando** llama `DELETE /citas/bloqueos/mio`, **entonces** el turno vuelve a `libre` y se avisa por SSE.
7. **Dado** una pantalla abierta con `EventSource`, **cuando** alguien bloquea, confirma o libera un turno, **entonces** llega un evento `turno` con estado `en_proceso`, `ocupado` o `libre`, sin datos personales.
8. **Dado** que se confirma la cita, **cuando** llega `POST /citas`, **entonces** se guardan los servicios con su precio (oferta si existe) y el total, y el bloqueo se libera.

**Tareas técnicas:** tabla `cita_servicios` (`db/10-citas-v2.sql`); bloqueo de todos los turnos en punto del rango con `SET NX PX 300000`; lectura de bloqueos con un solo `MGET`; `EXCLUDE` de PostgreSQL sobre el rango total como guardia final; publicador SSE con Redis pub/sub (un suscriptor por réplica); `proxy_buffering off` en `nginx.conf`.

**Prueba:** `test/api.e2e-spec.ts` (varios servicios, 409 y 400), k6 `concurrencia-reservas.js`, prueba manual con dos navegadores viendo el cambio de estado.

---

## SPEC-08. Servicios extra y cobro desde la agenda

| | |
|---|---|
| **Historias** | HU17, HU18 |
| **Requisitos** | RF28, RF29 |
| **Endpoints** | `POST /citas/{id}/servicios`, `DELETE /citas/{id}/servicios/{itemId}`, `GET /citas/agenda` |

**Criterios de aceptación**

1. **Dado** una cita en atención, **cuando** la estilista agrega un servicio extra, **entonces** queda `por_cobrar`, la cita se alarga lo que dura el servicio y la agenda se actualiza por SSE.
2. **Dado** que el extra se cruza con la siguiente cita de la estilista o del sillón, **cuando** se agrega, **entonces** se responde 409.
3. **Dado** una cita cancelada o finalizada, **cuando** se intenta agregar o quitar, **entonces** se responde 400.
4. **Dado** un extra aún no cobrado, **cuando** se quita, **entonces** la cita se acorta; un servicio de la reserva o ya cobrado no se puede quitar (400).
5. **Dado** una persona sin permiso (otra estilista o una clienta), **cuando** intenta agregar, **entonces** se responde 403.
6. **Dado** una cita pagada por adelantado con un extra por cobrar, **cuando** se lista la agenda, **entonces** su `estadoAgenda` es `espera_por_cobrar` y `porCobrar` muestra la suma de los extras.
7. **Dado** una cita con venta de caja, **cuando** se lista la agenda, **entonces** aparece `cobrada`.

**Tareas técnicas:** `origen` (`reserva` o `agregado`) y `estado_pago` (`adelantado`, `por_cobrar`, `cobrado`) en `cita_servicios`; cálculo de `estadoAgenda` en una sola consulta (sin N+1); evento SSE `agenda`.

**Prueba:** `test/api.e2e-spec.ts` (extras, cruces y permisos), Postman de la agenda.

---

## SPEC-09. Venta con pagos múltiples y adelanto

| | |
|---|---|
| **Historias** | HU19, HU20, HU21, HU22, HU23, HU24 |
| **Requisitos** | RF30, RF31, RF32, RF33, RF34, RF35, RF36 |
| **Endpoints** | `POST /pagos`, `POST /ventas`, `POST /ventas/{id}/pagos`, `POST /ventas/{id}/anular`, `POST /ventas/{id}/cobro-pasarela`, `GET /ventas`, `GET /caja/resumen` |

**Criterios de aceptación**

1. **Dado** una cita con servicios reservados, **cuando** la clienta paga el adelanto, **entonces** el monto lo calcula el servidor (suma de los servicios reservados) y se emite un código y un QR de atención.
2. **Dado** una venta de S/ 90 pagada con S/ 50 en efectivo y S/ 40 con Yape, **cuando** se registra, **entonces** se guarda con correlativo por sede (`A-000012`) y queda `finalizada`.
3. **Dado** un pago en efectivo mayor que lo que falta, **cuando** se registra, **entonces** la diferencia es el `vuelto`; en cualquier otro método un pago mayor se rechaza con 400.
4. **Dado** pagos que no cubren el total, **cuando** se registra, **entonces** se responde 400 con "faltan S/ X".
5. **Dado** una venta con `citaId`, **cuando** se registra, **entonces** se cargan los servicios no cobrados, se resta el adelanto aprobado, se marcan como `cobrado` y la cita queda cobrada.
6. **Dado** un descuento y propinas, **cuando** se registra, **entonces** `total = subtotal - descuento + propinas` y cada propina queda a nombre del trabajador.
7. **Dado** un pago con puntos, **cuando** supera el tope del tipo de ítem (50 % servicio, 30 % químico, 20 % producto, 0 % oferta) o el saldo, **entonces** se responde 400 con el máximo permitido.
8. **Dado** una venta pendiente, **cuando** se genera el cobro por pasarela y la clienta paga, **entonces** se registra el pago `mercadopago` y la venta pasa a `finalizada` sin cobrar dos veces si se repite.
9. **Dado** una venta finalizada, **cuando** el administrador la anula con un motivo de 5 a 300 caracteres, **entonces** se devuelve el stock, se revierten los puntos, se libera el adelanto y la cita vuelve a `en_atencion`; un cajero recibe 403.
10. **Dado** un día con ventas, **cuando** se pide `/caja/resumen`, **entonces** se muestran finalizadas, pendientes y anuladas, el total por método, los adelantos, los descuentos y las propinas.
11. **Dado** un vale de personal, **cuando** se registra en la venta, **entonces** queda asociado al trabajador y a la caja del día.

**Tareas técnicas:** tablas `venta_pagos`, `venta_propinas`, `venta_cobros`, `ventas_correlativos` (`db/20-gestion-v2.sql`); la venta, el stock, los puntos y el correlativo se guardan en **una sola transacción**; `PASARELA_PAGOS` simulada o Mercado Pago de prueba; todas las escrituras se registran en `/auditoria`.

**Prueba:** `test/api.e2e-spec.ts` (venta, vuelto, puntos, anulación, caja) y la prueba de caja con cobro por pasarela simulada.

---

## SPEC-10. Personal y cambio de clave

| | |
|---|---|
| **Historias** | HU25, HU26, HU27 |
| **Requisitos** | RF37, RF38, RF39 |
| **Endpoints** | `GET` y `POST /personal`, `PATCH` y `DELETE /personal/{id}`, `GET /personal/papelera`, `POST /personal/{id}/restaurar`, `PATCH /auth/clave`, `POST /auth/login` |

**Criterios de aceptación**

1. **Dado** un administrador de sede, **cuando** crea un trabajador con alias, nombres, apellidos, DNI y rol, **entonces** el alias se guarda en mayúsculas, el correo es `DNI@anycolor.pe` y la clave inicial es el DNI.
2. **Dado** un DNI o alias repetido, **cuando** se crea, **entonces** se responde 409.
3. **Dado** un administrador de sede, **cuando** lista o crea personal, **entonces** solo ve y crea en su sede; solo el superadministrador elige la sede.
4. **Dado** un trabajador con clave inicial, **cuando** inicia sesión, **entonces** recibe `debeCambiarClave: true` y la web lo lleva a cambiar su clave.
5. **Dado** una clave actual incorrecta, **cuando** intenta cambiarla, **entonces** se responde 401; una clave nueva sin letras y números o fuera de 8 a 72 caracteres, 400.
6. **Dado** un trabajador eliminado, **cuando** el administrador lo borra, **entonces** pasa a la papelera, no puede iniciar sesión y conserva su historial; se puede restaurar durante 30 días y después responde 404.
7. **Dado** el personal, **cuando** inicia sesión, **entonces** su token dura 8 horas; el de una clienta, 4 días.

**Tareas técnicas:** columnas `alias`, `dni`, `debe_cambiar_clave`, `eliminado_en`, `hora_entrada`, `hora_salida`, `dia_descanso`; bcrypt en la clave; filtro de usuarios eliminados en el login.

**Prueba:** `test/api.e2e-spec.ts` (alta, cambio de clave, papelera) y casos de uso con permisos por sede.

---

## SPEC-11. Clientas con QR y puntos

| | |
|---|---|
| **Historias** | HU28, HU29, HU30 |
| **Requisitos** | RF40, RF41, RF42 |
| **Endpoints** | `GET` y `POST /clientas`, `GET /clientas/{id}`, `PATCH` y `DELETE /clientas/{id}`, `POST /clientas/{id}/restablecer-clave`, `GET /clientas/{id}/puntos`, `GET /clientas/mi-qr`, `GET /clientas/qr/{token}` |

**Criterios de aceptación**

1. **Dado** un cajero, **cuando** registra una clienta sin clave, **entonces** se genera una clave temporal que se muestra **una sola vez**, debe cambiarla al entrar y recibe 200 puntos de bienvenida.
2. **Dado** un correo o DNI ya registrado, **cuando** se crea, **entonces** se responde 409.
3. **Dado** una clienta con sesión, **cuando** pide `GET /clientas/mi-qr`, **entonces** recibe su `qrToken` de 32 caracteres, sus puntos y su equivalente en soles.
4. **Dado** un personal que lee el QR, **cuando** llama `GET /clientas/qr/{token}`, **entonces** ve la ficha con sus últimas 5 citas y compras; un código inexistente responde 404.
5. **Dado** una venta de servicios, **cuando** se finaliza, **entonces** la clienta gana 10 puntos por S/ (5 en productos, y lo pagado con tarjeta rinde al 95 %) y el movimiento queda en su historial.
6. **Dado** 100 puntos, **cuando** se canjean, **entonces** valen S/ 1 sujetos a los topes de SPEC-09; al anular la venta se revierten con un movimiento `anulacion`.
7. **Dado** una clienta eliminada, **cuando** pasan menos de 30 días, **entonces** se puede restaurar desde la papelera.

**Tareas técnicas:** columnas `qr_token` y `puntos`, tabla `puntos_movimientos` (tipo, puntos, saldo después); el front dibuja el QR a partir del token.

**Prueba:** `test/api.e2e-spec.ts` (alta, QR, puntos y anulación).

---

## SPEC-12. Asistencia y horas extra

| | |
|---|---|
| **Historias** | HU31, HU32 |
| **Requisitos** | RF43, RF44 |
| **Endpoints** | `POST /asistencia/entrada`, `POST /asistencia/salida`, `GET /asistencia`, `GET /asistencia/horas-extra` |

**Criterios de aceptación**

1. **Dado** un trabajador con sesión, **cuando** marca su entrada sin datos, **entonces** se guarda con la hora de Lima.
2. **Dado** una entrada 15 minutos tarde, **cuando** se calcula, **entonces** la tardanza es de 15 minutos y es **mayor** (pasa de 10).
3. **Dado** que llega antes de su hora, **cuando** se calculan las horas, **entonces** se cuentan desde la hora programada (llegar antes no suma).
4. **Dado** un turno de 5 horas o más, **cuando** se calcula, **entonces** se descuenta 1 hora de almuerzo.
5. **Dado** que ya marcó salida o no tiene entrada, **cuando** marca salida, **entonces** se responde 400.
6. **Dado** el día de descanso, **cuando** el trabajador asiste, **entonces** no hay tardanza y todo lo trabajado es hora extra.
7. **Dado** un administrador de sede, **cuando** pide `/asistencia/horas-extra?periodo=2026-12`, **entonces** ve por persona los días asistidos, tardanzas, minutos tarde, horas trabajadas, extra y saldo, solo de su sede.
8. **Dado** una estilista, **cuando** pide la asistencia, **entonces** solo ve la suya; solo los administradores marcan por otra persona o corrigen la hora.

**Tareas técnicas:** tabla `asistencia`; horario por defecto de 10:00 a 19:00 si el trabajador no tiene uno propio.

**Prueba:** casos de uso de asistencia (tardanza, almuerzo, descanso) y `test/api.e2e-spec.ts`.

---

## SPEC-13. Reportes

| | |
|---|---|
| **Historias** | HU33, HU34, HU35 |
| **Requisitos** | RF45, RF46, RF47 |
| **Endpoints** | `GET /reportes/produccion`, `GET /reportes/admin`, `GET /reportes/mi-reporte` |

**Criterios de aceptación**

1. **Dado** ventas finalizadas, **cuando** el administrador pide la producción, **entonces** cada estilista muestra lo vendido en los ítems que ella atendió, con su comisión de servicios (`porcentajeComision`) y de productos (10 % por defecto).
2. **Dado** una venta anulada o pendiente, **cuando** se calculan los reportes, **entonces** no se cuenta.
3. **Dado** un rango de más de 366 días, **cuando** se pide cualquier reporte, **entonces** se responde 400; sin fechas se usa del 1 del mes a hoy.
4. **Dado** un administrador de sede, **cuando** pide el reporte de administración, **entonces** ve solo su sede; el superadministrador ve el consolidado y la comparación por sede.
5. **Dado** una estilista, **cuando** pide `mi-reporte`, **entonces** ve su producción y asistencia, con `caja` en `null`; un cajero ve además el resumen de sus ventas.
6. **Dado** una clienta, **cuando** intenta pedir un reporte, **entonces** se responde 403.

**Tareas técnicas:** consultas agregadas sobre `venta_items` y `venta_pagos` con índices por sede y fecha; el reparto del descuento entre ítems alimenta la producción.

**Prueba:** `test/api.e2e-spec.ts` (reportes por rol) y Postman de reportes.

---

## Pendiente (fase 2)

Asistente virtual con IA (la interfaz ya existe), IA para los reportes, nómina y bono de cumpleaños en puntos. Se especificarán en este mismo formato cuando se implementen (HU37 a HU40, RF49 a RF52).
