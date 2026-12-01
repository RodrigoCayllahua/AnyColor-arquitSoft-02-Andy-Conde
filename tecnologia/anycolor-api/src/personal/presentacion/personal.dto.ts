// DTOs del personal: forma y validación de lo que llega por HTTP
import { PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { SedeQuery } from '../../compartido/alcance-sede';
import { ROLES_PERSONAL, type RolPersonal } from '../dominio/personal';

const recortar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
// Quita tildes y espacios y pasa a mayúsculas: "Ánita " -> "ANITA"
const alias = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/\s+/g, '')
        .toUpperCase()
    : value;
// Un campo vacío se trata como null
const vacioANulo = ({ value }: { value: unknown }) =>
  value === '' ? null : recortar({ value });

const NOMBRE = /^[\p{L}\p{N} .'-]+$/u;

export class CrearPersonalDto {
  @Transform(alias)
  @Matches(/^[A-Z0-9]{2,20}$/, {
    message: 'El alias debe tener de 2 a 20 letras o números, sin espacios',
  })
  alias!: string;

  @Transform(recortar)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  @Matches(NOMBRE, { message: "Los nombres solo pueden tener letras y . ' -" })
  nombres!: string;

  @Transform(recortar)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  @Matches(NOMBRE, {
    message: "Los apellidos solo pueden tener letras y . ' -",
  })
  apellidos!: string;

  @Transform(recortar)
  @Matches(/^\d{8}$/, { message: 'El DNI debe tener 8 dígitos' })
  dni!: string;

  @IsIn(ROLES_PERSONAL)
  rol!: RolPersonal;

  /** Solo la envía el SUPER_ADMIN; el ADMIN_SEDE siempre crea en su sede. */
  @IsOptional()
  @IsUUID('4', { message: 'sedeId no es válido' })
  sedeId?: string | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  porcentajeComision?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  porcentajeComisionProductos?: number;

  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Usa el formato HH:MM' })
  horaEntrada?: string | null;

  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Usa el formato HH:MM' })
  horaSalida?: string | null;

  /** 0 = domingo ... 6 = sábado */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  diaDescanso?: number | null;

  @Transform(vacioANulo)
  @IsOptional()
  @Matches(/^\+?[\d\s-]{6,20}$/, { message: 'El teléfono no es válido' })
  telefono?: string | null;
}

/** Al editar todo es opcional (null en horario o descanso lo quita). */
export class ActualizarPersonalDto extends PartialType(CrearPersonalDto) {}

export class PersonalQuery extends SedeQuery {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string;
}
