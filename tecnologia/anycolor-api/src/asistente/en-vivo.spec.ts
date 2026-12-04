import { ConfigService } from '@nestjs/config';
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
        : [],
    }),
} as unknown as Pool;
const config = {
  get: (k: string, d?: string) => (k === 'ANTHROPIC_API_KEY' ? 'sk' : d),
} as unknown as ConfigService;

/** Respuesta de Claude en streaming (Server-Sent Events) partida en trozos. */
function flujo(eventos: object[]) {
  const texto = eventos.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
  const mitad = Math.floor(texto.length / 2);
  const partes = [texto.slice(0, mitad), texto.slice(mitad)];
  return new Response(
    new ReadableStream({
      start(c) {
        for (const p of partes) c.enqueue(new TextEncoder().encode(p));
        c.close();
      },
    }),
    { status: 200 },
  );
}

describe('Dyro en vivo (streaming)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('entrega cada frase apenas está completa y al final las acciones', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      flujo([
        {
          type: 'content_block_start',
          index: 0,
          content_block: { type: 'text' },
        },
        {
          type: 'content_block_delta',
          index: 0,
          delta: { type: 'text_delta', text: 'Perfecto, un corte. ' },
        },
        {
          type: 'content_block_delta',
          index: 0,
          delta: { type: 'text_delta', text: '¿En qué sede te atiendes?' },
        },
        { type: 'content_block_stop', index: 0 },
        {
          type: 'content_block_start',
          index: 1,
          content_block: { type: 'tool_use', name: 'elegir_servicios' },
        },
        {
          type: 'content_block_delta',
          index: 1,
          delta: {
            type: 'input_json_delta',
            partial_json: `{"servicio_ids":["${CORTE}"],`,
          },
        },
        {
          type: 'content_block_delta',
          index: 1,
          delta: {
            type: 'input_json_delta',
            partial_json: '"texto_boton":"Seguir"}',
          },
        },
        { type: 'content_block_stop', index: 1 },
      ]),
    );
    const frases: string[] = [];
    const r = await new AsistenteService(pool, config).conversar(
      [{ de: 'clienta', texto: 'quiero un corte' }],
      {},
      (f) => frases.push(f),
    );
    expect(frases).toEqual([
      'Perfecto, un corte.',
      '¿En qué sede te atiendes?',
    ]);
    expect(r.acciones).toEqual([
      expect.objectContaining({
        tipo: 'elegir-servicios',
        servicioIds: [CORTE],
      }),
    ]);
  });

  it('si Claude falla, avisa que no está disponible', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('x', { status: 529 }));
    await expect(
      new AsistenteService(pool, config).conversar(
        [{ de: 'clienta', texto: 'hola' }],
        {},
        () => undefined,
      ),
    ).rejects.toThrow('no está disponible');
  });
});
