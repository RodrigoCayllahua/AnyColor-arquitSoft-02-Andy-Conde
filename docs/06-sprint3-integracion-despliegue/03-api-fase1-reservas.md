# 03. API fase 1: reservas con varios servicios, tiempo real y agenda conectada (contrato)

Prefijo `/api/v1`. Fechas en ISO 8601; las horas de negocio son de Lima (UTC-5). Errores: `{ statusCode, message }` (400 regla/datos, 401 sin sesión, 403 sin permiso, 404 no existe, 409 horario ocupado).

## Reglas de agenda

- Turnos cada **60 min en punto**: lunes a sábado 10:00-20:00, domingo 10:00-17:00. Todos los servicios deben **terminar a la hora de cierre o antes**.
- Una cita junta **1 a 4 servicios**; duración = suma de duraciones, **máximo 180 min** (si no, 400). Un servicio de más de 180 min (p. ej. Balayage 240 min) no se puede reservar en línea.
- La estilista debe estar habilitada para **todos** los servicios (400 si no).
- `inicio` debe ser una hora en punto (400 si no) y futura.
- Precio de cada servicio = `precioOferta` si existe, si no `precio`; se copia a la cita al reservar.

## Garantías de agendado (cero cruces)

1. **Redis** bloquea cada turno en punto que toca el rango completo (estilista y sillón, ≤ 6 claves), todo o nada, con `SET NX PX 300000`. Dos reservas de distinta duración que se cruzan se detectan entre sí.
2. **PostgreSQL** (`EXCLUDE` por estilista y por sillón sobre `inicio–fin` totales) es la guardia final: también protege los servicios extra, que alargan `fin`.
3. La disponibilidad lee todos los bloqueos con **un solo MGET** y las citas del día con **una sola consulta**; el catálogo va en caché. La agenda y "mis citas" traen los servicios, el adelanto y la venta en **una sola consulta** (sin N+1).

## Reservar

### GET `/citas/disponibilidad` (público)
Query: `estilistaId`, `fecha=AAAA-MM-DD` y `servicioIds=id1,id2` (o repetido `servicioIds=a&servicioIds=b`) **o** `servicioId=id`.

```json
{ "servicio": "Corte Dama + Cepillado", "servicios": [{ "id", "nombre", "duracionMin", "precio" }],
  "duracionMin": 75, "total": 70, "estilista": "Esther C.", "fecha": "2026-12-01",
  "turnos": [{ "inicio": "…Z", "fin": "…Z", "estado": "libre|ocupado|en_proceso|pasado" }] }
```

### POST `/citas/bloqueos` (CLIENTE) → 201
Body `{ servicioIds: string[1..4], estilistaId, inicio }` (o `servicioId` en lugar de `servicioIds`). Respuesta `{ inicio, fin, expiraEn }`. 409 si otra persona tiene o ocupa algún turno del rango. Una clienta tiene **un solo bloqueo**: si bloquea otro, el anterior se suelta.

### GET `/citas/bloqueos/mio` (CLIENTE) → 200
Bloqueo vigente `{ servicioIds, estilistaId, inicio, fin, expiraEn }` o el JSON `null`. Para retomar la reserva al refrescar.

### DELETE `/citas/bloqueos/mio` (CLIENTE) → 200 `{ liberado: boolean }`
Suelta el bloqueo y avisa por SSE.

### POST `/citas` (CLIENTE) → 201
Mismo body que el bloqueo (exige el bloqueo vigente; 409 si venció).
Respuesta `{ id, estado: "confirmada", inicio, fin, servicios: [{ servicioId, nombre, precio }], total }`.

## Agenda y "mis citas"

### GET `/citas/agenda?fecha=AAAA-MM-DD` (ESTILISTA, CAJERO, ADMIN_SEDE, SUPER_ADMIN)
### GET `/citas/mias` (CLIENTE)
Cada cita (se mantienen todos los campos anteriores: `servicio` = nombres unidos con " + ", `precio` = suma):

```json
{ "id", "inicio", "fin", "estado", "servicio", "precio", "estilista", "cliente", "sede", "pago",
  "servicios": [{ "id": "itemId", "servicioId", "nombre", "precio", "origen": "reserva|agregado",
                  "estadoPago": "adelantado|por_cobrar|cobrado" }],
  "adelanto": 70,        // monto pagado online (pagos aprobados)
  "porCobrar": 40,       // suma de servicios en "por_cobrar"
  "estadoAgenda": "pagado_adelantado|espera_por_cobrar|en_atencion|finalizada|cobrada|pendiente|cancelada" }
```
`mias` agrega además `pagoId`, `pagoCodigo`, `atencion`.

`estadoAgenda`: `cancelada`; `finalizada` (cobrada si hay venta de caja → `cobrada`); `en_atencion`; si está pendiente/confirmada: sin pago online → `pendiente`; pagada sin nada por cobrar → `pagado_adelantado`; pagada con extras por cobrar → `espera_por_cobrar`.

### POST `/citas/{id}/servicios` (ESTILISTA de la cita, CAJERO/ADMIN_SEDE de la sede, SUPER_ADMIN)
Body `{ servicioId }`. Agrega un extra `por_cobrar` y **alarga la cita** lo que dura el servicio. 409 si se cruza con la siguiente cita del estilista o del sillón; 400 si la cita está cancelada/finalizada; 403 sin permiso. Respuesta `{ citaId, item, servicios, porCobrar }` (201).

### DELETE `/citas/{id}/servicios/{itemId}` (mismos permisos)
Quita un extra `agregado` aún no cobrado y acorta la cita (400 si es de la reserva o ya está cobrado). Respuesta `{ citaId, servicios, porCobrar }`.

### PATCH `/citas/{id}/estado` (sin cambios)

## Pagos

- `POST /pagos { citaId }`: el monto es la **suma de los servicios reservados** (`origen = reserva`); los extras se cobran en caja.
- Al aprobarse el pago, los servicios reservados pasan a `adelantado`. Caja (`ventas`) debe marcar `cobrado` lo que cobre.
- `PagosModule` exporta los tokens `PASARELA_PAGOS` y `REPOSITORIO_PAGOS` (archivo `src/pagos/pagos.tokens.ts`) para generar cobros de caja con la misma pasarela.
- El recibo muestra los servicios reservados unidos con " + ".

## Catálogo de servicios (SUPER_ADMIN)

| Método | Ruta | Body | Respuesta |
|---|---|---|---|
| POST | `/catalogo/servicios` | `{ nombre, categoria, descripcion?, precio, precioOferta?, duracionMin (5-480), destacado? }` | servicio |
| PATCH | `/catalogo/servicios/{id}` | parcial + `activo?`; `precioOferta: null` quita la oferta | servicio |
| DELETE | `/catalogo/servicios/{id}` | | servicio con `activo: false` (baja lógica) |
| PUT | `/catalogo/servicios/{id}/estilistas` | `{ estilistaIds: uuid[] }` (reemplaza la lista) | `{ servicioId, estilistaIds }` |

Servicio: `{ id, nombre, categoria, descripcion, duracionMin, precio, precioOferta, destacado, activo }`. 400 si `precioOferta >= precio`. Cada cambio invalida la caché `catalogo:`.

## Tiempo real: GET `/tiempo-real` (público, Server-Sent Events)

Respuesta `text/event-stream` con `X-Accel-Buffering: no`. Se usa con `new EventSource(url)`; reconecta solo (`retry: 3000`). Un comentario `: latido` llega cada 20 s. **Filtros opcionales** en el servidor para no enviar de más: `?estilistaId=` (eventos `turno`), `?sedeId=` (eventos `agenda`) y `?fecha=AAAA-MM-DD` (ambos). Cada evento llega como `data: {json}`:

```json
{ "tipo": "turno",  "estilistaId": "…", "fecha": "2026-12-01", "inicio": "2026-12-01T15:00:00.000Z", "estado": "en_proceso|ocupado|libre" }
{ "tipo": "agenda", "sedeId": "…", "fecha": "2026-12-01" }
```

- `turno`: `inicio` es **cada turno en punto** que toca el rango (una reserva de 75 min a las 10:00 emite 10:00 y 11:00). Se emite al bloquear (`en_proceso`), confirmar o agregar extra (`ocupado`) y al liberar/expirar/cancelar (`libre`, o el estado real si otra persona ya lo tomó). Como una reserva con otra duración puede cambiar de estado por un turno vecino, el cliente debe **volver a pedir la disponibilidad** (con debounce de ~300 ms) al recibir un evento de su estilista y fecha.
- `agenda`: una cita se creó, canceló, cambió de estado o de servicios; el personal vuelve a consultar `/citas/agenda` con su token.
- Los eventos **no llevan datos personales**.
- La expiración de los 5 min emite el aviso unos 0,5 s después de vencer.

### Escalado (más de 20 000 usuarios)

- Redis pub/sub, canal `anycolor:eventos`. **Un solo suscriptor por réplica** reenvía a todas sus conexiones; por conexión solo se guarda la respuesta HTTP y sus filtros. Con `BLOQUEOS=memoria` se usa un emisor en memoria (una instancia).
- Las conexiones cerradas se limpian al instante (`close`); el latido es una línea de texto.
- `infra/nginx.conf`: `location = /api/v1/tiempo-real` con `proxy_buffering off` y `proxy_read_timeout 1h`.

## Base de datos (`db/10-citas-v2.sql`, re-ejecutable)

`cita_servicios (id, cita_id, servicio_id, precio, duracion_min, orden, origen, agregado_por, estado_pago, creado_en)`. `citas.servicio_id` queda como el primer servicio. Las citas existentes se migran con una fila. Datos de prueba: citas de hoy y mañana en las 3 sedes (una con extra por cobrar, tres pagadas por adelanto: códigos AC-DEMO11/12/14/16); se conservan AC-DEMO01 y AC-HIST01.
