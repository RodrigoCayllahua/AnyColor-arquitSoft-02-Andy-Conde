'use client';
// =============================================================
// Reservador en una sola pantalla: Servicios → Estilista → Horario → Confirmar.
// - Los pasos se deslizan (también con el dedo en el celular) y el resumen queda fijo abajo.
// - Los turnos se actualizan en vivo (SSE): "Reservando" cuando otra persona lo bloquea,
//   "Disponible" apenas lo suelta, sin refrescar.
// - Al elegir un turno se guarda 5 minutos; se suelta al cambiar, al cancelar o al salir.
// - El progreso se guarda en sessionStorage y, al refrescar, se retoma el horario guardado.
// =============================================================
import { AlertCircle, Info, X } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig, useReducedMotion, type Variants } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanelAsistente } from '@/components/asistente/panel-asistente';
import { Orbe } from '@/components/asistente/orbe';
import type { AccionAsistente } from '@/components/asistente/proveedor';
import { AsistenteIA } from '@/components/asistente/proveedor-ia';
import { api, ErrorApi, hoyEnLima, precioFinal, type Estilista, type Servicio } from '@/lib/api';
import {
  diaDeLima, horaCorta, liberarAlSalir, MAX_MINUTOS_COMBINADOS, MAX_SERVICIOS, primerDiaReservable, reservas, sumarDias, type Bloqueo, type BloqueoMio,
} from '@/lib/api-reservas';
import { cn } from '@/lib/cn';
import type { Sesion } from '@/lib/sesion';
import { useTiempoReal } from '@/lib/tiempo-real';
import { useSesion } from '@/lib/usar-sesion';
import { AlmacenTurnos, type CambioTurno } from './almacen-turnos';
import { BarraPasos } from './barra-pasos';
import { GuiaVoz } from './guia-voz';
import { borrarProgreso, guardarProgreso, leerProgreso } from './guardado';
import { IngresoRapido } from './ingreso-rapido';
import { PanelResumen } from './panel-resumen';
import { ExitoReserva, PasoConfirmar, type CitaConfirmada } from './paso-confirmar';
import { PasoEstilista } from './paso-estilista';
import { AnuncioTurnos, CarruselDias, GrillaTurnos, Leyenda } from './paso-horario';
import { PasoServicios } from './paso-servicios';

const TITULOS = [
  { h: '¿Qué te hacemos?', p: 'Elige uno o varios, hasta 4 por cita.' },
  { h: '¿Con quién te atiendes?', p: 'Estilistas que hacen todo lo que elegiste.' },
  { h: '¿Cuándo vienes?', p: 'Los horarios cambian en vivo mientras eliges.' },
  { h: 'Revisa y confirma', p: 'Un último vistazo antes de reservar.' },
];

const NOMBRE_ESTADO = { libre: 'disponible', en_proceso: 'alguien lo está reservando', ocupado: 'ocupado', pasado: 'ya pasó' } as const;
const menor = (a: string, b: string) => (Date.parse(a) < Date.parse(b) ? a : b);
const ease = [0.23, 1, 0.32, 1] as const;

type Aviso = { tipo: 'error' | 'info'; texto: string };

export function Reservador() {
  const { sesion, listo } = useSesion();
  const esClienta = sesion?.usuario.rol === 'CLIENTE';
  const quieto = useReducedMotion();
  const [proveedor] = useState(() => new AsistenteIA());
  const [almacen] = useState(() => new AlmacenTurnos());
  const [anunciador] = useState(() => new EventTarget());

  const [catalogo, setCatalogo] = useState<Servicio[] | null>(null);
  const [errorCatalogo, setErrorCatalogo] = useState('');
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [categoria, setCategoria] = useState('todas');
  const [estilistas, setEstilistas] = useState<Estilista[] | null>(null);
  const [estilista, setEstilista] = useState<Estilista | null>(null);
  const [fecha, setFecha] = useState('');
  const [turno, setTurno] = useState<string | null>(null);
  const [bloqueo, setBloqueo] = useState<Bloqueo | null>(null);
  const [pendiente, setPendiente] = useState<string | null>(null);
  const [paso, setPaso] = useState(0);
  const [dir, setDir] = useState(1);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [errorTurnos, setErrorTurnos] = useState('');
  const [pedirIngreso, setPedirIngreso] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [confirmada, setConfirmada] = useState<CitaConfirmada | null>(null);
  const [pagando, setPagando] = useState(false);
  const [asistente, setAsistente] = useState(false);
  const [guia, setGuia] = useState(false);
  const [restaurado, setRestaurado] = useState(false);
  const [tactil, setTactil] = useState(false);

  // ---------- Derivados ----------
  const porId = useMemo(() => new Map((catalogo ?? []).map((s) => [s.id, s])), [catalogo]);
  const elegidos = useMemo(() => seleccion.map((id) => porId.get(id)).filter((s): s is Servicio => !!s), [seleccion, porId]);
  const duracion = elegidos.reduce((t, s) => t + s.duracionMin, 0);
  const total = elegidos.reduce((t, s) => t + precioFinal(s), 0);
  const excede = elegidos.length > 1 && duracion > MAX_MINUTOS_COMBINADOS;
  const maximo = !elegidos.length || excede ? 0 : !estilista ? 1 : !turno ? 2 : 3;
  const turnoFin = turno
    ? bloqueo?.inicio === turno ? bloqueo.fin : new Date(Date.parse(turno) + duracion * 60_000).toISOString()
    : null;
  const claveSel = seleccion.join(',');
  const claveDisp = estilista && seleccion.length && !excede && fecha ? `${claveSel}|${estilista.id}|${fecha}` : '';
  const mio = useMemo(
    () => (turno && turnoFin && (bloqueo || !esClienta) ? { inicio: turno, fin: turnoFin } : null),
    [turno, turnoFin, bloqueo, esClienta],
  );

  // Valores actuales para manejadores de eventos (SSE, salida de la página, temporizadores)
  const r = useRef({ seleccion, estilista, fecha, bloqueo, duracion, paso, claveDisp, estilistas });
  useEffect(() => { r.current = { seleccion, estilista, fecha, bloqueo, duracion, paso, claveDisp, estilistas }; });
  const liberado = useRef(false);

  // ---------- Montaje ----------
  useEffect(() => {
    setFecha(primerDiaReservable());
    setTactil(window.matchMedia('(pointer: coarse)').matches);
    // Desde el inicio, "Hablar con Dyro" abre la reserva con el asistente
    if (new URLSearchParams(window.location.search).get('dyro')) setAsistente(true);
    reservas.servicios().then(setCatalogo).catch((e) => { setErrorCatalogo(e.message); setCatalogo([]); });
    // La reserva ocupa la pantalla: la página de atrás no se desplaza
    const raiz = document.documentElement;
    const previo = raiz.style.overflow;
    raiz.style.overflow = 'hidden';
    return () => { raiz.style.overflow = previo; };
  }, []);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 6000);
    return () => clearTimeout(t);
  }, [aviso]);

  // ---------- Retomar al refrescar ----------
  useEffect(() => {
    if (!listo || !catalogo || restaurado) return;
    let vivo = true;
    (async () => {
      const hoy = hoyEnLima();
      const inicial = primerDiaReservable();
      const validos = (ids: string[]) => ids.filter((id) => porId.has(id)).slice(0, MAX_SERVICIOS);
      let g = leerProgreso();
      const pedido = new URLSearchParams(window.location.search).get('servicio');
      let miBloqueo: BloqueoMio | null = esClienta ? await reservas.miBloqueo().catch(() => null) : null;
      if (pedido && porId.has(pedido)) {
        // Viene de una tarjeta del inicio: empieza de cero con ese servicio
        g = { paso: 0, seleccion: [pedido], estilista: null, fecha: inicial, turno: null, expiraEn: null };
        if (miBloqueo) { void reservas.liberar().catch(() => undefined); miBloqueo = null; }
        window.history.replaceState(null, '', window.location.pathname);
      }
      let sel: string[] = [];
      let est: Estilista | null = null;
      let f = inicial;
      let t: string | null = null;
      let b: Bloqueo | null = null;
      let p = 0;
      let mensaje = '';
      if (miBloqueo) {
        const mb = miBloqueo;
        sel = validos(mb.servicioIds);
        f = diaDeLima(mb.inicio);
        est = g?.estilista?.id === mb.estilistaId
          ? g.estilista
          : (await reservas.estilistasPara(sel).catch(() => [] as Estilista[])).find((e) => e.id === mb.estilistaId) ?? null;
        if (est) { t = mb.inicio; b = { inicio: mb.inicio, fin: mb.fin, expiraEn: mb.expiraEn }; p = g?.paso === 3 ? 3 : 2; }
        else p = 1;
      } else if (g) {
        sel = validos(g.seleccion);
        est = g.estilista;
        f = g.fecha && g.fecha >= hoy ? g.fecha : inicial;
        t = g.turno && Date.parse(g.turno) > Date.now() ? g.turno : null;
        p = g.paso;
        if (t && esClienta) {
          // El horario se soltó al salir de la página: se vuelve a guardar si aún no vencía
          if (est && g.expiraEn && Date.parse(g.expiraEn) > Date.now() + 2000) {
            try {
              const nb = await reservas.bloquear(sel, est.id, t);
              b = { ...nb, expiraEn: menor(nb.expiraEn, g.expiraEn) };
            } catch {
              t = null;
              mensaje = 'Mientras no estabas, otra persona tomó tu horario. Elige otro.';
            }
          } else {
            t = null;
            if (g.expiraEn) mensaje = 'Pasaron los 5 minutos y tu horario se soltó. Elígelo de nuevo si sigue libre.';
          }
        }
      }
      if (!vivo) return;
      const minutos = sel.reduce((x, id) => x + (porId.get(id)?.duracionMin ?? 0), 0);
      const tope = !sel.length || (sel.length > 1 && minutos > MAX_MINUTOS_COMBINADOS) ? 0 : !est ? 1 : !t ? 2 : 3;
      setSeleccion(sel);
      setEstilista(est);
      setFecha(f);
      setTurno(t);
      setBloqueo(b);
      setPaso(Math.min(p, tope));
      if (mensaje) setAviso({ tipo: 'info', texto: mensaje });
      setRestaurado(true);
    })();
    return () => { vivo = false; };
  }, [listo, catalogo, restaurado, esClienta, porId]);

  useEffect(() => {
    if (!restaurado || confirmada) return;
    guardarProgreso({ paso, seleccion, estilista, fecha, turno, expiraEn: bloqueo?.expiraEn ?? null });
  }, [restaurado, confirmada, paso, seleccion, estilista, fecha, turno, bloqueo]);

  // El paso nunca queda más adelante de lo elegido (por ejemplo, si se soltó el horario)
  useEffect(() => {
    if (restaurado && !confirmada && paso > maximo) { setDir(-1); setPaso(maximo); }
  }, [restaurado, confirmada, paso, maximo]);

  // ---------- Bloqueo del horario ----------
  const soltar = useCallback(async () => {
    const habia = r.current.bloqueo;
    setBloqueo(null);
    setTurno(null);
    if (habia) await reservas.liberar().catch(() => undefined);
  }, []);

  const anunciar = useCallback((cambios: CambioTurno[]) => {
    const b = r.current.bloqueo;
    const ajenos = cambios.filter((c) => !(b && Date.parse(c.inicio) < Date.parse(b.fin) && Date.parse(almacen.fin(c.inicio)) > Date.parse(b.inicio)));
    if (!ajenos.length) return;
    const texto = ajenos.slice(0, 3).map((c) => `${horaCorta(c.inicio)}, ${NOMBRE_ESTADO[c.despues]}`).join('. ');
    anunciador.dispatchEvent(new CustomEvent('anuncio', { detail: `Horarios actualizados: ${texto}.` }));
  }, [almacen, anunciador]);

  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const recargar = useCallback(() => {
    clearTimeout(espera.current);
    espera.current = setTimeout(() => {
      const clave = r.current.claveDisp;
      if (!clave) return;
      const [ids, estId, f] = clave.split('|');
      reservas.disponibilidad(ids.split(','), estId, f)
        .then((d) => { if (r.current.claveDisp === clave) anunciar(almacen.cargar(d.turnos)); })
        .catch(() => undefined);
    }, 300);
  }, [almacen, anunciar]);
  useEffect(() => () => clearTimeout(espera.current), []);

  const irA = useCallback((n: number) => {
    const actual = r.current.paso;
    if (n === actual || n < 0) return;
    r.current.paso = n;
    setDir(n > actual ? 1 : -1);
    setPaso(n);
  }, []);

  /** Guarda el turno en el servidor (5 min). */
  const bloquearTurno = useCallback(async (inicio: string, avanzar = true) => {
    const { seleccion: sel, estilista: est } = r.current;
    if (!est) return;
    setAviso(null);
    setPendiente(inicio);
    try {
      const b = await reservas.bloquear(sel, est.id, inicio);
      liberado.current = false;
      setBloqueo(b);
      setTurno(inicio);
      if (avanzar) setTimeout(() => irA(3), 380);
    } catch (e) {
      // Si falló, el bloqueo anterior pudo soltarse: se consulta el real
      const actual = await reservas.miBloqueo().catch(() => null);
      setBloqueo(actual ? { inicio: actual.inicio, fin: actual.fin, expiraEn: actual.expiraEn } : null);
      setTurno(actual?.inicio ?? null);
      setAviso({
        tipo: 'error',
        texto: e instanceof ErrorApi && e.estado === 409 ? 'Alguien acaba de tomar ese horario. Elige otro.' : (e as Error).message,
      });
      recargar();
    } finally {
      setPendiente(null);
    }
  }, [irA, recargar]);

  const elegirTurno = useCallback((inicio: string) => {
    if (!esClienta) {
      // Sin sesión se elige igual; se guarda al ingresar
      setTurno((t) => (t === inicio ? null : inicio));
      if (turno !== inicio) setTimeout(() => irA(3), 380);
      return;
    }
    if (r.current.bloqueo?.inicio === inicio) { void soltar(); return; }
    void bloquearTurno(inicio);
  }, [esClienta, turno, irA, soltar, bloquearTurno]);

  const vencer = useCallback(() => {
    void reservas.liberar().catch(() => undefined);
    setBloqueo(null);
    setTurno(null);
    setAviso({ tipo: 'info', texto: 'Pasaron los 5 minutos y soltamos el horario. Elígelo de nuevo si sigue libre.' });
    recargar();
  }, [recargar]);

  // Salir de la página suelta el horario; al volver se intenta guardar de nuevo
  const retomar = async () => {
    if (!liberado.current) return;
    liberado.current = false;
    const { bloqueo: b, seleccion: sel, estilista: est } = r.current;
    if (!b || !est) return;
    if (Date.parse(b.expiraEn) <= Date.now() + 2000) { setBloqueo(null); setTurno(null); return; }
    try {
      const nb = await reservas.bloquear(sel, est.id, b.inicio);
      setBloqueo({ ...nb, expiraEn: menor(nb.expiraEn, b.expiraEn) });
    } catch {
      setBloqueo(null);
      setTurno(null);
      setAviso({ tipo: 'error', texto: 'Mientras no estabas, otra persona tomó tu horario. Elige otro.' });
      recargar();
    }
  };
  const retomarRef = useRef(retomar);
  useEffect(() => { retomarRef.current = retomar; });

  useEffect(() => {
    const salir = () => {
      if (r.current.bloqueo && !liberado.current) {
        liberado.current = true;
        liberarAlSalir();
      }
    };
    const visibilidad = () => {
      if (document.visibilityState === 'hidden') salir();
      else void retomarRef.current();
    };
    const mostrar = (e: PageTransitionEvent) => { if (e.persisted) void retomarRef.current(); };
    window.addEventListener('pagehide', salir);
    window.addEventListener('pageshow', mostrar);
    document.addEventListener('visibilitychange', visibilidad);
    return () => {
      window.removeEventListener('pagehide', salir);
      window.removeEventListener('pageshow', mostrar);
      document.removeEventListener('visibilitychange', visibilidad);
      salir();                                           // navegar a otra pantalla del sitio también lo suelta
    };
  }, []);

  // ---------- Estilistas y turnos ----------
  useEffect(() => {
    if (!restaurado) return;
    if (!claveSel || excede) { setEstilistas(null); return; }
    let vivo = true;
    setEstilistas(null);
    const t = setTimeout(() => {
      reservas.estilistasPara(claveSel.split(','))
        .then((lista) => {
          if (!vivo) return;
          setEstilistas(lista);
          const actual = r.current.estilista;
          if (actual && !lista.some((e) => e.id === actual.id)) { setEstilista(null); void soltar(); }
        })
        .catch((e) => { if (vivo) { setEstilistas([]); setAviso({ tipo: 'error', texto: e.message }); } });
    }, 180);
    return () => { vivo = false; clearTimeout(t); };
  }, [claveSel, excede, restaurado, soltar]);

  useEffect(() => {
    almacen.vaciar();
    setErrorTurnos('');
    if (!claveDisp) return;
    let vivo = true;
    const [ids, estId, f] = claveDisp.split('|');
    reservas.disponibilidad(ids.split(','), estId, f)
      .then((d) => { if (vivo) almacen.cargar(d.turnos); })
      .catch((e) => { if (vivo) setErrorTurnos(e.message); });
    return () => { vivo = false; };
  }, [claveDisp, almacen]);

  const conexion = useTiempoReal(
    { estilistaId: estilista?.id, fecha, solo: 'turno' },
    {
      onEvento: (e) => {
        if (e.tipo !== 'turno' || e.fecha !== r.current.fecha) return;
        anunciar(almacen.aplicarEvento(e.inicio, e.estado, r.current.duracion));
        recargar();
      },
      onReconexion: recargar,
    },
    !!claveDisp && !confirmada,
  );

  // ---------- Acciones de la clienta ----------
  const cambiarServicio = useCallback((id: string) => {
    const sel = r.current.seleccion;
    if (!sel.includes(id) && sel.length >= MAX_SERVICIOS) {
      setAviso({ tipo: 'info', texto: `Puedes juntar hasta ${MAX_SERVICIOS} servicios en una cita.` });
      return;
    }
    const nueva = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id];
    r.current.seleccion = nueva;
    setSeleccion(nueva);
    // Con otra duración, el horario elegido ya no sirve
    if (r.current.bloqueo) void soltar();
    else setTurno(null);
  }, [soltar]);

  const elegirEstilista = useCallback((e: Estilista) => {
    if (r.current.estilista?.id !== e.id) {
      if (r.current.bloqueo) void soltar();
      setTurno(null);
      setEstilista(e);
    }
    setTimeout(() => irA(2), 260);
  }, [irA, soltar]);

  async function confirmar() {
    if (!estilista || !turno) return;
    if (!sesion) { setPedirIngreso(true); return; }
    if (!esClienta) { setAviso({ tipo: 'info', texto: 'Para reservar, ingresa con tu cuenta de clienta.' }); return; }
    if (!bloqueo) { await bloquearTurno(turno, false); return; }
    setConfirmando(true);
    try {
      const c = await reservas.confirmar(seleccion, estilista.id, bloqueo.inicio);
      setConfirmada({ id: c.id, inicio: c.inicio, fin: c.fin, total: c.total, servicios: c.servicios, estilista });
      setBloqueo(null);
      setTurno(null);
      borrarProgreso();
    } catch (e) {
      setAviso({ tipo: 'error', texto: (e as Error).message });
      if (e instanceof ErrorApi && e.estado === 409) { setBloqueo(null); setTurno(null); recargar(); }
    } finally {
      setConfirmando(false);
    }
  }

  function alIngresar(s: Sesion) {
    setPedirIngreso(false);
    if (s.usuario.rol === 'CLIENTE' && turno) void bloquearTurno(turno, false);
  }

  async function pagarAdelanto() {
    if (!confirmada) return;
    setPagando(true);
    try {
      const { urlPago } = await api.pagar(confirmada.id);
      window.location.href = `${urlPago}${urlPago.includes('?') ? '&' : '?'}citaId=${encodeURIComponent(confirmada.id)}`;
    } catch (e) {
      setAviso({ tipo: 'error', texto: (e as Error).message });
      setPagando(false);
    }
  }

  function otraReserva() {
    setConfirmada(null);
    setSeleccion([]);
    setEstilista(null);
    setTurno(null);
    setCategoria('todas');
    setFecha(primerDiaReservable());
    setDir(-1);
    setPaso(0);
  }

  const accionAsistente = useCallback((a: AccionAsistente) => {
    setAsistente(false);
    setGuia(true); // Dyro se vuelve un orbe pequeño y sigue guiando dentro de la reserva
    if (a.tipo === 'elegir-servicios') {
      if (r.current.bloqueo) void soltar();
      setTurno(null);
      setSeleccion(a.servicioIds);
      setEstilista(null);
      setCategoria('todas');
      setDir(1);
      setPaso(1);
    } else if (a.tipo === 'elegir-estilista') {
      const e = r.current.estilistas?.find((x) => x.id === a.estilistaId);
      if (e) elegirEstilista(e);
    } else {
      setFecha(a.fecha);
      setDir(1);
      setPaso(2);
    }
  }, [soltar, elegirEstilista]);
  const contextoAsistente = useMemo(
    () => ({
      servicios: catalogo ?? [],
      seleccion,
      tieneEstilista: !!estilista,
      nombre: sesion?.usuario.nombre?.split(' ')[0],
      paso,
      estilistas: estilistas ?? undefined,
    }),
    [catalogo, seleccion, estilista, sesion, paso, estilistas],
  );

  // Al cambiar de paso, el foco va al título (lectores de pantalla)
  const titulo = useRef<HTMLHeadingElement>(null);
  const primerPaso = useRef(true);
  useEffect(() => {
    if (primerPaso.current) { primerPaso.current = false; return; }
    const t = setTimeout(() => titulo.current?.focus({ preventScroll: true }), 60);
    return () => clearTimeout(t);
  }, [paso]);

  // ---------- Vista ----------
  const accion = [
    { texto: 'Continuar', deshabilitado: maximo < 1, onClick: () => irA(1) },
    { texto: 'Continuar', deshabilitado: !estilista, onClick: () => irA(2) },
    { texto: turno ? 'Continuar' : 'Elige un horario', deshabilitado: !turno, onClick: () => irA(3) },
    {
      texto: !sesion ? 'Ingresar y confirmar' : 'Confirmar cita',
      deshabilitado: !turno || !!pendiente,
      cargando: confirmando || !!pendiente,
      onClick: () => void confirmar(),
    },
  ][paso];

  const variantes: Variants = {
    entra: (d: number) => (quieto ? { opacity: 0 } : { opacity: 0, x: d > 0 ? '16%' : '-16%' }),
    centro: { opacity: 1, x: 0, transition: { duration: 0.34, ease } },
    sale: (d: number) => (quieto ? { opacity: 0, transition: { duration: 0.12 } } : { opacity: 0, x: d > 0 ? '-10%' : '10%', transition: { duration: 0.2, ease } }),
  };

  let contenido: React.ReactNode = null;
  if (paso === 0) {
    contenido = errorCatalogo
      ? <p role="alert" className="rounded-2xl bg-error-50 p-4 text-sm text-error-700">{errorCatalogo}</p>
      : <PasoServicios servicios={catalogo} seleccion={seleccion} categoria={categoria} onCategoria={setCategoria} onCambiar={cambiarServicio} />;
  } else if (paso === 1) {
    contenido = <PasoEstilista estilistas={estilistas} elegida={estilista} onElegir={elegirEstilista} onVolver={() => irA(0)} />;
  } else if (paso === 2) {
    contenido = (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <CarruselDias fecha={fecha} onFecha={setFecha} />
        <Leyenda />
        <GrillaTurnos
          almacen={almacen}
          fecha={fecha}
          mio={mio}
          local={!bloqueo && !!turno}
          pendiente={pendiente}
          error={errorTurnos}
          onElegir={elegirTurno}
          onDiaSiguiente={() => setFecha(sumarDias(fecha, 1))}
        />
      </div>
    );
  } else if (paso === 3 && estilista && turno && turnoFin) {
    contenido = (
      <PasoConfirmar
        elegidos={elegidos}
        estilista={estilista}
        turno={turno}
        turnoFin={turnoFin}
        duracion={duracion}
        total={total}
        conSesion={!!sesion}
        guardado={!!bloqueo}
      />
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="tema-claro fondo-claro fixed inset-x-0 bottom-0 top-16 z-[45] flex flex-col overflow-hidden">
        <div className="mx-auto flex size-full max-w-5xl flex-col px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-5 sm:pt-5">
          <BarraPasos actual={paso} maximo={maximo} onIr={irA} terminado={!!confirmada} />
          <GuiaVoz
            activa={guia}
            onActivar={setGuia}
            paso={paso}
            catalogo={catalogo}
            seleccion={seleccion}
            estilistas={estilistas}
            estilista={estilista}
            fecha={fecha}
            almacen={almacen}
            turno={turno}
            conSesion={!!sesion}
            nombre={sesion?.usuario.nombre?.split(' ')[0]}
            confirmada={confirmada}
            elegirServicios={(ids) => accionAsistente({ tipo: 'elegir-servicios', servicioIds: ids, texto: '' })}
            elegirEstilista={elegirEstilista}
            cambiarFecha={setFecha}
            elegirTurno={elegirTurno}
            irA={irA}
            confirmar={() => void confirmar()}
            pagar={confirmada ? () => void pagarAdelanto() : undefined}
          />

          <div className="relative -mx-3 mt-1 min-h-0 flex-1 overflow-hidden px-3">
            <AnimatePresence>
              {aviso && (
                <motion.div
                  key={aviso.texto}
                  role={aviso.tipo === 'error' ? 'alert' : 'status'}
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
                  className={cn(
                    'absolute inset-x-3 top-2 z-30 mx-auto flex max-w-md items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-sm shadow-[0_12px_32px_rgb(15_27_51/0.16)] backdrop-blur-xl',
                    aviso.tipo === 'error' ? 'border-error-700/20 bg-white/95 text-error-700' : 'border-white bg-white/95 text-texto',
                  )}
                >
                  {aviso.tipo === 'error' ? <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Info className="mt-0.5 size-4 shrink-0 text-marino-700" aria-hidden />}
                  <span className="flex-1">{aviso.texto}</span>
                  <button type="button" onClick={() => setAviso(null)} aria-label="Cerrar aviso" className="-m-1 rounded-full p-1 text-suave hover:bg-hover"><X className="size-4" aria-hidden /></button>
                </motion.div>
              )}
            </AnimatePresence>

            {confirmada ? (
              <div className="flex h-full items-center justify-center py-4">
                <ExitoReserva cita={confirmada} pagando={pagando} onPagar={pagarAdelanto} onOtra={otraReserva} />
              </div>
            ) : (
              <AnimatePresence initial={false} custom={dir}>
                <motion.section
                  key={paso}
                  custom={dir}
                  variants={variantes}
                  initial="entra"
                  animate="centro"
                  exit="sale"
                  aria-labelledby={`titulo-paso-${paso}`}
                  className="absolute inset-0 flex flex-col px-3 pt-4"
                  drag={tactil ? 'x' : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.12}
                  dragDirectionLock
                  onDragEnd={(_, i) => {
                    if ((i.offset.x < -70 || i.velocity.x < -500) && paso < maximo) irA(paso + 1);
                    else if ((i.offset.x > 70 || i.velocity.x > 500) && paso > 0) irA(paso - 1);
                  }}
                >
                  <div className="flex shrink-0 items-end justify-between gap-3">
                    <div className="min-w-0">
                      <h1 id={`titulo-paso-${paso}`} ref={titulo} tabIndex={-1} style={{ outline: 'none' }} className="font-serif text-[1.65rem] leading-tight tracking-tight sm:text-3xl">
                        {TITULOS[paso].h}
                      </h1>
                      <p className="mt-0.5 truncate text-sm text-suave [@media(max-height:700px)]:hidden">{TITULOS[paso].p}</p>
                    </div>
                    {paso === 2 && (
                      <p className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-suave" title="Los horarios se actualizan solos">
                        <span className={cn('relative flex size-2', conexion !== 'en_vivo' && 'opacity-60')} aria-hidden>
                          {conexion === 'en_vivo' && <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/50 [animation-duration:2s]" />}
                          <span className={cn('relative size-2 rounded-full', conexion === 'en_vivo' ? 'bg-emerald-500' : 'bg-amber-500')} />
                        </span>
                        {conexion === 'en_vivo' ? 'En vivo' : 'Conectando…'}
                      </p>
                    )}
                  </div>
                  <div className="mt-3 flex min-h-0 flex-1 flex-col pb-9">{contenido}</div>
                </motion.section>
              </AnimatePresence>
            )}
          </div>

          {!confirmada && (
            <PanelResumen
              elegidos={elegidos}
              duracion={duracion}
              total={total}
              estilista={estilista}
              turno={turno}
              turnoFin={turnoFin}
              expiraEn={bloqueo?.expiraEn ?? null}
              excede={excede}
              accion={accion}
              onVencer={vencer}
              onSoltar={() => void soltar()}
              orbe={<Orbe abierto={asistente} onClick={() => setAsistente((a) => !a)} />}
            />
          )}
        </div>

        <PanelAsistente
          abierto={asistente}
          onCerrar={() => setAsistente(false)}
          proveedor={proveedor}
          contexto={contextoAsistente}
          onAccion={accionAsistente}
        />
        <IngresoRapido abierto={pedirIngreso} onCerrar={() => setPedirIngreso(false)} onIngreso={alIngresar} />
        <AnuncioTurnos anunciador={anunciador} />
      </div>
    </MotionConfig>
  );
}
