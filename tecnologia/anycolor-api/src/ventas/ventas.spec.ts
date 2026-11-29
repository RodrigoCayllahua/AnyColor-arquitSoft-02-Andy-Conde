// PRUEBAS · Caso de uso de ventas (sin base de datos: repositorio falso en memoria).
import { ReglaNegocioError } from '../citas/dominio/errores';
import {
  juntarItems,
  RegistrarVentaCasoUso,
} from './aplicacion/registrar-venta.caso-uso';
import type {
  PedidoVenta,
  RepositorioVentas,
  VentaRegistrada,
} from './dominio/venta';

function repoFalso() {
  const recibidos: PedidoVenta[] = [];
  const repo: RepositorioVentas = {
    registrar: async (p): Promise<VentaRegistrada> => {
      recibidos.push(p);
      return {
        id: 'v1',
        fecha: new Date().toISOString(),
        total: 0,
        metodoPago: p.metodoPago,
        items: [],
      };
    },
    listar: async () => [],
  };
  return { repo, recibidos };
}

const base: PedidoVenta = {
  sedeId: 'sede-A',
  cajeroId: 'caja',
  metodoPago: 'efectivo',
  items: [{ tipo: 'producto', productoId: 'p1', cantidad: 2 }],
};

describe('RegistrarVentaCasoUso', () => {
  it('delega en el repositorio una venta válida', async () => {
    const { repo, recibidos } = repoFalso();
    const venta = await new RegistrarVentaCasoUso(repo).ejecutar(base);
    expect(venta.id).toBe('v1');
    expect(recibidos).toHaveLength(1);
    expect(recibidos[0].sedeId).toBe('sede-A');
  });

  it('rechaza una venta sin ítems', () => {
    const { repo } = repoFalso();
    expect(() =>
      new RegistrarVentaCasoUso(repo).ejecutar({ ...base, items: [] }),
    ).toThrow(ReglaNegocioError);
  });

  it('rechaza más de 50 ítems', () => {
    const { repo } = repoFalso();
    const items = Array.from({ length: 51 }, (_, i) => ({
      tipo: 'producto' as const,
      productoId: `p${i}`,
      cantidad: 1,
    }));
    expect(() =>
      new RegistrarVentaCasoUso(repo).ejecutar({ ...base, items }),
    ).toThrow(ReglaNegocioError);
  });

  it('rechaza cantidades que no son enteros positivos', () => {
    const { repo } = repoFalso();
    for (const cantidad of [0, -1, 1.5]) {
      expect(() =>
        new RegistrarVentaCasoUso(repo).ejecutar({
          ...base,
          items: [{ tipo: 'servicio', servicioId: 's1', cantidad }],
        }),
      ).toThrow(ReglaNegocioError);
    }
  });

  it('rechaza un método de pago desconocido', () => {
    const { repo } = repoFalso();
    expect(() =>
      new RegistrarVentaCasoUso(repo).ejecutar({
        ...base,
        metodoPago: 'cheque' as never,
      }),
    ).toThrow(ReglaNegocioError);
  });

  it('suma los ítems repetidos antes de guardar', async () => {
    const { repo, recibidos } = repoFalso();
    await new RegistrarVentaCasoUso(repo).ejecutar({
      ...base,
      items: [
        { tipo: 'producto', productoId: 'p1', cantidad: 2 },
        { tipo: 'producto', productoId: 'p1', cantidad: 3 },
        { tipo: 'servicio', servicioId: 'p1', cantidad: 1 },
      ],
    });
    expect(recibidos[0].items).toEqual([
      { tipo: 'producto', productoId: 'p1', cantidad: 5 },
      { tipo: 'servicio', servicioId: 'p1', cantidad: 1 },
    ]);
  });

  it('juntarItems no modifica la lista original', () => {
    const original = [
      { tipo: 'producto' as const, productoId: 'p1', cantidad: 1 },
      { tipo: 'producto' as const, productoId: 'p1', cantidad: 1 },
    ];
    juntarItems(original);
    expect(original[0].cantidad).toBe(1);
  });
});
