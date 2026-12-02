// Pruebas del asistente con IA: fetch simulado (no se llama a Anthropic de verdad).
import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Pool } from 'pg';
import { AsistenteService } from './asistente.service';

const CORTE = '44444444-1111-4111-8111-000000000001';
const pool = {
  query: (sql: string) =>
    Promise.resolve({
      rows: sql.includes('FROM servicios')
        ? [
            {
              id: CORTE,
              nombre: 'Corte Dama',
              categoria: 'Corte',
              duracionMin: 30,
              precio: 40,
              precioOferta: null,
            },
          ]
        : [{ nombre: 'Surco', direccion: 'Av. Ejemplo 123' }],
    }),
} as unknown as Pool;
const config = (clave?: string) =>
  ({
    get: (k: string, d?: string) => (k === 'ANTHROPIC_API_KEY' ? clave : d),
  }) as unknown as ConfigService;
const json = (status: number, cuerpo: unknown) =>
  Promise.resolve(new Response(JSON.stringify(cuerpo), { status }));

describe('Asistente con IA', () => {
  let fetchFalso: jest.SpyInstance;
  beforeEach(() => (fetchFalso = jest.spyOn(global, 'fetch')));
  afterEach(() => fetchFalso.mockRestore());

  it('sin clave responde 503 (la web usa el asistente local)', async () => {
    await expect(
      new AsistenteService(pool, config()).responder(
        [{ de: 'clienta', texto: 'hola' }],
        {},
      ),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('responde con texto y convierte la herramienta en una acción válida', async () => {
    fetchFalso.mockReturnValueOnce(
      json(200, {
        content: [
          { type: 'text', text: 'El corte dama cuesta S/ 40.' },
          {
            type: 'tool_use',
            name: 'elegir_servicios',
            input: {
              servicio_ids: [CORTE, 'inventado'],
              texto_boton: 'Reservar corte',
            },
          },
        ],
      }),
    );
    const r = await new AsistenteService(pool, config('sk-prueba')).responder(
      [
        { de: 'asistente', texto: 'Hola' },
        { de: 'clienta', texto: 'quiero un corte' },
      ],
      {},
    );
    expect(r.texto).toContain('S/ 40');
    expect(r.acciones).toEqual([
      {
        tipo: 'elegir-servicios',
        servicioIds: [CORTE],
        texto: 'Reservar corte',
      },
    ]);
    const [, init] = fetchFalso.mock.calls[0] as [string, RequestInit];
    const cuerpo = JSON.parse(init.body as string) as {
      messages: { role: string }[];
      model: string;
    };
    expect(cuerpo.messages[0].role).toBe('user'); // el saludo del asistente no va primero
    expect(cuerpo.model).toBe('claude-haiku-5-5');
  });

  it('error de la API o de red: 503 con mensaje amable', async () => {
    fetchFalso.mockReturnValueOnce(json(529, {}));
    await expect(
      new AsistenteService(pool, config('sk-prueba')).responder(
        [{ de: 'clienta', texto: 'hola' }],
        {},
      ),
    ).rejects.toThrow('formulario');
    fetchFalso.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(
      new AsistenteService(pool, config('sk-prueba')).responder(
        [{ de: 'clienta', texto: 'hola' }],
        {},
      ),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('ver_horarios solo vale con servicios y estilista elegidos y fecha no pasada', () => {
    const pedir = (fecha: string) => [
      {
        type: 'tool_use' as const,
        name: 'ver_horarios',
        input: { fecha, texto_boton: 'Ver' },
      },
    ];
    const ids = new Set([CORTE]);
    expect(
      AsistenteService.acciones(pedir('2030-01-02'), ids, {}, '2026-12-01'),
    ).toEqual([]);
    expect(
      AsistenteService.acciones(
        pedir('2020-01-02'),
        ids,
        { seleccion: [CORTE], tieneEstilista: true },
        '2026-12-01',
      ),
    ).toEqual([]);
    expect(
      AsistenteService.acciones(
        pedir('2030-01-02'),
        ids,
        { seleccion: [CORTE], tieneEstilista: true },
        '2026-12-01',
      ),
    ).toEqual([{ tipo: 'ver-horarios', fecha: '2030-01-02', texto: 'Ver' }]);
  });

  it('el historial alterna roles y une mensajes seguidos', () => {
    expect(
      AsistenteService.historial([
        { de: 'asistente', texto: 'Hola' },
        { de: 'clienta', texto: 'a' },
        { de: 'clienta', texto: 'b' },
        { de: 'asistente', texto: 'c' },
      ]),
    ).toEqual([
      { role: 'user', content: 'a\nb' },
      { role: 'assistant', content: 'c' },
    ]);
  });

  it('elegir_estilista solo acepta estilistas de la lista y con servicios elegidos', () => {
    const E = '33333333-1111-4111-8111-000000000004';
    const pedir = [
      {
        type: 'tool_use' as const,
        name: 'elegir_estilista',
        input: { estilista_id: E, texto_boton: 'Con Esther' },
      },
    ];
    const estilistas = [{ id: E, nombre: 'Esther', sede: 'Surco' }];
    expect(
      AsistenteService.acciones(
        pedir,
        new Set([CORTE]),
        { estilistas },
        '2026-12-01',
      ),
    ).toEqual([]);
    expect(
      AsistenteService.acciones(
        pedir,
        new Set([CORTE]),
        { seleccion: [CORTE], estilistas: [] },
        '2026-12-01',
      ),
    ).toEqual([]);
    expect(
      AsistenteService.acciones(
        pedir,
        new Set([CORTE]),
        { seleccion: [CORTE], estilistas },
        '2026-12-01',
      ),
    ).toEqual([
      { tipo: 'elegir-estilista', estilistaId: E, texto: 'Con Esther' },
    ]);
  });
});
