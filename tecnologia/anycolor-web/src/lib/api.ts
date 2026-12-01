// =============================================================
// Cliente de la API REST: el ÚNICO lugar del frontend que sabe dónde está el backend.
// Cada función hace una petición HTTP con JSON y devuelve los datos ya convertidos.
// =============================================================
import { cerrarSesion, obtenerSesion } from './sesion';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

export type Rol = 'CLIENTE' | 'ESTILISTA' | 'CAJERO' | 'ADMIN_SEDE' | 'SUPER_ADMIN';
export interface Usuario { sub: string; nombre: string; rol: Rol; sedeId: string | null }
/** Los campos de oferta, destacado y descripción pueden faltar mientras la API se actualiza. */
export interface Servicio {
  id: string; nombre: string; categoria: string; duracionMin: number; precio: number;
  precioOferta?: number | null; destacado?: boolean; descripcion?: string | null;
}
export interface Estilista { id: string; nombre: string; sede: string }
export interface Turno { inicio: string; fin: string; estado: 'libre' | 'ocupado' | 'en_proceso' | 'pasado' }
/** Lo que se le atendió a la clienta (viene con la cita cuando ya se cobró en caja). */
export interface AtencionCita {
  ventaId: string; fecha: string; items: ItemVenta[]; total: number; adelanto: number; saldo: number; metodoPago: MetodoPago;
}
export interface CitaVista {
  id: string; inicio: string; fin: string; estado: string;
  servicio: string; precio: number; estilista: string; cliente: string; sede: string;
  pago?: EstadoPago | null;
  /** Solo en /citas/mias: datos del pago adelantado y de la atención, si existen. */
  pagoId?: string | null; pagoCodigo?: string | null; atencion?: AtencionCita | null;
}
export interface ReciboPago {
  pagoId: string; codigo: string; monto: number; fecha: string; estado: string;
  cita: { id: string; servicio: string; estilista: string; sede: string; inicio: string };
}
export interface AtencionPorCodigo {
  cita: { id: string; cliente: string; servicio: string; servicioId: string; estilista: string; inicio: string; estado: string; sede: string; sedeId: string };
  pago: { codigo: string; monto: number; estado: string };
  yaAtendida: boolean;
}
export type EstadoPago = 'pendiente' | 'aprobado' | 'rechazado';
export interface InfoPago { pagoId: string; citaId: string; monto: number; estado: EstadoPago; motivo?: string }
/** Checkout API: lo que necesita el formulario de tarjeta. El monto y el correo los decide la API. */
export interface DatosFormularioTarjeta { pagoId: string; citaId: string; monto: number; servicio: string; correo: string }
/** Lo que devuelve el Card Payment Brick (sin monto ni correo: esos no se envían). */
export interface PagoConTarjeta {
  token: string; payment_method_id: string; issuer_id?: string; installments: number;
  identification?: { type: string; number: string };
}

// Módulos de gestión (ver docs/06-sprint3-integracion-despliegue/02-api-gestion.md)
export interface Sede {
  id: string; nombre: string; direccion: string;
  distrito?: string; mapsUrl?: string | null; telefono?: string | null;
}
export interface Producto { id: string; nombre: string; categoria: string; precio: number; descripcion: string | null }
export interface DatosProducto { nombre: string; categoria: string; precio: number; descripcion?: string }
export interface ItemInventario {
  productoId: string; nombre: string; categoria: string; precio: number;
  stock: number; stockMinimo: number; bajo: boolean;
}
export interface MovimientoInventario { id: string; fecha: string; producto: string; cantidad: number; motivo: string; usuario: string }
export type MetodoPago = 'efectivo' | 'tarjeta' | 'yape';
export type ItemNuevaVenta =
  | { tipo: 'producto'; productoId: string; cantidad: number }
  | { tipo: 'servicio'; servicioId: string; cantidad: number };
export interface ItemVenta { descripcion: string; cantidad: number; precioUnitario: number; subtotal: number }
export interface Venta { id: string; fecha: string; total: number; metodoPago: MetodoPago; items: ItemVenta[]; adelanto?: number; saldo?: number }
export interface VentaDelDia extends Venta { cajero: string; sede: string }
export type EstadoCita = 'pendiente' | 'confirmada' | 'en_atencion' | 'finalizada' | 'cancelada';
export interface ResumenGestion {
  fecha: string;
  citasHoy: number;
  citasPorEstado: Record<EstadoCita, number>;
  ingresosHoy: number;
  ventasHoy: number;
  pagosOnlineHoy: number;
  productosBajoStock: number;
  estilistas: { id: string; nombre: string; citasHoy: number }[];
  ingresos7Dias: { fecha: string; total: number }[];
  serviciosTop: { nombre: string; cantidad: number }[];
}
export interface Personal {
  id: string; nombre: string; rol: Rol; email: string; telefono: string | null; sede: string | null; porcentajeComision: number;
}
export interface RegistroAuditoria {
  id: string; fecha: string; usuario: string; rol: string; accion: string; entidad: string; entidadId: string | null; detalle: unknown;
}

// Contenido editable del sitio y CRM de clientas
export type CategoriaMedio = 'unas' | 'mechas' | 'peinados' | 'color' | 'otros';
export interface Medio {
  id: string; tipo: 'imagen' | 'video'; categoria: CategoriaMedio; titulo: string; url: string; portadaUrl?: string | null;
  activo?: boolean; orden?: number;
}
export interface Testimonio { id: string; nombre: string; servicio: string; texto: string; estrellas: number; activo?: boolean }
export interface TextosSitio { heroTitulo: string; heroSubtitulo: string; mensajePresentacion: string }
export interface ContenidoPublico { textos: Partial<TextosSitio>; medios: Medio[]; testimonios: Testimonio[] }
export interface Clienta {
  id: string; nombre: string; email: string; telefono: string | null;
  totalCitas: number; ultimaVisita: string | null; totalPagado: number; servicioFavorito: string | null;
}

/** Error con el mensaje que envía el backend (por ejemplo "Otra persona está reservando este horario"). */
export class ErrorApi extends Error {
  constructor(public estado: number, mensaje: string) { super(mensaje); }
}

export async function pedir<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  const sesion = obtenerSesion();
  const respuesta = await fetch(API + ruta, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(sesion ? { Authorization: `Bearer ${sesion.token}` } : {}),
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = await respuesta.json().catch(() => null);
  // Token vencido o inválido: se cierra la sesión para que vuelva a ingresar
  if (respuesta.status === 401 && sesion) cerrarSesion();
  if (!respuesta.ok) {
    const mensaje = Array.isArray(datos?.message) ? datos.message.join('. ') : datos?.message;
    throw new ErrorApi(respuesta.status, mensaje ?? 'Error de conexión con el servidor');
  }
  return datos as T;
}

export const api = {
  // Autenticación
  login: (email: string, clave: string) =>
    pedir<{ token: string; usuario: Usuario }>('POST', '/auth/login', { email, clave }),
  registro: (nombre: string, email: string, clave: string, telefono: string) =>
    pedir<{ token: string; usuario: Usuario }>('POST', '/auth/registro', { nombre, email, clave, telefono }),

  // Catálogo
  servicios: () => pedir<Servicio[]>('GET', '/catalogo/servicios'),
  estilistas: (servicioId: string) => pedir<Estilista[]>('GET', `/catalogo/servicios/${encodeURIComponent(servicioId)}/estilistas`),

  // Citas
  disponibilidad: (servicioId: string, estilistaId: string, fecha: string) =>
    pedir<{ turnos: Turno[] }>('GET', `/citas/disponibilidad?${new URLSearchParams({ servicioId, estilistaId, fecha })}`),
  bloquear: (servicioId: string, estilistaId: string, inicio: string) =>
    pedir<{ inicio: string; fin: string; expiraEn: string }>('POST', '/citas/bloqueos', { servicioId, estilistaId, inicio }),
  confirmar: (servicioId: string, estilistaId: string, inicio: string) =>
    pedir<{ id: string; estado: string }>('POST', '/citas', { servicioId, estilistaId, inicio }),
  misCitas: () => pedir<CitaVista[]>('GET', '/citas/mias'),
  agenda: (fecha: string) => pedir<CitaVista[]>('GET', `/citas/agenda?${new URLSearchParams({ fecha })}`),
  cambiarEstado: (id: string, accion: 'iniciar' | 'finalizar' | 'cancelar') =>
    pedir<{ id: string; estado: string }>('PATCH', `/citas/${encodeURIComponent(id)}/estado`, { accion }),

  // Pagos
  pagar: (citaId: string) =>
    pedir<{ pagoId: string; urlPago: string; monto: number; proveedor: 'simulado' | 'mercadopago' }>('POST', '/pagos', { citaId }),
  verificarPago: (pagoId: string, idPagoProveedor?: string) =>
    pedir<InfoPago>('POST', '/pagos/verificar', { pagoId, idPagoProveedor }),
  recibo: (pagoId: string) => pedir<ReciboPago>('GET', `/pagos/${encodeURIComponent(pagoId)}/recibo`),
  atencionPorCodigo: (codigo: string) => pedir<AtencionPorCodigo>('GET', `/ventas/atencion/${encodeURIComponent(codigo.trim())}`),
  simularPago: (pagoId: string, resultado: 'aprobado' | 'rechazado') =>
    pedir<InfoPago>('POST', `/pagos/simulado/${encodeURIComponent(pagoId)}`, { resultado }),
  datosTarjeta: (pagoId: string) =>
    pedir<DatosFormularioTarjeta>('GET', `/pagos/${encodeURIComponent(pagoId)}/tarjeta`),
  pagarConTarjeta: (pagoId: string, datos: PagoConTarjeta) =>
    pedir<InfoPago>('POST', `/pagos/${encodeURIComponent(pagoId)}/tarjeta`, datos),

  // Catálogo ampliado
  sedes: () => pedir<Sede[]>('GET', '/catalogo/sedes'),
  productos: () => pedir<Producto[]>('GET', '/catalogo/productos'),
  crearProducto: (datos: DatosProducto) => pedir<Producto>('POST', '/catalogo/productos', datos),
  editarProducto: (id: string, datos: Partial<DatosProducto> & { activo?: boolean }) =>
    pedir<Producto>('PATCH', `/catalogo/productos/${encodeURIComponent(id)}`, datos),

  // Inventario
  inventario: (sedeId?: string) => pedir<ItemInventario[]>('GET', `/inventario${consulta({ sedeId })}`),
  movimientos: () => pedir<MovimientoInventario[]>('GET', '/inventario/movimientos'),
  registrarMovimiento: (datos: { productoId: string; cantidad: number; motivo: string; sedeId?: string }) =>
    pedir<{ productoId: string; stock: number }>('POST', '/inventario/movimientos', datos),

  // Ventas
  vender: (items: ItemNuevaVenta[], metodoPago: MetodoPago, citaId?: string, sedeId?: string) =>
    pedir<Venta>('POST', '/ventas', { items, metodoPago, citaId, sedeId }),
  ventas: (fecha: string) => pedir<VentaDelDia[]>('GET', `/ventas${consulta({ fecha })}`),

  // Reportes, personal y auditoría
  resumen: (fecha: string, sedeId?: string) => pedir<ResumenGestion>('GET', `/reportes/resumen${consulta({ fecha, sedeId })}`),
  personal: () => pedir<Personal[]>('GET', '/personal'),
  auditoria: () => pedir<RegistroAuditoria[]>('GET', '/auditoria'),

  // Contenido del sitio (público para leer; solo SUPER_ADMIN edita)
  contenido: () => pedir<ContenidoPublico>('GET', '/contenido'),
  guardarTextos: (textos: TextosSitio) => pedir<TextosSitio>('PUT', '/contenido/textos', textos),
  mediosAdmin: () => pedir<Medio[]>('GET', '/contenido/medios/admin'),
  editarMedio: (id: string, datos: Partial<Pick<Medio, 'titulo' | 'categoria' | 'orden' | 'activo'>>) =>
    pedir<Medio>('PATCH', `/contenido/medios/${encodeURIComponent(id)}`, datos),
  borrarMedio: (id: string) => pedir<unknown>('DELETE', `/contenido/medios/${encodeURIComponent(id)}`),
  testimoniosAdmin: () => pedir<Testimonio[]>('GET', '/contenido/testimonios/admin'),
  crearTestimonio: (datos: Omit<Testimonio, 'id'>) => pedir<Testimonio>('POST', '/contenido/testimonios', datos),
  editarTestimonio: (id: string, datos: Partial<Omit<Testimonio, 'id'>>) =>
    pedir<Testimonio>('PATCH', `/contenido/testimonios/${encodeURIComponent(id)}`, datos),
  borrarTestimonio: (id: string) => pedir<unknown>('DELETE', `/contenido/testimonios/${encodeURIComponent(id)}`),

  // CRM
  clientas: (q?: string) => pedir<Clienta[]>('GET', `/clientas${consulta({ q: q?.trim() })}`),
};

/** Sube un archivo con barra de progreso (fetch aún no informa el avance de la subida). */
export function subirMedio(archivo: File, titulo: string, categoria: CategoriaMedio, alAvanzar: (pct: number) => void) {
  return new Promise<Medio>((resolver, rechazar) => {
    const sesion = obtenerSesion();
    const forma = new FormData();
    forma.append('archivo', archivo);
    forma.append('titulo', titulo);
    forma.append('categoria', categoria);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API}/contenido/medios`);
    if (sesion) xhr.setRequestHeader('Authorization', `Bearer ${sesion.token}`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) alAvanzar(Math.round((e.loaded / e.total) * 100)); };
    xhr.onerror = () => rechazar(new ErrorApi(0, 'Error de conexión con el servidor'));
    xhr.onload = () => {
      let datos: { message?: string | string[] } | null = null;
      try { datos = JSON.parse(xhr.responseText); } catch { /* respuesta sin JSON */ }
      if (xhr.status === 401 && sesion) cerrarSesion();
      if (xhr.status >= 200 && xhr.status < 300) return resolver(datos as unknown as Medio);
      const m = Array.isArray(datos?.message) ? datos.message.join('. ') : datos?.message;
      rechazar(new ErrorApi(xhr.status, m ?? 'No se pudo subir el archivo'));
    };
    xhr.send(forma);
  });
}

/** Las url pueden ser locales ('/resultados/...') o rutas de la API: a estas últimas se les antepone su origen. */
export const origenApi = new URL(API).origin;
export const urlMedio = (url: string | null | undefined) =>
  !url ? '' : /^https?:\/\//.test(url) || url.startsWith('/resultados/') ? url : origenApi + (url.startsWith('/') ? '' : '/') + url;

/** Arma el query string omitiendo los valores vacíos. */
function consulta(params: Record<string, string | undefined>) {
  const limpio = Object.entries(params).filter((p): p is [string, string] => !!p[1]);
  return limpio.length ? `?${new URLSearchParams(limpio)}` : '';
}

/** Utilidades de formato para Perú */
export const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' });
export const fechaLarga = (iso: string) =>
  new Date(iso).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Lima' });
export const soles = (monto: number) => `S/ ${Number(monto).toFixed(2)}`;
export const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' });
/** Fecha "AAAA-MM-DD" (hora de Lima) escrita en español; se fija al mediodía para evitar saltos de día. */
export const fechaDeDia = (dia: string, opciones: Intl.DateTimeFormatOptions) =>
  new Date(`${dia}T12:00:00-05:00`).toLocaleDateString('es-PE', { ...opciones, timeZone: 'America/Lima' });
/** Precio que paga la clienta: el de oferta si existe y es menor. */
export const precioFinal = (s: Pick<Servicio, 'precio' | 'precioOferta'>) =>
  s.precioOferta != null && s.precioOferta < s.precio ? s.precioOferta : s.precio;
export const hoyEnLima = (diasMas = 0) =>
  new Date(Date.now() + diasMas * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
