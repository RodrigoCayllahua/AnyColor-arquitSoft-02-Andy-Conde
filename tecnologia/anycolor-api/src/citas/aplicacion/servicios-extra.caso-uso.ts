// =============================================================
// APLICACIÓN · Servicios extra durante la atención
// La estilista (o caja) agrega un servicio a la cita: queda "por cobrar" y la cita se alarga.
// Si el alargue se cruza con la siguiente cita del mismo estilista o sillón → 409.
// =============================================================
import type {
  PublicadorEventos,
  RepositorioCatalogo,
  RepositorioCitas,
  RepositorioItemsCita,
  ServicioBloqueos,
} from '../dominio/contratos';
import {
  HorarioOcupadoError,
  NoEncontradoError,
  PermisoDenegadoError,
  ReglaNegocioError,
} from '../dominio/errores';
import type { Cita } from '../dominio/modelos/cita.modelo';
import { RangoHorario } from '../dominio/modelos/rango-horario';
import type { UsuarioQueActua } from './cambiar-estado-cita.caso-uso';
import { avisarAgenda, avisarTurnos, reavisarTurnos } from './eventos-turnos';

export type AuditarServicioExtra = (e: {
  citaId: string;
  sedeId: string;
  usuarioId: string;
  accion: 'agregar' | 'quitar';
  servicioId: string;
  precio: number;
}) => Promise<void>;

export class ServiciosExtraCasoUso {
  constructor(
    private readonly citas: RepositorioCitas,
    private readonly items: RepositorioItemsCita,
    private readonly catalogo: RepositorioCatalogo,
    private readonly bloqueos: ServicioBloqueos,
    private readonly auditar?: AuditarServicioExtra,
    private readonly eventos?: PublicadorEventos,
  ) {}

  async agregar(citaId: string, servicioId: string, usuario: UsuarioQueActua) {
    const cita = await this.citaEditable(citaId, usuario);
    const servicio = await this.catalogo.obtenerServicio(servicioId);
    if (!servicio) throw new NoEncontradoError('El servicio no existe');

    // El alargue (desde donde termina hoy la cita) no puede cruzarse con la siguiente cita
    const cola = RangoHorario.desdeDuracion(
      cita.rango.fin,
      servicio.duracionMin,
    );
    const cruces = await this.citas.buscarSolapadas(
      { estilistaId: cita.estilistaId, sillonId: cita.sillonId },
      cola,
    );
    if (cruces.some((c) => c.id !== cita.id))
      throw new HorarioOcupadoError(
        'El servicio extra se cruza con la siguiente cita',
      );

    const item = await this.items.agregar(cita, servicio, usuario.id);
    await this.auditar?.({
      citaId: cita.id,
      sedeId: cita.sedeId,
      usuarioId: usuario.id,
      accion: 'agregar',
      servicioId,
      precio: item.precio,
    });
    await avisarTurnos(
      this.eventos,
      cita.estilistaId,
      cola.inicio,
      cola.fin,
      'ocupado',
    );
    await avisarAgenda(this.eventos, cita.sedeId, cita.rango.inicio);
    return this.resumen(cita.id, item.id);
  }

  async quitar(citaId: string, itemId: string, usuario: UsuarioQueActua) {
    const cita = await this.citaEditable(citaId, usuario);
    const item = await this.items.obtener(citaId, itemId);
    if (!item) throw new NoEncontradoError('El servicio no está en la cita');
    if (item.origen !== 'agregado')
      throw new ReglaNegocioError(
        'Solo se pueden quitar los servicios extra agregados en la atención',
      );
    if (item.estadoPago === 'cobrado')
      throw new ReglaNegocioError('Ese servicio ya fue cobrado');

    await this.items.quitar(cita, item);
    await this.auditar?.({
      citaId: cita.id,
      sedeId: cita.sedeId,
      usuarioId: usuario.id,
      accion: 'quitar',
      servicioId: item.servicioId,
      precio: item.precio,
    });
    // La cita se acortó: los turnos del final pueden haber quedado libres
    const fin = new Date(cita.rango.fin.getTime());
    const nuevoFin = new Date(fin.getTime() - item.duracionMin * 60_000);
    if (this.eventos) {
      await reavisarTurnos(
        this.eventos,
        this.citas,
        this.bloqueos,
        { id: cita.estilistaId, sillonId: cita.sillonId },
        nuevoFin,
        fin,
      );
    }
    await avisarAgenda(this.eventos, cita.sedeId, cita.rango.inicio);
    return this.resumen(cita.id);
  }

  /** Cita existente, sin cerrar, y sobre la que el usuario tiene permiso. */
  private async citaEditable(
    citaId: string,
    usuario: UsuarioQueActua,
  ): Promise<Cita> {
    const cita = await this.citas.obtener(citaId);
    if (!cita) throw new NoEncontradoError('La cita no existe');
    const permitido =
      usuario.rol === 'SUPER_ADMIN' ||
      (usuario.rol === 'ESTILISTA' && cita.estilistaId === usuario.id) ||
      ((usuario.rol === 'CAJERO' || usuario.rol === 'ADMIN_SEDE') &&
        cita.sedeId === usuario.sedeId);
    if (!permitido)
      throw new PermisoDenegadoError('No puedes modificar esta cita');
    if (['cancelada', 'finalizada'].includes(cita.estadoActual))
      throw new ReglaNegocioError('La cita ya está cerrada');
    return cita;
  }

  private async resumen(citaId: string, itemId?: string) {
    const lista = await this.items.listar(citaId);
    const porCobrar = lista
      .filter((i) => i.estadoPago === 'por_cobrar')
      .reduce((t, i) => t + i.precio, 0);
    const item = lista.find((i) => i.id === itemId);
    return {
      citaId,
      ...(item ? { item: aVistaItem(item) } : {}),
      servicios: lista.map(aVistaItem),
      porCobrar,
    };
  }
}

function aVistaItem(i: {
  id: string;
  servicioId: string;
  nombre: string;
  precio: number;
  origen: string;
  estadoPago: string;
}) {
  return {
    id: i.id,
    servicioId: i.servicioId,
    nombre: i.nombre,
    precio: i.precio,
    origen: i.origen,
    estadoPago: i.estadoPago,
  };
}
