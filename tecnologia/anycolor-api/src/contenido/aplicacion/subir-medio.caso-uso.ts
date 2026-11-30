// =============================================================
// APLICACIÓN · Subir un medio (imagen o video) a la galería.
// No se confía en el tipo que declara el navegador: también se revisa la firma del archivo.
// =============================================================
import { randomUUID } from 'node:crypto';
import { ReglaNegocioError } from '../../citas/dominio/errores';
import type { Cache } from '../../compartido/cache';
import {
  CATEGORIAS,
  MIME_PERMITIDOS,
  TAMANO_MAXIMO,
  type AlmacenMedios,
  type Auditar,
  type MedioAdmin,
  type RepositorioContenido,
} from '../dominio/contenido';

/** ¿Los primeros bytes corresponden al tipo declarado? */
export function firmaCoincide(mime: string, b: Buffer): boolean {
  switch (mime) {
    case 'image/jpeg':
      return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'image/png':
      return (
        b.length > 8 &&
        b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      );
    case 'image/webp':
      return (
        b.length > 12 &&
        b.subarray(0, 4).toString('latin1') === 'RIFF' &&
        b.subarray(8, 12).toString('latin1') === 'WEBP'
      );
    case 'video/mp4':
      // los MP4 llevan "ftyp" desde el byte 4
      return b.length > 12 && b.subarray(4, 8).toString('latin1') === 'ftyp';
    default:
      return false;
  }
}

export interface ArchivoSubido {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

export class SubirMedioCasoUso {
  constructor(
    private readonly repo: RepositorioContenido,
    private readonly almacen: AlmacenMedios,
    private readonly cache: Cache,
    private readonly auditar: Auditar,
  ) {}

  async ejecutar(
    archivo: ArchivoSubido | undefined,
    titulo: string,
    categoria: string,
    usuarioId: string,
  ): Promise<MedioAdmin> {
    if (!archivo) throw new ReglaNegocioError('Falta el archivo');
    const tipo = MIME_PERMITIDOS[archivo.mimetype];
    if (!tipo)
      throw new ReglaNegocioError(
        'Formato no permitido. Usa JPG, PNG, WEBP o MP4',
      );
    if (archivo.size > TAMANO_MAXIMO || archivo.buffer.length > TAMANO_MAXIMO)
      throw new ReglaNegocioError('El archivo supera el máximo de 15 MB');
    if (!(CATEGORIAS as readonly string[]).includes(categoria))
      throw new ReglaNegocioError('Categoría no válida');
    if (!firmaCoincide(archivo.mimetype, archivo.buffer))
      throw new ReglaNegocioError(
        'El contenido del archivo no corresponde a su formato',
      );

    const id = randomUUID();
    const guardado = await this.almacen.guardar({
      id,
      contenido: archivo.buffer,
      mime: archivo.mimetype,
    });
    const medio = await this.repo.crearMedio({
      id,
      tipo,
      categoria: categoria as MedioAdmin['categoria'],
      titulo,
      mime: archivo.mimetype,
      tamano: archivo.buffer.length,
      url: guardado.url,
      datos: guardado.datos,
      creadoPor: usuarioId,
    });
    await this.cache.borrarPrefijo('contenido:');
    await this.auditar({
      usuarioId,
      accion: 'medio.subir',
      entidad: 'medio',
      entidadId: id,
      detalle: { titulo, categoria, tipo, tamano: medio.tamano },
    });
    return medio;
  }
}
