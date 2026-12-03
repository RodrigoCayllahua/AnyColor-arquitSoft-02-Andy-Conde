// =============================================================
// Voz de Dyro (síntesis del navegador) hecha a prueba de los fallos de Chrome y Edge:
// - espera a que el navegador cargue sus voces antes de hablar
// - prefiere voces instaladas en el equipo (las de Google en línea se cortan o no suenan a veces)
// - habla frase por frase (Chrome corta los textos largos a los ~15 segundos)
// - deja un respiro entre cancelar y volver a hablar (si no, Chrome a veces no dice nada)
// =============================================================
import { pulsoDyro } from '@/components/asistente/orbe-gl';

interface Opciones { alEmpezar?: () => void; alTerminar?: () => void }

let turno = 0; // cada llamada a hablar() invalida a las anteriores
let latido: ReturnType<typeof setInterval> | undefined;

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
  if (hay()) window.speechSynthesis.cancel();
}

export async function hablar(texto: string, { alEmpezar, alTerminar }: Opciones = {}) {
  if (!hay()) { alTerminar?.(); return; }
  const mio = ++turno;
  window.speechSynthesis.cancel();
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
