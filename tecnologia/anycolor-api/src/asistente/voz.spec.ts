import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VozService } from './voz.service';

const conConfig = (valores: Record<string, string>) =>
  new VozService({
    get: (k: string, d?: string) => valores[k] ?? d,
  } as unknown as ConfigService);

describe('VozService (voz natural de Dyro)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sin clave configurada responde 503 para que la web use la voz del navegador', async () => {
    await expect(conConfig({}).sintetizar('Hola')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('pide el audio a ElevenLabs con la voz elegida y devuelve el MP3', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(
        new Response(new Uint8Array([1, 2, 3]), { status: 200 }),
      );
    const audio = await conConfig({
      ELEVENLABS_API_KEY: 'clave',
      ELEVENLABS_VOZ_ID: 'voz1',
    }).sintetizar('Hola, soy Dyro');
    expect(audio.length).toBe(3);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/text-to-speech/voz1');
    expect((init.headers as Record<string, string>)['xi-api-key']).toBe(
      'clave',
    );
    expect(JSON.parse(init.body as string)).toMatchObject({
      text: 'Hola, soy Dyro',
    });
  });

  it('si ElevenLabs falla responde 503', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('sin créditos', { status: 401 }));
    await expect(
      conConfig({ ELEVENLABS_API_KEY: 'c', ELEVENLABS_VOZ_ID: 'v' }).sintetizar(
        'Hola',
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('si la voz elegida pide plan de pago (402), usa la voz de respaldo', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response('paid_plan_required', { status: 402 }),
      )
      .mockResolvedValueOnce(
        new Response(new Uint8Array([9]), { status: 200 }),
      );
    const audio = await conConfig({
      ELEVENLABS_API_KEY: 'c',
      ELEVENLABS_VOZ_ID: 'biblioteca',
    }).sintetizar('Hola');
    expect(audio.length).toBe(1);
    expect(fetchMock.mock.calls[1][0]).toContain(
      '/text-to-speech/EXAVITQu4vr4xnSDxMaL',
    );
  });
});
