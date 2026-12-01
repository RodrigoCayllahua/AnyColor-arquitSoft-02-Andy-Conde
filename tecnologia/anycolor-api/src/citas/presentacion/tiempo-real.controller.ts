// =============================================================
// PRESENTACIÓN · Canal de tiempo real (Server-Sent Events)
// Un solo suscriptor Redis por réplica (BusEventos) reenvía a todas sus conexiones.
// Por conexión solo se guarda la respuesta HTTP y sus filtros. Los eventos no llevan datos personales.
// =============================================================
import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Publico } from '../../auth/autorizacion';
import { BUS_EVENTOS } from '../citas.tokens';
import type { BusEventos, EventoTiempoReal } from '../dominio/contratos';
import { TiempoRealQuery } from './citas.dto';

const HEARTBEAT_MS = 20_000;

@ApiTags('Tiempo real')
@Controller('tiempo-real')
export class TiempoRealController {
  constructor(@Inject(BUS_EVENTOS) private readonly bus: BusEventos) {}

  /** Flujo text/event-stream. Filtros opcionales: ?estilistaId=&sedeId=&fecha=AAAA-MM-DD */
  @Publico()
  @Get()
  conectar(
    @Query() q: TiempoRealQuery,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    res.status(200).set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // Nginx no debe acumular el flujo
    });
    res.flushHeaders();
    res.write('retry: 3000\n\n');

    const pasaFiltro = (e: EventoTiempoReal) =>
      (!q.fecha || e.fecha === q.fecha) &&
      (e.tipo === 'turno'
        ? !q.estilistaId || e.estilistaId === q.estilistaId
        : !q.sedeId || e.sedeId === q.sedeId);

    const baja = this.bus.suscribir((e) => {
      if (pasaFiltro(e)) res.write(`data: ${JSON.stringify(e)}\n\n`);
    });
    const latido = setInterval(() => res.write(': latido\n\n'), HEARTBEAT_MS);

    let cerrada = false;
    const limpiar = () => {
      if (cerrada) return;
      cerrada = true;
      clearInterval(latido);
      baja();
    };
    req.on('close', limpiar);
    res.on('error', limpiar);
  }
}
