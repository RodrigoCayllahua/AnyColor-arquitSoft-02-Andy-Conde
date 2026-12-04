// =============================================================
// PRESENTACIÓN · POST /api/v1/asistente
// Público (también ayuda antes de iniciar sesión), con límite propio de peticiones.
// =============================================================
import {
  Body,
  Controller,
  HttpCode,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Publico } from '../auth/autorizacion';
import { limiteDe } from '../compartido/limite-peticiones';
import { AsistenteService } from './asistente.service';
import { VozService } from './voz.service';

class MensajeDto {
  @IsIn(['clienta', 'asistente'])
  de!: 'clienta' | 'asistente';

  @IsString()
  @MinLength(1)
  @MaxLength(600)
  texto!: string;
}

class EstilistaDto {
  @IsUUID('all')
  id!: string;

  @IsString()
  @MaxLength(80)
  nombre!: string;

  @IsString()
  @MaxLength(80)
  sede!: string;
}

class ContextoDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  nombre?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3)
  paso?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => EstilistaDto)
  estilistas?: EstilistaDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsUUID('all', { each: true })
  seleccion?: string[];

  @IsOptional()
  @IsBoolean()
  tieneEstilista?: boolean;
}

export class VozDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  texto!: string;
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
  constructor(
    private readonly asistente: AsistenteService,
    private readonly voz: VozService,
  ) {}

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

  /** Devuelve en MP3 lo que Dyro dice, con su voz natural (ElevenLabs). */
  @Publico()
  @Post('voz')
  @HttpCode(200)
  @Throttle({
    default: { limit: limiteDe('LIMITE_VOZ', 40), ttl: 60_000 },
  })
  async hablar(@Body() dto: VozDto) {
    const audio = await this.voz.sintetizar(dto.texto);
    return new StreamableFile(audio, {
      type: 'audio/mpeg',
      length: audio.length,
    });
  }
}
