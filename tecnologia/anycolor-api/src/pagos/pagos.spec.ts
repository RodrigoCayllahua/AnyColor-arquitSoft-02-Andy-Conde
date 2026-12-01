import {
  DatosTarjetaCasoUso,
  IniciarPagoCasoUso,
  ObtenerReciboCasoUso,
  PagarConTarjetaCasoUso,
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
  correos = new Map([['ana', 'ana@correo.com']]);
  correoCliente(id: string) {
    return Promise.resolve(this.correos.get(id) ?? null);
  }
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

  describe('Checkout API (tarjeta en la web)', () => {
    const tarjeta = {
      token: 'tok-123456',
      metodoPago: 'master',
      cuotas: 1,
      documento: { tipo: 'DNI', numero: '12345678' },
    };
    const conTarjeta = (
      estado: ResultadoPasarela['estado'],
      extra: Partial<ResultadoPasarela> = {},
    ) => {
      const cobros: Parameters<
        NonNullable<PasarelaPagos['pagarConTarjeta']>
      >[0][] = [];
      const p: PasarelaPagos = {
        ...pasarelaFalsa('mercadopago'),
        urlFormularioTarjeta: (id) => `https://web/pago/tarjeta?pagoId=${id}`,
        pagarConTarjeta: (d) => {
          cobros.push(d);
          return Promise.resolve({
            pagoId: d.pagoId,
            estado,
            idProveedor: '999',
            monto: d.monto,
            ...extra,
          });
        },
      };
      return { p, cobros };
    };

    it('iniciar lleva al formulario de tarjeta propio (sin redirigir a Mercado Pago)', async () => {
      const { p } = conTarjeta('aprobado');
      const r = await new IniciarPagoCasoUso(repo, p).ejecutar('c1', 'ana');
      expect(r.urlPago).toBe(`https://web/pago/tarjeta?pagoId=${r.pagoId}`);
    });

    it('aprueba con el monto de la base de datos y el correo de la clienta', async () => {
      const { p, cobros } = conTarjeta('aprobado');
      const { pagoId } = await new IniciarPagoCasoUso(repo, p).ejecutar(
        'c1',
        'ana',
      );
      const datos = await new DatosTarjetaCasoUso(repo, p).ejecutar(
        pagoId,
        'ana',
      );
      expect(datos).toMatchObject({
        monto: 35,
        correo: 'ana@correo.com',
        servicio: 'Corte',
      });
      const r = await new PagarConTarjetaCasoUso(repo, p).ejecutar(
        pagoId,
        'ana',
        tarjeta,
      );
      expect(r.estado).toBe('aprobado');
      expect(cobros[0]).toMatchObject({
        pagoId,
        monto: 35,
        correo: 'ana@correo.com',
        token: 'tok-123456',
      });
      // ya aprobado: no se cobra otra vez
      await expect(
        new PagarConTarjetaCasoUso(repo, p).ejecutar(pagoId, 'ana', tarjeta),
      ).rejects.toThrow('ya está aprobado');
    });

    it('rechazado o en revisión: el pago queda así y se puede reintentar', async () => {
      const { pagoId } = await new IniciarPagoCasoUso(
        repo,
        conTarjeta('rechazado').p,
      ).ejecutar('c1', 'ana');
      const rechazo = new PagarConTarjetaCasoUso(
        repo,
        conTarjeta('rechazado').p,
      );
      expect((await rechazo.ejecutar(pagoId, 'ana', tarjeta)).estado).toBe(
        'rechazado',
      );
      const revision = new PagarConTarjetaCasoUso(
        repo,
        conTarjeta('pendiente').p,
      );
      expect((await revision.ejecutar(pagoId, 'ana', tarjeta)).estado).toBe(
        'pendiente',
      );
    });

    it('si la pasarela cobra otro monto, no se aprueba', async () => {
      const { p } = conTarjeta('aprobado', { monto: 1 });
      const { pagoId } = await new IniciarPagoCasoUso(repo, p).ejecutar(
        'c1',
        'ana',
      );
      expect(
        (
          await new PagarConTarjetaCasoUso(repo, p).ejecutar(
            pagoId,
            'ana',
            tarjeta,
          )
        ).estado,
      ).toBe('rechazado');
    });

    it('una respuesta de otro pago no cambia nada', async () => {
      const { p } = conTarjeta('aprobado', { pagoId: 'otro' });
      const { pagoId } = await new IniciarPagoCasoUso(repo, p).ejecutar(
        'c1',
        'ana',
      );
      expect(
        (
          await new PagarConTarjetaCasoUso(repo, p).ejecutar(
            pagoId,
            'ana',
            tarjeta,
          )
        ).estado,
      ).toBe('pendiente');
    });

    it('valida dueña, existencia, estado de la cita, correo y que la pasarela tenga tarjeta', async () => {
      const { p } = conTarjeta('aprobado');
      const caso = new PagarConTarjetaCasoUso(repo, p);
      const { pagoId } = await new IniciarPagoCasoUso(repo, p).ejecutar(
        'c1',
        'ana',
      );
      await expect(caso.ejecutar(pagoId, 'bea', tarjeta)).rejects.toThrow(
        'no es tuyo',
      );
      await expect(caso.ejecutar('zz', 'ana', tarjeta)).rejects.toThrow(
        'no existe',
      );
      await expect(
        new PagarConTarjetaCasoUso(repo, pasarelaFalsa('mercadopago')).ejecutar(
          pagoId,
          'ana',
          tarjeta,
        ),
      ).rejects.toThrow('no está activo');
      repo.correos.clear();
      await expect(caso.ejecutar(pagoId, 'ana', tarjeta)).rejects.toThrow(
        'No encontramos tu cuenta',
      );
      repo.citas.get('c1')!.estado = 'cancelada';
      await expect(caso.ejecutar(pagoId, 'ana', tarjeta)).rejects.toThrow(
        'ya no se puede pagar',
      );
    });

    it('no cobra si la cita ya tiene otro pago aprobado', async () => {
      const { p } = conTarjeta('aprobado');
      const iniciar = new IniciarPagoCasoUso(repo, p);
      const { pagoId: primero } = await iniciar.ejecutar('c1', 'ana');
      const { pagoId: segundo } = await iniciar.ejecutar('c1', 'ana');
      await new PagarConTarjetaCasoUso(repo, p).ejecutar(
        primero,
        'ana',
        tarjeta,
      );
      await expect(
        new PagarConTarjetaCasoUso(repo, p).ejecutar(segundo, 'ana', tarjeta),
      ).rejects.toThrow('ya está pagada');
    });
  });
});
