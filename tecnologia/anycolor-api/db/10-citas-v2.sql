-- =============================================================
-- AnyColor Salón · Citas con varios servicios y agenda conectada
-- Se puede ejecutar varias veces. Va después de 01 (esquema) y 02 (datos).
-- =============================================================

-- Servicios de cada cita: precio y duración quedan copiados (no cambian si el catálogo cambia).
--  origen      'reserva' (elegido al reservar) | 'agregado' (extra durante la atención)
--  estado_pago 'adelantado' (pagado online) | 'por_cobrar' | 'cobrado' (ya pasó por caja)
DROP TABLE IF EXISTS cita_servicios CASCADE;
CREATE TABLE cita_servicios (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cita_id       uuid NOT NULL REFERENCES citas(id) ON DELETE CASCADE,
  servicio_id   uuid NOT NULL REFERENCES servicios(id),
  precio        numeric(10,2) NOT NULL CHECK (precio >= 0),
  duracion_min  integer NOT NULL CHECK (duracion_min > 0),
  orden         integer NOT NULL DEFAULT 1,
  origen        text NOT NULL DEFAULT 'reserva' CHECK (origen IN ('reserva','agregado')),
  agregado_por  uuid REFERENCES usuarios(id),
  estado_pago   text NOT NULL DEFAULT 'por_cobrar' CHECK (estado_pago IN ('adelantado','por_cobrar','cobrado')),
  creado_en     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_cita_servicios_cita ON cita_servicios (cita_id, orden);

-- Hora de Lima: hoy (+ dias) a las h horas con m minutos
CREATE OR REPLACE FUNCTION pg_temp.lima(dias int, h int, m int DEFAULT 0) RETURNS timestamptz
LANGUAGE sql AS $$
  SELECT (date_trunc('day', now() AT TIME ZONE 'America/Lima')
          + make_interval(days => dias, hours => h, mins => m)) AT TIME ZONE 'America/Lima'
$$;

-- ---------- Citas de demostración de hoy y mañana en las 3 sedes
-- Ana = ...0007, Bea = ...0008. Estilistas: Esther (Surco), María (San Borja), Isabel (Miraflores).
-- Servicios: 01 Corte Dama (30) · 02 Cepillado (45) · 03 Tinte (120) · 06 Manicure Gel (60) · 07 Pedicure (60) · 08 Botox (90)
INSERT INTO citas (id, sede_id, cliente_id, estilista_id, sillon_id, servicio_id, inicio, fin, estado) VALUES
  -- Surco hoy 10:00: Corte + Cepillado (75 min), pagada por adelantado
  ('66666666-1111-4111-8111-000000000011', '11111111-1111-4111-8111-000000000001', '33333333-1111-4111-8111-000000000007',
   '33333333-1111-4111-8111-000000000004', '22222222-1111-4111-8111-000000000001', '44444444-1111-4111-8111-000000000001',
   pg_temp.lima(0, 10), pg_temp.lima(0, 11, 15), 'confirmada'),
  -- Surco hoy 12:00: Manicure Gel pagada + Corte extra por cobrar (60 + 30 min)
  ('66666666-1111-4111-8111-000000000012', '11111111-1111-4111-8111-000000000001', '33333333-1111-4111-8111-000000000008',
   '33333333-1111-4111-8111-000000000004', '22222222-1111-4111-8111-000000000001', '44444444-1111-4111-8111-000000000006',
   pg_temp.lima(0, 12), pg_temp.lima(0, 13, 30), 'en_atencion'),
  -- Surco mañana 11:00: Pedicure, sin pago adelantado
  ('66666666-1111-4111-8111-000000000013', '11111111-1111-4111-8111-000000000001', '33333333-1111-4111-8111-000000000007',
   '33333333-1111-4111-8111-000000000004', '22222222-1111-4111-8111-000000000001', '44444444-1111-4111-8111-000000000007',
   pg_temp.lima(1, 11), pg_temp.lima(1, 12), 'confirmada'),
  -- San Borja hoy 11:00: Corte + Cepillado, pagada por adelantado
  ('66666666-1111-4111-8111-000000000014', '11111111-1111-4111-8111-000000000002', '33333333-1111-4111-8111-000000000008',
   '33333333-1111-4111-8111-000000000005', '22222222-1111-4111-8111-000000000003', '44444444-1111-4111-8111-000000000001',
   pg_temp.lima(0, 11), pg_temp.lima(0, 12, 15), 'confirmada'),
  -- San Borja mañana 15:00: Tinte (120 min), sin pago adelantado
  ('66666666-1111-4111-8111-000000000015', '11111111-1111-4111-8111-000000000002', '33333333-1111-4111-8111-000000000007',
   '33333333-1111-4111-8111-000000000005', '22222222-1111-4111-8111-000000000003', '44444444-1111-4111-8111-000000000003',
   pg_temp.lima(1, 15), pg_temp.lima(1, 17), 'confirmada'),
  -- Miraflores hoy 14:00: Botox (90 min), pagada por adelantado
  ('66666666-1111-4111-8111-000000000016', '11111111-1111-4111-8111-000000000003', '33333333-1111-4111-8111-000000000007',
   '33333333-1111-4111-8111-000000000006', '22222222-1111-4111-8111-000000000005', '44444444-1111-4111-8111-000000000008',
   pg_temp.lima(0, 14), pg_temp.lima(0, 15, 30), 'confirmada'),
  -- Miraflores mañana 10:00: Manicure Gel + Pedicure, sin pago adelantado
  ('66666666-1111-4111-8111-000000000017', '11111111-1111-4111-8111-000000000003', '33333333-1111-4111-8111-000000000008',
   '33333333-1111-4111-8111-000000000006', '22222222-1111-4111-8111-000000000005', '44444444-1111-4111-8111-000000000006',
   pg_temp.lima(1, 10), pg_temp.lima(1, 12), 'confirmada')
ON CONFLICT DO NOTHING;

-- Servicios de las citas de arriba (el precio es el efectivo: oferta si existe)
INSERT INTO cita_servicios (cita_id, servicio_id, precio, duracion_min, orden, origen, agregado_por)
SELECT x.cita_id::uuid, s.id, COALESCE(s.precio_oferta, s.precio), s.duracion_min, x.orden, x.origen,
       CASE WHEN x.origen = 'agregado' THEN '33333333-1111-4111-8111-000000000004'::uuid END
FROM (VALUES
  ('66666666-1111-4111-8111-000000000011', '44444444-1111-4111-8111-000000000001', 1, 'reserva'),
  ('66666666-1111-4111-8111-000000000011', '44444444-1111-4111-8111-000000000002', 2, 'reserva'),
  ('66666666-1111-4111-8111-000000000012', '44444444-1111-4111-8111-000000000006', 1, 'reserva'),
  ('66666666-1111-4111-8111-000000000012', '44444444-1111-4111-8111-000000000001', 2, 'agregado'),
  ('66666666-1111-4111-8111-000000000013', '44444444-1111-4111-8111-000000000007', 1, 'reserva'),
  ('66666666-1111-4111-8111-000000000014', '44444444-1111-4111-8111-000000000001', 1, 'reserva'),
  ('66666666-1111-4111-8111-000000000014', '44444444-1111-4111-8111-000000000002', 2, 'reserva'),
  ('66666666-1111-4111-8111-000000000015', '44444444-1111-4111-8111-000000000003', 1, 'reserva'),
  ('66666666-1111-4111-8111-000000000016', '44444444-1111-4111-8111-000000000008', 1, 'reserva'),
  ('66666666-1111-4111-8111-000000000017', '44444444-1111-4111-8111-000000000006', 1, 'reserva'),
  ('66666666-1111-4111-8111-000000000017', '44444444-1111-4111-8111-000000000007', 2, 'reserva')
) AS x(cita_id, servicio_id, orden, origen)
JOIN servicios s ON s.id = x.servicio_id::uuid
JOIN citas c ON c.id = x.cita_id::uuid;

-- Migración: las demás citas (las del seed y las creadas antes) reciben su fila con el servicio actual
INSERT INTO cita_servicios (cita_id, servicio_id, precio, duracion_min, orden)
SELECT c.id, c.servicio_id, COALESCE(s.precio_oferta, s.precio), s.duracion_min, 1
FROM citas c JOIN servicios s ON s.id = c.servicio_id
WHERE NOT EXISTS (SELECT 1 FROM cita_servicios cs WHERE cs.cita_id = c.id);

-- Pagos por adelanto de las citas "pagado_adelantado" (suma de lo reservado)
INSERT INTO pagos (id, cita_id, cliente_id, monto, proveedor, estado, id_proveedor, codigo)
SELECT p.id::uuid, c.id, c.cliente_id,
       (SELECT sum(cs.precio) FROM cita_servicios cs WHERE cs.cita_id = c.id AND cs.origen = 'reserva'),
       'simulado', 'aprobado', 'SIM-' || p.codigo, p.codigo
FROM (VALUES
  ('88888888-1111-4111-8111-000000000011', '66666666-1111-4111-8111-000000000011', 'AC-DEMO11'),
  ('88888888-1111-4111-8111-000000000012', '66666666-1111-4111-8111-000000000012', 'AC-DEMO12'),
  ('88888888-1111-4111-8111-000000000014', '66666666-1111-4111-8111-000000000014', 'AC-DEMO14'),
  ('88888888-1111-4111-8111-000000000016', '66666666-1111-4111-8111-000000000016', 'AC-DEMO16')
) AS p(id, cita_id, codigo)
JOIN citas c ON c.id = p.cita_id::uuid
ON CONFLICT DO NOTHING;

-- Estado de pago de lo reservado: cobrado si la cita ya pasó por caja, adelantado si se pagó online
UPDATE cita_servicios cs SET estado_pago = CASE
    WHEN EXISTS (SELECT 1 FROM ventas v WHERE v.cita_id = cs.cita_id) THEN 'cobrado'
    WHEN EXISTS (SELECT 1 FROM pagos p WHERE p.cita_id = cs.cita_id AND p.estado = 'aprobado') THEN 'adelantado'
    ELSE 'por_cobrar' END
WHERE cs.origen = 'reserva';
