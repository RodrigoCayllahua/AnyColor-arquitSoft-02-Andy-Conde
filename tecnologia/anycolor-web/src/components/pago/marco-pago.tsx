// Marco común del checkout de prueba: fondo claro y cabecera "Pago seguro · sandbox".
import { FlaskConical, Lock } from 'lucide-react';

export function MarcoPago({ children }: { children: React.ReactNode }) {
  return (
    <div className="tema-claro fondo-claro min-h-dvh pb-28 md:pb-12">
      <div className="mx-auto max-w-5xl px-4 pt-8 sm:pt-12">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="flex items-center gap-2 text-sm font-semibold text-texto">
            <Lock className="size-4 text-marino-700" aria-hidden />
            Pago seguro <span className="text-suave" aria-hidden>·</span> Entorno de prueba (sandbox)
          </p>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-aviso-50 px-3 py-1 text-xs font-semibold text-aviso-700">
            <FlaskConical className="size-3.5" aria-hidden />No se cobra dinero real
          </p>
        </div>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}
