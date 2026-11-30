-- =============================================================
-- AnyColor Salón · Esquema de la base de datos (PostgreSQL 16)
-- Se puede ejecutar varias veces: borra y vuelve a crear las tablas.
-- =============================================================
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- necesario para la restricción EXCLUDE

DROP TABLE IF EXISTS testimonios, medios, contenido_sitio, auditoria, venta_items, ventas, movimientos_inventario, inventario, productos, pagos, citas, servicio_estilista, servicios, usuarios, sillones, sedes CASCADE;

CREATE TABLE sedes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre     text NOT NULL,
  direccion  text,
  distrito   text,
  maps_url   text,
  telefono   text
);

CREATE TABLE sillones (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id  uuid NOT NULL REFERENCES sedes(id),
  nombre   text NOT NULL
);

CREATE TABLE usuarios (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre               text NOT NULL,
  email                text NOT NULL UNIQUE,
  hash_clave           text NOT NULL,
  rol                  text NOT NULL CHECK (rol IN ('CLIENTE','ESTILISTA','CAJERO','ADMIN_SEDE','SUPER_ADMIN')),
  sede_id              uuid REFERENCES sedes(id),          -- NULL para clientes y superadmin
  sillon_id            uuid REFERENCES sillones(id),       -- MVP: cada estilista trabaja en un sillón fijo
  telefono             text,
  porcentaje_comision  numeric(5,2) NOT NULL DEFAULT 0,
  creado_en            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE servicios (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre        text NOT NULL,
  categoria     text NOT NULL,
  duracion_min  integer NOT NULL CHECK (duracion_min > 0),
  precio        numeric(10,2) NOT NULL CHECK (precio >= 0),
  activo        boolean NOT NULL DEFAULT true,
  descripcion   text,
  -- Precio de oferta: si existe, es el que se cobra (siempre menor al precio normal)
  precio_oferta numeric(10,2) CHECK (precio_oferta >= 0 AND precio_oferta < precio),
  destacado     boolean NOT NULL DEFAULT false
);

-- Qué estilista puede hacer qué servicio
CREATE TABLE servicio_estilista (
  servicio_id   uuid NOT NULL REFERENCES servicios(id),
  estilista_id  uuid NOT NULL REFERENCES usuarios(id),
  PRIMARY KEY (servicio_id, estilista_id)
);

CREATE TABLE citas (
  id            uuid PRIMARY KEY,
  sede_id       uuid NOT NULL REFERENCES sedes(id),
  cliente_id    uuid NOT NULL REFERENCES usuarios(id),
  estilista_id  uuid NOT NULL REFERENCES usuarios(id),
  sillon_id     uuid NOT NULL REFERENCES sillones(id),
  servicio_id   uuid NOT NULL REFERENCES servicios(id),
  inicio        timestamptz NOT NULL,
  fin           timestamptz NOT NULL,
  estado        text NOT NULL CHECK (estado IN ('pendiente','confirmada','en_atencion','finalizada','cancelada')),
  creado_en     timestamptz NOT NULL DEFAULT now(),
  CHECK (fin > inicio),
  -- Guardia final (ADR-003): ni el estilista ni el sillón pueden tener dos citas que se crucen.
  CONSTRAINT sin_solape_estilista EXCLUDE USING gist
    (estilista_id WITH =, tstzrange(inicio, fin) WITH &&) WHERE (estado <> 'cancelada'),
  CONSTRAINT sin_solape_sillon EXCLUDE USING gist
    (sillon_id WITH =, tstzrange(inicio, fin) WITH &&) WHERE (estado <> 'cancelada')
);

CREATE INDEX idx_citas_sede_inicio ON citas (sede_id, inicio);
CREATE INDEX idx_citas_cliente ON citas (cliente_id);

-- Pagos de las citas (sprint 3: Mercado Pago en modo de prueba o pasarela simulada).
-- El monto se copia del servicio en el servidor: la clienta nunca lo envía.
CREATE TABLE pagos (
  id              uuid PRIMARY KEY,
  cita_id         uuid NOT NULL REFERENCES citas(id),
  cliente_id      uuid NOT NULL REFERENCES usuarios(id),
  monto           numeric(10,2) NOT NULL CHECK (monto > 0),
  proveedor       text NOT NULL CHECK (proveedor IN ('simulado','mercadopago')),
  estado          text NOT NULL CHECK (estado IN ('pendiente','aprobado','rechazado')),
  id_proveedor    text,
  -- Código corto que la clienta muestra en caja (AC-XXXXXX). Se asigna al aprobarse el pago.
  codigo          text,
  -- Venta de caja donde se aplicó este adelanto (null mientras no se atienda)
  venta_id        uuid,
  creado_en       timestamptz NOT NULL DEFAULT now(),
  actualizado_en  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pagos_codigo_key UNIQUE (codigo)
);
-- Guardia: una cita nunca puede quedar pagada dos veces
CREATE UNIQUE INDEX un_pago_aprobado_por_cita ON pagos (cita_id) WHERE estado = 'aprobado';
CREATE INDEX idx_pagos_cita ON pagos (cita_id);

-- ---------- Sprint 3: gestión del salón (productos, inventario por sede, ventas y auditoría)
-- Catálogo único de productos de la cadena
CREATE TABLE productos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre       text NOT NULL,
  categoria    text NOT NULL,
  precio       numeric(10,2) NOT NULL CHECK (precio >= 0),
  descripcion  text,
  activo       boolean NOT NULL DEFAULT true
);

-- Stock de cada producto en cada sede. El CHECK impide que el stock quede negativo.
CREATE TABLE inventario (
  sede_id      uuid NOT NULL REFERENCES sedes(id),
  producto_id  uuid NOT NULL REFERENCES productos(id),
  stock        integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  stock_minimo integer NOT NULL DEFAULT 0 CHECK (stock_minimo >= 0),
  PRIMARY KEY (sede_id, producto_id)
);

-- Kardex: cada entrada, salida o venta queda registrada con su usuario
CREATE TABLE movimientos_inventario (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id      uuid NOT NULL REFERENCES sedes(id),
  producto_id  uuid NOT NULL REFERENCES productos(id),
  usuario_id   uuid REFERENCES usuarios(id),
  cantidad     integer NOT NULL CHECK (cantidad <> 0),   -- + entrada, - salida
  motivo       text NOT NULL,
  creado_en    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_movimientos_sede_fecha ON movimientos_inventario (sede_id, creado_en DESC);

-- Ventas de caja (productos y servicios)
CREATE TABLE ventas (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id      uuid NOT NULL REFERENCES sedes(id),
  cajero_id    uuid NOT NULL REFERENCES usuarios(id),
  -- Una cita solo se atiende (y se vende) una vez
  cita_id      uuid UNIQUE REFERENCES citas(id),
  metodo_pago  text NOT NULL CHECK (metodo_pago IN ('efectivo','tarjeta','yape')),
  total        numeric(10,2) NOT NULL CHECK (total >= 0),
  -- Pago adelantado de la cita que se descuenta del total, y lo que falta cobrar en caja
  adelanto     numeric(10,2) NOT NULL DEFAULT 0 CHECK (adelanto >= 0),
  saldo        numeric(10,2) NOT NULL DEFAULT 0 CHECK (saldo >= 0),
  creado_en    timestamptz NOT NULL DEFAULT now()
);
-- El adelanto queda enlazado a la venta donde se aplicó
ALTER TABLE pagos ADD CONSTRAINT pagos_venta_fk FOREIGN KEY (venta_id) REFERENCES ventas(id);
CREATE INDEX idx_ventas_sede_fecha ON ventas (sede_id, creado_en DESC);

CREATE TABLE venta_items (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venta_id         uuid NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
  tipo             text NOT NULL CHECK (tipo IN ('producto','servicio')),
  producto_id      uuid REFERENCES productos(id),
  servicio_id      uuid REFERENCES servicios(id),
  descripcion      text NOT NULL,
  cantidad         integer NOT NULL CHECK (cantidad > 0),
  precio_unitario  numeric(10,2) NOT NULL CHECK (precio_unitario >= 0),
  subtotal         numeric(10,2) NOT NULL CHECK (subtotal >= 0)
);
CREATE INDEX idx_venta_items_venta ON venta_items (venta_id);

-- Bitácora: quién hizo qué y cuándo (EQ-06)
CREATE TABLE auditoria (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id     uuid REFERENCES sedes(id),
  usuario_id  uuid REFERENCES usuarios(id),
  accion      text NOT NULL,
  entidad     text NOT NULL,
  entidad_id  text,
  detalle     jsonb NOT NULL DEFAULT '{}'::jsonb,
  creado_en   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_auditoria_sede_fecha ON auditoria (sede_id, creado_en DESC);

-- ---------- Contenido de la página web (lo administra el SUPER_ADMIN)
-- Textos editables del sitio: hero_titulo, hero_subtitulo, mensaje_presentacion
CREATE TABLE contenido_sitio (
  clave           text PRIMARY KEY,
  valor           text NOT NULL,
  actualizado_en  timestamptz NOT NULL DEFAULT now(),
  actualizado_por uuid REFERENCES usuarios(id)
);

-- Galería de resultados (imágenes y reels). url = archivo estático o externo; datos = archivo subido y guardado aquí
CREATE TABLE medios (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo        text NOT NULL CHECK (tipo IN ('imagen','video')),
  categoria   text NOT NULL CHECK (categoria IN ('unas','mechas','peinados','color','otros')),
  titulo      text NOT NULL,
  url         text,
  portada_url text,
  datos       bytea,
  mime        text NOT NULL,
  tamano      integer NOT NULL DEFAULT 0,
  orden       integer NOT NULL DEFAULT 0,
  activo      boolean NOT NULL DEFAULT true,
  creado_en   timestamptz NOT NULL DEFAULT now(),
  creado_por  uuid REFERENCES usuarios(id),
  CHECK (url IS NOT NULL OR datos IS NOT NULL)
);
CREATE INDEX idx_medios_orden ON medios (activo, orden);

-- Testimonios de clientas (los carga la dueña desde el panel)
CREATE TABLE testimonios (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre     text NOT NULL,
  servicio   text NOT NULL,
  texto      text NOT NULL CHECK (char_length(texto) <= 280),
  estrellas  integer NOT NULL CHECK (estrellas BETWEEN 1 AND 5),
  activo     boolean NOT NULL DEFAULT true,
  orden      integer NOT NULL DEFAULT 0,
  creado_en  timestamptz NOT NULL DEFAULT now()
);
