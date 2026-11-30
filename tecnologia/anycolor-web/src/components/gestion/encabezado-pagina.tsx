export function EncabezadoPagina({ titulo, descripcion, acciones }: { titulo: string; descripcion?: string; acciones?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-marino-800 sm:text-3xl">{titulo}</h1>
        {descripcion && <p className="mt-0.5 text-sm text-suave">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  );
}

export function AvisoError({ texto }: { texto: string }) {
  return <p role="alert" className="mb-4 rounded-lg bg-error-50 px-4 py-3 text-sm text-error-700">{texto}</p>;
}
