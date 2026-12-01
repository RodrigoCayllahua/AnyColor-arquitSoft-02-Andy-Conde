// Reserva de citas: asistente de pasos en una sola pantalla.
import type { Metadata } from 'next';
import { Reservador } from '@/components/reserva/reservador';

export const metadata: Metadata = { title: 'Reservar cita · AnyColor Salón' };

export default function Reservar() {
  return <Reservador />;
}
