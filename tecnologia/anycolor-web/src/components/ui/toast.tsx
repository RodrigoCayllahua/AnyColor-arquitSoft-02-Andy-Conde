'use client';
import { CheckCircle2, XCircle } from 'lucide-react';
import { createContext, useCallback, useContext, useState } from 'react';

interface Aviso { id: number; texto: string; tipo: 'ok' | 'error' }
const Contexto = createContext<(texto: string, tipo?: Aviso['tipo']) => void>(() => {});

export const useToast = () => useContext(Contexto);

let contador = 0;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);

  const avisar = useCallback((texto: string, tipo: Aviso['tipo'] = 'ok') => {
    const id = ++contador;
    setAvisos((a) => [...a, { id, texto, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 4000);
  }, []);

  return (
    <Contexto.Provider value={avisar}>
      {children}
      <div role="status" aria-live="polite" className="fixed inset-x-4 bottom-20 z-[60] flex flex-col items-center gap-2 md:bottom-6 md:items-end">
        {avisos.map((a) => (
          <div key={a.id} className="flex w-full max-w-sm items-center gap-2 rounded-lg bg-[#18181c] px-4 py-3 text-sm text-white ring-1 ring-white/10 shadow-flota">
            {a.tipo === 'ok'
              ? <CheckCircle2 className="size-4 shrink-0 text-emerald-300" aria-hidden />
              : <XCircle className="size-4 shrink-0 text-red-300" aria-hidden />}
            {a.texto}
          </div>
        ))}
      </div>
    </Contexto.Provider>
  );
}
