-- =============================================================
-- AnyColor Salón · Gestión v2 (personal, clientas, ventas estilo caja, asistencia, puntos)
-- Se ejecuta después de 01, 02 y 10. Se puede repetir: borra y recrea SOLO sus tablas nuevas.
-- =============================================================
DROP TABLE IF EXISTS asistencia, venta_cobros, venta_propinas, venta_pagos, puntos_movimientos, ventas_correlativos CASCADE;

-- ---------- Sedes: letra de la serie del correlativo (A-000001)
ALTER TABLE sedes ADD COLUMN IF NOT EXISTS serie text;
UPDATE sedes SET serie = CASE id
  WHEN '11111111-1111-4111-8111-000000000001' THEN 'A'
  WHEN '11111111-1111-4111-8111-000000000002' THEN 'B'
  WHEN '11111111-1111-4111-8111-000000000003' THEN 'C'
  ELSE 'V' END
WHERE serie IS NULL;

-- ---------- Usuarios: datos del personal, clave inicial, puntos y código QR
ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS alias text,
  ADD COLUMN IF NOT EXISTS nombres text,
  ADD COLUMN IF NOT EXISTS apellidos text,
  ADD COLUMN IF NOT EXISTS dni text CHECK (dni ~ '^[0-9]{8}$'),
  ADD COLUMN IF NOT EXISTS hora_entrada time,
  ADD COLUMN IF NOT EXISTS hora_salida time,
  ADD COLUMN IF NOT EXISTS dia_descanso smallint CHECK (dia_descanso BETWEEN 0 AND 6),  -- 0 = domingo
  ADD COLUMN IF NOT EXISTS porcentaje_comision_productos numeric(5,2) NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS eliminado_en timestamptz,                -- papelera: se oculta, no se borra
  ADD COLUMN IF NOT EXISTS debe_cambiar_clave boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS qr_token text NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', ''),
  ADD COLUMN IF NOT EXISTS puntos integer NOT NULL DEFAULT 0 CHECK (puntos >= 0);
CREATE UNIQUE INDEX IF NOT EXISTS ux_usuarios_alias ON usuarios (alias);
CREATE UNIQUE INDEX IF NOT EXISTS ux_usuarios_dni ON usuarios (dni);
CREATE UNIQUE INDEX IF NOT EXISTS ux_usuarios_qr ON usuarios (qr_token);

UPDATE usuarios SET alias = CASE id
  WHEN '33333333-1111-4111-8111-000000000001' THEN 'ANITA'
  WHEN '33333333-1111-4111-8111-000000000002' THEN 'LINDA'
  WHEN '33333333-1111-4111-8111-000000000003' THEN 'MARIBEL'
  WHEN '33333333-1111-4111-8111-000000000004' THEN 'ESTHER'
  WHEN '33333333-1111-4111-8111-000000000005' THEN 'MARIA'
  WHEN '33333333-1111-4111-8111-000000000006' THEN 'ISABEL'
  WHEN '33333333-1111-4111-8111-000000000009' THEN 'JORGE'
  END
WHERE alias IS NULL AND id IN (
  '33333333-1111-4111-8111-000000000001', '33333333-1111-4111-8111-000000000002',
  '33333333-1111-4111-8111-000000000003', '33333333-1111-4111-8111-000000000004',
  '33333333-1111-4111-8111-000000000005', '33333333-1111-4111-8111-000000000006',
  '33333333-1111-4111-8111-000000000009');

-- Horario por defecto del personal de sede y día de descanso de la demostración
UPDATE usuarios SET hora_entrada = '10:00', hora_salida = '19:00'
WHERE rol <> 'CLIENTE' AND sede_id IS NOT NULL AND hora_entrada IS NULL;
UPDATE usuarios SET dia_descanso = CASE alias
  WHEN 'MARIA' THEN 1 WHEN 'ISABEL' THEN 2 ELSE 0 END
WHERE rol <> 'CLIENTE' AND sede_id IS NOT NULL AND dia_descanso IS NULL;

-- ---------- Puntos de las clientas (100 puntos = S/ 1.00)
CREATE TABLE puntos_movimientos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id     uuid NOT NULL REFERENCES usuarios(id),
  venta_id       uuid REFERENCES ventas(id),
  tipo           text NOT NULL CHECK (tipo IN ('bono','acumulado','canje','anulacion','ajuste')),
  puntos         integer NOT NULL CHECK (puntos <> 0),      -- + suma, - resta
  saldo_despues  integer,
  detalle        text,
  creado_en      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_puntos_cliente ON puntos_movimientos (cliente_id, creado_en DESC);

-- Mantiene el saldo de la clienta (usuarios.puntos) y deja el saldo resultante en cada movimiento
CREATE OR REPLACE FUNCTION aplicar_movimiento_puntos() RETURNS trigger AS $$
BEGIN
  UPDATE usuarios SET puntos = GREATEST(puntos + NEW.puntos, 0)
   WHERE id = NEW.cliente_id RETURNING puntos INTO NEW.saldo_despues;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_puntos_saldo ON puntos_movimientos;
CREATE TRIGGER trg_puntos_saldo BEFORE INSERT ON puntos_movimientos
  FOR EACH ROW EXECUTE FUNCTION aplicar_movimiento_puntos();

-- ---------- Ventas: correlativo por sede, estado, cliente/personal, descuento, propinas y vale
CREATE TABLE ventas_correlativos (
  sede_id  uuid PRIMARY KEY REFERENCES sedes(id),
  ultimo   integer NOT NULL DEFAULT 0
);

ALTER TABLE ventas
  ADD COLUMN IF NOT EXISTS numero integer,
  ADD COLUMN IF NOT EXISTS correlativo text,
  ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'finalizada' CHECK (estado IN ('pendiente','finalizada','anulada')),
  ADD COLUMN IF NOT EXISTS cliente_id uuid REFERENCES usuarios(id),            -- clienta (null = mostrador)
  ADD COLUMN IF NOT EXISTS personal_cliente_id uuid REFERENCES usuarios(id),   -- venta a un trabajador
  ADD COLUMN IF NOT EXISTS subtotal numeric(10,2),
  ADD COLUMN IF NOT EXISTS descuento_tipo text CHECK (descuento_tipo IN ('monto','porcentaje')),
  ADD COLUMN IF NOT EXISTS descuento_valor numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS descuento numeric(10,2) NOT NULL DEFAULT 0 CHECK (descuento >= 0),
  ADD COLUMN IF NOT EXISTS propinas numeric(10,2) NOT NULL DEFAULT 0 CHECK (propinas >= 0),
  ADD COLUMN IF NOT EXISTS vuelto numeric(10,2) NOT NULL DEFAULT 0 CHECK (vuelto >= 0),
  ADD COLUMN IF NOT EXISTS vale_monto numeric(10,2) NOT NULL DEFAULT 0 CHECK (vale_monto >= 0),
  ADD COLUMN IF NOT EXISTS vale_personal_id uuid REFERENCES usuarios(id),
  ADD COLUMN IF NOT EXISTS notas text,
  ADD COLUMN IF NOT EXISTS puntos_ganados integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS puntos_canjeados integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS anulada_en timestamptz,
  ADD COLUMN IF NOT EXISTS anulada_por uuid REFERENCES usuarios(id),
  ADD COLUMN IF NOT EXISTS motivo_anulacion text;

UPDATE ventas SET subtotal = total WHERE subtotal IS NULL;

ALTER TABLE ventas DROP CONSTRAINT IF EXISTS ventas_metodo_pago_check;
ALTER TABLE ventas ADD CONSTRAINT ventas_metodo_pago_check CHECK (metodo_pago IN
  ('efectivo','yape','plin','tarjeta','transferencia','puntos','dolar','mercadopago','mixto'));

-- Una cita se atiende una sola vez, pero una venta anulada libera la cita
ALTER TABLE ventas DROP CONSTRAINT IF EXISTS ventas_cita_id_key;
DROP INDEX IF EXISTS ux_ventas_cita_activa;
CREATE UNIQUE INDEX ux_ventas_cita_activa ON ventas (cita_id) WHERE estado <> 'anulada';

-- Correlativo de las ventas que ya existían (por sede, en orden de fecha)
UPDATE ventas v SET numero = r.n
FROM (SELECT id, row_number() OVER (PARTITION BY sede_id ORDER BY creado_en, id) AS n
      FROM ventas WHERE numero IS NULL) r
WHERE v.id = r.id;
UPDATE ventas v SET correlativo = COALESCE(s.serie, 'V') || '-' || lpad(v.numero::text, 6, '0')
FROM sedes s WHERE s.id = v.sede_id AND v.correlativo IS NULL;
INSERT INTO ventas_correlativos (sede_id, ultimo)
SELECT sede_id, max(numero) FROM ventas GROUP BY sede_id;
CREATE UNIQUE INDEX IF NOT EXISTS ux_ventas_numero ON ventas (sede_id, numero);
CREATE INDEX IF NOT EXISTS idx_ventas_estado ON ventas (estado, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_ventas_cliente ON ventas (cliente_id);

-- Cada venta nueva recibe su número (sin huecos: el contador se bloquea hasta el COMMIT)
CREATE OR REPLACE FUNCTION asignar_correlativo_venta() RETURNS trigger AS $$
DECLARE n integer; s text;
BEGIN
  IF NEW.numero IS NULL THEN
    INSERT INTO ventas_correlativos (sede_id, ultimo) VALUES (NEW.sede_id, 1)
    ON CONFLICT (sede_id) DO UPDATE SET ultimo = ventas_correlativos.ultimo + 1
    RETURNING ultimo INTO n;
    NEW.numero := n;
  END IF;
  SELECT COALESCE(serie, 'V') INTO s FROM sedes WHERE id = NEW.sede_id;
  NEW.correlativo := s || '-' || lpad(NEW.numero::text, 6, '0');
  IF NEW.subtotal IS NULL THEN NEW.subtotal := NEW.total; END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_correlativo_venta ON ventas;
CREATE TRIGGER trg_correlativo_venta BEFORE INSERT ON ventas
  FOR EACH ROW EXECUTE FUNCTION asignar_correlativo_venta();

-- Ítems: quién atendió (producción y comisión) y si el precio era de oferta
ALTER TABLE venta_items
  ADD COLUMN IF NOT EXISTS estilista_id uuid REFERENCES usuarios(id),
  ADD COLUMN IF NOT EXISTS es_oferta boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cita_servicio_id uuid;
CREATE INDEX IF NOT EXISTS idx_venta_items_estilista ON venta_items (estilista_id);

-- Pagos múltiples de una venta (monto = lo aplicado; recibido = lo entregado, para el vuelto)
CREATE TABLE venta_pagos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venta_id    uuid NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
  metodo      text NOT NULL CHECK (metodo IN ('efectivo','yape','plin','tarjeta','transferencia','puntos','dolar','mercadopago')),
  monto       numeric(10,2) NOT NULL CHECK (monto > 0),
  recibido    numeric(10,2),
  referencia  text,
  creado_en   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_venta_pagos_venta ON venta_pagos (venta_id);

-- Propina: monto y a quién va
CREATE TABLE venta_propinas (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venta_id     uuid NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
  personal_id  uuid NOT NULL REFERENCES usuarios(id),
  monto        numeric(10,2) NOT NULL CHECK (monto > 0)
);
CREATE INDEX idx_venta_propinas_venta ON venta_propinas (venta_id);

-- Cobros por pasarela (Mercado Pago o simulada) de una venta pendiente
CREATE TABLE venta_cobros (
  id              uuid PRIMARY KEY,
  venta_id        uuid NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
  monto           numeric(10,2) NOT NULL CHECK (monto > 0),
  proveedor       text NOT NULL,
  estado          text NOT NULL CHECK (estado IN ('pendiente','aprobado','rechazado')),
  id_proveedor    text,
  creado_por      uuid REFERENCES usuarios(id),
  creado_en       timestamptz NOT NULL DEFAULT now(),
  actualizado_en  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_venta_cobros_venta ON venta_cobros (venta_id);

-- Las ventas que ya existían quedan con su pago único
INSERT INTO venta_pagos (venta_id, metodo, monto, recibido, creado_en)
SELECT v.id, v.metodo_pago, v.total - v.adelanto, v.total - v.adelanto, v.creado_en
FROM ventas v
WHERE v.total - v.adelanto > 0 AND v.metodo_pago <> 'mixto'
  AND NOT EXISTS (SELECT 1 FROM venta_pagos p WHERE p.venta_id = v.id);

-- ---------- Asistencia: una marca por trabajador y día (hora de Lima)
CREATE TABLE asistencia (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  personal_id       uuid NOT NULL REFERENCES usuarios(id),
  sede_id           uuid NOT NULL REFERENCES sedes(id),
  fecha             date NOT NULL,
  entrada           time,
  salida            time,
  tardanza_min      integer NOT NULL DEFAULT 0 CHECK (tardanza_min >= 0),
  horas_programadas numeric(5,2) NOT NULL DEFAULT 0,
  horas_trabajadas  numeric(5,2) NOT NULL DEFAULT 0,
  horas_extra       numeric(5,2) NOT NULL DEFAULT 0,
  observacion       text,
  creado_por        uuid REFERENCES usuarios(id),
  creado_en         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (personal_id, fecha)
);
CREATE INDEX idx_asistencia_sede_fecha ON asistencia (sede_id, fecha);

-- =============================================================
-- Datos de prueba
-- =============================================================

-- Clientas: bono inicial de 200 puntos al registrarse
INSERT INTO puntos_movimientos (cliente_id, tipo, puntos, detalle, creado_en)
SELECT id, 'bono', 200, 'Bono de bienvenida', now() - interval '30 days'
FROM usuarios WHERE rol = 'CLIENTE' AND id IN
  ('33333333-1111-4111-8111-000000000007', '33333333-1111-4111-8111-000000000008');

-- Ventas de demostración (se crean una sola vez)
DO $$
DECLARE
  surco  constant uuid := '11111111-1111-4111-8111-000000000001';
  sborja constant uuid := '11111111-1111-4111-8111-000000000002';
  maribel constant uuid := '33333333-1111-4111-8111-000000000003';
  esther  constant uuid := '33333333-1111-4111-8111-000000000004';
  maria   constant uuid := '33333333-1111-4111-8111-000000000005';
  linda   constant uuid := '33333333-1111-4111-8111-000000000002';
  jorge   constant uuid := '33333333-1111-4111-8111-000000000009';
  ana     constant uuid := '33333333-1111-4111-8111-000000000007';
  bea     constant uuid := '33333333-1111-4111-8111-000000000008';
  corte   constant uuid := '44444444-1111-4111-8111-000000000001';
  cepillado constant uuid := '44444444-1111-4111-8111-000000000002';
  tinte   constant uuid := '44444444-1111-4111-8111-000000000003';
  balayage constant uuid := '44444444-1111-4111-8111-000000000004';
  manicure constant uuid := '44444444-1111-4111-8111-000000000006';
  shampoo constant uuid := '55555555-1111-4111-8111-000000000001';
BEGIN
  IF EXISTS (SELECT 1 FROM ventas WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001') THEN RETURN; END IF;

  -- V1: Ana, corte + cepillado, propina a Esther, efectivo + yape
  INSERT INTO ventas (id, sede_id, cajero_id, cliente_id, metodo_pago, subtotal, total, propinas, estado, puntos_ganados, creado_en)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000001', surco, maribel, ana, 'mixto', 70, 75, 5, 'finalizada', 700, now() - interval '3 days');
  INSERT INTO venta_items (venta_id, tipo, servicio_id, descripcion, cantidad, precio_unitario, subtotal, estilista_id) VALUES
    ('aaaaaaaa-0000-4000-8000-000000000001', 'servicio', corte, 'Corte Dama', 1, 40, 40, esther),
    ('aaaaaaaa-0000-4000-8000-000000000001', 'servicio', cepillado, 'Cepillado', 1, 30, 30, esther);
  INSERT INTO venta_propinas (venta_id, personal_id, monto) VALUES ('aaaaaaaa-0000-4000-8000-000000000001', esther, 5);
  INSERT INTO venta_pagos (venta_id, metodo, monto, recibido, creado_en) VALUES
    ('aaaaaaaa-0000-4000-8000-000000000001', 'efectivo', 50, 50, now() - interval '3 days'),
    ('aaaaaaaa-0000-4000-8000-000000000001', 'yape', 25, 25, now() - interval '3 days');
  INSERT INTO puntos_movimientos (cliente_id, venta_id, tipo, puntos, detalle, creado_en)
  VALUES (ana, 'aaaaaaaa-0000-4000-8000-000000000001', 'acumulado', 700, 'Venta A-' || 'demo', now() - interval '3 days');

  -- V2: Ana, producto + corte, 10 % de descuento, paga con puntos (800 pts = S/ 8) + tarjeta
  INSERT INTO ventas (id, sede_id, cajero_id, cliente_id, metodo_pago, subtotal, descuento_tipo, descuento_valor, descuento, total, estado, puntos_ganados, puntos_canjeados, creado_en)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000002', surco, maribel, ana, 'mixto', 95, 'porcentaje', 10, 9.50, 85.50, 'finalizada', 523, 800, now() - interval '1 day');
  INSERT INTO venta_items (venta_id, tipo, servicio_id, producto_id, descripcion, cantidad, precio_unitario, subtotal, estilista_id) VALUES
    ('aaaaaaaa-0000-4000-8000-000000000002', 'producto', NULL, shampoo, 'Shampoo Argan Oil 400 ml - Hanna Caball', 1, 55, 55, esther),
    ('aaaaaaaa-0000-4000-8000-000000000002', 'servicio', corte, NULL, 'Corte Dama', 1, 40, 40, esther);
  INSERT INTO venta_pagos (venta_id, metodo, monto, recibido, creado_en) VALUES
    ('aaaaaaaa-0000-4000-8000-000000000002', 'puntos', 8, 8, now() - interval '1 day'),
    ('aaaaaaaa-0000-4000-8000-000000000002', 'tarjeta', 77.50, 77.50, now() - interval '1 day');
  INSERT INTO puntos_movimientos (cliente_id, venta_id, tipo, puntos, detalle, creado_en) VALUES
    (ana, 'aaaaaaaa-0000-4000-8000-000000000002', 'canje', -800, 'Canje en venta', now() - interval '1 day'),
    (ana, 'aaaaaaaa-0000-4000-8000-000000000002', 'acumulado', 523, 'Puntos por la venta', now() - interval '1 day');

  -- V3: Beatriz, tinte, Yape
  INSERT INTO ventas (id, sede_id, cajero_id, cliente_id, metodo_pago, subtotal, total, estado, puntos_ganados, creado_en)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000003', surco, maribel, bea, 'yape', 75, 75, 'finalizada', 750, now() - interval '4 days');
  INSERT INTO venta_items (venta_id, tipo, servicio_id, descripcion, cantidad, precio_unitario, subtotal, estilista_id)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000003', 'servicio', tinte, 'Tinte con Amonio - Crecimiento', 1, 75, 75, esther);
  INSERT INTO venta_pagos (venta_id, metodo, monto, recibido, creado_en)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000003', 'yape', 75, 75, now() - interval '4 days');
  INSERT INTO puntos_movimientos (cliente_id, venta_id, tipo, puntos, detalle, creado_en)
  VALUES (bea, 'aaaaaaaa-0000-4000-8000-000000000003', 'acumulado', 750, 'Puntos por la venta', now() - interval '4 days');

  -- V4: venta a una trabajadora (Maribel), efectivo con vuelto y un vale de caja
  INSERT INTO ventas (id, sede_id, cajero_id, personal_cliente_id, metodo_pago, subtotal, total, vuelto, vale_monto, vale_personal_id, notas, estado, creado_en)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000004', surco, linda, maribel, 'efectivo', 45, 45, 5, 30, maribel, 'Vale de movilidad', 'finalizada', now() - interval '2 days');
  INSERT INTO venta_items (venta_id, tipo, servicio_id, descripcion, cantidad, precio_unitario, subtotal, estilista_id, es_oferta)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000004', 'servicio', manicure, 'Manicure Gel OPI', 1, 45, 45, esther, true);
  INSERT INTO venta_pagos (venta_id, metodo, monto, recibido, creado_en)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000004', 'efectivo', 45, 50, now() - interval '2 days');

  -- V5: venta anulada
  INSERT INTO ventas (id, sede_id, cajero_id, metodo_pago, subtotal, total, estado, anulada_en, anulada_por, motivo_anulacion, creado_en)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000005', surco, maribel, 'efectivo', 40, 40, 'anulada', now() - interval '5 days' + interval '1 hour', linda, 'Error al digitar el servicio', now() - interval '5 days');
  INSERT INTO venta_items (venta_id, tipo, servicio_id, descripcion, cantidad, precio_unitario, subtotal, estilista_id)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000005', 'servicio', corte, 'Corte Dama', 1, 40, 40, esther);
  INSERT INTO venta_pagos (venta_id, metodo, monto, recibido, creado_en)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000005', 'efectivo', 40, 40, now() - interval '5 days');

  -- V6: San Borja, balayage en oferta con propina, tarjeta + transferencia
  INSERT INTO ventas (id, sede_id, cajero_id, metodo_pago, subtotal, total, propinas, estado, creado_en)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000006', sborja, jorge, 'mixto', 220, 230, 10, 'finalizada', now() - interval '2 days');
  INSERT INTO venta_items (venta_id, tipo, servicio_id, descripcion, cantidad, precio_unitario, subtotal, estilista_id, es_oferta)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000006', 'servicio', balayage, 'Balayage color Miel', 1, 220, 220, maria, true);
  INSERT INTO venta_propinas (venta_id, personal_id, monto) VALUES ('aaaaaaaa-0000-4000-8000-000000000006', maria, 10);
  INSERT INTO venta_pagos (venta_id, metodo, monto, recibido, creado_en) VALUES
    ('aaaaaaaa-0000-4000-8000-000000000006', 'tarjeta', 120, 120, now() - interval '2 days'),
    ('aaaaaaaa-0000-4000-8000-000000000006', 'transferencia', 110, 110, now() - interval '2 days');

  -- V7: una venta pendiente de cobro (hoy)
  INSERT INTO ventas (id, sede_id, cajero_id, cliente_id, metodo_pago, subtotal, total, estado)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000007', surco, maribel, bea, 'efectivo', 30, 30, 'pendiente');
  INSERT INTO venta_items (venta_id, tipo, servicio_id, descripcion, cantidad, precio_unitario, subtotal, estilista_id)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000007', 'servicio', cepillado, 'Cepillado', 1, 30, 30, esther);
END $$;

-- Asistencia de las últimas 2 semanas: llegadas puntuales, algunas tardanzas y salidas tardías (horas extra)
INSERT INTO asistencia (personal_id, sede_id, fecha, entrada, salida, tardanza_min, horas_programadas, horas_trabajadas, horas_extra, observacion)
SELECT x.id, x.sede_id, x.dia, x.entrada, x.salida,
       GREATEST(EXTRACT(EPOCH FROM (x.entrada - x.h_ent)) / 60, 0)::int,
       x.prog,
       GREATEST(ROUND((EXTRACT(EPOCH FROM (x.salida - GREATEST(x.entrada, x.h_ent))) / 3600 - 1)::numeric, 2), 0),
       GREATEST(ROUND((EXTRACT(EPOCH FROM (x.salida - GREATEST(x.entrada, x.h_ent))) / 3600 - 1 - x.prog)::numeric, 2), 0),
       CASE WHEN x.n % 5 = 0 THEN 'Llegó tarde' WHEN x.n % 4 = 0 THEN 'Se quedó a terminar una clienta' END
FROM (
  SELECT u.id, u.sede_id, d.dia::date AS dia, d.n,
         u.hora_entrada AS h_ent,
         -- llega 5 min antes, o 6 / 18 min tarde algunos días
         u.hora_entrada + (CASE WHEN d.n % 5 = 0 THEN 18 WHEN d.n % 7 = 0 THEN 6 ELSE -5 END) * interval '1 minute' AS entrada,
         -- sale a su hora, o 90 min más tarde algunos días
         u.hora_salida + (CASE WHEN d.n % 4 = 0 THEN 90 ELSE 0 END) * interval '1 minute' AS salida,
         ROUND((EXTRACT(EPOCH FROM (u.hora_salida - u.hora_entrada)) / 3600 - 1)::numeric, 2) AS prog
  FROM usuarios u
  CROSS JOIN LATERAL (SELECT g AS dia, row_number() OVER (ORDER BY g) AS n
                      FROM generate_series(current_date - 14, current_date - 1, interval '1 day') g) d
  WHERE u.rol <> 'CLIENTE' AND u.sede_id IS NOT NULL AND u.eliminado_en IS NULL
    AND EXTRACT(DOW FROM d.dia) <> u.dia_descanso
) x
ON CONFLICT (personal_id, fecha) DO NOTHING;
