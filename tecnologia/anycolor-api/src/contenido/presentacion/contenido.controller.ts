// =============================================================
// PRESENTACIÓN · Rutas HTTP del contenido de la página web
// Lectura pública (con caché) y administración solo para el SUPER_ADMIN.
// =============================================================
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { Response } from 'express';
import {
  Publico,
  Roles,
  UsuarioActual,
  type UsuarioToken,
} from '../../auth/autorizacion';
import { ContenidoCasosUso } from '../aplicacion/contenido.casos-uso';
import {
  SubirMedioCasoUso,
  type ArchivoSubido,
} from '../aplicacion/subir-medio.caso-uso';
import {
  CATEGORIAS,
  TAMANO_MAXIMO,
  type CategoriaMedio,
} from '../dominio/contenido';

export class TextosDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  heroTitulo!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  heroSubtitulo!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  mensajePresentacion!: string;
}

export class SubirMedioDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  titulo!: string;

  @IsIn(CATEGORIAS, { message: 'categoria no es válida' })
  categoria!: CategoriaMedio;
}

export class SubirMedioSwaggerDto extends SubirMedioDto {
  @ApiProperty({ type: 'string', format: 'binary' })
  archivo!: unknown;
}

export class EditarMedioDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  titulo?: string;

  @IsOptional()
  @IsIn(CATEGORIAS, { message: 'categoria no es válida' })
  categoria?: CategoriaMedio;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  orden?: number;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class TestimonioDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  nombre!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  servicio!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(280)
  texto!: string;

  @IsInt()
  @Min(1)
  @Max(5)
  estrellas!: number;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  orden?: number;
}

export class EditarTestimonioDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  nombre?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  servicio?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(280)
  texto?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  estrellas?: number;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  orden?: number;
}

@ApiTags('Contenido')
@ApiBearerAuth()
@Controller('contenido')
export class ContenidoController {
  constructor(
    private readonly contenido: ContenidoCasosUso,
    private readonly subir: SubirMedioCasoUso,
  ) {}

  /** Textos, galería y testimonios que muestra la página pública */
  @Publico()
  @Get()
  publico() {
    return this.contenido.publico();
  }

  /** Bytes de un medio guardado en la base (admite Range para reproducir videos) */
  @Publico()
  @Get('medios/:id/archivo')
  async archivo(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('range') rango: string | undefined,
    @Res() res: Response,
  ) {
    const a = await this.contenido.archivo(id, rango);
    // la web y la API están en orígenes distintos: se permite incrustar el archivo
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    if (a.rangoInvalido) {
      res.status(416).setHeader('Content-Range', `bytes */${a.tamano}`);
      res.end();
      return;
    }
    res.setHeader('Content-Type', a.mime);
    if (a.parcial) {
      res.status(206);
      res.setHeader('Content-Range', `bytes ${a.inicio}-${a.fin}/${a.tamano}`);
    }
    res.setHeader('Content-Length', a.bytes.length);
    res.end(a.bytes);
  }

  // ---------- Administración (SUPER_ADMIN)

  @Roles('SUPER_ADMIN')
  @Put('textos')
  textos(@Body() dto: TextosDto, @UsuarioActual() u: UsuarioToken) {
    return this.contenido.guardarTextos({ ...dto }, u.sub);
  }

  /** Todos los medios, también los ocultos (sin los bytes) */
  @Roles('SUPER_ADMIN')
  @Get('medios/admin')
  mediosAdmin() {
    return this.contenido.mediosAdmin();
  }

  /** Subir una imagen (JPG, PNG, WEBP) o video MP4 de hasta 15 MB */
  @Roles('SUPER_ADMIN')
  @Post('medios')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: SubirMedioSwaggerDto })
  @UseInterceptors(
    FileInterceptor('archivo', {
      // sin 'dest' ni 'storage', multer deja el archivo en memoria (Buffer)
      limits: { fileSize: TAMANO_MAXIMO, files: 1 },
    }),
  )
  subirMedio(
    @UploadedFile() archivo: ArchivoSubido | undefined,
    @Body() dto: SubirMedioDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.subir.ejecutar(archivo, dto.titulo, dto.categoria, u.sub);
  }

  @Roles('SUPER_ADMIN')
  @Patch('medios/:id')
  editarMedio(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarMedioDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.contenido.editarMedio(id, { ...dto }, u.sub);
  }

  @Roles('SUPER_ADMIN')
  @Delete('medios/:id')
  borrarMedio(
    @Param('id', ParseUUIDPipe) id: string,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.contenido.borrarMedio(id, u.sub);
  }

  // ---------- Testimonios (SUPER_ADMIN)

  @Roles('SUPER_ADMIN')
  @Get('testimonios/admin')
  testimoniosAdmin() {
    return this.contenido.testimoniosAdmin();
  }

  @Roles('SUPER_ADMIN')
  @Post('testimonios')
  crearTestimonio(
    @Body() dto: TestimonioDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.contenido.crearTestimonio({ ...dto }, u.sub);
  }

  @Roles('SUPER_ADMIN')
  @Patch('testimonios/:id')
  editarTestimonio(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarTestimonioDto,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.contenido.editarTestimonio(id, { ...dto }, u.sub);
  }

  @Roles('SUPER_ADMIN')
  @Delete('testimonios/:id')
  @HttpCode(200)
  borrarTestimonio(
    @Param('id', ParseUUIDPipe) id: string,
    @UsuarioActual() u: UsuarioToken,
  ) {
    return this.contenido.borrarTestimonio(id, u.sub);
  }
}
