'use client';
// =============================================================
// Dyro guía la reserva por voz, como en una llamada.
// Un orbe pequeño arriba de la reserva dice qué falta (servicio → especialista → día y hora → confirmar)
// y escucha la respuesta: "balayage", "con Carla", "el sábado", "a las tres", "sí, confírmala".
// La clienta también puede tocar las opciones: Dyro sigue desde donde quedó.
// Si la especialista está ocupada a esa hora, ofrece a otra que también hace el servicio y está libre.
// Si la clienta habla, escribe o toca el orbe mientras Dyro habla, Dyro se calla y la escucha.
// =============================================================
import { useCallback, useEffect, useRef, useState } from 'react';
import { OrbeGL, pulsoDyro, type EstadoDyro } from '@/components/asistente/orbe-gl';
import type { Estilista, Servicio } from '@/lib/api';
import { horaCorta, normalizar, reservas, sumarDias } from '@/lib/api-reservas';
import { cn } from '@/lib/cn';
import { useListaTurnos, type AlmacenTurnos } from './almacen-turnos';

interface ResultadoVoz { isFinal: boolean; 0: { transcript: string } }
interface EventoVoz { results: ArrayLike<ResultadoVoz> }
interface Reconocedor {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: EventoVoz) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
  start: () => void; abort: () => void;
}
type ConstructorReconocedor = new () => Reconocedor;

export interface PropsGuia {
  activa: boolean;
  onActivar: (a: boolean) => void;
  paso: number;
  catalogo: Servicio[] | null;
  seleccion: string[];
  estilistas: Estilista[] | null;
  estilista: Estilista | null;
  fecha: string;
  almacen: AlmacenTurnos;
  turno: string | null;
  conSesion: boolean;
  nombre?: string;
  confirmada: { inicio: string } | null;
  elegirServicios: (ids: string[]) => void;
  elegirEstilista: (e: Estilista) => void;
  cambiarFecha: (f: string) => void;
  elegirTurno: (inicio: string) => void;
  irA: (n: number) => void;
  confirmar: () => void;
}

const horaLima = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit' });
const diaLargo = (f: string) => new Date(`${f}T12:00:00-05:00`).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Lima' });
const lista = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} y ${a.at(-1)}` : a[0] ?? '');
const NUM: Record<string, string> = { una: '1', uno: '1', dos: '2', tres: '3', cuatro: '4', cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9', diez: '10', once: '11', doce: '12' };

/** "a las tres y media" → "15:30" (de 1 a 8 se entiende por la tarde). */
function aHora(x: string) {
  const t = x.replace(/\b(una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/g, (w) => NUM[w]);
  const m = t.match(/(\d{1,2})(?:[:.\s]?(30|y media|media))?/);
  if (!m) return null;
  let h = Number(m[1]);
  if (h < 9) h += 12;
  return `${String(h).padStart(2, '0')}:${m[2] ? '30' : '00'}`;
}

/** "mañana", "pasado mañana", "el sábado" → fecha AAAA-MM-DD. */
function aFecha(x: string, hoy: string) {
  if (/pasado manana/.test(x)) return sumarDias(hoy, 2);
  if (/\bmanana\b/.test(x)) return sumarDias(hoy, 1);
  if (/\bhoy\b/.test(x)) return hoy;
  for (let i = 0; i < 14; i++) {
    const f = sumarDias(hoy, i);
    const nombre = normalizar(new Date(`${f}T12:00:00-05:00`).toLocaleDateString('es-PE', { weekday: 'long', timeZone: 'America/Lima' }));
    if (x.includes(nombre)) return f;
  }
  return null;
}

function mejorVoz() {
  const voces = window.speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang));
  const puntos = (v: SpeechSynthesisVoice) =>
    (/natural|neural|online/i.test(v.name) ? 50 : 0) + (/google/i.test(v.name) ? 30 : 0) +
    (/es-PE/i.test(v.lang) ? 20 : /es-(MX|US|419|CO|AR)/i.test(v.lang) ? 12 : 0);
  return voces.sort((a, b) => puntos(b) - puntos(a))[0];
}

export function GuiaVoz(props: PropsGuia) {
  const { activa, onActivar, paso, catalogo, seleccion, estilistas, estilista, fecha, almacen, turno, conSesion, confirmada } = props;
  const P = useRef(props);
  useEffect(() => { P.current = props; });
  const { lista: inicios, listo } = useListaTurnos(almacen);
  const [estado, setEstado] = useState<EstadoDyro>('reposo');
  const [texto, setTexto] = useState('¿Te guío por voz? Toca el orbe y dime lo que necesitas.');
  const [oye, setOye] = useState(false);
  const clave = useRef('');
  const previo = useRef('');
  const pendiente = useRef<{ estilista: Estilista; inicio: string } | null>(null);
  const rec = useRef<Reconocedor | null>(null);
  const conversa = useRef(false);
  const silencios = useRef(0);
  const hablaRef = useRef(false);
  const escucharRef = useRef<() => void>(() => undefined);

  const libres = useCallback(() => inicios.filter((i) => almacen.estado(i) === 'libre'), [inicios, almacen]);

  const callar = useCallback(() => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    hablaRef.current = false;
    setEstado((e) => (e === 'hablando' ? 'reposo' : e));
  }, []);

  const decir = useCallback((t: string) => {
    setOye(false);
    setTexto(t);
    if (!('speechSynthesis' in window)) { if (conversa.current) setTimeout(() => escucharRef.current(), 300); return; }
    const u = new SpeechSynthesisUtterance(t);
    const v = mejorVoz();
    if (v) u.voice = v;
    u.lang = v?.lang ?? 'es-PE';
    u.rate = 0.97;
    u.pitch = 1.02;
    u.onstart = () => { hablaRef.current = true; setEstado('hablando'); };
    u.onboundary = () => { pulsoDyro.valor = 1; };
    u.onend = () => {
      hablaRef.current = false;
      setEstado('reposo');
      if (conversa.current && P.current.activa && !P.current.confirmada) setTimeout(() => escucharRef.current(), 250);
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }, []);

  // ---------- Qué decir según cómo va la reserva ----------
  useEffect(() => {
    if (!activa) return;
    let k = '', t = '';
    const elegidos = seleccion.map((id) => catalogo?.find((s) => s.id === id)?.nombre).filter(Boolean) as string[];
    if (confirmada) {
      k = 'fin';
      t = `¡Listo${props.nombre ? `, ${props.nombre}` : ''}! Tu cita quedó confirmada para el ${diaLargo(fecha)} a las ${horaCorta(confirmada.inicio)}. Te esperamos.`;
      conversa.current = false;
    } else if (paso === 0) {
      if (seleccion.length) { k = 'serv-ok'; t = `Perfecto: ${lista(elegidos)}. Ahora elegimos quién te atiende.`; setTimeout(() => P.current.irA(1), 1200); }
      else {
        const ofertas = (catalogo ?? []).filter((s) => s.precioOferta != null && s.precioOferta < s.precio).slice(0, 3).map((s) => s.nombre);
        k = 'serv';
        t = `¿Qué servicio te gustaría?${ofertas.length ? ` Esta semana tenemos en oferta ${lista(ofertas)}.` : ''} Dímelo con tus palabras.`;
      }
    } else if (paso === 1) {
      if (!estilistas) return;
      if (!estilistas.length) { k = 'sin-esti'; t = 'Por ahora nadie hace todos esos servicios juntos. Prueba quitando uno.'; }
      else {
        const e0 = estilistas[0];
        k = `esti-${estilistas.map((e) => e.id).join()}`;
        t = estilistas.length > 1
          ? `Te pueden atender ${lista(estilistas.map((e) => `${e.nombre} en ${e.sede}`))}. Te recomiendo a ${e0.nombre}. ¿Con quién te atiendes?`
          : `Te atiende ${e0.nombre}, en ${e0.sede}. ¿Te parece bien?`;
      }
    } else if (paso === 2 && !turno) {
      if (!listo) return;
      const hs = libres().slice(0, 4).map(horaCorta);
      k = `hora-${fecha}-${estilista?.id}-${hs.length}`;
      t = hs.length
        ? `El ${diaLargo(fecha)}${estilista ? ` ${estilista.nombre}` : ''} tiene libre a las ${lista(hs)}${libres().length > 4 ? ' y más tarde' : ''}. ¿A qué hora te acomoda? También puedes decirme otro día.`
        : `El ${diaLargo(fecha)} ya no hay horarios libres. ¿Qué otro día te acomoda?`;
    } else if (paso === 3) {
      k = `conf-${turno}-${conSesion}`;
      t = conSesion
        ? `Te resumo: ${lista(elegidos)} con ${estilista?.nombre}, el ${diaLargo(fecha)} a las ${turno ? horaCorta(turno) : ''}. ¿La confirmo?`
        : 'Para confirmar tu cita necesito que ingreses con tu cuenta. Toca el botón “Ingresar y confirmar” y seguimos.';
    }
    if (k && k !== clave.current) { clave.current = k; decir((previo.current ? `${previo.current} ` : '') + t); previo.current = ''; }
  }, [activa, paso, seleccion, catalogo, estilistas, estilista, fecha, turno, listo, libres, conSesion, confirmada, decir, props.nombre]);

  // Toma la hora pedida; si la especialista está ocupada, busca otra que haga el servicio y esté libre
  const horaPedida = useRef<string | null>(null);
  const tomarHora = useCallback(async (h: string) => {
    const p = P.current;
    const propio = inicios.filter((i) => almacen.estado(i) === 'libre').find((i) => horaLima(i) === h);
    if (propio) { previo.current = `Listo, a las ${horaCorta(propio)}.`; p.elegirTurno(propio); return; }
    for (const e of (p.estilistas ?? []).filter((s) => s.id !== p.estilista?.id)) {
      const d = await reservas.disponibilidad(p.seleccion, e.id, p.fecha).catch(() => null);
      const t = d?.turnos.find((u) => u.estado === 'libre' && horaLima(u.inicio) === h);
      if (t) {
        pendiente.current = { estilista: e, inicio: t.inicio };
        decir(`A esa hora ${p.estilista?.nombre ?? 'tu especialista'} ya está ocupada, pero ${e.nombre} también hace este servicio y está libre. ¿Te atiendes con ${e.nombre}? Dime sí, u otra hora.`);
        return;
      }
    }
    decir('A esa hora no hay espacio. ¿Te acomoda otra hora u otro día?');
  }, [inicios, almacen, decir]);
  useEffect(() => {
    if (!horaPedida.current || !listo) return;
    const h = horaPedida.current;
    horaPedida.current = null;
    void tomarHora(h);
  }, [listo, inicios, tomarHora]);

  // ---------- Entender lo que dice la clienta ----------
  const oir = useCallback(async (dicho: string) => {
    const x = normalizar(dicho);
    const p = P.current;
    setOye(true);
    setTexto(`“${dicho}”`);
    if (/^(atras|regresa|volver)/.test(x)) { clave.current = ''; p.irA(Math.max(0, p.paso - 1)); return; }
    if (p.paso === 0) {
      const hallados = (p.catalogo ?? []).filter((s) => normalizar(s.nombre).split(/\s+/).some((w) => w.length > 4 && x.includes(w)) || x.includes(normalizar(s.categoria)));
      if (hallados.length) { p.elegirServicios(hallados.slice(0, 2).map((s) => s.id)); return; }
      decir('No te entendí bien. ¿Qué te quieres hacer? Por ejemplo: mechas, color, corte o uñas.');
      return;
    }
    if (p.paso === 1 && p.estilistas?.length) {
      const e = p.estilistas.find((s) => x.includes(normalizar(s.nombre.split(' ')[0])))
        ?? (/^(si|ya|dale|ok|claro|bueno)|recomiend|cualquier|la que este libre|da igual/.test(x) ? p.estilistas[0] : undefined);
      if (e) { previo.current = `¡Buena elección! ${e.nombre} te va a encantar.`; p.elegirEstilista(e); return; }
      decir('¿Con quién te atiendes? Dime su nombre.');
      return;
    }
    if (p.paso === 2) {
      if (pendiente.current && /^(si|ya|dale|ok|claro|bueno)/.test(x)) {
        const alt = pendiente.current;
        pendiente.current = null;
        previo.current = `Perfecto, te atenderá ${alt.estilista.nombre}.`;
        p.elegirEstilista(alt.estilista);
        setTimeout(() => P.current.elegirTurno(alt.inicio), 1500);
        return;
      }
      pendiente.current = null;
      const f = aFecha(x, new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' }));
      const h = aHora(x.replace(/\b(pasado )?manana\b/g, ''));
      if (f && f !== p.fecha) { horaPedida.current = h; clave.current = ''; p.cambiarFecha(f); return; }
      if (!h) { decir('Dime la hora, por ejemplo “a las tres” o “a las diez y media”.'); return; }
      await tomarHora(h);
      return;
    }
    if (p.paso === 3) {
      if (/confirm|^(si|ya|dale|ok|claro|listo)|reserva/.test(x)) { p.confirmar(); return; }
      decir('Cuando quieras, dime “confirmar”. O dime “atrás” para cambiar algo.');
    }
  }, [decir, tomarHora]);

  // ---------- Escuchar ----------
  const escuchar = useCallback(() => {
    const w = window as unknown as { SpeechRecognition?: ConstructorReconocedor; webkitSpeechRecognition?: ConstructorReconocedor };
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR || !P.current.activa) return;
    try { rec.current?.abort(); } catch { /* ya estaba detenido */ }
    const r = new SR();
    rec.current = r;
    r.lang = 'es-PE';
    r.interimResults = true;
    r.continuous = false;
    let final = '';
    setEstado('escuchando');
    r.onresult = (e) => {
      const d = Array.from(e.results).map((x) => x[0].transcript).join('');
      setOye(true);
      setTexto(`“${d}…”`);
      if (e.results[e.results.length - 1].isFinal) final = d;
    };
    r.onerror = (e) => { if (e.error === 'not-allowed') { conversa.current = false; setTexto('No pude usar el micrófono. Permítelo en tu navegador o toca las opciones.'); } };
    r.onend = () => {
      if (rec.current !== r) return;
      rec.current = null;
      setEstado('reposo');
      if (final) { silencios.current = 0; void oir(final); return; }
      if (conversa.current && P.current.activa && !hablaRef.current) {
        if (++silencios.current < 3) { setTimeout(() => escucharRef.current(), 400); return; }
        silencios.current = 0;
        conversa.current = false;
        setTexto('Aquí sigo. Toca el orbe cuando quieras continuar.');
      }
    };
    r.start();
  }, [oir]);
  useEffect(() => { escucharRef.current = escuchar; }, [escuchar]);

  // Al apagar la guía (o salir), se calla y deja de escuchar
  useEffect(() => {
    if (activa) return;
    conversa.current = false;
    try { rec.current?.abort(); } catch { /* nada */ }
    callar();
  }, [activa, callar]);
  useEffect(() => () => { try { rec.current?.abort(); } catch { /* nada */ } if ('speechSynthesis' in window) window.speechSynthesis.cancel(); }, []);

  // Si la clienta toca o escribe mientras Dyro habla, Dyro se calla
  useEffect(() => {
    if (!activa) return;
    const cortar = (e: Event) => { if (hablaRef.current && !(e.target as HTMLElement).closest('[data-guia-orbe]')) callar(); };
    document.addEventListener('pointerdown', cortar, true);
    document.addEventListener('keydown', cortar, true);
    return () => { document.removeEventListener('pointerdown', cortar, true); document.removeEventListener('keydown', cortar, true); };
  }, [activa, callar]);

  function tocarOrbe() {
    if (!activa) { conversa.current = true; clave.current = ''; onActivar(true); return; }
    if (estado === 'hablando') { callar(); conversa.current = true; escuchar(); return; }
    if (estado === 'escuchando') { conversa.current = false; try { rec.current?.abort(); } catch { /* nada */ } setEstado('reposo'); setTexto('En pausa. Toca el orbe para seguir.'); return; }
    conversa.current = true;
    clave.current = '';
    onActivar(true);
    escuchar();
  }

  return (
    <div className={cn('mt-2 flex items-center gap-3 rounded-2xl border px-3 py-2 transition-colors', activa ? 'border-white bg-[linear-gradient(90deg,rgb(246_236_218/0.95),rgb(255_255_255/0.6))]' : 'border-borde bg-white/50')}>
      <button
        type="button"
        data-guia-orbe
        onClick={tocarOrbe}
        aria-label={activa ? 'Dyro: tocar para hablar o pausar' : 'Activar la guía por voz de Dyro'}
        className="relative size-12 shrink-0 rounded-full sm:size-14"
      >
        <span className="pointer-events-none absolute -inset-2"><OrbeGL estado={estado} className="size-full" /></span>
      </button>
      <p aria-live="polite" className={cn('min-w-0 flex-1 text-sm leading-snug sm:text-[0.95rem]', oye ? 'italic text-suave' : 'text-texto')}>{texto}</p>
      {activa && (
        <button type="button" onClick={() => onActivar(false)} className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold text-suave hover:bg-hover">Pausar guía</button>
      )}
    </div>
  );
}
