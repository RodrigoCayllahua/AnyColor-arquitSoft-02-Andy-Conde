// =============================================================
// APLICACIÓN · Marcar entrada y salida (el propio trabajador o un administrador)
// =============================================================
import type { UsuarioToken } from '../../auth/autorizacion';
import {
  NoEncontradoError,
  PermisoDenegadoError,
  ReglaNegocioError,
} from '../../citas/dominio/errores';
import {
  ahoraEnLima,
  calcularJornada,
  horarioDelDia,
  type RepositorioAsistencia,
} from '../dominio/asistencia';

export class MarcarAsistenciaCasoUso {
  constructor(
    private readonly repo: RepositorioAsistencia,
    private readonly reloj: () => Date = () => new Date(),
  ) {}

  /**
   * Marca entrada o salida. Sin `personalId` marca el propio usuario. Un ADMIN_SEDE marca a
   * alguien de su sede y puede indicar la hora (HH:MM) y la fecha para corregir olvidos.
   */
  async marcar(
    tipo: 'entrada' | 'salida',
    actor: UsuarioToken,
    opciones: { personalId?: string; hora?: string; fecha?: string } = {},
  ) {
    const objetivoId = opciones.personalId ?? actor.sub;
    const esAdmin = actor.rol === 'ADMIN_SEDE' || actor.rol === 'SUPER_ADMIN';
    if (objetivoId !== actor.sub && !esAdmin)
      throw new PermisoDenegadoError('Solo puedes marcar tu propia asistencia');

    const p = await this.repo.personal(objetivoId);
    if (!p)
      throw new NoEncontradoError('El trabajador no existe o no tiene sede');
    if (actor.rol === 'ADMIN_SEDE' && p.sedeId !== actor.sedeId)
      throw new PermisoDenegadoError(
        'Solo puedes marcar al personal de tu sede',
      );

    const ahora = ahoraEnLima(this.reloj());
    // La hora y la fecha manuales son solo para administradores
    const hora = esAdmin && opciones.hora ? opciones.hora : ahora.hora;
    const fecha = esAdmin && opciones.fecha ? opciones.fecha : ahora.fecha;
    const marca = await this.repo.marca(p.id, fecha);
    const horario = horarioDelDia(p, fecha);

    if (tipo === 'entrada') {
      if (marca?.entrada)
        throw new ReglaNegocioError(
          `Ya hay una entrada registrada a las ${marca.entrada}`,
        );
      const j = calcularJornada(horario, hora, null);
      return this.repo.registrarEntrada(
        p,
        fecha,
        hora,
        j.tardanzaMin,
        j.horasProgramadas,
        actor.sub,
      );
    }

    if (!marca?.entrada)
      throw new ReglaNegocioError('Primero registra la entrada');
    if (marca.salida)
      throw new ReglaNegocioError(
        `Ya hay una salida registrada a las ${marca.salida}`,
      );
    if (hora <= marca.entrada)
      throw new ReglaNegocioError('La salida debe ser posterior a la entrada');
    return this.repo.registrarSalida(
      p,
      fecha,
      hora,
      calcularJornada(horario, marca.entrada, hora),
      actor.sub,
    );
  }
}
