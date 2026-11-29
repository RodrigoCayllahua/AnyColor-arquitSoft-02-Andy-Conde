// =============================================================
// Alcance por sede: el personal solo ve y toca su sede; el SUPER_ADMIN elige.
// =============================================================
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { IsISO8601, IsOptional, IsUUID, Matches } from 'class-validator';
import type { UsuarioToken } from '../auth/autorizacion';

export const ZONA_HORARIA = 'America/Lima';

/** Para lecturas: null significa "todas las sedes" (solo el SUPER_ADMIN sin filtro). */
export function sedeParaLeer(
  u: UsuarioToken,
  sedeIdPedida?: string,
): string | null {
  if (u.rol === 'SUPER_ADMIN') return sedeIdPedida ?? null;
  if (!u.sedeId)
    throw new ForbiddenException('Tu usuario no tiene una sede asignada');
  return u.sedeId;
}

/** Para escrituras: siempre una sede concreta. */
export function sedeParaEscribir(
  u: UsuarioToken,
  sedeIdPedida?: string,
): string {
  if (u.rol === 'SUPER_ADMIN') {
    if (!sedeIdPedida)
      throw new BadRequestException('Indica la sede (sedeId) para esta acción');
    return sedeIdPedida;
  }
  if (!u.sedeId)
    throw new ForbiddenException('Tu usuario no tiene una sede asignada');
  return u.sedeId;
}

/** Fecha de hoy en Lima (AAAA-MM-DD). */
export function hoyEnLima(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: ZONA_HORARIA });
}

export class SedeQuery {
  @IsOptional()
  @IsUUID('4', { message: 'sedeId no es válido' })
  sedeId?: string;
}

export class FechaSedeQuery extends SedeQuery {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'fecha debe tener el formato AAAA-MM-DD',
  })
  @IsISO8601({ strict: true }, { message: 'fecha no es una fecha real' })
  fecha?: string;
}
