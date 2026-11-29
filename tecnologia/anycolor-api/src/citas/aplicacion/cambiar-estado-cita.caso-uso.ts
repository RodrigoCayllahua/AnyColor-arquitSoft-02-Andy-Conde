// =============================================================
// APLICACIÓN · Caso de uso: iniciar, finalizar o cancelar una cita (RF08)
// =============================================================
import type { RepositorioCitas } from '../dominio/contratos';
import { NoEncontradoError, PermisoDenegadoError } from '../dominio/errores';

export type AccionCita = 'iniciar' | 'finalizar' | 'cancelar';

export interface UsuarioQueActua {
  id: string;
  rol: string;
  sedeId: string | null;
}

/** Aviso opcional a la bitácora de auditoría (lo conecta la raíz de composición). */
export type AuditarCambioCita = (e: {
  citaId: string;
  sedeId: string;
  usuarioId: string;
  accion: AccionCita;
  estado: string;
}) => Promise<void>;

export class CambiarEstadoCitaCasoUso {
  constructor(
    private readonly citas: RepositorioCitas,
    private readonly auditar?: AuditarCambioCita,
  ) {}

  async ejecutar(citaId: string, accion: AccionCita, usuario: UsuarioQueActua) {
    const cita = await this.citas.obtener(citaId);
    if (!cita) throw new NoEncontradoError('La cita no existe');

    // Permisos: la clienta solo cancela sus citas; el personal solo toca citas de su sede.
    if (usuario.rol === 'CLIENTE') {
      if (cita.clienteId !== usuario.id || accion !== 'cancelar') {
        throw new PermisoDenegadoError(
          'Solo puedes cancelar tus propias citas',
        );
      }
    } else if (
      usuario.rol !== 'SUPER_ADMIN' &&
      cita.sedeId !== usuario.sedeId
    ) {
      throw new PermisoDenegadoError('La cita pertenece a otra sede');
    }

    if (accion === 'iniciar') cita.iniciarAtencion();
    if (accion === 'finalizar') cita.finalizar();
    if (accion === 'cancelar') cita.cancelar();

    await this.citas.actualizarEstado(cita);
    await this.auditar?.({
      citaId: cita.id,
      sedeId: cita.sedeId,
      usuarioId: usuario.id,
      accion,
      estado: cita.estadoActual,
    });
    return { id: cita.id, estado: cita.estadoActual };
  }
}
