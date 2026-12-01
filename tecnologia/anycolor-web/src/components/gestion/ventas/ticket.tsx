'use client';
// Recibo de venta: se ve en pantalla y se imprime en formato ticket.
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { fechaHora, soles } from '@/lib/api';
import { nombreMetodo, type VentaDetalle } from '@/lib/api-gestion';

export function Ticket({ venta }: { venta: VentaDetalle }) {
  const fila = (t: string, v: string, fuerte?: boolean) => (
    <div className={`flex justify-between gap-3 ${fuerte ? 'text-base font-bold' : ''}`}><span>{t}</span><span className="tabular-nums">{v}</span></div>
  );
  return (
    <div className="imprime-solo mx-auto w-full max-w-[22rem] bg-white p-4 font-mono text-[0.8125rem] leading-relaxed text-[#111]">
      <div className="text-center">
        <p className="text-lg font-bold tracking-wide">ANYCOLOR</p>
        <p>{venta.sede}</p>
        <p className="mt-1 font-bold">Boleta {venta.correlativo}</p>
        <p>{fechaHora(venta.fecha)}</p>
        {venta.estado === 'anulada' && <p className="mt-1 border border-dashed border-[#111] py-0.5 font-bold">*** ANULADA ***</p>}
        {venta.estado === 'pendiente' && <p className="mt-1 border border-dashed border-[#111] py-0.5 font-bold">PENDIENTE DE PAGO</p>}
      </div>
      <div className="mt-2 border-t border-dashed border-[#111] pt-2">
        <p>Cajero: {venta.cajero}</p>
        {venta.cliente && <p>Clienta: {venta.cliente.nombre}</p>}
        {venta.personalCliente && <p>Personal: {venta.personalCliente.nombre}</p>}
      </div>
      <ul className="mt-2 border-t border-dashed border-[#111] pt-2">
        {venta.items.map((i, n) => (
          <li key={n} className="mb-1">
            <div className="flex justify-between gap-3"><span>{i.cantidad} x {i.descripcion}</span><span className="tabular-nums">{soles(i.subtotal)}</span></div>
            {i.estilista && <p className="pl-3 text-[0.75rem] text-[#444]">Atendió: {i.estilista}</p>}
          </li>
        ))}
      </ul>
      <div className="mt-2 space-y-0.5 border-t border-dashed border-[#111] pt-2">
        {fila('Subtotal', soles(venta.subtotal))}
        {venta.descuento > 0 && fila('Descuento', `- ${soles(venta.descuento)}`)}
        {venta.propinas > 0 && fila('Propinas', soles(venta.propinas))}
        {fila('TOTAL', soles(venta.total), true)}
        {venta.adelanto > 0 && fila('Adelanto en línea', `- ${soles(venta.adelanto)}`)}
        {venta.adelanto > 0 && fila('Saldo', soles(venta.saldo))}
      </div>
      {venta.pagos.length > 0 && (
        <div className="mt-2 space-y-0.5 border-t border-dashed border-[#111] pt-2">
          {venta.pagos.map((p, n) => <div key={n}>{fila(nombreMetodo(p.metodo), soles(p.recibido ?? p.monto))}</div>)}
          {venta.vuelto > 0 && fila('Vuelto', soles(venta.vuelto))}
        </div>
      )}
      {venta.vale && <p className="mt-2 border-t border-dashed border-[#111] pt-2">Vale de efectivo: {venta.vale.personal} {soles(venta.vale.monto)}</p>}
      {venta.propinasDetalle.length > 0 && <p className="mt-1">Propina: {venta.propinasDetalle.map((p) => `${p.personal} ${soles(p.monto)}`).join(', ')}</p>}
      {venta.notas && <p className="mt-2">Nota: {venta.notas}</p>}
      {(venta.puntosGanados > 0 || venta.puntosCanjeados > 0) && (
        <p className="mt-2 border-t border-dashed border-[#111] pt-2">
          {venta.puntosGanados > 0 && <>Puntos ganados: {venta.puntosGanados}. </>}{venta.puntosCanjeados > 0 && <>Puntos canjeados: {venta.puntosCanjeados}.</>}
        </p>
      )}
      <p className="mt-3 text-center">Gracias por tu visita</p>
    </div>
  );
}

export function DialogoTicket({ venta, onCerrar, titulo = 'Recibo de venta', extra }: { venta: VentaDetalle | null; onCerrar: () => void; titulo?: string; extra?: React.ReactNode }) {
  return (
    <Dialog abierto={!!venta} onCerrar={onCerrar} titulo={titulo}>
      {venta && (
        <div className="space-y-4">
          <div className="rounded-xl border border-borde bg-white p-1"><Ticket venta={venta} /></div>
          <div className="no-imprime flex gap-2">
            <Button variante="secundario" className="flex-1" onClick={() => window.print()}><Printer className="size-4" aria-hidden />Imprimir</Button>
            {extra}
            <Button className="flex-1" onClick={onCerrar}>Listo</Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
