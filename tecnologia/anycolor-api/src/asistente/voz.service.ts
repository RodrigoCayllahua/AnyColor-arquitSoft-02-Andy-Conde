// =============================================================
// Voz natural de Dyro con ElevenLabs (texto a voz).
// La clave va solo en el servidor (ELEVENLABS_API_KEY); la web pide el audio a esta API.
// Si no hay clave o ElevenLabs falla, responde 503 y la web usa la voz del navegador.
// =============================================================
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class VozService {
  private readonly log = new Logger('VozDyro');

  constructor(private readonly config: ConfigService) {}

  /** Convierte el texto en audio MP3 con la voz elegida para Dyro. */
  async sintetizar(texto: string): Promise<Buffer> {
    const clave = this.config.get<string>('ELEVENLABS_API_KEY');
    const voz = this.config.get<string>('ELEVENLABS_VOZ_ID');
    if (!clave || !voz) {
      throw new ServiceUnavailableException(
        'La voz natural no está configurada',
      );
    }
    const modelo = this.config.get<string>(
      'ELEVENLABS_MODELO',
      'eleven_flash_v2_5',
    );
    let r = await this.pedir(clave, voz, modelo, texto);
    // En el plan gratis, las voces de la Biblioteca no se pueden usar por API (402):
    // se usa una voz propia de ElevenLabs para que Dyro no se quede sin su voz natural
    if (r?.status === 402) {
      const respaldo = this.config.get<string>(
        'ELEVENLABS_VOZ_RESPALDO',
        'EXAVITQu4vr4xnSDxMaL',
      );
      this.log.warn(
        'La voz elegida requiere un plan de pago; se usa la voz de respaldo',
      );
      if (respaldo && respaldo !== voz)
        r = await this.pedir(clave, respaldo, modelo, texto);
    }
    if (!r?.ok) {
      this.log.warn(
        `ElevenLabs no respondió (${r?.status ?? 'sin conexión'}): ${r ? (await r.text()).slice(0, 200) : ''}`,
      );
      throw new ServiceUnavailableException(
        'La voz natural no está disponible',
      );
    }
    return Buffer.from(await r.arrayBuffer());
  }

  private pedir(clave: string, voz: string, modelo: string, texto: string) {
    return fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voz)}?output_format=mp3_44100_64`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': clave,
          'content-type': 'application/json',
          accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: texto,
          model_id: modelo,
          language_code: 'es',
          voice_settings: { stability: 0.5, similarity_boost: 0.75 },
        }),
      },
    ).catch(() => null);
  }
}
