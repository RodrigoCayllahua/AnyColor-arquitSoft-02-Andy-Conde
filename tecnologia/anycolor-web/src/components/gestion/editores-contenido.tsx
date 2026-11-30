'use client';
/* eslint-disable @next/next/no-img-element */
// Editores del contenido público: textos del inicio, reels y fotos, y testimonios.
import { Eye, EyeOff, ImagePlus, Pencil, Play, Plus, Star, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select, Textarea } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import {
  api, ErrorApi, subirMedio, urlMedio,
  type CategoriaMedio, type Medio, type TextosSitio, type Testimonio,
} from '@/lib/api';
import { ETIQUETA_CATEGORIA, TEXTOS_BASE } from '@/lib/contenido';

const CATEGORIAS = Object.keys(ETIQUETA_CATEGORIA) as CategoriaMedio[];
const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'];
const MAX_MB = 15;

/** Si la API aún no tiene el módulo (404) se muestra el estado vacío en lugar de un error. */
const sinModulo = (e: unknown) => e instanceof ErrorApi && e.estado === 404;

// ---------- Textos ----------
export function EditorTextos() {
  const avisar = useToast();
  const [textos, setTextos] = useState<TextosSitio | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    api.contenido()
      .then((c) => setTextos({ ...TEXTOS_BASE, ...Object.fromEntries(Object.entries(c.textos ?? {}).filter(([, v]) => !!v)) }))
      .catch(() => setTextos(TEXTOS_BASE));
  }, []);

  if (!textos) return <Skeleton className="h-72" />;
  const poner = (k: keyof TextosSitio) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setTextos({ ...textos, [k]: e.target.value });

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!textos) return;
    setGuardando(true);
    try {
      await api.guardarTextos(textos);
      avisar('Textos guardados');
    } catch (err) {
      avisar(sinModulo(err) ? 'La API aún no tiene este módulo' : (err as Error).message, 'error');
    } finally { setGuardando(false); }
  }

  return (
    <Card className="p-5">
      <form onSubmit={guardar} className="max-w-2xl space-y-4">
        <Input etiqueta="Titular del inicio" value={textos.heroTitulo} onChange={poner('heroTitulo')} maxLength={120} required />
        <Textarea etiqueta="Subtítulo" value={textos.heroSubtitulo} onChange={poner('heroSubtitulo')} maxLength={240} required />
        <Textarea etiqueta="Mensaje de presentación" ayuda="Aparece debajo de «Lo que más reservan»." value={textos.mensajePresentacion} onChange={poner('mensajePresentacion')} maxLength={300} required />
        <Button type="submit" cargando={guardando}>Guardar textos</Button>
      </form>
    </Card>
  );
}

// ---------- Medios ----------
function SubirMedio({ alSubir }: { alSubir: (m: Medio) => void }) {
  const avisar = useToast();
  const entrada = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [vista, setVista] = useState('');
  const [titulo, setTitulo] = useState('');
  const [categoria, setCategoria] = useState<CategoriaMedio>('unas');
  const [error, setError] = useState('');
  const [progreso, setProgreso] = useState<number | null>(null);

  useEffect(() => {
    if (!archivo) { setVista(''); return; }
    const url = URL.createObjectURL(archivo);
    setVista(url);
    return () => URL.revokeObjectURL(url);
  }, [archivo]);

  function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setError('');
    if (!f) return setArchivo(null);
    if (!TIPOS.includes(f.type)) { setArchivo(null); return setError('Solo se aceptan JPG, PNG, WebP, MP4 o WebM.'); }
    if (f.size > MAX_MB * 1024 * 1024) { setArchivo(null); return setError(`El archivo pesa ${(f.size / 1048576).toFixed(1)} MB; el máximo es ${MAX_MB} MB.`); }
    setArchivo(f);
    if (!titulo) setTitulo(f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!archivo) return setError('Elige un archivo.');
    setError('');
    setProgreso(0);
    try {
      const m = await subirMedio(archivo, titulo.trim() || archivo.name, categoria, setProgreso);
      alSubir(m);
      avisar('Archivo publicado');
      setArchivo(null); setTitulo('');
      if (entrada.current) entrada.current.value = '';
    } catch (err) {
      setError(sinModulo(err) ? 'La API aún no tiene este módulo.' : (err as Error).message);
    } finally { setProgreso(null); }
  }

  return (
    <Card className="p-5">
      <form onSubmit={enviar} className="grid gap-5 md:grid-cols-[14rem_1fr]">
        <div>
          <button
            type="button"
            onClick={() => entrada.current?.click()}
            className="presiona relative flex aspect-[4/5] w-full max-w-[14rem] flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-dashed border-white/25 text-sm text-suave hover:border-carmesi-600"
            aria-label={archivo ? 'Cambiar archivo' : 'Elegir foto o video'}
          >
            {archivo && vista ? (
              archivo.type.startsWith('video/')
                ? <video src={vista} muted playsInline className="absolute inset-0 size-full object-cover" />
                : <img src={vista} alt="Vista previa" className="absolute inset-0 size-full object-cover" />
            ) : (<><ImagePlus className="size-7" aria-hidden />Foto o video</>)}
          </button>
          <input ref={entrada} type="file" accept={TIPOS.join(',')} onChange={elegir} className="sr-only" tabIndex={-1} aria-hidden />
        </div>
        <div className="space-y-4">
          <Input etiqueta="Título" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={80} ayuda={`JPG, PNG, WebP, MP4 o WebM. Máximo ${MAX_MB} MB. Los reels se ven mejor en vertical.`} />
          <Select etiqueta="Categoría" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaMedio)}>
            {CATEGORIAS.map((c) => <option key={c} value={c}>{ETIQUETA_CATEGORIA[c]}</option>)}
          </Select>
          {error && <p role="alert" className="rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}
          {progreso !== null && (
            <div role="progressbar" aria-valuenow={progreso} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso de la subida">
              <div className="h-2 overflow-hidden rounded-full bg-marino-100"><div className="h-full rounded-full bg-carmesi-600 transition-[width] duration-200" style={{ width: `${progreso}%` }} /></div>
              <p className="mt-1 text-xs tabular-nums text-suave">{progreso}%</p>
            </div>
          )}
          <Button type="submit" disabled={!archivo} cargando={progreso !== null}><Upload className="size-4" aria-hidden />Publicar</Button>
        </div>
      </form>
    </Card>
  );
}

export function EditorMedios() {
  const avisar = useToast();
  const [medios, setMedios] = useState<Medio[] | null>(null);
  const [editando, setEditando] = useState<Medio | null>(null);
  const [borrando, setBorrando] = useState<Medio | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    api.mediosAdmin().then((l) => setMedios([...l].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0)))).catch(() => setMedios([]));
  }, []);

  const reemplazar = (m: Medio) => setMedios((l) => (l ?? []).map((x) => (x.id === m.id ? { ...x, ...m } : x)));

  async function alternar(m: Medio) {
    const activo = m.activo === false;
    try { reemplazar({ ...m, ...(await api.editarMedio(m.id, { activo })), activo }); avisar(activo ? 'Visible en el sitio' : 'Oculto del sitio'); }
    catch (e) { avisar((e as Error).message, 'error'); }
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!editando) return;
    setOcupado(true);
    try {
      const { titulo, categoria, orden } = editando;
      reemplazar({ ...editando, ...(await api.editarMedio(editando.id, { titulo, categoria, orden })), titulo, categoria, orden });
      avisar('Cambios guardados');
      setEditando(null);
    } catch (err) { avisar((err as Error).message, 'error'); } finally { setOcupado(false); }
  }

  async function borrar() {
    if (!borrando) return;
    setOcupado(true);
    try {
      await api.borrarMedio(borrando.id);
      setMedios((l) => (l ?? []).filter((x) => x.id !== borrando.id));
      avisar('Archivo eliminado');
      setBorrando(null);
    } catch (err) { avisar((err as Error).message, 'error'); } finally { setOcupado(false); }
  }

  return (
    <div className="space-y-5">
      <SubirMedio alSubir={(m) => setMedios((l) => [{ activo: true, ...m }, ...(l ?? [])])} />

      {medios === null ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[4/5]" />)}</div>
      ) : medios.length === 0 ? (
        <Card><EmptyState icono={ImagePlus} titulo="Aún no hay fotos ni reels subidos" texto="Mientras tanto el sitio muestra las imágenes de respaldo. Sube la primera arriba." /></Card>
      ) : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {medios.map((m) => (
            <li key={m.id}>
              <Card className="overflow-hidden transition-transform duration-200 ease-[var(--ease-out)] hover:-translate-y-1 motion-reduce:hover:translate-y-0">
                <div className="relative aspect-[4/5] bg-marino-100">
                  <img src={urlMedio(m.portadaUrl || (m.tipo === 'imagen' ? m.url : ''))} alt={m.titulo} loading="lazy" className={`size-full object-cover ${m.activo === false ? 'opacity-40' : ''}`} />
                  {m.tipo === 'video' && <span className="absolute left-2 top-2 flex size-7 items-center justify-center rounded-full bg-black/55 text-white"><Play className="size-3.5 fill-current" aria-label="Video" /></span>}
                  {m.activo === false && <Badge tipo="neutro" className="absolute right-2 top-2 bg-black/60 text-white">Oculto</Badge>}
                </div>
                <div className="p-3">
                  <p className="truncate text-sm font-medium">{m.titulo || 'Sin título'}</p>
                  <p className="text-xs text-suave">{ETIQUETA_CATEGORIA[m.categoria]} · orden {m.orden ?? 0}</p>
                  <div className="mt-2 flex gap-1">
                    <Button variante="fantasma" tamano="sm" onClick={() => alternar(m)} aria-label={m.activo === false ? 'Mostrar en el sitio' : 'Ocultar del sitio'}>
                      {m.activo === false ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                    </Button>
                    <Button variante="fantasma" tamano="sm" onClick={() => setEditando(m)} aria-label={`Editar ${m.titulo}`}><Pencil className="size-4" aria-hidden /></Button>
                    <Button variante="fantasma" tamano="sm" onClick={() => setBorrando(m)} aria-label={`Eliminar ${m.titulo}`} className="ml-auto text-error-700"><Trash2 className="size-4" aria-hidden /></Button>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Dialog abierto={!!editando} onCerrar={() => setEditando(null)} titulo="Editar archivo">
        {editando && (
          <form onSubmit={guardar} className="space-y-4">
            <Input etiqueta="Título" value={editando.titulo} onChange={(e) => setEditando({ ...editando, titulo: e.target.value })} maxLength={80} />
            <Select etiqueta="Categoría" value={editando.categoria} onChange={(e) => setEditando({ ...editando, categoria: e.target.value as CategoriaMedio })}>
              {CATEGORIAS.map((c) => <option key={c} value={c}>{ETIQUETA_CATEGORIA[c]}</option>)}
            </Select>
            <Input etiqueta="Orden" ayuda="Los números menores aparecen primero." type="number" min={0} value={editando.orden ?? 0} onChange={(e) => setEditando({ ...editando, orden: Number(e.target.value) })} />
            <Button type="submit" className="w-full" cargando={ocupado}>Guardar</Button>
          </form>
        )}
      </Dialog>

      <Dialog abierto={!!borrando} onCerrar={() => setBorrando(null)} titulo="Eliminar archivo">
        <p className="text-sm">Se eliminará «{borrando?.titulo || 'este archivo'}» del sitio. No se puede deshacer.</p>
        <div className="mt-5 flex gap-2">
          <Button variante="secundario" className="flex-1" onClick={() => setBorrando(null)}>Cancelar</Button>
          <Button variante="peligro" className="flex-1" cargando={ocupado} onClick={borrar}>Eliminar</Button>
        </div>
      </Dialog>
    </div>
  );
}

// ---------- Testimonios ----------
type Borrador = Omit<Testimonio, 'id'> & { id?: string };
const NUEVO: Borrador = { nombre: '', servicio: '', texto: '', estrellas: 5, activo: true };

export function EditorTestimonios() {
  const avisar = useToast();
  const [lista, setLista] = useState<Testimonio[] | null>(null);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [borrando, setBorrando] = useState<Testimonio | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => { api.testimoniosAdmin().then(setLista).catch(() => setLista([])); }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!borrador) return;
    setOcupado(true);
    try {
      const { id, ...datos } = borrador;
      if (id) {
        const t = await api.editarTestimonio(id, datos);
        setLista((l) => (l ?? []).map((x) => (x.id === id ? { ...x, ...datos, ...t } : x)));
      } else {
        const t = await api.crearTestimonio(datos);
        setLista((l) => [t, ...(l ?? [])]);
      }
      avisar('Testimonio guardado');
      setBorrador(null);
    } catch (err) {
      avisar(sinModulo(err) ? 'La API aún no tiene este módulo' : (err as Error).message, 'error');
    } finally { setOcupado(false); }
  }

  async function alternar(t: Testimonio) {
    const activo = t.activo === false;
    try { await api.editarTestimonio(t.id, { activo }); setLista((l) => (l ?? []).map((x) => (x.id === t.id ? { ...x, activo } : x))); }
    catch (e) { avisar((e as Error).message, 'error'); }
  }

  async function borrar() {
    if (!borrando) return;
    setOcupado(true);
    try {
      await api.borrarTestimonio(borrando.id);
      setLista((l) => (l ?? []).filter((x) => x.id !== borrando.id));
      avisar('Testimonio eliminado');
      setBorrando(null);
    } catch (err) { avisar((err as Error).message, 'error'); } finally { setOcupado(false); }
  }

  return (
    <div className="space-y-4">
      <Button onClick={() => setBorrador({ ...NUEVO })}><Plus className="size-4" aria-hidden />Nuevo testimonio</Button>

      {lista === null ? <Skeleton className="h-32" /> : lista.length === 0 ? (
        <Card><EmptyState icono={Star} titulo="Aún no hay testimonios" texto="Agrega solo reseñas reales, con permiso de la clienta. Mientras no haya, el sitio enlaza a las reseñas de Google." /></Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {lista.map((t) => (
            <li key={t.id}>
              <Card className="flex h-full flex-col p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex gap-0.5" role="img" aria-label={`${t.estrellas} de 5 estrellas`}>
                    {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={`size-4 ${i <= t.estrellas ? 'fill-carmesi-600 text-carmesi-600' : 'text-borde'}`} aria-hidden />)}
                  </span>
                  {t.activo === false && <Badge tipo="neutro">Oculto</Badge>}
                </div>
                <p className="mt-2 flex-1 text-sm">“{t.texto}”</p>
                <p className="mt-3 text-sm font-semibold">{t.nombre} <span className="font-normal text-suave">· {t.servicio}</span></p>
                <div className="mt-2 flex gap-1">
                  <Button variante="fantasma" tamano="sm" onClick={() => alternar(t)} aria-label={t.activo === false ? 'Mostrar en el sitio' : 'Ocultar del sitio'}>
                    {t.activo === false ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                  </Button>
                  <Button variante="fantasma" tamano="sm" onClick={() => setBorrador(t)} aria-label={`Editar testimonio de ${t.nombre}`}><Pencil className="size-4" aria-hidden /></Button>
                  <Button variante="fantasma" tamano="sm" onClick={() => setBorrando(t)} aria-label={`Eliminar testimonio de ${t.nombre}`} className="ml-auto text-error-700"><Trash2 className="size-4" aria-hidden /></Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Dialog abierto={!!borrador} onCerrar={() => setBorrador(null)} titulo={borrador?.id ? 'Editar testimonio' : 'Nuevo testimonio'}>
        {borrador && (
          <form onSubmit={guardar} className="space-y-4">
            <Input etiqueta="Nombre" value={borrador.nombre} onChange={(e) => setBorrador({ ...borrador, nombre: e.target.value })} required maxLength={60} />
            <Input etiqueta="Servicio" value={borrador.servicio} onChange={(e) => setBorrador({ ...borrador, servicio: e.target.value })} required maxLength={80} />
            <Textarea etiqueta="Testimonio" value={borrador.texto} onChange={(e) => setBorrador({ ...borrador, texto: e.target.value })} required maxLength={400} />
            <Select etiqueta="Estrellas" value={borrador.estrellas} onChange={(e) => setBorrador({ ...borrador, estrellas: Number(e.target.value) })}>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
            <Button type="submit" className="w-full" cargando={ocupado}>Guardar</Button>
          </form>
        )}
      </Dialog>

      <Dialog abierto={!!borrando} onCerrar={() => setBorrando(null)} titulo="Eliminar testimonio">
        <p className="text-sm">Se eliminará el testimonio de {borrando?.nombre}. No se puede deshacer.</p>
        <div className="mt-5 flex gap-2">
          <Button variante="secundario" className="flex-1" onClick={() => setBorrando(null)}>Cancelar</Button>
          <Button variante="peligro" className="flex-1" cargando={ocupado} onClick={borrar}>Eliminar</Button>
        </div>
      </Dialog>
    </div>
  );
}
