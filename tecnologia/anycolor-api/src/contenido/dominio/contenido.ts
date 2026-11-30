// =============================================================
// DOMINIO · Contenido de la página web (textos, galería y testimonios).
// No conoce PostgreSQL ni HTTP: solo reglas y contratos (puertos).
// =============================================================

export const CATEGORIAS = [
  'unas',
  'mechas',
  'peinados',
  'color',
  'otros',
] as const;
export type CategoriaMedio = (typeof CATEGORIAS)[number];
export type TipoMedio = 'imagen' | 'video';

export const CLAVES_TEXTO = {
  heroTitulo: 'hero_titulo',
  heroSubtitulo: 'hero_subtitulo',
  mensajePresentacion: 'mensaje_presentacion',
} as const;

export interface Textos {
  heroTitulo: string;
  heroSubtitulo: string;
  mensajePresentacion: string;
}

/** Medio tal como lo ve el panel (sin los bytes). */
export interface MedioAdmin {
  id: string;
  tipo: TipoMedio;
  categoria: CategoriaMedio;
  titulo: string;
  url: string | null;
  portadaUrl: string | null;
  guardadoEnBase: boolean;
  mime: string;
  tamano: number;
  orden: number;
  activo: boolean;
}

export interface MedioPublico {
  id: string;
  tipo: TipoMedio;
  categoria: CategoriaMedio;
  titulo: string;
  url: string | null;
  portadaUrl: string | null;
  enBase: boolean;
}

export interface NuevoMedio {
  id: string;
  tipo: TipoMedio;
  categoria: CategoriaMedio;
  titulo: string;
  mime: string;
  tamano: number;
  /** Una de las dos: url (almacén de objetos) o datos (guardado en la base). */
  url: string | null;
  datos: Buffer | null;
  creadoPor: string;
}

export interface CambiosMedio {
  titulo?: string;
  categoria?: CategoriaMedio;
  orden?: number;
  activo?: boolean;
}

export interface Testimonio {
  id: string;
  nombre: string;
  servicio: string;
  texto: string;
  estrellas: number;
}

export interface TestimonioAdmin extends Testimonio {
  activo: boolean;
  orden: number;
}

export type DatosTestimonio = Omit<Testimonio, 'id'> & {
  activo?: boolean;
  orden?: number;
};

/** Tipos de archivo permitidos (lista blanca) y su tipo de medio. */
export const MIME_PERMITIDOS: Record<string, TipoMedio> = {
  'image/jpeg': 'imagen',
  'image/png': 'imagen',
  'image/webp': 'imagen',
  'video/mp4': 'video',
};

export const TAMANO_MAXIMO = 15 * 1024 * 1024; // 15 MB

// ---- Puertos

export interface ArchivoAGuardar {
  id: string;
  contenido: Buffer;
  mime: string;
}

/** Dónde queda el archivo: una URL (almacén de objetos) o los bytes (base de datos). */
export interface ArchivoGuardado {
  url: string | null;
  datos: Buffer | null;
}

/**
 * Puerto de almacenamiento de medios. Hoy lo implementa AlmacenMediosBaseDatos (bytea).
 * Para producción con archivos grandes se puede agregar otro adaptador (por ejemplo
 * Vercel Blob o S3) que suba el archivo y devuelva { url, datos: null }, sin tocar el dominio.
 */
export interface AlmacenMedios {
  guardar(archivo: ArchivoAGuardar): Promise<ArchivoGuardado>;
}

export interface RepositorioContenido {
  leerTextos(): Promise<Textos>;
  guardarTextos(t: Textos, usuarioId: string): Promise<void>;

  mediosActivos(): Promise<MedioPublico[]>;
  mediosAdmin(): Promise<MedioAdmin[]>;
  crearMedio(m: NuevoMedio): Promise<MedioAdmin>;
  editarMedio(id: string, c: CambiosMedio): Promise<MedioAdmin | null>;
  borrarMedio(id: string): Promise<boolean>;
  metaArchivo(id: string): Promise<{ mime: string; tamano: number } | null>;
  leerBytes(id: string, inicio: number, longitud: number): Promise<Buffer>;

  testimoniosActivos(): Promise<Testimonio[]>;
  testimoniosAdmin(): Promise<TestimonioAdmin[]>;
  crearTestimonio(d: DatosTestimonio): Promise<TestimonioAdmin>;
  editarTestimonio(
    id: string,
    d: Partial<DatosTestimonio>,
  ): Promise<TestimonioAdmin | null>;
  borrarTestimonio(id: string): Promise<boolean>;
}

/** Anota la acción en la bitácora de auditoría. */
export type Auditar = (e: {
  usuarioId: string;
  accion: string;
  entidad: string;
  entidadId?: string | null;
  detalle?: Record<string, unknown>;
}) => Promise<void>;
