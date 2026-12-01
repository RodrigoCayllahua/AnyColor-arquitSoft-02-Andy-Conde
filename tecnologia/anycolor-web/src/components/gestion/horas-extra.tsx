'use client';
// Horas extra y tardanzas por persona en un periodo (AAAA-MM). Lo usan Control horario y Reportes.
import { AlarmClock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { horasTexto } from '@/components/gestion/comunes';
import { Card } from '@/components/ui/card';
import { DataTable, type Columna } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { gestion, type PersonaHorasExtra } from '@/lib/api-gestion';
import { cn } from '@/lib/cn';

export const COLUMNAS_HORAS_EXTRA: Columna<PersonaHorasExtra>[] = [
  { clave: 'per', titulo: 'Persona', principal: true, render: (p) => <span className="font-semibold">{(p.alias ?? p.personal).toUpperCase()}</span> },
  { clave: 'dias', titulo: 'Días', alinear: 'der', render: (p) => <span className="tabular-nums">{p.diasAsistidos}</span> },
  { clave: 'tar', titulo: 'Tardanzas', alinear: 'der', render: (p) => <span className="tabular-nums">{p.tardanzas}{p.tardanzasMayores > 0 && <span className="text-xs text-error-700"> ({p.tardanzasMayores} mayores)</span>}</span> },
  { clave: 'min', titulo: 'Min. tarde', alinear: 'der', render: (p) => <span className="tabular-nums">{p.minutosTarde}</span> },
  { clave: 'prog', titulo: 'Programadas', alinear: 'der', render: (p) => <span className="tabular-nums">{horasTexto(p.horasProgramadas)}</span> },
  { clave: 'trab', titulo: 'Trabajadas', alinear: 'der', render: (p) => <span className="tabular-nums">{horasTexto(p.horasTrabajadas)}</span> },
  { clave: 'ext', titulo: 'Horas extra', alinear: 'der', render: (p) => <span className="tabular-nums">{horasTexto(p.horasExtra)}</span> },
  { clave: 'sal', titulo: 'Saldo', alinear: 'der', render: (p) => <span className={cn('font-semibold tabular-nums', p.saldoHoras >= 0 ? 'text-ok-700' : 'text-error-700')}>{p.saldoHoras >= 0 ? '+ ' : ''}{horasTexto(p.saldoHoras)}</span> },
];

export function PanelHorasExtra({ periodo, sedeId, personal, alCargar, alFallar }: {
  periodo: string; sedeId?: string; personal?: string; alCargar?: (d: PersonaHorasExtra[]) => void; alFallar?: (m: string) => void;
}) {
  const [filas, setFilas] = useState<PersonaHorasExtra[] | null>(null);
  useEffect(() => {
    let vivo = true;
    setFilas(null);
    gestion.horasExtra({ periodo, sedeId, personal })
      .then((d) => { if (vivo) { setFilas(d.personas); alCargar?.(d.personas); } })
      .catch((e) => { if (vivo) { setFilas([]); alFallar?.(e.message); } });
    return () => { vivo = false; };
    // alCargar y alFallar son avisos al padre: no deben relanzar la consulta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo, sedeId, personal]);

  return (
    <Card className="overflow-hidden">
      {filas === null ? <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-11" />)}</div> : filas.length === 0 ? (
        <EmptyState icono={AlarmClock} titulo="Sin jornadas cerradas en este periodo" texto="Solo cuentan los días con entrada y salida." />
      ) : <DataTable columnas={COLUMNAS_HORAS_EXTRA} filas={filas} clave={(p) => p.personalId} />}
    </Card>
  );
}
