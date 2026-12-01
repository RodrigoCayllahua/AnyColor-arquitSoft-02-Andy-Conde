'use client';
// Control horario: marcar entrada y salida, asistencia por día con tardanzas y horas extra del periodo.
import { AlarmClock, LogIn, LogOut, UserCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Cifra, horaCorta, horasTexto, Pestanas, rangoDelMes, useEquipo } from '@/components/gestion/comunes';
import { useGestion } from '@/components/gestion/contexto';
import { PanelHorasExtra } from '@/components/gestion/horas-extra';
import { AvisoError, EncabezadoPagina } from '@/components/gestion/encabezado-pagina';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, type Columna } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { fechaDeDia, hoyEnLima } from '@/lib/api';
import { gestion, type FilaAsistencia } from '@/lib/api-gestion';
import { cn } from '@/lib/cn';

const clasesCampo = 'h-10 w-full rounded-lg border border-borde bg-campo px-2.5 text-sm text-texto';
const dia = (f: string) => fechaDeDia(f.slice(0, 10), { weekday: 'short', day: '2-digit', month: 'short' });

function Reloj() {
  const [t, setT] = useState('');
  useEffect(() => {
    const act = () => setT(new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'America/Lima' }));
    act();
    const i = setInterval(act, 1000);
    return () => clearInterval(i);
  }, []);
  return <span className="font-serif text-4xl tabular-nums">{t || '--:--:--'}</span>;
}

function MarcarOtro({ abierto, onCerrar, onListo }: { abierto: boolean; onCerrar: () => void; onListo: () => void }) {
  const equipo = useEquipo();
  const toast = useToast();
  const [f, setF] = useState({ personalId: '', fecha: hoyEnLima(), hora: '', tipo: 'entrada' as 'entrada' | 'salida' });
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  useEffect(() => { if (abierto) { setF({ personalId: '', fecha: hoyEnLima(), hora: '', tipo: 'entrada' }); setError(''); } }, [abierto]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!f.personalId) { setError('Elige a la persona.'); return; }
    setEnviando(true); setError('');
    const d = { personalId: f.personalId, fecha: f.fecha, ...(f.hora ? { hora: f.hora } : {}) };
    try {
      await (f.tipo === 'entrada' ? gestion.marcarEntrada(d) : gestion.marcarSalida(d));
      toast(f.tipo === 'entrada' ? 'Entrada registrada' : 'Salida registrada');
      onListo(); onCerrar();
    } catch (err) { setError((err as Error).message); } finally { setEnviando(false); }
  }

  return (
    <Dialog abierto={abierto} onCerrar={onCerrar} titulo="Marcar a otra persona">
      <form onSubmit={enviar} className="space-y-3.5">
        <Pestanas etiqueta="Tipo de marca" valor={f.tipo} onCambiar={(tipo) => setF({ ...f, tipo })} opciones={[{ valor: 'entrada', texto: 'Entrada' }, { valor: 'salida', texto: 'Salida' }]} />
        <label className="block text-sm font-medium">Persona
          <select value={f.personalId} onChange={(e) => setF({ ...f, personalId: e.target.value })} className={cn(clasesCampo, 'mt-1 h-11')}>
            <option value="">Elegir…</option>{equipo.map((p) => <option key={p.id} value={p.id}>{p.alias ?? p.nombre}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium">Fecha<input type="date" value={f.fecha} max={hoyEnLima()} onChange={(e) => setF({ ...f, fecha: e.target.value })} className={cn(clasesCampo, 'mt-1 h-11')} /></label>
          <label className="block text-sm font-medium">Hora<input type="time" value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} className={cn(clasesCampo, 'mt-1 h-11')} /><span className="mt-1 block text-xs font-normal text-suave">Vacía = hora actual.</span></label>
        </div>
        {error && <p role="alert" className="rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}
        <Button type="submit" className="w-full" cargando={enviando}>Registrar</Button>
      </form>
    </Dialog>
  );
}

export default function Asistencia() {
  const { sesion, sedeId } = useGestion();
  const toast = useToast();
  const esAdmin = sesion.usuario.rol === 'ADMIN_SEDE' || sesion.usuario.rol === 'SUPER_ADMIN';
  const equipo = useEquipo();
  const [pestana, setPestana] = useState<'dia' | 'extra'>('dia');
  const [rango, setRango] = useState(rangoDelMes);
  const [personal, setPersonal] = useState('');
  const [periodo, setPeriodo] = useState(() => hoyEnLima().slice(0, 7));
  const [filas, setFilas] = useState<FilaAsistencia[] | null>(null);
  const [error, setError] = useState('');
  const [marcando, setMarcando] = useState(false);
  const [otro, setOtro] = useState(false);

  const cargar = useCallback(() => {
    gestion.asistencia({ ...rango, sedeId: sedeId || undefined, personal: personal || undefined })
      .then((d) => { setFilas(d); setError(''); })
      .catch((e) => { setError(e.message); setFilas([]); });
  }, [rango, sedeId, personal]);
  useEffect(() => { setFilas(null); cargar(); }, [cargar]);

  // La fila de hoy del propio usuario decide qué botón mostrar
  const hoy = hoyEnLima();
  const miFila = filas?.find((f) => f.personalId === sesion.usuario.sub && f.fecha.slice(0, 10) === hoy);
  const estado = !miFila?.entrada ? 'sin_entrada' : !miFila.salida ? 'trabajando' : 'completo';

  async function marcar(tipo: 'entrada' | 'salida') {
    setMarcando(true);
    try {
      await (tipo === 'entrada' ? gestion.marcarEntrada() : gestion.marcarSalida());
      toast(tipo === 'entrada' ? 'Entrada registrada. ¡Buen día!' : 'Salida registrada. ¡Hasta mañana!');
      cargar();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setMarcando(false); }
  }

  const resumen = {
    dias: filas?.length ?? 0,
    tardanzas: filas?.filter((f) => f.tardanzaMin > 0).length ?? 0,
    extra: filas?.reduce((t, f) => t + f.horasExtra, 0) ?? 0,
  };

  const columnas: Columna<FilaAsistencia>[] = [
    { clave: 'fecha', titulo: 'Día', principal: true, render: (f) => <span className="first-letter:uppercase">{dia(f.fecha)}</span> },
    ...(esAdmin ? [{ clave: 'per', titulo: 'Persona', render: (f: FilaAsistencia) => <span className="font-medium">{(f.alias ?? f.personal).toUpperCase()}</span> }] : []),
    { clave: 'ent', titulo: 'Entrada', render: (f) => <span className="tabular-nums">{horaCorta(f.entrada)}</span> },
    { clave: 'sal', titulo: 'Salida', render: (f) => <span className="tabular-nums">{horaCorta(f.salida)}</span> },
    { clave: 'tar', titulo: 'Tardanza', render: (f) => f.tardanzaMin > 0 ? <Badge tipo={f.tardanzaMayor ? 'rechazado' : 'pendiente'}>{f.tardanzaMin} min{f.tardanzaMayor ? ' · mayor' : ''}</Badge> : <span className="text-suave">Puntual</span> },
    { clave: 'prog', titulo: 'Programadas', alinear: 'der', render: (f) => <span className="tabular-nums">{horasTexto(f.horasProgramadas)}</span> },
    { clave: 'trab', titulo: 'Trabajadas', alinear: 'der', render: (f) => <span className="tabular-nums">{f.salida ? horasTexto(f.horasTrabajadas) : '—'}</span> },
    { clave: 'ext', titulo: 'Extra', alinear: 'der', render: (f) => <span className={cn('font-semibold tabular-nums', f.horasExtra > 0 && 'text-ok-700')}>{f.horasExtra > 0 ? `+ ${horasTexto(f.horasExtra)}` : '—'}</span> },
    { clave: 'obs', titulo: 'Observación', render: (f) => f.observacion ?? <span className="text-suave">—</span> },
  ];

  return (
    <>
      <EncabezadoPagina
        titulo="Control horario" descripcion="Marca tu entrada y salida y revisa tu asistencia."
        acciones={esAdmin && <Button variante="secundario" onClick={() => setOtro(true)}><UserCheck className="size-4" aria-hidden />Marcar a otra persona</Button>}
      />
      {error && <AvisoError texto={error} />}

      <Card className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-suave">Hora en Lima</p>
            <Reloj />
            <p className="mt-1 text-sm text-suave">
              {estado === 'sin_entrada' && 'Aún no marcaste tu entrada hoy.'}
              {estado === 'trabajando' && <>Entraste a las <b className="text-texto">{horaCorta(miFila!.entrada)}</b>{miFila!.tardanzaMin > 0 && <> · tardanza de {miFila!.tardanzaMin} min</>}.</>}
              {estado === 'completo' && <>Jornada completa: {horaCorta(miFila!.entrada)} a {horaCorta(miFila!.salida)} ({horasTexto(miFila!.horasTrabajadas)}).</>}
            </p>
          </div>
          <div className="flex gap-2">
            <Button tamano="lg" disabled={estado !== 'sin_entrada' || filas === null} cargando={marcando && estado === 'sin_entrada'} onClick={() => marcar('entrada')}><LogIn className="size-5" aria-hidden />Marcar entrada</Button>
            <Button tamano="lg" variante="secundario" disabled={estado !== 'trabajando'} cargando={marcando && estado === 'trabajando'} onClick={() => marcar('salida')}><LogOut className="size-5" aria-hidden />Marcar salida</Button>
          </div>
        </div>
      </Card>

      {esAdmin && <Pestanas className="mb-4" etiqueta="Vista" valor={pestana} onCambiar={setPestana} opciones={[{ valor: 'dia', texto: 'Asistencia por día' }, { valor: 'extra', texto: 'Horas extra' }]} />}

      <Card className="mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {pestana === 'dia' ? (
            <>
              <label className="block text-xs font-medium text-suave">Desde<input type="date" value={rango.desde} max={rango.hasta} onChange={(e) => e.target.value && setRango({ ...rango, desde: e.target.value })} className={cn(clasesCampo, 'mt-1')} /></label>
              <label className="block text-xs font-medium text-suave">Hasta<input type="date" value={rango.hasta} min={rango.desde} max={hoy} onChange={(e) => e.target.value && setRango({ ...rango, hasta: e.target.value })} className={cn(clasesCampo, 'mt-1')} /></label>
            </>
          ) : (
            <label className="block text-xs font-medium text-suave">Periodo<input type="month" value={periodo} max={hoy.slice(0, 7)} onChange={(e) => e.target.value && setPeriodo(e.target.value)} className={cn(clasesCampo, 'mt-1')} /></label>
          )}
          {esAdmin && (
            <label className="block text-xs font-medium text-suave">Persona
              <select value={personal} onChange={(e) => setPersonal(e.target.value)} className={cn(clasesCampo, 'mt-1')}>
                <option value="">Todas</option>{equipo.map((p) => <option key={p.id} value={p.id}>{p.alias ?? p.nombre}</option>)}
              </select>
            </label>
          )}
        </div>
      </Card>

      {pestana === 'dia' ? (
        <>
          <div className="mb-4 grid grid-cols-3 gap-3">
            <Cifra titulo="Jornadas" valor={filas ? resumen.dias : '—'} />
            <Cifra titulo="Tardanzas" valor={filas ? resumen.tardanzas : '—'} />
            <Cifra titulo="Horas extra" valor={filas ? horasTexto(resumen.extra) : '—'} />
          </div>
          <Card className="overflow-hidden">
            {filas === null ? <div className="space-y-3 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11" />)}</div> : filas.length === 0 ? (
              <EmptyState icono={AlarmClock} titulo="Sin marcaciones en este rango" texto="Cuando alguien marque su entrada, aparecerá aquí." />
            ) : <DataTable columnas={columnas} filas={filas} clave={(f) => f.id} />}
          </Card>
        </>
      ) : (
        <PanelHorasExtra periodo={periodo} sedeId={sedeId || undefined} personal={personal || undefined} alFallar={setError} />
      )}

      <MarcarOtro abierto={otro} onCerrar={() => setOtro(false)} onListo={cargar} />
    </>
  );
}
