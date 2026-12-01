# 03. Requisitos funcionales

| ID | Requisito funcional | Prioridad |
| --- | --- | --- |
| RF01 | El sistema debe permitir registrar, autenticar y recuperar el acceso de usuarios. | Alta |
| RF02 | El sistema debe gestionar roles y permisos (RBAC) con alcance por sede. | Alta |
| RF03 | El sistema debe permitir crear y administrar sedes, sillones y estaciones de trabajo. | Alta |
| RF04 | El sistema debe permitir crear, editar, activar/desactivar servicios y productos (categoría, duración, precio, insumos, estilistas habilitados, imagen). | Alta |
| RF05 | El sistema debe permitir consultar disponibilidad de estilistas y horarios en tiempo real. | Alta |
| RF06 | El sistema debe permitir reservar y confirmar citas. | Alta |
| RF07 | El sistema debe bloquear temporalmente el estilista y el sillón durante 5 minutos al iniciar una reserva. | Alta |
| RF08 | El sistema debe gestionar los estados de la cita: pendiente, confirmada, en atención, finalizada, cancelada. | Alta |
| RF09 | El sistema debe registrar ventas de servicios y productos. | Alta |
| RF10 | El sistema debe admitir efectivo, tarjeta y Yape/Plin, con operaciones idempotentes. | Alta |
| RF11 | El sistema debe emitir comprobante interno y ticket térmico, guardando solo el identificador de transacción. | Media |
| RF12 | El sistema debe descontar de forma transaccional el inventario asociado a una venta o servicio. | Alta |
| RF13 | El sistema debe permitir ajustes de inventario con motivo, soporte y responsable. | Media |
| RF14 | El sistema debe emitir alertas de stock bajo o agotado y conservar el historial de movimientos. | Media |
| RF15 | El sistema debe registrar asistencia, turnos y descansos del personal. | Media |
| RF16 | El sistema debe calcular automáticamente la comisión por servicio finalizado según el porcentaje del estilista. | Alta |
| RF17 | El estilista debe poder consultar su producción diaria y comisiones acumuladas del mes. | Media |
| RF18 | El sistema debe gestionar apertura, arqueo y cierre de caja por sede. | Alta |
| RF19 | El sistema debe generar reportes de ingresos, atenciones, servicios populares y consumo de stock. | Media |
| RF20 | El administrador de sede debe ver únicamente las métricas de su sede. | Alta |
| RF21 | El superadministrador debe ver indicadores consolidados y comparativos entre sedes. | Media |
| RF22 | El sistema debe enviar confirmaciones y recordatorios de cita (de forma asíncrona). | Media |
| RF23 | El sistema debe registrar en una bitácora de auditoría las acciones críticas (caja, anulaciones, ajustes, cuentas). | Alta |
| RF24 | El sistema debe exportar reportes en CSV o Excel. | Baja |
| RF25 | El sistema debe permitir reservar de 1 a 4 servicios en una cita con una misma estilista habilitada para todos, con turnos de 1 hora en punto y duración total máxima de 180 minutos (un servicio de más de 180 minutos no se reserva en línea). | Alta |
| RF26 | El sistema debe publicar en tiempo real (SSE) el estado de cada turno (disponible, reservando, ocupado) y los cambios de agenda, sin datos personales. | Alta |
| RF27 | El sistema debe permitir a la clienta consultar y soltar su bloqueo vigente para retomar la reserva al refrescar la página; solo puede tener un bloqueo a la vez. | Media |
| RF28 | El sistema debe permitir agregar o quitar servicios extra en una cita en atención, alargando o acortando la cita sin cruces (PostgreSQL EXCLUDE como guardia final). | Alta |
| RF29 | El sistema debe calcular el estado de agenda de cada cita (pendiente, pagado por adelantado, espera por cobrar, en atención, finalizada, cobrada, cancelada) y el monto por cobrar de cada servicio. | Alta |
| RF30 | El sistema debe cobrar el adelanto de la cita por una pasarela (simulada o Mercado Pago de prueba) calculando el monto en el servidor, y emitir un código y un QR de atención. | Alta |
| RF31 | El sistema debe registrar ventas con correlativo por sede sin huecos, calculadas en el servidor, y admitir pagos múltiples (efectivo, Yape, Plin, tarjeta, transferencia, puntos, dólar, Mercado Pago) con vuelto solo en efectivo. | Alta |
| RF32 | El sistema debe aplicar descuento (monto o porcentaje), propinas por trabajador y el adelanto de la cita al total de la venta. | Alta |
| RF33 | El sistema debe permitir ventas pendientes que se cobran luego, en parte o total, y generar un cobro por pasarela con enlace de pago. | Media |
| RF34 | El sistema debe registrar vales de efectivo del personal y ventas a un trabajador (sin acumulación de puntos). | Media |
| RF35 | El sistema debe listar ventas con filtros y paginación y permitir anularlas con motivo, devolviendo stock, revirtiendo puntos, liberando el adelanto y reabriendo la cita. | Alta |
| RF36 | El sistema debe mostrar la caja diaria por sede: ventas finalizadas, pendientes y anuladas, total por método de pago, adelantos, descuentos y propinas. | Alta |
| RF37 | El sistema debe gestionar al personal con alias, nombres, DNI, rol, sede, comisiones y horario, generando el correo DNI@anycolor.pe y una clave inicial igual al DNI. | Alta |
| RF38 | El sistema debe obligar a cambiar la clave en el primer ingreso y permitir cambiarla después (8 a 72 caracteres con letras y números); el personal tiene sesión de 8 horas y la clienta de 4 días. | Alta |
| RF39 | El sistema debe enviar personal y clientas eliminados a una papelera y permitir restaurarlos durante 30 días; un usuario eliminado no puede iniciar sesión. | Media |
| RF40 | El sistema debe permitir crear, buscar, editar y eliminar clientas (con DNI y teléfono) y restablecer su clave con una clave temporal que se muestra una sola vez. | Alta |
| RF41 | El sistema debe asignar a cada clienta un código QR personal que el personal puede leer para abrir su ficha (últimas citas y compras). | Media |
| RF42 | El sistema debe llevar puntos de clientas (100 puntos = S/ 1; 10 pts por S/ en servicios y 5 en productos; tarjeta al 95 %; 200 de bienvenida), con historial de movimientos y topes de canje por tipo de ítem. | Media |
| RF43 | El sistema debe registrar entrada y salida del personal con la hora de Lima, y permitir al administrador corregirlas. | Media |
| RF44 | El sistema debe calcular tardanza (mayor si pasa de 10 minutos), horas trabajadas con almuerzo de 1 hora en turnos de 5 horas o más, y horas extra o saldo del periodo. | Media |
| RF45 | El sistema debe reportar la producción de cada estilista y su comisión de servicios y de productos en un rango de fechas (máximo 366 días). | Alta |
| RF46 | El sistema debe generar el reporte de administración: ingresos, ticket promedio, descuentos, propinas, método de pago, ventas por día y por sede. | Media |
| RF47 | El sistema debe ofrecer a cada trabajador su reporte personal de producción, caja y asistencia. | Media |
| RF48 | El sistema debe permitir crear, editar, poner en oferta, dar de baja y asignar estilistas a los servicios del catálogo, invalidando la caché. | Media |

### Requisitos de la fase 2 (pendientes)

| ID | Requisito funcional | Prioridad |
| --- | --- | --- |
| RF49 | El sistema debe ofrecer un asistente virtual con IA que oriente a la clienta sobre servicios, horarios y precios. | Media |
| RF50 | El sistema debe usar IA para resumir y explicar los reportes de administración. | Baja |
| RF51 | El sistema debe calcular la nómina del personal con sueldo base, comisiones, horas extra, tardanzas y vales. | Media |
| RF52 | El sistema debe otorgar un bono de puntos a la clienta en su cumpleaños. | Baja |

## Estado de implementación

| Requisitos | Estado |
| --- | --- |
| RF01 a RF03, RF04 a RF11, RF16 a RF21, RF23 | Implementados (sprints 2 y 3) |
| RF12 | Implementado en la venta (descuenta stock y lo devuelve al anular) |
| RF13, RF14, RF15 (descansos), RF22, RF24 | Pendientes (fase 2); el horario y la asistencia de RF15 ya están en RF43 y RF44 |
| RF25 a RF48 | Implementados en la fase 1 (RF30 y RF33 con pasarela sandbox) |
| RF49 a RF52 | Fase 2 |

## Trazabilidad RF → HU

| Requisito | Historia |
| --- | --- |
| RF25 | HU14 |
| RF26 | HU15 |
| RF27 | HU16 |
| RF28 | HU17 |
| RF29 | HU18 |
| RF30 | HU19 |
| RF31 | HU20 |
| RF32 | HU20 |
| RF33 | HU21 |
| RF34 | HU22 |
| RF35 | HU23 |
| RF36 | HU24 |
| RF37 | HU25 |
| RF38 | HU26 |
| RF39 | HU27 |
| RF40 | HU28 |
| RF41 | HU29 |
| RF42 | HU30 |
| RF43 | HU31 |
| RF44 | HU32 |
| RF45 | HU33 |
| RF46 | HU34 |
| RF47 | HU35 |
| RF48 | HU36 |
| RF49 | HU37 |
| RF50 | HU38 |
| RF51 | HU39 |
| RF52 | HU40 |
