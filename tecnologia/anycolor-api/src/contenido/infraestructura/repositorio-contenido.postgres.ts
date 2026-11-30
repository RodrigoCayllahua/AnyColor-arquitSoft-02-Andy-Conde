// =============================================================
// INFRAESTRUCTURA · Contenido web en PostgreSQL
// =============================================================
import type { Pool } from 'pg';
import {
  CLAVES_TEXTO,
  type CambiosMedio,
  type DatosTestimonio,
  type MedioAdmin,
  type MedioPublico,
  type NuevoMedio,
  type RepositorioContenido,
  type Testimonio,
  type TestimonioAdmin,
  type Textos,
} from '../dominio/contenido';

const COLUMNAS_MEDIO = `id, tipo, categoria, titulo, url, portada_url AS "portadaUrl",
  (datos IS NOT NULL) AS "guardadoEnBase", mime, tamano, orden, activo`;
const COLUMNAS_TESTIMONIO = `id, nombre, servicio, texto, estrellas, activo, orden`;

export class RepositorioContenidoPostgres implements RepositorioContenido {
  constructor(private readonly pool: Pool) {}

  async leerTextos(): Promise<Textos> {
    const { rows } = await this.pool.query<{ clave: string; valor: string }>(
      'SELECT clave, valor FROM contenido_sitio',
    );
    const m = new Map(rows.map((r) => [r.clave, r.valor]));
    return {
      heroTitulo: m.get(CLAVES_TEXTO.heroTitulo) ?? '',
      heroSubtitulo: m.get(CLAVES_TEXTO.heroSubtitulo) ?? '',
      mensajePresentacion: m.get(CLAVES_TEXTO.mensajePresentacion) ?? '',
    };
  }

  async guardarTextos(t: Textos, usuarioId: string): Promise<void> {
    const pares: [string, string][] = [
      [CLAVES_TEXTO.heroTitulo, t.heroTitulo],
      [CLAVES_TEXTO.heroSubtitulo, t.heroSubtitulo],
      [CLAVES_TEXTO.mensajePresentacion, t.mensajePresentacion],
    ];
    for (const [clave, valor] of pares) {
      await this.pool.query(
        `INSERT INTO contenido_sitio (clave, valor, actualizado_por) VALUES ($1, $2, $3)
         ON CONFLICT (clave) DO UPDATE
           SET valor = EXCLUDED.valor, actualizado_en = now(), actualizado_por = EXCLUDED.actualizado_por`,
        [clave, valor, usuarioId],
      );
    }
  }

  async mediosActivos(): Promise<MedioPublico[]> {
    const { rows } = await this.pool.query<MedioPublico>(
      `SELECT id, tipo, categoria, titulo, url, portada_url AS "portadaUrl",
              (datos IS NOT NULL) AS "enBase"
       FROM medios WHERE activo ORDER BY orden, creado_en`,
    );
    return rows;
  }

  async mediosAdmin(): Promise<MedioAdmin[]> {
    const { rows } = await this.pool.query<MedioAdmin>(
      `SELECT ${COLUMNAS_MEDIO} FROM medios ORDER BY orden, creado_en`,
    );
    return rows;
  }

  async crearMedio(m: NuevoMedio): Promise<MedioAdmin> {
    // el nuevo medio va al final de la lista
    const { rows } = await this.pool.query<MedioAdmin>(
      `INSERT INTO medios (id, tipo, categoria, titulo, url, datos, mime, tamano, orden, creado_por)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,(SELECT COALESCE(MAX(orden), 0) + 1 FROM medios),$9)
       RETURNING ${COLUMNAS_MEDIO}`,
      [
        m.id,
        m.tipo,
        m.categoria,
        m.titulo,
        m.url,
        m.datos,
        m.mime,
        m.tamano,
        m.creadoPor,
      ],
    );
    return rows[0];
  }

  async editarMedio(id: string, c: CambiosMedio): Promise<MedioAdmin | null> {
    const { rows } = await this.pool.query<MedioAdmin>(
      `UPDATE medios SET titulo = COALESCE($2, titulo), categoria = COALESCE($3, categoria),
              orden = COALESCE($4, orden), activo = COALESCE($5, activo)
       WHERE id = $1 RETURNING ${COLUMNAS_MEDIO}`,
      [
        id,
        c.titulo ?? null,
        c.categoria ?? null,
        c.orden ?? null,
        c.activo ?? null,
      ],
    );
    return rows[0] ?? null;
  }

  async borrarMedio(id: string): Promise<boolean> {
    const r = await this.pool.query('DELETE FROM medios WHERE id = $1', [id]);
    return (r.rowCount ?? 0) > 0;
  }

  async metaArchivo(id: string) {
    const { rows } = await this.pool.query<{ mime: string; tamano: number }>(
      'SELECT mime, tamano FROM medios WHERE id = $1 AND datos IS NOT NULL',
      [id],
    );
    return rows[0] ?? null;
  }

  async leerBytes(id: string, inicio: number, longitud: number) {
    // substring de bytea es base 1; así solo se traen los bytes pedidos
    const { rows } = await this.pool.query<{ parte: Buffer }>(
      'SELECT substring(datos FROM $2::int FOR $3::int) AS parte FROM medios WHERE id = $1',
      [id, inicio + 1, longitud],
    );
    return rows[0]?.parte ?? Buffer.alloc(0);
  }

  async testimoniosActivos(): Promise<Testimonio[]> {
    const { rows } = await this.pool.query<Testimonio>(
      `SELECT id, nombre, servicio, texto, estrellas FROM testimonios
       WHERE activo ORDER BY orden, creado_en`,
    );
    return rows;
  }

  async testimoniosAdmin(): Promise<TestimonioAdmin[]> {
    const { rows } = await this.pool.query<TestimonioAdmin>(
      `SELECT ${COLUMNAS_TESTIMONIO} FROM testimonios ORDER BY orden, creado_en`,
    );
    return rows;
  }

  async crearTestimonio(d: DatosTestimonio): Promise<TestimonioAdmin> {
    const { rows } = await this.pool.query<TestimonioAdmin>(
      `INSERT INTO testimonios (nombre, servicio, texto, estrellas, activo, orden)
       VALUES ($1,$2,$3,$4,COALESCE($5, true),COALESCE($6, 0))
       RETURNING ${COLUMNAS_TESTIMONIO}`,
      [
        d.nombre,
        d.servicio,
        d.texto,
        d.estrellas,
        d.activo ?? null,
        d.orden ?? null,
      ],
    );
    return rows[0];
  }

  async editarTestimonio(
    id: string,
    d: Partial<DatosTestimonio>,
  ): Promise<TestimonioAdmin | null> {
    const { rows } = await this.pool.query<TestimonioAdmin>(
      `UPDATE testimonios SET nombre = COALESCE($2, nombre), servicio = COALESCE($3, servicio),
              texto = COALESCE($4, texto), estrellas = COALESCE($5, estrellas),
              activo = COALESCE($6, activo), orden = COALESCE($7, orden)
       WHERE id = $1 RETURNING ${COLUMNAS_TESTIMONIO}`,
      [
        id,
        d.nombre ?? null,
        d.servicio ?? null,
        d.texto ?? null,
        d.estrellas ?? null,
        d.activo ?? null,
        d.orden ?? null,
      ],
    );
    return rows[0] ?? null;
  }

  async borrarTestimonio(id: string): Promise<boolean> {
    const r = await this.pool.query('DELETE FROM testimonios WHERE id = $1', [
      id,
    ]);
    return (r.rowCount ?? 0) > 0;
  }
}
