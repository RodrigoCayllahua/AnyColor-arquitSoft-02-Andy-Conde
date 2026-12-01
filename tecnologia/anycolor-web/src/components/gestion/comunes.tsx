'use client';
// Piezas pequeñas que comparten los módulos de gestión: pestañas, paginación, confirmaciones y utilidades.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useGestion } from '@/components/gestion/contexto';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { gestion, type EstadoVenta, type MiembroEquipo } from '@/lib/api-gestion';
import { hoyEnLima } from '@/lib/api';
import { cn } from '@/lib/cn';

/** Devuelve el valor tras una pausa, para no consultar la API con cada tecla. */
export function useRetraso<T>(valor: T, ms = 300) {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return v;
}

/** Del primer día del mes a hoy (hora de Lima), como pide la API por defecto. */
export const rangoDelMes = () => {
  const hoy = hoyEnLima();
  return { desde: `${hoy.slice(0, 8)}01`, hasta: hoy };
};

/** Equipo de la sede elegida (estilistas, cajeras, administradores) para elegir personal en formularios. */
export function useEquipo(sedeIdForzada?: string) {
  const { sedeId } = useGestion();
  const [equipo, setEquipo] = useState<MiembroEquipo[]>([]);
  const sede = sedeIdForzada ?? sedeId;
  useEffect(() => {
    let vivo = true;
    gestion.equipo(sede || undefined).then((d) => { if (vivo) setEquipo(d); }).catch(() => { if (vivo) setEquipo([]); });
    return () => { vivo = false; };
  }, [sede]);
  return equipo;
}

export function Pestanas<T extends string>({ valor, opciones, onCambiar, etiqueta, className }: {
  valor: T; opciones: { valor: T; texto: string; icono?: React.ReactNode }[]; onCambiar: (v: T) => void; etiqueta: string; className?: string;
}) {
  return (
    <div role="tablist" aria-label={etiqueta} className={cn('sin-barra flex max-w-full gap-1 overflow-x-auto rounded-xl bg-fondo p-1', className)}>
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          role="tab"
          aria-selected={valor === o.valor}
          onClick={() => onCambiar(o.valor)}
          className={cn(
            'presiona flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 text-sm font-semibold',
            valor === o.valor ? 'bg-marino-600 text-white shadow-tarjeta' : 'text-suave hover:text-texto',
          )}
        >
          {o.icono}{o.texto}
        </button>
      ))}
    </div>
  );
}

export function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={cn(
        'presiona h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-semibold',
        activo ? 'border-marino-600 bg-marino-600 text-white' : 'border-borde-fuerte bg-superficie text-suave hover:text-texto',
      )}
    >
      {children}
    </button>
  );
}

export function Paginacion({ pagina, paginas, total, onCambiar }: { pagina: number; paginas: number; total: number; onCambiar: (p: number) => void }) {
  if (paginas <= 1) return total > 0 ? <p className="px-5 py-3 text-xs text-suave">{total} {total === 1 ? 'registro' : 'registros'}</p> : null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-borde px-4 py-3 text-sm">
      <span className="text-xs text-suave">{total} registros</span>
      <div className="flex items-center gap-2">
        <Button variante="secundario" tamano="sm" disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)} aria-label="Página anterior"><ChevronLeft className="size-4" aria-hidden /></Button>
        <span className="tabular-nums">Página {pagina} de {paginas}</span>
        <Button variante="secundario" tamano="sm" disabled={pagina >= paginas} onClick={() => onCambiar(pagina + 1)} aria-label="Página siguiente"><ChevronRight className="size-4" aria-hidden /></Button>
      </div>
    </div>
  );
}

/** Pide confirmación antes de una acción que no se deshace fácil; admite contenido propio (por ejemplo un motivo). */
export function Confirmar({ abierto, onCerrar, titulo, texto, boton, peligro, cargando, deshabilitado, onConfirmar, children }: {
  abierto: boolean; onCerrar: () => void; titulo: string; texto?: string; boton: string; peligro?: boolean;
  cargando?: boolean; deshabilitado?: boolean; onConfirmar: () => void; children?: React.ReactNode;
}) {
  return (
    <Dialog abierto={abierto} onCerrar={onCerrar} titulo={titulo}>
      {texto && <p className="text-sm text-suave">{texto}</p>}
      {children}
      <div className="mt-5 flex gap-2">
        <Button variante="secundario" className="flex-1" onClick={onCerrar}>Cancelar</Button>
        <Button variante={peligro ? 'peligro' : 'primario'} className="flex-1" cargando={cargando} disabled={deshabilitado} onClick={onConfirmar}>{boton}</Button>
      </div>
    </Dialog>
  );
}

const ESTILO_ESTADO: Record<EstadoVenta, string> = { pendiente: 'pendiente', finalizada: 'finalizada', anulada: 'rechazado' };
const TEXTO_ESTADO: Record<EstadoVenta, string> = { pendiente: 'Pendiente', finalizada: 'Finalizada', anulada: 'Anulada' };
export const InsigniaVenta = ({ estado }: { estado: EstadoVenta }) => <Badge tipo={ESTILO_ESTADO[estado]}>{TEXTO_ESTADO[estado]}</Badge>;

/** Tarjetita de cifra para resúmenes. */
export function Cifra({ titulo, valor, nota, className }: { titulo: string; valor: React.ReactNode; nota?: string; className?: string }) {
  return (
    <div className={cn('vidrio rounded-xl px-4 py-3', className)}>
      <p className="text-xs font-semibold uppercase tracking-wider text-suave">{titulo}</p>
      <p className="mt-0.5 font-serif text-2xl tabular-nums text-marino-800">{valor}</p>
      {nota && <p className="text-xs text-suave">{nota}</p>}
    </div>
  );
}

/** Descarga un CSV (con BOM para que Excel respete las tildes). */
export function descargarCsv(nombre: string, filas: (string | number)[][]) {
  const celda = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const texto = '﻿' + filas.map((f) => f.map(celda).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const nombreDia = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
/** Horas decimales como "7 h 30 min". */
export const horasTexto = (h: number) => {
  const total = Math.round(Math.abs(h) * 60);
  const t = `${Math.floor(total / 60)} h${total % 60 ? ` ${total % 60} min` : ''}`;
  return h < 0 ? `− ${t}` : t;
};
export const horaCorta = (iso: string | null) =>
  iso ? (/^\d{2}:\d{2}/.test(iso) ? iso.slice(0, 5) : new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Lima' })) : '—';
