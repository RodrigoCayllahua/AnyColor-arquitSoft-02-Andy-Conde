// =============================================================
// PRESENTACIÓN · POST /api/v1/asistente
// Público (también ayuda antes de iniciar sesión), con límite propio de peticiones.
// =============================================================
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Publico } from '../auth/autorizacion';
import { limiteDe } from '../compartido/limite-peticiones';
import { AsistenteService } from './asistente.service';

class MensajeDto {
  @IsIn(['clienta', 'asistente'])
  de!: 'clienta' | 'asistente';

  @IsString()
  @MinLength(1)
  @MaxLength(600)
  texto!: string;
}

class ContextoDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsUUID('all', { each: true })
  seleccion?: string[];

  @IsOptional()
  @IsBoolean()
  tieneEstilista?: boolean;
}

export class ConversacionDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => MensajeDto)
  mensajes!: MensajeDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => ContextoDto)
  contexto?: ContextoDto;
}

@ApiTags('Asistente')
@Controller('asistente')
export class AsistenteController {
  constructor(private readonly asistente: AsistenteService) {}

  /** Responde a la clienta con Claude y propone acciones de reserva. */
  @Publico()
  @Post()
  @HttpCode(200)
  @Throttle({
    default: { limit: limiteDe('LIMITE_ASISTENTE', 30), ttl: 60_000 },
  })
  responder(@Body() dto: ConversacionDto) {
    return this.asistente.responder(dto.mensajes, dto.contexto ?? {});
  }
}
