# 02. API del sistema de gestión (contrato)

Contrato entre la API y la aplicación web para los módulos de gestión. Prefijo `/api/v1`. Todas las rutas exigen token salvo las marcadas como **público**. "Su sede" = la `sedeId` del token; `SUPER_ADMIN` ve todas las sedes y puede filtrar con `?sedeId=`.

## Modelo de datos nuevo (una sola base de datos, filas separadas por `sede_id`)

| Tabla | Para qué |
|---|---|
| `productos` | Catálogo único de productos de la cadena (nombre, categoría, precio, descripción, activo) |
| `inventario` | Stock de cada producto **por sede** (`sede_id + producto_id`, `stock >= 0`, `stock_minimo`) |
| `movimientos_inventario` | Kardex: entradas, salidas, ajustes y ventas, con usuario y motivo |
| `ventas` / `venta_items` | Ventas de caja por sede (productos y servicios), método de pago, total |
| `auditoria` | Bitácora: quién hizo qué y cuándo (EQ-06) |

## Endpoints

### Catálogo
| Método | Ruta | Acceso | Respuesta |
|---|---|---|---|
| GET | `/catalogo/productos` | público | `[{ id, nombre, categoria, precio, descripcion }]` (solo activos) |
| POST | `/catalogo/productos` | SUPER_ADMIN | body `{ nombre, categoria, precio, descripcion? }` → producto |
| PATCH | `/catalogo/productos/{id}` | SUPER_ADMIN | body parcial `{ nombre?, categoria?, precio?, descripcion?, activo? }` → producto |

### Inventario (por sede)
| Método | Ruta | Acceso | Respuesta |
|---|---|---|---|
| GET | `/inventario` | ADMIN_SEDE, CAJERO, SUPER_ADMIN (`?sedeId=`) | `[{ productoId, nombre, categoria, precio, stock, stockMinimo, bajo }]` |
| POST | `/inventario/movimientos` | ADMIN_SEDE, SUPER_ADMIN (body `sedeId` obligatorio para SUPER_ADMIN) | body `{ productoId, cantidad (entero ≠ 0, + entrada / − salida), motivo }` → `{ productoId, stock }`; 409 si quedaría negativo |
| GET | `/inventario/movimientos` | ADMIN_SEDE, SUPER_ADMIN | últimos 50: `[{ id, fecha, producto, cantidad, motivo, usuario }]` |

### Ventas (caja / POS)
| Método | Ruta | Acceso | Respuesta |
|---|---|---|---|
| POST | `/ventas` | CAJERO, ADMIN_SEDE | body `{ items: [{ tipo: 'producto', productoId, cantidad } \| { tipo: 'servicio', servicioId, cantidad }], metodoPago: 'efectivo' \| 'tarjeta' \| 'yape', citaId? }` → `{ id, fecha, total, metodoPago, items: [{ descripcion, cantidad, precioUnitario, subtotal }] }`. En **una transacción**: guarda la venta y descuenta el stock de su sede; 409 si no hay stock. Los precios los pone el servidor. |
| GET | `/ventas?fecha=AAAA-MM-DD` | CAJERO, ADMIN_SEDE, SUPER_ADMIN | `[{ id, fecha, total, metodoPago, cajero, sede, items: [...] }]` |

### Reportes (dashboard)
| Método | Ruta | Acceso | Respuesta |
|---|---|---|---|
| GET | `/reportes/resumen?fecha=AAAA-MM-DD` | ADMIN_SEDE, CAJERO, SUPER_ADMIN (`?sedeId=`) | `{ fecha, citasHoy, citasPorEstado: { pendiente, confirmada, en_atencion, finalizada, cancelada }, ingresosHoy, ventasHoy, pagosOnlineHoy, productosBajoStock, estilistas: [{ id, nombre, citasHoy }], ingresos7Dias: [{ fecha, total }], serviciosTop: [{ nombre, cantidad }] }` |

### Personal
| Método | Ruta | Acceso | Respuesta |
|---|---|---|---|
| GET | `/personal` | ADMIN_SEDE, SUPER_ADMIN | `[{ id, nombre, rol, email, telefono, sede, porcentajeComision }]` (trabajadores, sin clientas) |

### Auditoría
| Método | Ruta | Acceso | Respuesta |
|---|---|---|---|
| GET | `/auditoria` | ADMIN_SEDE (su sede), SUPER_ADMIN | últimos 100: `[{ id, fecha, usuario, rol, accion, entidad, entidadId, detalle }]` |

Acciones registradas: `venta.crear`, `inventario.movimiento`, `cita.estado`, `pago.aprobado`, `producto.crear`, `producto.editar`.

## Menú del sistema de gestión según el rol

| Módulo | SUPER_ADMIN | ADMIN_SEDE | CAJERO | ESTILISTA |
|---|---|---|---|---|
| Dashboard | ✔ | ✔ | ✔ | — |
| Agenda | ✔ | ✔ | ✔ | ✔ (solo la suya) |
| Ventas (caja) | — | ✔ | ✔ | — |
| Inventario | ✔ | ✔ | ✔ (solo lectura) | — |
| Catálogo | ✔ (edita) | ✔ (ve) | — | — |
| Personal | ✔ | ✔ | — | — |
| Auditoría | ✔ | ✔ | — | — |
