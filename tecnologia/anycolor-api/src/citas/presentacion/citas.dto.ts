// DTO: lo que el frontend envía en JSON y sus validaciones.
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsIn,
  IsISO8601,
  IsOptional,
  IsUUID,
  Matches,
} from 'class-validator';

export class ReservaDto {
  // Compatibilidad: un solo servicio. Para varios se usa servicioIds (1 a 4).
  @IsOptional()
  @IsUUID('4', { message: 'servicioId no es válido' })
  servicioId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4, { message: 'Puedes reservar hasta 4 servicios por cita' })
  @ArrayUnique()
  @IsUUID('4', { each: true, message: 'servicioIds no es válido' })
  servicioIds?: string[];

  @IsUUID('4', { message: 'estilistaId no es válido' })
  estilistaId!: string;

  @IsDateString(
    { strict: true },
    {
      message:
        'inicio debe ser una fecha ISO, por ejemplo 2026-11-10T10:00:00-05:00',
    },
  )
  inicio!: string;
}

/** Acepta ?servicioIds=a,b o ?servicioIds=a&servicioIds=b */
const comoLista = ({ value }: { value: unknown }): unknown =>
  Array.isArray(value)
    ? value.flatMap((v: string) => String(v).split(','))
    : typeof value === 'string'
      ? value.split(',').filter(Boolean)
      : value;

export class DisponibilidadQuery {
  @IsOptional()
  @IsUUID('4')
  servicioId?: string;

  @IsOptional()
  @Transform(comoLista)
  @IsArray()
  @ArrayMaxSize(4)
  @IsUUID('4', { each: true })
  servicioIds?: string[];

  @IsUUID('4')
  estilistaId!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'fecha debe tener el formato AAAA-MM-DD',
  })
  @IsISO8601({ strict: true }, { message: 'fecha no es una fecha real' }) // rechaza 2026-13-45
  fecha!: string;
}

export class AgendaQuery {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'fecha debe tener el formato AAAA-MM-DD',
  })
  @IsISO8601({ strict: true }, { message: 'fecha no es una fecha real' }) // rechaza 2026-13-45
  fecha!: string;
}

export class CambiarEstadoDto {
  @IsIn(['iniciar', 'finalizar', 'cancelar'])
  accion!: 'iniciar' | 'finalizar' | 'cancelar';
}

export class AgregarServicioDto {
  @IsUUID('4', { message: 'servicioId no es válido' })
  servicioId!: string;
}

/** Filtros opcionales del canal de tiempo real (menos tráfico por conexión). */
export class TiempoRealQuery {
  @IsOptional()
  @IsUUID('4')
  estilistaId?: string;

  @IsOptional()
  @IsUUID('4')
  sedeId?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fecha?: string;
}
