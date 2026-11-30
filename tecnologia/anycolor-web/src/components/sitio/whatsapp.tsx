import { MessageCircle } from 'lucide-react';
import { WHATSAPP } from './contacto';

/** Acceso directo a WhatsApp, fijo en una esquina sin tapar el contenido. */
export function BotonWhatsapp() {
  const url = `https://wa.me/${WHATSAPP.numero}?text=${encodeURIComponent(WHATSAPP.mensaje)}`;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Escribir por WhatsApp para reservar una cita"
      className="presiona fixed bottom-24 right-4 z-30 flex size-12 items-center justify-center rounded-full bg-whatsapp text-white shadow-flota hover:brightness-110 md:bottom-6 md:right-6 md:size-auto md:gap-2 md:py-3 md:pl-4 md:pr-5"
    >
      <MessageCircle className="size-6 md:size-5" aria-hidden />
      <span className="hidden text-sm font-semibold md:inline">WhatsApp</span>
    </a>
  );
}
