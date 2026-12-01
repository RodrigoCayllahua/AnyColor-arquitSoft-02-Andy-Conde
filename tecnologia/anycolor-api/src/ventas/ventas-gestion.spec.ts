// PRUEBAS · Reglas puras de ventas (descuento, pagos múltiples, vuelto) y de puntos.
import { ReglaNegocioError } from '../citas/dominio/errores';
import {
  calcularPuntosGanados,
  maximoCanjeableSoles,
  puntosASoles,
  solesAPuntos,
  topeCanjeItem,
  type ItemParaPuntos,
} from '../clientas/dominio/puntos';
import {
  calcularDescuento,
  calcularTotal,
  metodoPrincipal,
  repartirDescuento,
  resolverPagos,
} from './dominio/venta';
import { RegistrarVentaCasoUso } from './aplicacion/registrar-venta.caso-uso';
import type { PedidoVenta, RepositorioVentas } from './dominio/venta';

describe('descuento y total', () => {
  it('monto fijo y porcentaje, nunca más que el subtotal', () => {
    expect(calcularDescuento(100, { tipo: 'monto', valor: 15 })).toBe(15);
    expect(calcularDescuento(100, { tipo: 'monto', valor: 500 })).toBe(100);
    expect(calcularDescuento(95, { tipo: 'porcentaje', valor: 10 })).toBe(9.5);
    expect(calcularDescuento(100)).toBe(0);
    expect(() =>
      calcularDescuento(100, { tipo: 'porcentaje', valor: 150 }),
    ).toThrow(ReglaNegocioError);
  });

  it('total = subtotal - descuento + propinas', () => {
    expect(calcularTotal(95, 9.5, 5)).toBe(90.5);
  });

  it('el descuento se reparte entre los ítems y suma exacto', () => {
    const netos = repartirDescuento([55, 40], 9.5);
    expect(netos.reduce((a, b) => a + b, 0)).toBeCloseTo(85.5, 2);
    expect(netos[0]).toBe(49.5);
  });
});

describe('pagos múltiples', () => {
  it('cubre el total con varios métodos', () => {
    const r = resolverPagos(
      [
        { metodo: 'efectivo', monto: 50 },
        { metodo: 'yape', monto: 25 },
      ],
      75,
      true,
    );
    expect(r.vuelto).toBe(0);
    expect(r.totalAplicado).toBe(75);
  });

  it('el efectivo de más da vuelto y se descuenta de lo aplicado', () => {
    const r = resolverPagos([{ metodo: 'efectivo', monto: 50 }], 45, true);
    expect(r.vuelto).toBe(5);
    expect(r.aplicados).toEqual([
      { metodo: 'efectivo', monto: 45, recibido: 50, referencia: null },
    ]);
  });

  it('rechaza pagos que no cubren el total', () => {
    expect(() =>
      resolverPagos([{ metodo: 'yape', monto: 30 }], 75, true),
    ).toThrow(/faltan S\/ 45.00/);
  });

  it('solo el efectivo puede pasarse (no hay vuelto de tarjeta)', () => {
    expect(() =>
      resolverPagos([{ metodo: 'tarjeta', monto: 80 }], 75, true),
    ).toThrow(ReglaNegocioError);
    expect(() =>
      resolverPagos(
        [
          { metodo: 'yape', monto: 70 },
          { metodo: 'efectivo', monto: 10 },
        ],
        75,
        true,
      ),
    ).not.toThrow();
  });

  it('permite pagos parciales cuando no se exige el total', () => {
    const r = resolverPagos([{ metodo: 'yape', monto: 30 }], 75, false);
    expect(r.totalAplicado).toBe(30);
  });

  it('rechaza montos no positivos y métodos desconocidos', () => {
    expect(() =>
      resolverPagos([{ metodo: 'yape', monto: 0 }], 10, false),
    ).toThrow(ReglaNegocioError);
    expect(() =>
      resolverPagos([{ metodo: 'bitcoin' as never, monto: 10 }], 10, false),
    ).toThrow(ReglaNegocioError);
  });

  it('el método principal es el único usado o "mixto"', () => {
    expect(metodoPrincipal([{ metodo: 'yape' }])).toBe('yape');
    expect(metodoPrincipal([{ metodo: 'yape' }, { metodo: 'efectivo' }])).toBe(
      'mixto',
    );
  });
});

describe('puntos del Club AnyColor', () => {
  const corte: ItemParaPuntos = {
    nombre: 'Corte Dama',
    tipo: 'servicio',
    neto: 40,
    enOferta: false,
  };
  const tinte: ItemParaPuntos = {
    nombre: 'Tinte con Amonio',
    tipo: 'servicio',
    neto: 75,
    enOferta: false,
  };
  const shampoo: ItemParaPuntos = {
    nombre: 'Shampoo',
    tipo: 'producto',
    neto: 55,
    enOferta: false,
  };

  it('100 puntos = S/ 1', () => {
    expect(puntosASoles(800)).toBe(8);
    expect(solesAPuntos(8)).toBe(800);
  });

  it('servicios 10 pts por sol, productos 5', () => {
    expect(calcularPuntosGanados([corte, shampoo], { efectivo: 95 })).toBe(
      40 * 10 + 55 * 5,
    );
  });

  it('lo pagado con tarjeta rinde al 95 %', () => {
    expect(calcularPuntosGanados([corte], { tarjeta: 40 })).toBe(380);
    expect(calcularPuntosGanados([corte], { tarjeta: 20, yape: 20 })).toBe(390);
  });

  it('lo pagado con puntos no genera puntos', () => {
    // 10 de 40 con puntos: solo se acumula sobre los 30 reales
    expect(calcularPuntosGanados([corte], { puntos: 10, efectivo: 30 })).toBe(
      300,
    );
    expect(calcularPuntosGanados([corte], { puntos: 40 })).toBe(0);
  });

  it('topes de canje: servicio 50 %, químico 30 %, producto 20 %, oferta 0 %', () => {
    expect(topeCanjeItem(corte)).toBe(20);
    expect(topeCanjeItem(tinte)).toBe(22.5);
    expect(topeCanjeItem(shampoo)).toBe(11);
    expect(topeCanjeItem({ ...corte, enOferta: true })).toBe(0);
    expect(maximoCanjeableSoles([corte, shampoo], 100000, 95)).toBe(31);
    // limitado por el saldo de la clienta y por lo que falta pagar
    expect(maximoCanjeableSoles([corte, shampoo], 500, 95)).toBe(5);
    expect(maximoCanjeableSoles([corte], 100000, 12)).toBe(12);
  });
});

describe('RegistrarVentaCasoUso (validaciones nuevas)', () => {
  const repo = {
    registrar: (p: PedidoVenta) => Promise.resolve(p),
  } as unknown as RepositorioVentas;
  const caso = new RegistrarVentaCasoUso(repo);
  const base: PedidoVenta = {
    sedeId: 's',
    cajeroId: 'c',
    items: [{ tipo: 'producto', productoId: 'p', cantidad: 1 }],
    metodoPago: 'efectivo',
  };

  it('exige pagos o método, salvo venta pendiente', () => {
    expect(() => caso.ejecutar({ ...base, metodoPago: undefined })).toThrow(
      /Indica cómo se paga/,
    );
    expect(() =>
      caso.ejecutar({ ...base, metodoPago: undefined, pendiente: true }),
    ).not.toThrow();
  });

  it('no mezcla metodoPago con pagos ni clienta con personal', () => {
    expect(() =>
      caso.ejecutar({ ...base, pagos: [{ metodo: 'yape', monto: 5 }] }),
    ).toThrow(/no los dos/);
    expect(() =>
      caso.ejecutar({ ...base, clienteId: 'a', personalClienteId: 'b' }),
    ).toThrow(ReglaNegocioError);
  });

  it('pagar con puntos requiere clienta; una cita no queda pendiente', () => {
    expect(() =>
      caso.ejecutar({
        ...base,
        metodoPago: undefined,
        pagos: [{ metodo: 'puntos', monto: 5 }],
      }),
    ).toThrow(/puntos/);
    expect(() =>
      caso.ejecutar({
        ...base,
        metodoPago: undefined,
        pendiente: true,
        citaId: 'x',
      }),
    ).toThrow(/pendiente/);
  });

  it('una cita puede venderse sin ítems (se cargan de la cita)', () => {
    expect(() =>
      caso.ejecutar({ ...base, items: [], citaId: 'cita-1' }),
    ).not.toThrow();
    expect(() => caso.ejecutar({ ...base, items: [] })).toThrow(
      /al menos un ítem/,
    );
  });
});
