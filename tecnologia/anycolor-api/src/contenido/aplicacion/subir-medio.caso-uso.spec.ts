import { ReglaNegocioError } from '../../citas/dominio/errores';
import { CacheMemoria } from '../../compartido/cache';
import { TAMANO_MAXIMO, type NuevoMedio } from '../dominio/contenido';
import { AlmacenMediosBaseDatos } from '../infraestructura/almacen-medios.base-datos';
import { SubirMedioCasoUso } from './subir-medio.caso-uso';

const PNG = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  Buffer.alloc(20),
]);

function armar() {
  const creados: NuevoMedio[] = [];
  const acciones: string[] = [];
  const repo = {
    crearMedio: (m: NuevoMedio) => {
      creados.push(m);
      return Promise.resolve(m);
    },
  };
  const cache = new CacheMemoria();
  const caso = new SubirMedioCasoUso(
    repo as never,
    new AlmacenMediosBaseDatos(),
    cache,
    (e) => {
      acciones.push(e.accion);
      return Promise.resolve();
    },
  );
  return { caso, creados, acciones, cache };
}

const archivo = (buffer: Buffer, mimetype: string, size = buffer.length) => ({
  buffer,
  mimetype,
  size,
});

describe('SubirMedioCasoUso', () => {
  it('guarda un PNG válido en la base, audita y borra la caché', async () => {
    const { caso, creados, acciones, cache } = armar();
    await cache.guardar('contenido:publico', { x: 1 }, 60);
    await caso.ejecutar(archivo(PNG, 'image/png'), 'Foto', 'unas', 'u1');
    expect(creados[0].datos).toBe(PNG);
    expect(creados[0].url).toBeNull();
    expect(creados[0].tipo).toBe('imagen');
    expect(acciones).toEqual(['medio.subir']);
    expect(await cache.obtener('contenido:publico')).toBeNull();
  });

  it('rechaza un tipo de archivo no permitido', async () => {
    const { caso, creados } = armar();
    await expect(
      caso.ejecutar(archivo(PNG, 'image/gif'), 'Foto', 'unas', 'u1'),
    ).rejects.toThrow(ReglaNegocioError);
    await expect(
      caso.ejecutar(archivo(PNG, 'application/pdf'), 'Foto', 'unas', 'u1'),
    ).rejects.toThrow(/Formato no permitido/);
    expect(creados).toHaveLength(0);
  });

  it('rechaza un archivo cuya firma no corresponde al tipo declarado', async () => {
    const { caso, creados } = armar();
    const falso = Buffer.from('<script>alert(1)</script>');
    await expect(
      caso.ejecutar(archivo(falso, 'image/png'), 'Foto', 'unas', 'u1'),
    ).rejects.toThrow(/no corresponde/);
    await expect(
      caso.ejecutar(archivo(PNG, 'video/mp4'), 'Video', 'unas', 'u1'),
    ).rejects.toThrow(/no corresponde/);
    expect(creados).toHaveLength(0);
  });

  it('rechaza un archivo mayor a 15 MB', async () => {
    const { caso } = armar();
    await expect(
      caso.ejecutar(
        archivo(PNG, 'image/png', TAMANO_MAXIMO + 1),
        'Foto',
        'unas',
        'u1',
      ),
    ).rejects.toThrow(/15 MB/);
  });

  it('rechaza si falta el archivo o la categoría no existe', async () => {
    const { caso } = armar();
    await expect(
      caso.ejecutar(undefined, 'Foto', 'unas', 'u1'),
    ).rejects.toThrow(/Falta el archivo/);
    await expect(
      caso.ejecutar(archivo(PNG, 'image/png'), 'Foto', 'otra', 'u1'),
    ).rejects.toThrow(/Categoría/);
  });

  it('acepta un MP4 con firma ftyp', async () => {
    const { caso, creados } = armar();
    const mp4 = Buffer.concat([
      Buffer.from([0, 0, 0, 24]),
      Buffer.from('ftypisom'),
      Buffer.alloc(16),
    ]);
    await caso.ejecutar(archivo(mp4, 'video/mp4'), 'Reel', 'mechas', 'u1');
    expect(creados[0].tipo).toBe('video');
  });
});
