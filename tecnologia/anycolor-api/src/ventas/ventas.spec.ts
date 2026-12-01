// PRUEBAS · Caso de uso de ventas (sin base de datos: repositorio falso en memoria).
import {
  CitaYaAtendidaError,
  NoEncontradoError,
  PermisoDenegadoError,
  ReglaNegocioError,
} from '../citas/dominio/errores';
import { pasosHastaFinalizada } from '../citas/dominio/modelos/cita.modelo';
import { ConsultarAtencionCasoUso } from './aplicacion/consultar-atencion.caso-uso';
import {
  juntarItems,
  RegistrarVentaCasoUso,
} from './aplicacion/registrar-venta.caso-uso';
import {
  calcularSaldo,
  exigirCitaSinAtender,
  type AtencionPorCodigo,
  type PedidoVenta,
  type RepositorioVentas,
  type VentaRegistrada,
} from './dominio/venta';

function repoFalso() {
  const recibidos: PedidoVenta[] = [];
  const sinUsar = () => Promise.reject(new Error('no se usa en esta prueba'));
  const repo: RepositorioVentas = {
    registrar: (p) => {
      recibidos.push(p);
      return Promise.resolve({
        id: 'v1',
        correlativo: 'A-000001',
        metodoPago: p.metodoPago ?? 'efectivo',
      } as VentaRegistrada);
    },
    listar: () => Promise.resolve({ filas: [], total: 0, totalMonto: 0 }),
    atencionPorCodigo: () => Promise.resolve(null),
    detalle: () => Promise.resolve(null),
    pagar: sinUsar,
    anular: sinUsar,
    resumenCaja: sinUsar,
    crearCobro: sinUsar,
    resolverCobro: sinUsar,
    buscarCobro: () => Promise.resolve(null),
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

describe('atención con pago adelantado', () => {
  it('calcula el saldo: total menos adelanto, nunca negativo', () => {
    expect(calcularSaldo(95, 40)).toBe(55);
    expect(calcularSaldo(40, 40)).toBe(0);
    expect(calcularSaldo(30, 40)).toBe(0);
    expect(calcularSaldo(100.1, 0.2)).toBe(99.9);
  });

  it('una cita ya atendida responde con el error de conflicto (409)', () => {
    expect(() => exigirCitaSinAtender(true)).toThrow(CitaYaAtendidaError);
    expect(() => exigirCitaSinAtender(true)).toThrow(
      'Esta cita ya fue atendida',
    );
    expect(() => exigirCitaSinAtender(false)).not.toThrow();
  });

  it('la cita pasa a finalizada respetando la máquina de estados', () => {
    expect(pasosHastaFinalizada('confirmada')).toEqual([
      'en_atencion',
      'finalizada',
    ]);
    expect(pasosHastaFinalizada('en_atencion')).toEqual(['finalizada']);
    expect(pasosHastaFinalizada('finalizada')).toEqual([]);
    expect(() => pasosHastaFinalizada('cancelada')).toThrow(ReglaNegocioError);
  });

  describe('ConsultarAtencionCasoUso', () => {
    const atencion: AtencionPorCodigo = {
      cita: {
        id: 'c1',
        cliente: 'Ana',
        servicio: 'Corte Dama',
        servicioId: 's1',
        estilista: 'Esther',
        inicio: new Date().toISOString(),
        estado: 'confirmada',
        sede: 'Surco',
        sedeId: 'sede-A',
      },
      pago: { codigo: 'AC-DEMO01', monto: 40, estado: 'aprobado' },
      yaAtendida: false,
    };
    const caso = (devuelve: AtencionPorCodigo | null) =>
      new ConsultarAtencionCasoUso({
        ...repoFalso().repo,
        atencionPorCodigo: async () => devuelve,
      });

    it('rechaza un código con formato inválido (400)', async () => {
      await expect(
        caso(atencion).ejecutar('hola', { rol: 'CAJERO', sedeId: 'sede-A' }),
      ).rejects.toThrow(ReglaNegocioError);
    });

    it('código inexistente: 404', async () => {
      await expect(
        caso(null).ejecutar('ac-zzzzzz', { rol: 'CAJERO', sedeId: 'sede-A' }),
      ).rejects.toThrow(NoEncontradoError);
    });

    it('el cajero de otra sede recibe 403; el de su sede y el SUPER_ADMIN, la cita', async () => {
      await expect(
        caso(atencion).ejecutar('AC-DEMO01', {
          rol: 'CAJERO',
          sedeId: 'sede-B',
        }),
      ).rejects.toThrow(PermisoDenegadoError);
      const propia = await caso(atencion).ejecutar(' ac-demo01 ', {
        rol: 'CAJERO',
        sedeId: 'sede-A',
      });
      expect(propia.pago.monto).toBe(40);
      await expect(
        caso(atencion).ejecutar('AC-DEMO01', {
          rol: 'SUPER_ADMIN',
          sedeId: null,
        }),
      ).resolves.toBeDefined();
    });
  });
});
