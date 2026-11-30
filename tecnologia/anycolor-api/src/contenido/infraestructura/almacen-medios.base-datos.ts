// =============================================================
// INFRAESTRUCTURA · Almacén de medios en la propia base (columna bytea).
// Sencillo y sin servicios externos; el archivo se sirve desde /contenido/medios/{id}/archivo.
// =============================================================
import type {
  AlmacenMedios,
  ArchivoAGuardar,
  ArchivoGuardado,
} from '../dominio/contenido';

export class AlmacenMediosBaseDatos implements AlmacenMedios {
  guardar(archivo: ArchivoAGuardar): Promise<ArchivoGuardado> {
    return Promise.resolve({ url: null, datos: archivo.contenido });
  }
}
