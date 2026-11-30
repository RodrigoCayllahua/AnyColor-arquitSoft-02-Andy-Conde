// =============================================================
// APLICACIÓN · Lectura pública y administración del contenido web.
// =============================================================
import { NoEncontradoError } from '../../citas/dominio/errores';
import { leerConCache, type Cache } from '../../compartido/cache';
import type {
  Auditar,
  CambiosMedio,
  DatosTestimonio,
  RepositorioContenido,
  Textos,
} from '../dominio/contenido';

const TTL_SEG = 300; // 5 minutos en caché
const PREFIJO = 'contenido:';

export class ContenidoCasosUso {
  constructor(
    private readonly repo: RepositorioContenido,
    private readonly cache: Cache,
    private readonly auditar: Auditar,
    /** Origen público de la API (vacío = rutas relativas). */
    private readonly urlApi: string,
  ) {}

  private rutaArchivo(id: string) {
    return `${this.urlApi}/api/v1/contenido/medios/${id}/archivo`;
  }

  private async invalidar() {
    await this.cache.borrarPrefijo(PREFIJO);
  }

  /** Todo lo que necesita la página pública, en una sola respuesta cacheada. */
  publico() {
    return leerConCache(this.cache, `${PREFIJO}publico`, TTL_SEG, async () => {
      const [textos, medios, testimonios] = await Promise.all([
        this.repo.leerTextos(),
        this.repo.mediosActivos(),
        this.repo.testimoniosActivos(),
      ]);
      return {
        textos,
        medios: medios.map((m) => ({
          id: m.id,
          tipo: m.tipo,
          categoria: m.categoria,
          titulo: m.titulo,
          url: m.enBase ? this.rutaArchivo(m.id) : m.url,
          portadaUrl: m.portadaUrl,
        })),
        testimonios,
      };
    });
  }

  async guardarTextos(t: Textos, usuarioId: string) {
    await this.repo.guardarTextos(t, usuarioId);
    await this.invalidar();
    await this.auditar({
      usuarioId,
      accion: 'contenido.textos',
      entidad: 'contenido',
      detalle: { ...t },
    });
    return t;
  }

  async mediosAdmin() {
    const medios = await this.repo.mediosAdmin();
    return medios.map((m) => ({
      ...m,
      url: m.guardadoEnBase ? this.rutaArchivo(m.id) : m.url,
    }));
  }

  async editarMedio(id: string, c: CambiosMedio, usuarioId: string) {
    const m = await this.repo.editarMedio(id, c);
    if (!m) throw new NoEncontradoError('El medio no existe');
    await this.invalidar();
    await this.auditar({
      usuarioId,
      accion: 'medio.editar',
      entidad: 'medio',
      entidadId: id,
      detalle: { ...c },
    });
    return m;
  }

  async borrarMedio(id: string, usuarioId: string) {
    if (!(await this.repo.borrarMedio(id)))
      throw new NoEncontradoError('El medio no existe');
    await this.invalidar();
    await this.auditar({
      usuarioId,
      accion: 'medio.borrar',
      entidad: 'medio',
      entidadId: id,
    });
    return { borrado: true };
  }

  // ---- Testimonios
  testimoniosAdmin() {
    return this.repo.testimoniosAdmin();
  }

  async crearTestimonio(d: DatosTestimonio, usuarioId: string) {
    const t = await this.repo.crearTestimonio(d);
    await this.invalidar();
    await this.auditar({
      usuarioId,
      accion: 'testimonio.crear',
      entidad: 'testimonio',
      entidadId: t.id,
      detalle: { nombre: d.nombre },
    });
    return t;
  }

  async editarTestimonio(
    id: string,
    d: Partial<DatosTestimonio>,
    usuarioId: string,
  ) {
    const t = await this.repo.editarTestimonio(id, d);
    if (!t) throw new NoEncontradoError('El testimonio no existe');
    await this.invalidar();
    await this.auditar({
      usuarioId,
      accion: 'testimonio.editar',
      entidad: 'testimonio',
      entidadId: id,
      detalle: { ...d },
    });
    return t;
  }

  async borrarTestimonio(id: string, usuarioId: string) {
    if (!(await this.repo.borrarTestimonio(id)))
      throw new NoEncontradoError('El testimonio no existe');
    await this.invalidar();
    await this.auditar({
      usuarioId,
      accion: 'testimonio.borrar',
      entidad: 'testimonio',
      entidadId: id,
    });
    return { borrado: true };
  }

  /** Bytes de un archivo guardado en la base, con soporte de Range (videos). */
  async archivo(id: string, rango: string | undefined) {
    const meta = await this.repo.metaArchivo(id);
    if (!meta) throw new NoEncontradoError('El archivo no existe');
    let inicio = 0;
    let fin = meta.tamano - 1;
    let parcial = false;
    const m = /^bytes=(\d*)-(\d*)$/.exec(rango ?? '');
    if (m && (m[1] || m[2])) {
      if (m[1]) {
        inicio = Number(m[1]);
        if (m[2]) fin = Math.min(Number(m[2]), fin);
      } else {
        // bytes=-N: los últimos N bytes
        inicio = Math.max(meta.tamano - Number(m[2]), 0);
      }
      if (inicio > fin) return { ...meta, rangoInvalido: true as const };
      parcial = true;
    }
    const bytes = await this.repo.leerBytes(id, inicio, fin - inicio + 1);
    return {
      ...meta,
      inicio,
      fin,
      parcial,
      bytes,
      rangoInvalido: false as const,
    };
  }
}
