-- =============================================================
-- AnyColor Salón · Datos de prueba
-- Clave de TODOS los usuarios de prueba: AnyColor2026
-- =============================================================
INSERT INTO sedes (id, nombre, direccion) VALUES
  ('11111111-1111-4111-8111-000000000001', 'AnyColor Centro',   'Jr. 28 de Julio 145, Ayacucho'),
  ('11111111-1111-4111-8111-000000000002', 'AnyColor San Juan', 'Av. Independencia 820, Ayacucho');

INSERT INTO sillones (id, sede_id, nombre) VALUES
  ('22222222-1111-4111-8111-000000000001', '11111111-1111-4111-8111-000000000001', 'Sillón 1'),
  ('22222222-1111-4111-8111-000000000002', '11111111-1111-4111-8111-000000000001', 'Sillón 2'),
  ('22222222-1111-4111-8111-000000000003', '11111111-1111-4111-8111-000000000002', 'Sillón 1');

INSERT INTO usuarios (id, nombre, email, hash_clave, rol, sede_id, sillon_id, telefono, porcentaje_comision) VALUES
  ('33333333-1111-4111-8111-000000000001', 'Rosa Quispe',    'superadmin@anycolor.pe', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'SUPER_ADMIN', NULL, NULL, '966111111', 0),
  ('33333333-1111-4111-8111-000000000002', 'Luis Ramos',     'admin.centro@anycolor.pe', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'ADMIN_SEDE', '11111111-1111-4111-8111-000000000001', NULL, '966222222', 0),
  ('33333333-1111-4111-8111-000000000003', 'Elena Huamán',   'cajero.centro@anycolor.pe', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'CAJERO', '11111111-1111-4111-8111-000000000001', NULL, '966333333', 0),
  ('33333333-1111-4111-8111-000000000004', 'Carla Mendoza',  'carla@anycolor.pe', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'ESTILISTA', '11111111-1111-4111-8111-000000000001', '22222222-1111-4111-8111-000000000001', '966444444', 30),
  ('33333333-1111-4111-8111-000000000005', 'Diana Pariona',  'diana@anycolor.pe', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'ESTILISTA', '11111111-1111-4111-8111-000000000001', '22222222-1111-4111-8111-000000000002', '966555555', 30),
  ('33333333-1111-4111-8111-000000000006', 'Marco Tito',     'marco@anycolor.pe', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'ESTILISTA', '11111111-1111-4111-8111-000000000002', '22222222-1111-4111-8111-000000000003', '966666666', 25),
  ('33333333-1111-4111-8111-000000000007', 'Ana Gutiérrez',  'ana@correo.com', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'CLIENTE', NULL, NULL, '987000001', 0),
  ('33333333-1111-4111-8111-000000000008', 'Beatriz Soto',   'bea@correo.com', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'CLIENTE', NULL, NULL, '987000002', 0);

INSERT INTO servicios (id, nombre, categoria, duracion_min, precio) VALUES
  ('44444444-1111-4111-8111-000000000001', 'Corte de cabello', 'Cabello', 45, 35.00),
  ('44444444-1111-4111-8111-000000000002', 'Tinte completo',   'Color',  120, 150.00),
  ('44444444-1111-4111-8111-000000000003', 'Peinado',          'Cabello', 60, 50.00),
  ('44444444-1111-4111-8111-000000000004', 'Manicure',         'Uñas',    40, 25.00);

INSERT INTO servicio_estilista (servicio_id, estilista_id) VALUES
  ('44444444-1111-4111-8111-000000000001', '33333333-1111-4111-8111-000000000004'),
  ('44444444-1111-4111-8111-000000000001', '33333333-1111-4111-8111-000000000005'),
  ('44444444-1111-4111-8111-000000000001', '33333333-1111-4111-8111-000000000006'),
  ('44444444-1111-4111-8111-000000000002', '33333333-1111-4111-8111-000000000004'),
  ('44444444-1111-4111-8111-000000000003', '33333333-1111-4111-8111-000000000005'),
  ('44444444-1111-4111-8111-000000000004', '33333333-1111-4111-8111-000000000005'),
  ('44444444-1111-4111-8111-000000000004', '33333333-1111-4111-8111-000000000006');

-- ---------- Sprint 3: productos, inventario por sede y ventas de ejemplo
INSERT INTO productos (id, nombre, categoria, precio, descripcion) VALUES
  ('55555555-1111-4111-8111-000000000001', 'Shampoo reparador 500 ml',      'Cuidado capilar', 38.00, 'Para cabello dañado por tintes'),
  ('55555555-1111-4111-8111-000000000002', 'Acondicionador hidratante 500 ml', 'Cuidado capilar', 36.00, 'Hidratación profunda diaria'),
  ('55555555-1111-4111-8111-000000000003', 'Tinte profesional 60 g',        'Color',           22.00, 'Tinte permanente, varios tonos'),
  ('55555555-1111-4111-8111-000000000004', 'Tratamiento de keratina 250 ml', 'Tratamientos',   95.00, 'Alisado y brillo duradero'),
  ('55555555-1111-4111-8111-000000000005', 'Esmalte de uñas',               'Uñas',            12.00, 'Colores de temporada'),
  ('55555555-1111-4111-8111-000000000006', 'Cera para peinar',              'Estilizado',      28.00, 'Fijación media, acabado mate'),
  ('55555555-1111-4111-8111-000000000007', 'Mascarilla nutritiva 300 g',    'Tratamientos',    45.00, 'Nutrición intensiva semanal'),
  ('55555555-1111-4111-8111-000000000008', 'Protector térmico en spray',    'Estilizado',      32.00, 'Protege del calor de la plancha');

-- Algunos productos quedan con stock bajo (stock <= stock_minimo) para que salgan las alertas
INSERT INTO inventario (sede_id, producto_id, stock, stock_minimo) VALUES
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000001', 24, 6),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000002', 18, 6),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000003', 3, 10),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000004', 12, 3),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000005', 40, 10),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000006', 2, 5),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000007', 15, 4),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000008', 20, 5),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000001', 14, 6),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000002', 4, 6),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000003', 25, 10),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000004', 8, 3),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000005', 30, 10),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000006', 10, 5),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000007', 9, 4),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000008', 11, 5);

-- Ventas de los últimos 7 días en ambas sedes (fechas relativas a hoy, para que el dashboard tenga gráficos).
-- La sede Centro la atiende la cajera; la sede San Juan, el super admin (no tiene cajero propio).
DO $$
DECLARE
  d int;
  n int;
  sede uuid;
  cajero uuid;
  venta uuid;
  momento timestamptz;
  metodos text[] := ARRAY['efectivo','tarjeta','yape'];
  serv uuid[] := ARRAY['44444444-1111-4111-8111-000000000001','44444444-1111-4111-8111-000000000002','44444444-1111-4111-8111-000000000003','44444444-1111-4111-8111-000000000004']::uuid[];
  prod uuid[] := ARRAY['55555555-1111-4111-8111-000000000001','55555555-1111-4111-8111-000000000005','55555555-1111-4111-8111-000000000006','55555555-1111-4111-8111-000000000008']::uuid[];
  s uuid;
  p uuid;
BEGIN
  FOR d IN 0..6 LOOP
    FOR n IN 1..3 LOOP
      FOR i IN 1..2 LOOP
        IF i = 1 THEN
          sede := '11111111-1111-4111-8111-000000000001';
          cajero := '33333333-1111-4111-8111-000000000003';
        ELSE
          sede := '11111111-1111-4111-8111-000000000002';
          cajero := '33333333-1111-4111-8111-000000000001';
        END IF;
        venta := gen_random_uuid();
        momento := (date_trunc('day', now() AT TIME ZONE 'America/Lima') AT TIME ZONE 'America/Lima') - make_interval(days => d) + make_interval(hours => 9 + n * 2, mins => (d * 7 + n * 11) % 50);
        IF momento > now() THEN momento := now() - interval '1 minute' * (n + i); END IF;
        s := serv[1 + (d + n + i) % 4];
        p := prod[1 + (d * 2 + n + i) % 4];
        INSERT INTO ventas (id, sede_id, cajero_id, metodo_pago, total, creado_en)
        VALUES (venta, sede, cajero, metodos[1 + (d + n + i) % 3], 0, momento);
        INSERT INTO venta_items (venta_id, tipo, servicio_id, descripcion, cantidad, precio_unitario, subtotal)
          SELECT venta, 'servicio', id, nombre, 1, precio, precio FROM servicios WHERE id = s;
        IF n <> 2 THEN
          INSERT INTO venta_items (venta_id, tipo, producto_id, descripcion, cantidad, precio_unitario, subtotal)
            SELECT venta, 'producto', id, nombre, 1 + n % 2, precio, precio * (1 + n % 2) FROM productos WHERE id = p;
        END IF;
        UPDATE ventas SET total = (SELECT sum(subtotal) FROM venta_items WHERE venta_id = venta) WHERE id = venta;
      END LOOP;
    END LOOP;
  END LOOP;
END $$;

-- Bitácora inicial (las ventas de ejemplo no pasan por la API, así que se anota una entrada de arranque)
INSERT INTO auditoria (sede_id, usuario_id, accion, entidad, entidad_id, detalle) VALUES
  ('11111111-1111-4111-8111-000000000001', '33333333-1111-4111-8111-000000000002', 'inventario.movimiento', 'producto', '55555555-1111-4111-8111-000000000001', '{"cantidad": 24, "motivo": "Stock inicial"}');
