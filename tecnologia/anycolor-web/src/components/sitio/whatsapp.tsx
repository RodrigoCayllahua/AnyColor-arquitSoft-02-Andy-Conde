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
      className="presiona fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-30 flex size-12 items-center justify-center rounded-full bg-whatsapp text-white shadow-flota hover:brightness-110 sm:bottom-6 sm:right-6 sm:size-auto sm:gap-2 sm:py-3 sm:pl-4 sm:pr-5"
    >
      <MessageCircle className="size-6 sm:size-5" aria-hidden />
      <span className="hidden text-sm font-semibold sm:inline">WhatsApp</span>
    </a>
  );
}
