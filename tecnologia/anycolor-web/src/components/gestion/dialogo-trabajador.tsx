'use client';
// Crear o editar a un trabajador. Al crear se muestra su correo (DNI@anycolor.pe) y que su clave inicial es su DNI.
import { CheckCircle2, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { nombreDia } from '@/components/gestion/comunes';
import { useGestion } from '@/components/gestion/contexto';
import { NOMBRE_ROL } from '@/components/gestion/modulos';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import type { Rol } from '@/lib/api';
import { gestion, type Trabajador } from '@/lib/api-gestion';

interface Props { abierto: boolean; trabajador: Trabajador | null; onCerrar: () => void; onGuardado: () => void }
type Errores = Partial<Record<'alias' | 'nombres' | 'apellidos' | 'dni' | 'sedeId' | 'porcentajeComision' | 'porcentajeComisionProductos' | 'telefono' | 'horario', string>>;

const vacio = {
  alias: '', nombres: '', apellidos: '', dni: '', rol: 'ESTILISTA' as Rol, sedeId: '', porcentajeComision: '0', porcentajeComisionProductos: '10',
  horaEntrada: '10:00', horaSalida: '19:00', diaDescanso: '', telefono: '',
};

export function DialogoTrabajador({ abierto, trabajador, onCerrar, onGuardado }: Props) {
  const { sesion, sedes, sedeId } = useGestion();
  const toast = useToast();
  const esSuper = sesion.usuario.rol === 'SUPER_ADMIN';
  const [f, setF] = useState(vacio);
  const [errores, setErrores] = useState<Errores>({});
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [creado, setCreado] = useState<Trabajador | null>(null);

  useEffect(() => {
    if (!abierto) return;
    setErrores({}); setError(''); setCreado(null);
    setF(trabajador ? {
      alias: trabajador.alias ?? '', nombres: trabajador.nombres ?? '', apellidos: trabajador.apellidos ?? '', dni: trabajador.dni ?? '',
      rol: trabajador.rol, sedeId: trabajador.sedeId ?? '', porcentajeComision: String(trabajador.porcentajeComision),
      porcentajeComisionProductos: String(trabajador.porcentajeComisionProductos),
      horaEntrada: trabajador.horaEntrada?.slice(0, 5) ?? '10:00', horaSalida: trabajador.horaSalida?.slice(0, 5) ?? '19:00',
      diaDescanso: trabajador.diaDescanso === null || trabajador.diaDescanso === undefined ? '' : String(trabajador.diaDescanso), telefono: trabajador.telefono ?? '',
    } : { ...vacio, sedeId: esSuper ? sedeId : '' });
  }, [abierto, trabajador, esSuper, sedeId]);

  const roles: Rol[] = esSuper ? ['ESTILISTA', 'CAJERO', 'ADMIN_SEDE', 'SUPER_ADMIN'] : ['ESTILISTA', 'CAJERO', 'ADMIN_SEDE'];
  const ponerCampo = (k: keyof typeof vacio) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  function validar() {
    const e: Errores = {};
    if (!/^[A-Za-z0-9ÁÉÍÓÚÑáéíóúñ]{2,20}$/.test(f.alias.trim())) e.alias = 'De 2 a 20 letras o números, sin espacios.';
    if (f.nombres.trim().length < 2) e.nombres = 'Escribe los nombres.';
    if (f.apellidos.trim().length < 2) e.apellidos = 'Escribe los apellidos.';
    if (!/^\d{8}$/.test(f.dni)) e.dni = 'El DNI tiene 8 dígitos.';
    if (esSuper && f.rol !== 'SUPER_ADMIN' && !f.sedeId) e.sedeId = 'Elige la sede.';
    const c = Number(f.porcentajeComision), p = Number(f.porcentajeComisionProductos);
    if (!(c >= 0 && c <= 100)) e.porcentajeComision = 'Entre 0 y 100.';
    if (!(p >= 0 && p <= 100)) e.porcentajeComisionProductos = 'Entre 0 y 100.';
    if (f.telefono && !/^\d{9}$/.test(f.telefono.replace(/\s/g, ''))) e.telefono = 'El celular tiene 9 dígitos.';
    if (f.horaEntrada && f.horaSalida && f.horaEntrada >= f.horaSalida) e.horario = 'La salida debe ser después de la entrada.';
    setErrores(e);
    return Object.keys(e).length === 0;
  }

  async function guardar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!validar()) return;
    setGuardando(true); setError('');
    const datos = {
      alias: f.alias.trim().toUpperCase(), nombres: f.nombres.trim(), apellidos: f.apellidos.trim(), dni: f.dni, rol: f.rol,
      ...(esSuper && f.rol !== 'SUPER_ADMIN' && f.sedeId ? { sedeId: f.sedeId } : {}),
      porcentajeComision: Number(f.porcentajeComision), porcentajeComisionProductos: Number(f.porcentajeComisionProductos),
      horaEntrada: f.horaEntrada || undefined, horaSalida: f.horaSalida || undefined,
      diaDescanso: f.diaDescanso === '' ? null : Number(f.diaDescanso), telefono: f.telefono.replace(/\s/g, '') || undefined,
    };
    try {
      if (trabajador) {
        await gestion.editarPersonal(trabajador.id, datos);
        toast('Datos actualizados');
        onGuardado(); onCerrar();
      } else {
        const nuevo = await gestion.crearPersonal(datos);
        setCreado(nuevo);
        onGuardado();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Dialog abierto={abierto} onCerrar={onCerrar} titulo={creado ? 'Trabajador creado' : trabajador ? 'Editar trabajador' : 'Nuevo trabajador'} ancho="w-[40rem]">
      {creado ? (
        <div className="space-y-4 text-sm">
          <div className="flex items-center gap-3 text-ok-700"><CheckCircle2 className="size-6" aria-hidden /><p className="font-semibold">{(creado.alias ?? creado.nombre).toUpperCase()} ya forma parte del equipo</p></div>
          <dl className="space-y-2 rounded-xl border border-borde-fuerte bg-campo p-4">
            <div className="flex items-center justify-between gap-3"><dt className="inline-flex items-center gap-1.5 text-suave"><Mail className="size-4" aria-hidden />Correo para ingresar</dt><dd className="select-all font-mono font-semibold">{creado.email}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="text-suave">Clave inicial</dt><dd className="font-semibold">su DNI ({creado.dni})</dd></div>
          </dl>
          <p className="text-suave">Al ingresar por primera vez el sistema le pedirá cambiar la clave.</p>
          <Button className="w-full" onClick={onCerrar}>Listo</Button>
        </div>
      ) : (
        <form onSubmit={guardar} noValidate className="space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Input etiqueta="Alias" value={f.alias} onChange={(e) => setF({ ...f, alias: e.target.value.toUpperCase().replace(/\s/g, '') })} error={errores.alias} maxLength={20} autoCapitalize="characters" />
            <Input etiqueta="DNI" inputMode="numeric" maxLength={8} value={f.dni} onChange={(e) => setF({ ...f, dni: e.target.value.replace(/\D/g, '') })} error={errores.dni}
              ayuda={!trabajador && f.dni.length === 8 ? `Correo: ${f.dni}@anycolor.pe · clave inicial: ${f.dni}` : undefined} />
            <Input etiqueta="Nombres" value={f.nombres} onChange={ponerCampo('nombres')} error={errores.nombres} />
            <Input etiqueta="Apellidos" value={f.apellidos} onChange={ponerCampo('apellidos')} error={errores.apellidos} />
            <Select etiqueta="Rol" value={f.rol} onChange={ponerCampo('rol')}>
              {roles.map((r) => <option key={r} value={r}>{NOMBRE_ROL[r]}</option>)}
            </Select>
            {esSuper ? (
              <Select etiqueta="Sede" value={f.sedeId} onChange={ponerCampo('sedeId')} error={errores.sedeId} disabled={f.rol === 'SUPER_ADMIN'}>
                <option value="">{f.rol === 'SUPER_ADMIN' ? 'Todas las sedes' : 'Elegir sede…'}</option>
                {sedes.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </Select>
            ) : <Input etiqueta="Sede" value={sedes.find((s) => s.id === sesion.usuario.sedeId)?.nombre ?? 'Mi sede'} disabled readOnly />}
            <Input etiqueta="Comisión por servicios (%)" inputMode="decimal" value={f.porcentajeComision} onChange={ponerCampo('porcentajeComision')} error={errores.porcentajeComision} />
            <Input etiqueta="Comisión por productos (%)" inputMode="decimal" value={f.porcentajeComisionProductos} onChange={ponerCampo('porcentajeComisionProductos')} error={errores.porcentajeComisionProductos} />
            <Input etiqueta="Hora de entrada" type="time" value={f.horaEntrada} onChange={ponerCampo('horaEntrada')} error={errores.horario} />
            <Input etiqueta="Hora de salida" type="time" value={f.horaSalida} onChange={ponerCampo('horaSalida')} />
            <Select etiqueta="Día de descanso" value={f.diaDescanso} onChange={ponerCampo('diaDescanso')}>
              <option value="">Sin día fijo</option>
              {nombreDia.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </Select>
            <Input etiqueta="Celular (opcional)" inputMode="tel" value={f.telefono} onChange={ponerCampo('telefono')} error={errores.telefono} />
          </div>
          {!trabajador && <p className="rounded-lg bg-marino-50 p-3 text-xs text-suave">Se crea con el correo <b className="text-texto">DNI@anycolor.pe</b> y su DNI como clave inicial; deberá cambiarla al ingresar.</p>}
          {error && <p role="alert" className="rounded-lg bg-error-50 p-3 text-sm text-error-700">{error}</p>}
          <div className="flex gap-2">
            <Button variante="secundario" className="flex-1" onClick={onCerrar}>Cancelar</Button>
            <Button type="submit" className="flex-1" cargando={guardando}>{trabajador ? 'Guardar cambios' : 'Crear trabajador'}</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
