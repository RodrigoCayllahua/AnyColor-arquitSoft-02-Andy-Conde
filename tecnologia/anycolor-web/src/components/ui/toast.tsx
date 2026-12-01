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
          <div key={a.id} className={`flex w-full max-w-sm items-center gap-2 rounded-lg border bg-white px-4 py-3 text-sm font-medium shadow-[0_18px_50px_rgb(15_27_51/0.25)] ${a.tipo === 'ok' ? 'border-emerald-200 text-[#0f1b33]' : 'border-rose-200 text-rose-700'}`}>
            {a.tipo === 'ok'
              ? <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden />
              : <XCircle className="size-4 shrink-0 text-rose-600" aria-hidden />}
            {a.texto}
          </div>
        ))}
      </div>
    </Contexto.Provider>
  );
}
