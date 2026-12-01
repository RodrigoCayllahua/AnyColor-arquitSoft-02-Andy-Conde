// PRUEBAS · Asistencia, tardanzas, horas extra, personal y reportes (reglas puras, sin base de datos).
import {
  PermisoDenegadoError,
  ReglaNegocioError,
} from '../citas/dominio/errores';
import type { UsuarioToken } from '../auth/autorizacion';
import {
  exigirPermisoSobre,
  normalizarAlias,
  validarHorario,
  validarRolYSede,
} from '../personal/dominio/personal';
import { calcularComisiones, validarRango } from '../reportes/dominio/reportes';
import {
  ahoraEnLima,
  calcularJornada,
  esTardanzaMayor,
  horarioDelDia,
  horasProgramadas,
} from './dominio/asistencia';
import { generarClaveTemporal } from '../clientas/dominio/clienta';

const turno = { entrada: '10:00', salida: '19:00' };

describe('jornada', () => {
  it('turno de 9 h = 8 h programadas (1 h de almuerzo)', () => {
    expect(horasProgramadas(turno)).toBe(8);
    expect(horasProgramadas({ entrada: '10:00', salida: '13:00' })).toBe(3);
  });

  it('puntual y sale a su hora: sin tardanza ni horas extra', () => {
    expect(calcularJornada(turno, '10:00', '19:00')).toEqual({
      tardanzaMin: 0,
      horasProgramadas: 8,
      horasTrabajadas: 8,
      horasExtra: 0,
    });
  });

  it('llegar antes no suma: las horas cuentan desde la hora programada', () => {
    expect(calcularJornada(turno, '09:30', '19:00').horasTrabajadas).toBe(8);
  });

  it('tardanza en minutos y quedarse más tarde suma horas extra', () => {
    const j = calcularJornada(turno, '10:18', '20:30');
    expect(j.tardanzaMin).toBe(18);
    // 10:18 a 20:30 = 10.2 h, menos 1 h de almuerzo = 9.2 h; la programada es 8 h
    expect(j.horasTrabajadas).toBe(9.2);
    expect(j.horasExtra).toBe(1.2);
  });

  it('tardanza mayor es la que pasa de 10 minutos', () => {
    expect(esTardanzaMayor(10)).toBe(false);
    expect(esTardanzaMayor(11)).toBe(true);
  });

  it('en su día de descanso todo lo trabajado es extra y no hay tardanza', () => {
    const j = calcularJornada({ ...turno, descanso: true }, '11:00', '15:00');
    expect(j.tardanzaMin).toBe(0);
    expect(j.horasProgramadas).toBe(0);
    expect(j.horasExtra).toBe(4);
  });

  it('día de descanso y horario por defecto', () => {
    // 2026-11-29 es domingo
    const h = horarioDelDia(
      { horaEntrada: null, horaSalida: null, diaDescanso: 0 },
      '2026-11-29',
    );
    expect(h).toEqual({ entrada: '10:00', salida: '19:00', descanso: true });
  });

  it('hora y fecha de Lima (UTC-5)', () => {
    expect(ahoraEnLima(new Date('2026-11-30T03:30:00Z'))).toEqual({
      fecha: '2026-11-29',
      hora: '22:30',
    });
  });
});

describe('personal', () => {
  const admin = (
    sedeId: string | null,
    rol: UsuarioToken['rol'],
  ): UsuarioToken => ({
    sub: 'u',
    nombre: 'X',
    rol,
    sedeId,
  });

  it('el alias va en mayúsculas, sin tildes ni espacios', () => {
    expect(normalizarAlias(' María ')).toBe('MARIA');
  });

  it('ADMIN_SEDE solo gestiona su sede y no a un SUPER_ADMIN', () => {
    const a = admin('s1', 'ADMIN_SEDE');
    expect(() =>
      exigirPermisoSobre(a, { rol: 'ESTILISTA', sedeId: 's1' }),
    ).not.toThrow();
    expect(() =>
      exigirPermisoSobre(a, { rol: 'ESTILISTA', sedeId: 's2' }),
    ).toThrow(PermisoDenegadoError);
    expect(() =>
      exigirPermisoSobre(a, { rol: 'SUPER_ADMIN', sedeId: null }),
    ).toThrow(PermisoDenegadoError);
    expect(() =>
      exigirPermisoSobre(admin(null, 'SUPER_ADMIN'), {
        rol: 'SUPER_ADMIN',
        sedeId: null,
      }),
    ).not.toThrow();
  });

  it('rol y sede coherentes; horario completo y en orden', () => {
    expect(() => validarRolYSede('SUPER_ADMIN', 's1')).toThrow(
      ReglaNegocioError,
    );
    expect(() => validarRolYSede('CAJERO', null)).toThrow(ReglaNegocioError);
    expect(() => validarHorario('10:00', null)).toThrow(ReglaNegocioError);
    expect(() => validarHorario('19:00', '10:00')).toThrow(ReglaNegocioError);
    expect(() => validarHorario('10:00', '19:00')).not.toThrow();
  });
});

describe('clave temporal y reportes', () => {
  it('la clave temporal cumple la regla (letras y números, 10 caracteres)', () => {
    for (let i = 0; i < 20; i++) {
      const c = generarClaveTemporal();
      expect(c).toMatch(/^(?=.*[A-Za-z])(?=.*\d).{10}$/);
    }
  });

  it('comisión de servicios y de productos', () => {
    expect(calcularComisiones(1000, 200, 30, 10)).toEqual({
      comisionServicios: 300,
      comisionProductos: 20,
      comisionTotal: 320,
    });
  });

  it('el rango del reporte es coherente y de máximo un año', () => {
    expect(() => validarRango('2026-02-01', '2026-01-01')).toThrow(
      ReglaNegocioError,
    );
    expect(() => validarRango('2024-01-01', '2026-01-01')).toThrow(
      ReglaNegocioError,
    );
    expect(validarRango('2026-01-01', '2026-01-31')).toEqual({
      desde: '2026-01-01',
      hasta: '2026-01-31',
    });
  });
});
