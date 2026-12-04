// =============================================================
// Voz de Dyro (síntesis del navegador) hecha a prueba de los fallos de Chrome y Edge:
// - espera a que el navegador cargue sus voces antes de hablar
// - prefiere voces instaladas en el equipo (las de Google en línea se cortan o no suenan a veces)
// - habla frase por frase (Chrome corta los textos largos a los ~15 segundos)
// - deja un respiro entre cancelar y volver a hablar (si no, Chrome a veces no dice nada)
// Primero intenta la voz natural de ElevenLabs (pedida a nuestra API); si falla, usa la del navegador.
// =============================================================
import { pulsoDyro } from '@/components/asistente/orbe-gl';
import { URL_API } from '@/lib/api-reservas';

interface Opciones { alEmpezar?: () => void; alTerminar?: () => void }

let turno = 0; // cada llamada a hablar() invalida a las anteriores
let latido: ReturnType<typeof setInterval> | undefined;
let audio: HTMLAudioElement | null = null;
let sinVozNatural = false; // si la API dice que no hay voz natural, no se vuelve a intentar en esta visita
let contexto: AudioContext | null = null;

/** Reproduce la voz natural de Dyro. Devuelve false si no está disponible. */
async function vozNatural(texto: string, mio: number, alEmpezar?: () => void, alTerminar?: () => void) {
  if (sinVozNatural) return false;
  const r = await fetch(`${URL_API}/asistente/voz`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ texto: texto.slice(0, 500) }),
  }).catch(() => null);
  if (!r?.ok) { if (r?.status === 503) sinVozNatural = true; return false; }
  const url = URL.createObjectURL(await r.blob());
  if (mio !== turno) { URL.revokeObjectURL(url); return true; }
  const a = new Audio(url);
  audio = a;
  // El humo del orbe late con el volumen real de la voz
  try {
    contexto ??= new AudioContext();
    const fuente = contexto.createMediaElementSource(a);
    const analizador = contexto.createAnalyser();
    analizador.fftSize = 256;
    fuente.connect(analizador);
    analizador.connect(contexto.destination);
    const datos = new Uint8Array(analizador.frequencyBinCount);
    const medir = () => {
      if (audio !== a || a.paused) return;
      analizador.getByteFrequencyData(datos);
      let s = 0;
      for (const d of datos) s += d;
      if (s / datos.length > 25) pulsoDyro.valor = Math.min(1, s / datos.length / 70);
      requestAnimationFrame(medir);
    };
    a.onplay = () => { void contexto?.resume(); requestAnimationFrame(medir); alEmpezar?.(); };
  } catch {
    a.onplay = () => alEmpezar?.();
  }
  const fin = () => { URL.revokeObjectURL(url); if (audio === a) audio = null; if (mio === turno) alTerminar?.(); };
  a.onended = fin;
  a.onerror = fin;
  try { await a.play(); } catch { fin(); return false; }
  return true;
}

const hay = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

function voces(): Promise<SpeechSynthesisVoice[]> {
  const ya = window.speechSynthesis.getVoices();
  if (ya.length) return Promise.resolve(ya);
  return new Promise((ok) => {
    const listo = () => ok(window.speechSynthesis.getVoices());
    window.speechSynthesis.addEventListener('voiceschanged', listo, { once: true });
    setTimeout(listo, 800);
  });
}

function elegir(lista: SpeechSynthesisVoice[]) {
  const es = lista.filter((v) => /^es/i.test(v.lang));
  const puntos = (v: SpeechSynthesisVoice) =>
    (v.localService ? 40 : 0) + (/natural|neural/i.test(v.name) ? 30 : 0) + (/google/i.test(v.name) ? -20 : 0) +
    (/es-PE/i.test(v.lang) ? 15 : /es-(MX|US|419|CO|AR)/i.test(v.lang) ? 10 : 0);
  return es.sort((a, b) => puntos(b) - puntos(a))[0];
}

/** Parte el texto en frases cortas para que Chrome no lo corte. */
function frases(t: string) {
  return (t.match(/[^.!?¿¡]+[.!?]*|[¿¡][^?!]+[?!]/g) ?? [t]).map((f) => f.trim()).filter(Boolean);
}

export function callarVoz() {
  turno++;
  clearInterval(latido);
  if (audio) { audio.pause(); audio = null; }
  if (hay()) window.speechSynthesis.cancel();
}

export async function hablar(texto: string, { alEmpezar, alTerminar }: Opciones = {}) {
  const mio = ++turno;
  if (audio) { audio.pause(); audio = null; }
  if (hay()) window.speechSynthesis.cancel();
  if (await vozNatural(texto, mio, alEmpezar, alTerminar)) return;
  if (mio !== turno) return;
  if (!hay()) { alTerminar?.(); return; }
  const voz = elegir(await voces());
  await new Promise((r) => setTimeout(r, 80));
  if (mio !== turno) return;
  const partes = frases(texto);
  let empezo = false;
  const terminar = () => { clearInterval(latido); if (mio === turno) alTerminar?.(); };
  const decirParte = (i: number) => {
    if (mio !== turno) return;
    if (i >= partes.length) { terminar(); return; }
    const u = new SpeechSynthesisUtterance(partes[i]);
    if (voz) u.voice = voz;
    u.lang = voz?.lang ?? 'es-PE';
    u.rate = 0.98;
    u.pitch = 1.02;
    u.onstart = () => { if (!empezo) { empezo = true; alEmpezar?.(); } };
    u.onboundary = () => { pulsoDyro.valor = 1; };
    u.onend = () => decirParte(i + 1);
    u.onerror = (e) => { if (e.error === 'interrupted' || e.error === 'canceled') return; decirParte(i + 1); };
    window.speechSynthesis.speak(u);
  };
  clearInterval(latido);
  // Chrome a veces se queda en pausa sin avisar: se le da un empujón cada 5 s
  latido = setInterval(() => { if (window.speechSynthesis.paused) window.speechSynthesis.resume(); }, 5000);
  decirParte(0);
}
