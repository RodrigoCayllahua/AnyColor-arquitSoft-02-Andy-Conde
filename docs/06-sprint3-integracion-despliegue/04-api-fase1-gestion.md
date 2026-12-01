# API Fase 1: gestión del salón (contrato para el frontend)

Base: `/api/v1`. Todas las rutas exigen `Authorization: Bearer <token>` salvo `login` y `registro`.
Errores: `{ statusCode, message }` (400 regla/validación, 401 sin sesión o clave mala, 403 rol o sede,
404 no existe, 409 duplicado o conflicto). Montos en soles con 2 decimales. Fechas `AAAA-MM-DD` (Lima).
Todas las escrituras quedan en `/auditoria`.

## 1. Auth

| Ruta | Quién | Notas |
|---|---|---|
| `POST /auth/login` `{email, clave}` | público | Responde `{ token, usuario, debeCambiarClave }`. Si `debeCambiarClave` es true, llevar a la pantalla de cambio de clave. |
| `PATCH /auth/clave` `{claveActual, claveNueva}` | todos | Nueva: 8 a 72 caracteres con letras y números. 401 si la actual no coincide. Responde `{ok:true}`. |
| `POST /auth/registro` | público | Igual que antes; la clienta recibe 200 puntos de bienvenida. |

Duración del token: CLIENTE 4 días (`JWT_DURACION_CLIENTE`, por defecto `4d`); personal 8 h (`JWT_DURACION`, por defecto `8h`).
Un usuario eliminado (papelera) no puede iniciar sesión.

## 2. Personal (`/personal`)

Personal = usuarios con rol distinto de CLIENTE. Campos de salida:
`{ id, alias, nombres, apellidos, nombre, dni, email, rol, sedeId, sede, porcentajeComision, porcentajeComisionProductos, horaEntrada ("HH:MM"|null), horaSalida, diaDescanso (0 domingo..6 sábado|null), telefono }`.

| Ruta | Roles | Notas |
|---|---|---|
| `GET /personal?sedeId&q` | ADMIN_SEDE, SUPER_ADMIN | ADMIN_SEDE ve solo su sede. `q` busca por nombre, alias o DNI. |
| `GET /personal/equipo?sedeId` | CAJERO, ADMIN_SEDE, SUPER_ADMIN | Lista corta `{id, alias, nombre, rol, sedeId}` para elegir estilista, propina o personal solicitante. |
| `GET /personal/:id` | ADMIN_SEDE, SUPER_ADMIN | |
| `POST /personal` | ADMIN_SEDE, SUPER_ADMIN | Body: `alias` (2 a 20 letras o números; se pasa a MAYÚSCULAS), `nombres`, `apellidos`, `dni` (8 dígitos), `rol` (`ESTILISTA`, `CAJERO`, `ADMIN_SEDE`, `SUPER_ADMIN`), `sedeId` (solo SUPER_ADMIN; el ADMIN_SEDE crea siempre en su sede), `porcentajeComision` (0), `porcentajeComisionProductos` (10), `horaEntrada`, `horaSalida`, `diaDescanso`, `telefono`. Crea `email = <dni>@anycolor.pe`, clave inicial = DNI y `debeCambiarClave = true`. 409 si alias, DNI o correo ya existen. ADMIN_SEDE no puede crear SUPER_ADMIN (403). |
| `PATCH /personal/:id` | ADMIN_SEDE, SUPER_ADMIN | Mismos campos, todos opcionales. |
| `DELETE /personal/:id` | ADMIN_SEDE, SUPER_ADMIN | 204. Oculta (no borra historial). |
| `GET /personal/papelera?sedeId` | ADMIN_SEDE, SUPER_ADMIN | Eliminados en los últimos 30 días. |
| `POST /personal/:id/restaurar` | ADMIN_SEDE, SUPER_ADMIN | 201 con el trabajador; 404 si pasaron más de 30 días. |

## 3. Clientas (`/clientas`)

Salida: `{ id, nombre, dni, email, telefono, puntos }`.
Puntos: 100 puntos = S/ 1. Servicios 10 pts por S/, productos 5 pts por S/, lo pagado con tarjeta rinde al 95 %, bono de bienvenida de 200 pts.

| Ruta | Roles | Notas |
|---|---|---|
| `GET /clientas?q` | ADMIN_SEDE, SUPER_ADMIN | CRM de siempre, ahora con `dni` y `puntos`. |
| `POST /clientas` | CAJERO, ADMIN_SEDE, SUPER_ADMIN | Body `{ nombre, email, dni?, telefono?, clave? }`. Sin `clave` se genera una temporal y se devuelve **una vez** en `claveTemporal`. Siempre `debeCambiarClave`. Bono de 200 pts. 409 si el correo o DNI existen. |
| `GET /clientas/:id` | ESTILISTA, CAJERO, ADMIN_SEDE, SUPER_ADMIN | Ficha: `{ ...datos, puntosEnSoles, qrToken, ultimasCitas[5], ultimasCompras[5] }` (el personal de sede ve lo de su sede). |
| `PATCH /clientas/:id` | CAJERO, ADMIN_SEDE, SUPER_ADMIN | `nombre, dni, email, telefono` opcionales. |
| `DELETE /clientas/:id` | ADMIN_SEDE, SUPER_ADMIN | 204. Oculta. |
| `GET /clientas/papelera` | ADMIN_SEDE, SUPER_ADMIN | Últimos 30 días. |
| `POST /clientas/:id/restaurar` | ADMIN_SEDE, SUPER_ADMIN | 404 pasados los 30 días. |
| `POST /clientas/:id/restablecer-clave` | ADMIN_SEDE, SUPER_ADMIN | `{ claveTemporal, debeCambiarClave:true }` (se muestra una sola vez). |
| `GET /clientas/:id/puntos` | CAJERO, ADMIN_SEDE, SUPER_ADMIN | Movimientos `{ id, tipo (bono\|acumulado\|canje\|anulacion\|ajuste), puntos, saldoDespues, detalle, ventaId, fecha }`. |
| `GET /clientas/mi-qr` | CLIENTE | `{ qrToken, nombre, puntos, puntosEnSoles }`. El frontend dibuja el QR con el `qrToken` (32 caracteres). |
| `GET /clientas/qr/:token` | ESTILISTA, CAJERO, ADMIN_SEDE, SUPER_ADMIN | Misma ficha que `/clientas/:id`. 404 si el código no existe. |

## 4. Ventas (`/ventas`) y caja (`/caja`)

Roles: CAJERO, ADMIN_SEDE, SUPER_ADMIN (anular: solo ADMIN_SEDE y SUPER_ADMIN). El SUPER_ADMIN envía `sedeId`.

### `POST /ventas`

```json
{
  "sedeId": "solo SUPER_ADMIN",
  "citaId": "opcional: atiende la cita",
  "clienteId": "clienta registrada (puntos)",
  "personalClienteId": "venta a un trabajador (no acumula puntos)",
  "items": [
    { "tipo": "servicio", "servicioId": "...", "cantidad": 1, "estilistaId": "quien atendió" },
    { "tipo": "producto", "productoId": "...", "cantidad": 2, "estilistaId": "quien vendió" }
  ],
  "descuento": { "tipo": "monto | porcentaje", "valor": 10 },
  "propinas": [{ "personalId": "...", "monto": 5 }],
  "pagos": [
    { "metodo": "efectivo|yape|plin|tarjeta|transferencia|puntos|dolar|mercadopago", "monto": 50, "referencia": "opcional" }
  ],
  "metodoPago": "atajo: un solo método que paga todo lo que falta (no mezclar con pagos)",
  "vale": { "personalId": "trabajador que pide efectivo de caja", "monto": 20 },
  "notas": "texto",
  "pendiente": false
}
```

Reglas:
- Precios, stock y total los calcula el servidor. `total = subtotal - descuento + propinas`. Lo que se debe pagar = `total - adelanto`.
- `pagos` deben cubrir lo que falta. Solo el **efectivo** puede pasarse (la diferencia es el `vuelto`); los demás métodos no pueden superar lo que falta. Pagos insuficientes: 400 `faltan S/ X`.
- Pagar con `puntos` exige `clienteId`. Tope por venta: servicio general 50 % del precio, químico (tinte, mecha, alisado, keratina, botox...) 30 %, producto 20 %, ítem en oferta 0 %, y nunca más que el saldo de puntos. Si se pasa: 400 con el máximo permitido.
- `pendiente: true` registra la venta sin cobrar (sin `pagos` ni `metodoPago`; no se combina con `citaId`). Se cobra con `POST /ventas/:id/pagos` o con la pasarela.
- `items` puede ir vacío si hay `citaId`. Con `citaId` el servidor carga los servicios de `cita_servicios` (los que no están cobrados), usa el `clienteId` de la cita si no se envía, resta el adelanto aprobado y marca los servicios como `cobrado`; la cita queda `finalizada`. Si un ítem repite un servicio ya reservado en la cita no se duplica. 409 si la cita ya fue atendida.
- Correlativo por sede: `A-000001` (Surco A, San Borja B, Miraflores C). Sin huecos.
- Stock insuficiente: 409.

Respuesta 201 (mismo objeto que `GET /ventas/:id`):

```json
{
  "id": "", "correlativo": "A-000012", "estado": "pendiente|finalizada|anulada", "fecha": "ISO",
  "subtotal": 95, "descuento": 9.5, "propinas": 5, "total": 90.5, "adelanto": 0, "saldo": 90.5, "vuelto": 9.5,
  "metodoPago": "efectivo|yape|...|mixto",
  "items": [{ "descripcion": "", "cantidad": 1, "precioUnitario": 40, "subtotal": 40, "tipo": "servicio", "estilistaId": "", "estilista": "ESTHER C." }],
  "pagos": [{ "metodo": "efectivo", "monto": 40.5, "recibido": 50, "referencia": null }],
  "propinasDetalle": [{ "personalId": "", "personal": "", "monto": 5 }],
  "vale": { "personalId": "", "personal": "", "monto": 20 },
  "cliente": { "id": "", "nombre": "" }, "personalCliente": null,
  "cajero": "", "sede": "", "sedeId": "", "citaId": null, "notas": null,
  "puntosGanados": 0, "puntosCanjeados": 0, "anulacion": null
}
```
`pagos[].monto` es lo aplicado a la venta (el efectivo ya descuenta el vuelto); `recibido` es lo entregado.

### Otras rutas

| Ruta | Notas |
|---|---|
| `GET /ventas?desde&hasta&sedeId&cajeroId&metodo&estado&q&pagina&limite` | Fechas por defecto: hoy (compat: `fecha`). `estado` = `pendiente\|finalizada\|anulada`; `q` busca correlativo o nombre de clienta/trabajador. **Sin `pagina` devuelve un arreglo** (hasta 500, formato anterior más `correlativo`, `estado`, `cliente`); **con `pagina`** devuelve `{ items, total, pagina, limite, paginas, totalMonto }` (limite 1 a 100, por defecto 50; `totalMonto` suma las finalizadas del filtro). Cada fila: `{ id, correlativo, estado, fecha, total, adelanto, saldo, metodoPago, cajero, sede, cliente, items[] }`. |
| `GET /ventas/:id` | Detalle. 404 si es de otra sede. |
| `POST /ventas/:id/pagos` `{ pagos: [...] }` | Paga una venta pendiente (parcial o total). Al cubrir el total pasa a `finalizada` y se acumulan puntos. |
| `POST /ventas/:id/anular` `{ motivo }` | Motivo de 5 a 300 caracteres. Devuelve stock, revierte puntos (movimiento `anulacion`), libera el adelanto, los servicios de la cita (`por_cobrar`) y reabre la cita (`en_atencion`). 400 si ya estaba anulada. |
| `POST /ventas/:id/cobro-pasarela` | Solo ventas pendientes con saldo. Crea el cobro con la pasarela configurada (`PAGOS=simulado\|mercadopago`). Responde `{ cobroId, ventaId, monto, proveedor, estado:"pendiente", urlPago }`; mostrar `urlPago` como enlace o QR. |
| `GET /ventas/cobros/:cobroId[?idPago]` | Estado del cobro. Con Mercado Pago consulta a la pasarela y, si se aprobó, registra el pago `mercadopago` en la venta (la venta se finaliza si queda cubierta). `idPago` = `payment_id` que devuelve Mercado Pago (opcional). |
| `POST /ventas/cobros/:cobroId/simular` `{ resultado: "aprobado"\|"rechazado" }` | Solo con la pasarela simulada (400 si no). Aprueba o rechaza y aplica el pago. Repetirlo no cobra dos veces. La página `/pago/simulado?pagoId=<cobroId>` del frontend debe llamar a esta ruta para los cobros de caja. |
| `GET /ventas/atencion/:codigo` | Sin cambios. |
| `GET /caja/resumen?fecha&sedeId` | Caja diaria: `{ fecha, sedeId, ventas:{finalizadas,pendientes,anuladas}, totalVendido, porMetodo:{efectivo,yape,plin,tarjeta,transferencia,puntos,dolar,mercadopago}, adelantosAplicados, descuentos, propinas:{total, porPersonal[]}, vales:{total, detalle[{venta,personal,monto}]}, vueltos, efectivoNeto }`. `efectivoNeto` = efectivo cobrado menos vales entregados (sin saldo inicial). |

## 5. Asistencia (`/asistencia`)

Horario: el del trabajador (por defecto 10:00 a 19:00) y su día de descanso. Reglas del sistema anterior:
- Tardanza = minutos después de la hora de entrada; **mayor** si pasa de 10 min.
- Almuerzo de 1 h que se descuenta en turnos de 5 h o más. Las horas se cuentan desde la hora programada (llegar antes no suma).
- Hora extra del día = trabajadas - programadas (si es positivo). Saldo del periodo = trabajadas - programadas (puede ser negativo).
- En el día de descanso no hay tardanza y todo lo trabajado es extra.

| Ruta | Roles | Notas |
|---|---|---|
| `POST /asistencia/entrada` `{ personalId?, hora?, fecha? }` | ESTILISTA, CAJERO, ADMIN_SEDE, SUPER_ADMIN | Sin body marca al propio usuario con la hora de Lima. `personalId`, `hora` ("HH:MM") y `fecha` solo los usan los administradores (ADMIN_SEDE solo su sede); para el resto se ignoran/403. 400 si ya hay entrada. |
| `POST /asistencia/salida` | igual | Calcula horas trabajadas y extra. 400 si no hay entrada o ya hay salida. |
| `GET /asistencia?desde&hasta&sedeId&personal` | todos los roles de personal | Estilistas y cajeros solo ven lo suyo. Fila: `{ id, personalId, personal, alias, sedeId, fecha, entrada, salida, tardanzaMin, tardanzaMayor, horasProgramadas, horasTrabajadas, horasExtra, observacion }`. Por defecto del 1 del mes a hoy. |
| `GET /asistencia/horas-extra?periodo=AAAA-MM&sedeId&personal` | ADMIN_SEDE, SUPER_ADMIN | `{ periodo, personas: [{ personalId, personal, alias, sedeId, diasAsistidos, tardanzas, tardanzasMayores, minutosTarde, horasProgramadas, horasTrabajadas, horasExtra, saldoHoras }] }` (solo jornadas con salida). |

## 6. Reportes (`/reportes`)

`desde` y `hasta` por defecto: del 1 del mes a hoy; rango máximo 366 días (400 si no). Solo ventas `finalizadas`.
Producción de una estilista = lo vendido en los ítems que ella atendió (precio con su parte del descuento).
Comisión de servicios = `porcentajeComision` x servicios; comisión de productos = `porcentajeComisionProductos` (10 % por defecto) x productos.

| Ruta | Roles | Respuesta |
|---|---|---|
| `GET /reportes/produccion?desde&hasta&sedeId&personal` | ADMIN_SEDE, SUPER_ADMIN | `{ desde, hasta, sedeId, totales:{servicios,productos,produccion,comision,propinas}, personal:[{ personalId, nombre, alias, sede, porcentajeComision, porcentajeComisionProductos, servicios:{cantidad,monto}, productos:{unidades,monto}, produccion, comisionServicios, comisionProductos, comisionTotal, propinas, porDia:[{fecha,monto}], porServicio:[{nombre,cantidad,monto}] }] }` |
| `GET /reportes/admin?desde&hasta&sedeId` | ADMIN_SEDE, SUPER_ADMIN | `{ ventas:{finalizadas,anuladas,pendientes}, ingresos, ticketPromedio, descuentos, propinas, porMetodo:{metodo:monto, adelanto?}, porSede:[{sedeId,sede,ventas,ingresos}], porDia:[{fecha,ventas,ingresos}], topServicios[], topProductos[], topEstilistas[] }` |
| `GET /reportes/mi-reporte?desde&hasta` | ESTILISTA, CAJERO, ADMIN_SEDE, SUPER_ADMIN | `{ rol, produccion:{...igual que una fila de producción}, caja:{ventas,anuladas,total,porMetodo}\|null (null para estilistas), asistencia:{diasAsistidos,tardanzas,tardanzasMayores,horasExtra,saldoHoras} }` |
| `GET /reportes/resumen` | sin cambios | Dashboard del día. |

## 7. Base de datos (`db/20-gestion-v2.sql`)

Se ejecuta tras `01`, `02` y `10` con `npm run db:iniciar` y se puede repetir. Agrega a `usuarios`: `alias, nombres, apellidos, dni, hora_entrada, hora_salida, dia_descanso, porcentaje_comision_productos, eliminado_en, debe_cambiar_clave, qr_token, puntos`;
a `ventas`: `numero, correlativo, estado, cliente_id, personal_cliente_id, subtotal, descuento*, propinas, vuelto, vale_*, notas, puntos_*, anulada_*`; a `venta_items`: `estilista_id, es_oferta, cita_servicio_id`;
tablas nuevas `venta_pagos`, `venta_propinas`, `venta_cobros`, `puntos_movimientos`, `ventas_correlativos`, `asistencia`. `sedes.serie` define la letra del correlativo.
Una venta anulada libera la cita (`ventas.cita_id` pasa a null; el motivo y el id quedan en la auditoría).
Cuentas de prueba (clave `AnyColor2026`): ANITA, LINDA, MARIBEL, ESTHER, MARIA, ISABEL, JORGE (alias en `usuarios.alias`); Ana tiene 623 puntos y Beatriz 950.
