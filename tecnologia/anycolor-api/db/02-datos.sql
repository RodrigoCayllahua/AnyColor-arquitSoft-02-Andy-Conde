-- =============================================================
-- AnyColor Salón · Datos iniciales
-- Sede Surco: datos reales. Sedes San Borja y Miraflores: de demostración.
-- Clave de TODAS las cuentas: AnyColor2026
-- =============================================================
INSERT INTO sedes (id, nombre, direccion, distrito, maps_url, telefono) VALUES
  ('11111111-1111-4111-8111-000000000001', 'AnyColor Surco', 'Av. Primavera 1771', 'Santiago de Surco', 'https://maps.app.goo.gl/MjjH5wgse7KtDUEg7', '991 441 340'),
  ('11111111-1111-4111-8111-000000000002', 'AnyColor San Borja', 'Av. Aviación 2840', 'San Borja', 'https://www.google.com/maps/search/?api=1&query=Av.%20Aviaci%C3%B3n%202840%2C%20San%20Borja%2C%20Lima', NULL),
  ('11111111-1111-4111-8111-000000000003', 'AnyColor Miraflores', 'Av. Benavides 1180', 'Miraflores', 'https://www.google.com/maps/search/?api=1&query=Av.%20Benavides%201180%2C%20Miraflores%2C%20Lima', NULL);

-- Dos sillones por sede
INSERT INTO sillones (id, sede_id, nombre) VALUES
  ('22222222-1111-4111-8111-000000000001', '11111111-1111-4111-8111-000000000001', 'Sillón 1'),
  ('22222222-1111-4111-8111-000000000002', '11111111-1111-4111-8111-000000000001', 'Sillón 2'),
  ('22222222-1111-4111-8111-000000000003', '11111111-1111-4111-8111-000000000002', 'Sillón 1'),
  ('22222222-1111-4111-8111-000000000004', '11111111-1111-4111-8111-000000000002', 'Sillón 2'),
  ('22222222-1111-4111-8111-000000000005', '11111111-1111-4111-8111-000000000003', 'Sillón 1'),
  ('22222222-1111-4111-8111-000000000006', '11111111-1111-4111-8111-000000000003', 'Sillón 2');

INSERT INTO usuarios (id, nombre, email, hash_clave, rol, sede_id, sillon_id, telefono, porcentaje_comision) VALUES
  ('33333333-1111-4111-8111-000000000001', 'Anita C.', 'anita@anycolor.pe', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'SUPER_ADMIN', NULL, NULL, NULL, 0),
  ('33333333-1111-4111-8111-000000000002', 'Linda C.', 'linda@anycolor.pe', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'ADMIN_SEDE', '11111111-1111-4111-8111-000000000001', NULL, NULL, 0),
  ('33333333-1111-4111-8111-000000000003', 'Maribel P.', 'maribel@anycolor.pe', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'CAJERO', '11111111-1111-4111-8111-000000000001', NULL, NULL, 0),
  ('33333333-1111-4111-8111-000000000004', 'Esther C.', 'esther@anycolor.pe', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'ESTILISTA', '11111111-1111-4111-8111-000000000001', '22222222-1111-4111-8111-000000000001', NULL, 30),
  ('33333333-1111-4111-8111-000000000005', 'María D.', 'maria@anycolor.pe', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'ESTILISTA', '11111111-1111-4111-8111-000000000002', '22222222-1111-4111-8111-000000000003', NULL, 30),
  ('33333333-1111-4111-8111-000000000006', 'Isabel G.', 'isabel@anycolor.pe', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'ESTILISTA', '11111111-1111-4111-8111-000000000003', '22222222-1111-4111-8111-000000000005', NULL, 30),
  ('33333333-1111-4111-8111-000000000009', 'Jorge R.', 'jorge@anycolor.pe', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'ADMIN_SEDE', '11111111-1111-4111-8111-000000000002', NULL, NULL, 0),
  ('33333333-1111-4111-8111-000000000007', 'Ana Gutiérrez', 'ana@correo.com', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'CLIENTE', NULL, NULL, '987000001', 0),
  ('33333333-1111-4111-8111-000000000008', 'Beatriz Soto', 'bea@correo.com', '$2b$10$zM7M69IoPAs8MegtRkg5NeLeE8RI.lOHZQlRybyWZWaxNvxIReyai', 'CLIENTE', NULL, NULL, '987000002', 0);

INSERT INTO servicios (id, nombre, categoria, duracion_min, precio, precio_oferta, destacado, descripcion) VALUES
  ('44444444-1111-4111-8111-000000000001', 'Corte Dama', 'Corte', 30, 40.00, NULL, true, 'Corte a tu medida, con lavado y secado incluidos.'),
  ('44444444-1111-4111-8111-000000000002', 'Cepillado', 'Peinado', 45, 30.00, NULL, true, 'Cabello liso, suave y con volumen para lucir todo el día.'),
  ('44444444-1111-4111-8111-000000000003', 'Tinte con Amonio - Crecimiento', 'Coloración', 120, 75.00, NULL, false, 'Retoque de raíz con tinte profesional de cobertura total.'),
  ('44444444-1111-4111-8111-000000000004', 'Balayage color Miel', 'Mecha', 240, 250.00, 220.00, true, 'Iluminación degradada en tonos miel con efecto natural.'),
  ('44444444-1111-4111-8111-000000000005', 'Queratina Crema', 'Alisado & Laciados', 180, 250.00, 215.00, true, 'Alisado con queratina que controla el frizz y da brillo.'),
  ('44444444-1111-4111-8111-000000000006', 'Manicure Gel OPI', 'Manicura', 60, 50.00, 45.00, true, 'Esmaltado en gel OPI de larga duración con uñas cuidadas.'),
  ('44444444-1111-4111-8111-000000000007', 'Pedicure normal NL OPI', 'Pedicura', 60, 40.00, NULL, false, 'Limpieza, cuidado de cutículas y esmaltado Nail Lacquer OPI.'),
  ('44444444-1111-4111-8111-000000000008', 'Botox Capilar Básico', 'Tratamientos Capilares', 90, 100.00, NULL, true, 'Tratamiento reconstructor que devuelve suavidad e hidratación.'),
  ('44444444-1111-4111-8111-000000000009', 'Depilación Ceja', 'Depilación', 30, 15.00, NULL, false, 'Diseño y depilación de cejas con cera.'),
  ('44444444-1111-4111-8111-000000000010', 'Peinado para Eventos', 'Peinado', 60, 70.00, NULL, false, 'Peinado para bodas, fiestas y ocasiones especiales.');

-- Las tres estilistas pueden hacer todos los servicios, así cada sede atiende todo el catálogo
INSERT INTO servicio_estilista (servicio_id, estilista_id)
SELECT s.id, u.id FROM servicios s CROSS JOIN usuarios u WHERE u.rol = 'ESTILISTA';

-- ---------- Productos de venta (precios reales del salón) e inventario por sede
INSERT INTO productos (id, nombre, categoria, precio, descripcion) VALUES
  ('55555555-1111-4111-8111-000000000001', 'Shampoo Argan Oil 400 ml - Hanna Caball', 'Cuidado capilar', 55.00, 'Limpieza suave con aceite de argán para cabello seco.'),
  ('55555555-1111-4111-8111-000000000002', 'Acondicionador Keratina y Biotina 400 ml - Hanna Caball', 'Cuidado capilar', 55.00, 'Fortalece y suaviza el cabello debilitado.'),
  ('55555555-1111-4111-8111-000000000003', 'Mascarilla Vitamina C 400 g - Hanna Caball', 'Tratamientos', 75.00, 'Mascarilla de brillo y vitalidad para cabello teñido.'),
  ('55555555-1111-4111-8111-000000000004', 'Ampolla Essential Oil azul - Alfaparf', 'Tratamientos', 25.00, 'Ampolla de aceites esenciales para nutrir y dar brillo.'),
  ('55555555-1111-4111-8111-000000000005', 'Esmalte OPI NLH22 Funny Bunny', 'Uñas', 48.00, 'Esmalte Nail Lacquer OPI de color intenso.'),
  ('55555555-1111-4111-8111-000000000006', 'Infinite Shine Top Coat - OPI', 'Uñas', 72.00, 'Brillo tipo gel y mayor duración del esmaltado.'),
  ('55555555-1111-4111-8111-000000000007', 'Nature Strong Base Coat - OPI', 'Uñas', 50.00, 'Base fortalecedora para uñas frágiles.'),
  ('55555555-1111-4111-8111-000000000008', 'Base fortalecedora Ajo y Limón - Masglo', 'Uñas', 18.00, 'Base que ayuda a endurecer la uña natural.'),
  ('55555555-1111-4111-8111-000000000009', 'Mascarilla Blumax 400 ml - Italian Max', 'Tratamientos', 100.00, 'Mantiene el color rubio y neutraliza tonos amarillos.'),
  ('55555555-1111-4111-8111-000000000010', 'Shampoo Gold Extreme 500 ml - Italian Max', 'Cuidado capilar', 100.00, 'Shampoo nutritivo para cabello opaco y maltratado.'),
  ('55555555-1111-4111-8111-000000000011', 'Óleo de Argán 60 ml - Italian Max', 'Estilizado', 75.00, 'Aceite para sellar puntas y dar brillo sin peso.'),
  ('55555555-1111-4111-8111-000000000012', 'Bain Riche Chroma Absolu 250 ml - Kérastase', 'Cuidado capilar', 135.00, 'Shampoo para proteger el color del cabello teñido.'),
  ('55555555-1111-4111-8111-000000000013', 'Elixir Ultime L''Huile Originale - Kérastase', 'Tratamientos', 225.00, 'Aceite de lujo con brillo y nutrición intensa.'),
  ('55555555-1111-4111-8111-000000000014', 'Thermic 250 ml - Lanosterin', 'Estilizado', 25.00, 'Protector térmico para plancha y secador.'),
  ('55555555-1111-4111-8111-000000000015', 'Bifásico Anti Frizz 250 ml - Lanosterin', 'Estilizado', 32.00, 'Controla el frizz y facilita el desenredado.'),
  ('55555555-1111-4111-8111-000000000016', 'Laca Recamier 250 ml - Revlon', 'Estilizado', 28.00, 'Fijación fuerte y duradera para peinados.');

-- Algunos productos quedan con stock bajo (stock <= stock_minimo) para que salgan las alertas
INSERT INTO inventario (sede_id, producto_id, stock, stock_minimo) VALUES
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000001', 40, 6),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000001', 18, 6),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000001', 14, 6),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000002', 16, 6),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000002', 10, 6),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000002', 12, 6),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000003', 8, 3),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000003', 2, 3),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000003', 7, 3),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000004', 12, 6),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000004', 12, 6),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000004', 3, 6),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000005', 30, 5),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000005', 12, 5),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000005', 14, 5),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000006', 6, 3),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000006', 5, 3),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000006', 8, 3),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000007', 9, 3),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000007', 4, 3),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000007', 10, 3),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000008', 2, 5),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000008', 9, 5),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000008', 6, 5),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000009', 7, 3),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000009', 6, 3),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000009', 1, 3),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000010', 9, 3),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000010', 3, 3),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000010', 8, 3),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000011', 10, 3),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000011', 7, 3),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000011', 5, 3),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000012', 5, 3),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000012', 2, 3),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000012', 4, 3),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000013', 1, 2),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000013', 3, 2),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000013', 4, 2),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000014', 14, 5),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000014', 8, 5),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000014', 11, 5),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000015', 11, 5),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000015', 6, 5),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000015', 9, 5),
  ('11111111-1111-4111-8111-000000000001', '55555555-1111-4111-8111-000000000016', 12, 4),
  ('11111111-1111-4111-8111-000000000002', '55555555-1111-4111-8111-000000000016', 9, 4),
  ('11111111-1111-4111-8111-000000000003', '55555555-1111-4111-8111-000000000016', 2, 4);

-- Ventas de los últimos 7 días en las 3 sedes (fechas relativas a hoy, para que el dashboard tenga gráficos).
-- Surco la registra la cajera, San Borja su administrador y Miraflores (sin caja propia) la super admin.
-- El precio de los servicios es el efectivo: la oferta si existe, si no el precio normal.
DO $$
DECLARE
  d int;
  n int;
  i int;
  sede uuid;
  cajero uuid;
  venta uuid;
  momento timestamptz;
  metodos text[] := ARRAY['efectivo','tarjeta','yape'];
  sedes uuid[] := ARRAY['11111111-1111-4111-8111-000000000001','11111111-1111-4111-8111-000000000002','11111111-1111-4111-8111-000000000003']::uuid[];
  cajeros uuid[] := ARRAY['33333333-1111-4111-8111-000000000003','33333333-1111-4111-8111-000000000009','33333333-1111-4111-8111-000000000001']::uuid[];
  serv uuid[] := ARRAY['44444444-1111-4111-8111-000000000001','44444444-1111-4111-8111-000000000002','44444444-1111-4111-8111-000000000003','44444444-1111-4111-8111-000000000006','44444444-1111-4111-8111-000000000008']::uuid[];
  prod uuid[] := ARRAY['55555555-1111-4111-8111-000000000001','55555555-1111-4111-8111-000000000005','55555555-1111-4111-8111-000000000015','55555555-1111-4111-8111-000000000016']::uuid[];
  s uuid;
  p uuid;
BEGIN
  FOR d IN 0..6 LOOP
    FOR n IN 1..3 LOOP
      FOR i IN 1..3 LOOP
        sede := sedes[i];
        cajero := cajeros[i];
        venta := gen_random_uuid();
        momento := (date_trunc('day', now() AT TIME ZONE 'America/Lima') AT TIME ZONE 'America/Lima') - make_interval(days => d) + make_interval(hours => 9 + n * 2, mins => (d * 7 + n * 11 + i * 5) % 50);
        IF momento > now() THEN momento := now() - interval '1 minute' * (n + i); END IF;
        s := serv[1 + (d + n + i) % 5];
        p := prod[1 + (d * 2 + n + i) % 4];
        INSERT INTO ventas (id, sede_id, cajero_id, metodo_pago, total, creado_en)
        VALUES (venta, sede, cajero, metodos[1 + (d + n + i) % 3], 0, momento);
        INSERT INTO venta_items (venta_id, tipo, servicio_id, descripcion, cantidad, precio_unitario, subtotal)
          SELECT venta, 'servicio', id, nombre, 1, COALESCE(precio_oferta, precio), COALESCE(precio_oferta, precio) FROM servicios WHERE id = s;
        IF n <> 2 THEN
          INSERT INTO venta_items (venta_id, tipo, producto_id, descripcion, cantidad, precio_unitario, subtotal)
            SELECT venta, 'producto', id, nombre, 1 + n % 2, precio, precio * (1 + n % 2) FROM productos WHERE id = p;
        END IF;
        UPDATE ventas SET total = (SELECT sum(subtotal) FROM venta_items WHERE venta_id = venta) WHERE id = venta;
      END LOOP;
    END LOOP;
  END LOOP;
END $$;

-- Las ventas de ejemplo no llevan adelanto: lo que falta cobrar es todo el total
UPDATE ventas SET saldo = total;

-- Atención con pago adelantado (Ana, sede Surco, Corte Dama con Esther en el Sillón 1)
-- 1) Cita futura ya pagada, lista para la demo: la clienta muestra el código AC-DEMO01 en caja.
-- 2) Cita pasada ya atendida en caja (corte + shampoo, con el adelanto descontado) para su historial.
INSERT INTO citas (id, sede_id, cliente_id, estilista_id, sillon_id, servicio_id, inicio, fin, estado) VALUES
  ('66666666-1111-4111-8111-000000000001', '11111111-1111-4111-8111-000000000001', '33333333-1111-4111-8111-000000000007',
   '33333333-1111-4111-8111-000000000004', '22222222-1111-4111-8111-000000000001', '44444444-1111-4111-8111-000000000001',
   (date_trunc('day', now() AT TIME ZONE 'America/Lima') + interval '2 days 11 hours') AT TIME ZONE 'America/Lima',
   (date_trunc('day', now() AT TIME ZONE 'America/Lima') + interval '2 days 11 hours 30 minutes') AT TIME ZONE 'America/Lima',
   'confirmada'),
  ('66666666-1111-4111-8111-000000000002', '11111111-1111-4111-8111-000000000001', '33333333-1111-4111-8111-000000000007',
   '33333333-1111-4111-8111-000000000004', '22222222-1111-4111-8111-000000000001', '44444444-1111-4111-8111-000000000001',
   (date_trunc('day', now() AT TIME ZONE 'America/Lima') - interval '3 days' + interval '10 hours') AT TIME ZONE 'America/Lima',
   (date_trunc('day', now() AT TIME ZONE 'America/Lima') - interval '3 days' + interval '10 hours 30 minutes') AT TIME ZONE 'America/Lima',
   'finalizada');

INSERT INTO ventas (id, sede_id, cajero_id, cita_id, metodo_pago, total, adelanto, saldo, creado_en) VALUES
  ('77777777-1111-4111-8111-000000000001', '11111111-1111-4111-8111-000000000001', '33333333-1111-4111-8111-000000000003',
   '66666666-1111-4111-8111-000000000002', 'tarjeta', 95.00, 40.00, 55.00,
   (date_trunc('day', now() AT TIME ZONE 'America/Lima') - interval '3 days' + interval '10 hours 45 minutes') AT TIME ZONE 'America/Lima');
INSERT INTO venta_items (venta_id, tipo, servicio_id, producto_id, descripcion, cantidad, precio_unitario, subtotal) VALUES
  ('77777777-1111-4111-8111-000000000001', 'servicio', '44444444-1111-4111-8111-000000000001', NULL, 'Corte Dama', 1, 40.00, 40.00),
  ('77777777-1111-4111-8111-000000000001', 'producto', NULL, '55555555-1111-4111-8111-000000000001', 'Shampoo Argan Oil 400 ml - Hanna Caball', 1, 55.00, 55.00);

INSERT INTO pagos (id, cita_id, cliente_id, monto, proveedor, estado, id_proveedor, codigo, venta_id) VALUES
  ('88888888-1111-4111-8111-000000000001', '66666666-1111-4111-8111-000000000001', '33333333-1111-4111-8111-000000000007',
   40.00, 'simulado', 'aprobado', 'SIM-DEMO0001', 'AC-DEMO01', NULL),
  ('88888888-1111-4111-8111-000000000002', '66666666-1111-4111-8111-000000000002', '33333333-1111-4111-8111-000000000007',
   40.00, 'simulado', 'aprobado', 'SIM-DEMO0002', 'AC-HIST01', '77777777-1111-4111-8111-000000000001');

-- Bitácora inicial (las ventas de ejemplo no pasan por la API, así que se anota una entrada de arranque)
INSERT INTO auditoria (sede_id, usuario_id, accion, entidad, entidad_id, detalle) VALUES
  ('11111111-1111-4111-8111-000000000001', '33333333-1111-4111-8111-000000000002', 'inventario.movimiento', 'producto', '55555555-1111-4111-8111-000000000001', '{"cantidad": 40, "motivo": "Stock inicial"}');

-- Contenido de la página web: textos iniciales y galería con los archivos estáticos de la web.
-- No se cargan testimonios: los registra la dueña desde el panel.
INSERT INTO contenido_sitio (clave, valor) VALUES
  ('hero_titulo', 'Tu mejor versión, en manos expertas'),
  ('hero_subtitulo', 'Color, mechas, uñas y peinados en Santiago de Surco. Reserva tu cita en línea y elige la hora que te acomode.'),
  ('mensaje_presentacion', 'En AnyColor cuidamos cada detalle para que salgas sintiéndote como tú misma, pero en tu mejor día. Escuchamos lo que quieres, te asesoramos con honestidad y trabajamos con productos de calidad. Te esperamos en nuestra sede de Surco.');

INSERT INTO medios (tipo, categoria, titulo, url, portada_url, mime, orden) VALUES
  ('imagen', 'unas',     'Diseño de uñas 1',  '/resultados/unas-1.jpg',    NULL, 'image/jpeg', 1),
  ('imagen', 'unas',     'Diseño de uñas 2',  '/resultados/unas-2.jpg',    NULL, 'image/jpeg', 2),
  ('imagen', 'unas',     'Diseño de uñas 3',  '/resultados/unas-3.jpg',    NULL, 'image/jpeg', 3),
  ('imagen', 'unas',     'Diseño de uñas 4',  '/resultados/unas-4.jpg',    NULL, 'image/jpeg', 4),
  ('imagen', 'unas',     'Diseño de uñas 5',  '/resultados/unas-5.jpg',    NULL, 'image/jpeg', 5),
  ('imagen', 'mechas',   'Mechas luminosas',  '/resultados/mechas-1.jpg',  NULL, 'image/jpeg', 6),
  ('video',  'mechas',   'Mechas en proceso', '/resultados/mechas-2.mp4',  '/resultados/mechas-2-portada.jpg', 'video/mp4', 7),
  ('video',  'mechas',   'Antes y después',   '/resultados/mechas-3.mp4',  '/resultados/mechas-3-portada.jpg', 'video/mp4', 8),
  ('video',  'mechas',   'Resultado final',   '/resultados/mechas-4.mp4',  '/resultados/mechas-4-portada.jpg', 'video/mp4', 9),
  ('video',  'peinados', 'Peinado de evento', '/resultados/peinados-1.mp4','/resultados/peinados-1-portada.jpg', 'video/mp4', 10);

