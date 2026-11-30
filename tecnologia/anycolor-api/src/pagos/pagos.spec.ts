import {
  IniciarPagoCasoUso,
  ObtenerReciboCasoUso,
  SimularPagoCasoUso,
  VerificarPagoCasoUso,
} from './aplicacion/pagos.casos-uso';
import {
  FORMATO_CODIGO_PAGO,
  generarCodigoPago,
  type CitaPorPagar,
  type Pago,
  type PasarelaPagos,
  type RepositorioPagos,
  type ResultadoPasarela,
} from './dominio/pago';

class RepoMemoria implements RepositorioPagos {
  citas = new Map<string, CitaPorPagar>();
  pagos = new Map<string, Pago>();
  citaPorPagar(id: string) {
    return Promise.resolve(this.citas.get(id) ?? null);
  }
  tienePagoAprobado(citaId: string) {
    return Promise.resolve(
      [...this.pagos.values()].some(
        (p) => p.citaId === citaId && p.estado === 'aprobado',
      ),
    );
  }
  crear(p: Pago) {
    this.pagos.set(p.id, { ...p });
    return Promise.resolve();
  }
  recibo: RepositorioPagos['recibo'] = () => Promise.resolve(null);
  buscar(id: string) {
    const p = this.pagos.get(id);
    return Promise.resolve(p ? { ...p } : null);
  }
  actualizarEstado(
    id: string,
    estado: Pago['estado'],
    idProveedor: string | null,
  ) {
    const p = this.pagos.get(id)!;
    p.estado = estado;
    p.idProveedor = idProveedor;
    return Promise.resolve();
  }
}

const pasarelaFalsa = (
  nombre: 'simulado' | 'mercadopago',
  respuesta: Partial<ResultadoPasarela> | null = null,
): PasarelaPagos => ({
  nombre,
  crearCobro: ({ pagoId }) =>
    Promise.resolve({ urlPago: `https://pasarela/${pagoId}` }),
  consultar: ({ pagoId }) =>
    Promise.resolve(
      respuesta
        ? {
            pagoId: pagoId ?? '',
            estado: 'aprobado',
            idProveedor: '123',
            monto: 35,
            ...respuesta,
          }
        : null,
    ),
});

describe('Pagos', () => {
  let repo: RepoMemoria;
  beforeEach(() => {
    repo = new RepoMemoria();
    repo.citas.set('c1', {
      id: 'c1',
      clienteId: 'ana',
      estado: 'confirmada',
      servicio: 'Corte',
      precio: 35,
    });
    repo.citas.set('c2', {
      id: 'c2',
      clienteId: 'ana',
      estado: 'cancelada',
      servicio: 'Corte',
      precio: 35,
    });
  });

  it('el monto sale del servicio y devuelve la URL de la pasarela', async () => {
    const r = await new IniciarPagoCasoUso(
      repo,
      pasarelaFalsa('simulado'),
    ).ejecutar('c1', 'ana');
    expect(r.monto).toBe(35);
    expect(r.urlPago).toContain(r.pagoId);
    expect(repo.pagos.get(r.pagoId)?.estado).toBe('pendiente');
  });

  it('no deja pagar la cita de otra persona, una cancelada ni una ya pagada', async () => {
    const iniciar = new IniciarPagoCasoUso(repo, pasarelaFalsa('simulado'));
    await expect(iniciar.ejecutar('c1', 'bea')).rejects.toThrow(
      'tus propias citas',
    );
    await expect(iniciar.ejecutar('c2', 'ana')).rejects.toThrow(
      'ya no se puede pagar',
    );
    await expect(iniciar.ejecutar('zz', 'ana')).rejects.toThrow('no existe');
    const { pagoId } = await iniciar.ejecutar('c1', 'ana');
    await new SimularPagoCasoUso(repo, pasarelaFalsa('simulado')).ejecutar(
      pagoId,
      'ana',
      'aprobado',
    );
    await expect(iniciar.ejecutar('c1', 'ana')).rejects.toThrow(
      'ya está pagada',
    );
  });

  it('verificar: confirma con la pasarela y rechaza si el monto no coincide', async () => {
    const { pagoId } = await new IniciarPagoCasoUso(
      repo,
      pasarelaFalsa('mercadopago'),
    ).ejecutar('c1', 'ana');
    const malMonto = new VerificarPagoCasoUso(
      repo,
      pasarelaFalsa('mercadopago', { monto: 1 }),
    );
    expect((await malMonto.ejecutar(pagoId, 'ana')).estado).toBe('rechazado');

    const { pagoId: otro } = await new IniciarPagoCasoUso(
      repo,
      pasarelaFalsa('mercadopago'),
    ).ejecutar('c1', 'ana');
    const ok = new VerificarPagoCasoUso(repo, pasarelaFalsa('mercadopago', {}));
    await expect(ok.ejecutar(otro, 'bea')).rejects.toThrow('no es tuyo');
    expect((await ok.ejecutar(otro, 'ana')).estado).toBe('aprobado');
    expect(
      (
        await new VerificarPagoCasoUso(
          repo,
          pasarelaFalsa('mercadopago', { pagoId: otro }),
        ).desdeAviso('123')
      )?.estado,
    ).toBe('aprobado');
  });

  it('sin información de la pasarela el pago sigue pendiente', async () => {
    const { pagoId } = await new IniciarPagoCasoUso(
      repo,
      pasarelaFalsa('mercadopago'),
    ).ejecutar('c1', 'ana');
    const v = new VerificarPagoCasoUso(
      repo,
      pasarelaFalsa('mercadopago', null),
    );
    expect((await v.ejecutar(pagoId, 'ana')).estado).toBe('pendiente');
    expect(await v.desdeAviso('999')).toBeNull();
  });

  it('el modo simulado solo funciona si la pasarela simulada está activa', async () => {
    const { pagoId } = await new IniciarPagoCasoUso(
      repo,
      pasarelaFalsa('mercadopago'),
    ).ejecutar('c1', 'ana');
    await expect(
      new SimularPagoCasoUso(repo, pasarelaFalsa('mercadopago')).ejecutar(
        pagoId,
        'ana',
        'aprobado',
      ),
    ).rejects.toThrow('no está activa');
    const sim = new SimularPagoCasoUso(repo, pasarelaFalsa('simulado'));
    await expect(sim.ejecutar(pagoId, 'bea', 'aprobado')).rejects.toThrow(
      'no es tuyo',
    );
    expect((await sim.ejecutar(pagoId, 'ana', 'rechazado')).estado).toBe(
      'rechazado',
    );
  });

  it('genera códigos cortos AC-XXXXXX sin 0, O, 1 ni I', () => {
    for (let i = 0; i < 200; i++) {
      const c = generarCodigoPago();
      expect(c).toMatch(/^AC-[A-HJ-NP-Z2-9]{6}$/);
      expect(FORMATO_CODIGO_PAGO.test(c)).toBe(true);
    }
  });

  it('el recibo solo lo ve la dueña del pago', async () => {
    const { pagoId } = await new IniciarPagoCasoUso(
      repo,
      pasarelaFalsa('simulado'),
    ).ejecutar('c1', 'ana');
    const recibo = {
      clienteId: 'ana',
      pagoId,
      codigo: 'AC-ABC234',
      monto: 35,
      fecha: new Date().toISOString(),
      estado: 'aprobado' as const,
      cita: {
        id: 'c1',
        servicio: 'Corte',
        estilista: 'Esther',
        sede: 'Surco',
        inicio: new Date().toISOString(),
      },
    };
    repo.recibo = () => Promise.resolve(recibo);
    const caso = new ObtenerReciboCasoUso(repo);
    const r = await caso.ejecutar(pagoId, 'ana');
    expect(r.codigo).toBe('AC-ABC234');
    expect(r).not.toHaveProperty('clienteId');
    await expect(caso.ejecutar(pagoId, 'bea')).rejects.toThrow('no es tuyo');
    repo.recibo = () => Promise.resolve(null);
    await expect(caso.ejecutar(pagoId, 'ana')).rejects.toThrow('no existe');
  });
});
