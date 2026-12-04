// =============================================================
// Voz de Dyro.
// 1) Voz natural de ElevenLabs, pedida a NUESTRA API (la clave vive solo en el servidor).
// 2) Si no está disponible, la voz del navegador, hecha a prueba de los fallos de Chrome y Edge:
//    espera a que carguen las voces, prefiere las instaladas en el equipo y habla frase por frase.
// hablar(): dice un texto completo (corta lo anterior).
// decirEnCola(): para respuestas en vivo; cada frase se pide en cuanto llega y suena en orden,
//                así Dyro empieza a hablar mientras Claude todavía está pensando.
// =============================================================
import { pulsoDyro } from '@/components/asistente/orbe-gl';
import { URL_API } from '@/lib/api-reservas';

interface Opciones { alEmpezar?: () => void; alTerminar?: () => void }

let turno = 0; // cada callarVoz()/hablar() invalida todo lo anterior
let audio: HTMLAudioElement | null = null;
let sinVozNatural = false; // si la API dice que no hay voz natural, no se reintenta en esta visita
let contexto: AudioContext | null = null;
let latido: ReturnType<typeof setInterval> | undefined;
let cola: Promise<void> = Promise.resolve();
let pendientes = 0;
let alVaciar: (() => void) | undefined;

const hayNavegador = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

// ---------- Voz natural ----------
function pedirAudio(texto: string): Promise<Blob | null> {
  if (sinVozNatural) return Promise.resolve(null);
  return fetch(`${URL_API}/asistente/voz`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ texto: texto.slice(0, 500) }),
  })
    .then(async (r) => {
      if (r.ok) return r.blob();
      if (r.status === 503) sinVozNatural = true;
      return null;
    })
    .catch(() => null);
}

/** Reproduce el audio; resuelve al terminar. El humo del orbe late con el volumen real. */
function tocar(blob: Blob, mio: number, alEmpezar?: () => void): Promise<boolean> {
  return new Promise((listo) => {
    if (mio !== turno) { listo(true); return; }
    const url = URL.createObjectURL(blob);
    const a = new Audio(url);
    audio = a;
    const fin = (ok: boolean) => { URL.revokeObjectURL(url); if (audio === a) audio = null; listo(ok); };
    try {
      contexto ??= new AudioContext();
      const analizador = contexto.createAnalyser();
      analizador.fftSize = 256;
      contexto.createMediaElementSource(a).connect(analizador);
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
    a.onended = () => fin(true);
    a.onerror = () => fin(false);
    a.onpause = () => { if (!a.ended) fin(true); };
    a.play().catch(() => fin(false));
  });
}

// ---------- Voz del navegador ----------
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

async function navegador(texto: string, mio: number, alEmpezar?: () => void): Promise<void> {
  if (!hayNavegador()) return;
  const voz = elegir(await voces());
  await new Promise((r) => setTimeout(r, 60));
  clearInterval(latido);
  // Chrome a veces se queda en pausa sin avisar: se le da un empujón cada 5 s
  latido = setInterval(() => { if (window.speechSynthesis.paused) window.speechSynthesis.resume(); }, 5000);
  for (const parte of frases(texto)) {
    if (mio !== turno) break;
    await new Promise<void>((listo) => {
      const u = new SpeechSynthesisUtterance(parte);
      if (voz) u.voice = voz;
      u.lang = voz?.lang ?? 'es-PE';
      u.rate = 0.98;
      u.pitch = 1.02;
      u.onstart = () => alEmpezar?.();
      u.onboundary = () => { pulsoDyro.valor = 1; };
      u.onend = () => listo();
      u.onerror = () => listo();
      window.speechSynthesis.speak(u);
    });
  }
  clearInterval(latido);
}

/** Dice una frase con la mejor voz disponible y resuelve al terminar. */
async function decirUna(audioListo: Promise<Blob | null>, texto: string, mio: number, alEmpezar?: () => void) {
  const blob = await audioListo;
  if (mio !== turno) return;
  if (blob && (await tocar(blob, mio, alEmpezar))) return;
  if (mio === turno) await navegador(texto, mio, alEmpezar);
}

// ---------- Uso público ----------
export function callarVoz() {
  turno++;
  clearInterval(latido);
  if (audio) { audio.pause(); audio = null; }
  if (hayNavegador()) window.speechSynthesis.cancel();
  cola = Promise.resolve();
  pendientes = 0;
  const v = alVaciar;
  alVaciar = undefined;
  v?.();
}

/** Dice un texto completo, cortando lo que se estuviera diciendo. */
export async function hablar(texto: string, { alEmpezar, alTerminar }: Opciones = {}) {
  callarVoz();
  const mio = turno;
  let empezo = false;
  await decirUna(pedirAudio(texto), texto, mio, () => { if (!empezo) { empezo = true; alEmpezar?.(); } });
  if (mio === turno) alTerminar?.();
}

/**
 * Agrega una frase a la cola (respuestas en vivo). El audio se pide de inmediato y suena en orden.
 * alEmpezar se llama con la primera frase; alTerminar cuando la cola queda vacía.
 */
export function decirEnCola(texto: string, { alEmpezar, alTerminar }: Opciones = {}): Promise<void> {
  const mio = turno;
  const audioListo = pedirAudio(texto);
  const primera = pendientes === 0;
  pendientes++;
  if (alTerminar) alVaciar = alTerminar;
  cola = cola.then(async () => {
    if (mio !== turno) return;
    await decirUna(audioListo, texto, mio, primera ? alEmpezar : undefined);
    if (mio !== turno) return;
    pendientes--;
    if (pendientes === 0) { const v = alVaciar; alVaciar = undefined; v?.(); }
  });
  return cola;
}

/** Llama a cb cuando Dyro termine de decir todo lo que tiene en cola (o de inmediato si ya calló). */
export function despuesDeHablar(cb: () => void) {
  if (pendientes === 0) { cb(); return; }
  const previo = alVaciar;
  alVaciar = () => { previo?.(); cb(); };
}
