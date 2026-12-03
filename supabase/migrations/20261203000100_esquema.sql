-- =====================================================================
-- Hub de citas · Esquema base (fase 2)
-- Tablas de la sección 6.1. Los nombres van en español.
-- Toda escritura se hace por funciones (RPC); las tablas solo se leen
-- con Row Level Security (ver 20261203000300_seguridad.sql).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- Funciones internas: no se exponen por la API.
create schema if not exists privado;
revoke all on schema privado from public;

-- ---------- Catálogos ----------
create table public.contratistas (
  id text primary key check (id in ('A', 'B')),
  nombre text not null
);

create table public.cuadrillas (
  id text primary key,                       -- 'A1', 'B3'
  contratista_id text not null references public.contratistas(id),
  numero text not null check (numero in ('1', '2', '3')),
  zona_nombre text not null,
  centro_lat double precision not null,
  centro_lng double precision not null,
  unique (contratista_id, numero)
);

-- Perfiles del personal. El usuario se crea en Supabase Auth con el mismo correo.
create table public.perfiles (
  email text primary key check (email = lower(email)),
  rol text not null check (rol in ('pluz', 'contratista', 'tecnico')),
  nombre text not null,
  contratista_id text references public.contratistas(id),
  cuadrilla_id text references public.cuadrillas(id),
  check ((rol = 'pluz' and contratista_id is null and cuadrilla_id is null)
      or (rol = 'contratista' and contratista_id is not null and cuadrilla_id is null)
      or (rol = 'tecnico' and contratista_id is not null and cuadrilla_id is not null))
);

-- ---------- Personas y solicitudes ----------
create table public.personas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 2 and 120),
  dni_cifrado bytea,                         -- pgcrypto con la clave de Vault
  dni_ultimos4 text check (dni_ultimos4 ~ '^[0-9]{4}$'),
  celular text check (celular ~ '^9[0-9]{2} [0-9]{3} [0-9]{3}$'),
  celular_verificado boolean not null default false,
  creado_en timestamptz not null default now()
);

create sequence public.solicitudes_numero start 1041;

create table public.solicitudes (
  id text primary key default ('FT-2026-' || nextval('public.solicitudes_numero')),
  token text not null unique check (token ~ '^[A-Za-z0-9]{6,32}$'),
  persona_id uuid references public.personas(id) on delete set null,
  origen text not null default 'pluz' check (origen in ('link', 'qr', 'pluz')),
  campana text check (campana in ('jurado', 'clientes', 'compañeros')),
  estado text not null default 'Pendiente de contacto',
  distrito text not null check (distrito in ('Santa Anita', 'Ate', 'La Molina')),
  contratista_id text not null references public.contratistas(id),
  cuadrilla_id text references public.cuadrillas(id),
  modo_asignacion text check (modo_asignacion in ('zona', 'apoyo', 'manual', 'sin')),
  asignacion jsonb,                          -- detalle: cuadrilla de la zona, desvío, motivo
  fecha date,
  franja text,
  solicitada_en date not null,
  vence_en date generated always as (solicitada_en + 3) stored,
  codigo_visita_hash text,                   -- se valida por RPC; nunca se muestra al técnico
  requiere_confirmacion boolean not null default false,
  banderas jsonb not null default '{}'::jsonb,
  intentos integer not null default 0 check (intentos >= 0),
  representante text check (char_length(representante) <= 120),
  comentario text not null default '' check (char_length(comentario) <= 500),
  llegada boolean not null default false,
  eta text,
  resultado text check (resultado in ('presente', 'representante', 'ausente')),
  rapida boolean not null default false,
  semilla boolean not null default false,    -- datos inventados de prueba
  datos_borrados_en timestamptz,
  version integer not null default 1,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint franja_formato check (franja is null or franja ~ '^[0-9]{2}:00–[0-9]{2}:00$'),
  constraint cuadrilla_del_contratista check (cuadrilla_id is null or left(cuadrilla_id, 1) = contratista_id)
);
create index solicitudes_ruta on public.solicitudes (contratista_id, cuadrilla_id, fecha, franja);

create table public.direcciones (
  solicitud_id text primary key references public.solicitudes(id) on delete cascade,
  texto text check (char_length(texto) <= 200),
  referencia text check (char_length(referencia) <= 200),
  lat double precision,
  lng double precision,
  nodo integer,                              -- intersección más cercana de la red vial
  distrito_detectado text,
  origen_pin text check (origen_pin in ('gps', 'manual', 'tercero')),
  distancia_geocodigo_m integer,
  estado_validacion text not null default 'por_validar' check (estado_validacion in ('ok', 'por_validar', 'fuera_de_cobertura'))
);

create table public.receptores (
  solicitud_id text primary key references public.solicitudes(id) on delete cascade,
  tipo text not null check (tipo in ('titular', 'familiar', 'otra')),
  nombre text,
  celular text
);

create table public.consentimientos (
  id bigserial primary key,
  solicitud_id text not null references public.solicitudes(id) on delete cascade,
  version_aviso text not null,
  acepta_datos boolean not null check (acepta_datos),
  acepta_recordatorios boolean not null default false,
  canales text[] not null default '{}',
  aceptado_en timestamptz not null default now(),
  user_agent text
);

create table public.recordatorios (
  id bigserial primary key,
  solicitud_id text not null references public.solicitudes(id) on delete cascade,
  tipo text not null check (tipo in ('dia_anterior', 'dos_horas', 'en_camino', 'manual')),
  canal text not null,
  programado_para timestamptz not null,
  enviado_en timestamptz,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'enviado', 'fallido', 'cancelado'))
);

create table public.suscripciones_push (
  id bigserial primary key,
  solicitud_id text not null references public.solicitudes(id) on delete cascade,
  endpoint text not null unique,
  claves jsonb not null,
  creado_en timestamptz not null default now()
);

-- Historial auditable de cada solicitud.
create table public.eventos (
  id bigserial primary key,
  solicitud_id text not null references public.solicitudes(id) on delete cascade,
  tipo text not null,
  actor text not null,
  texto text not null check (char_length(texto) <= 600),
  datos jsonb not null default '{}'::jsonb,
  creado_en timestamptz not null default now()
);
create index eventos_solicitud on public.eventos (solicitud_id, creado_en);

-- Cambios que ve el contratista (con marca "Nuevo").
create table public.cambios (
  seq bigserial primary key,
  solicitud_id text not null references public.solicitudes(id) on delete cascade,
  contratista_id text not null references public.contratistas(id),
  tipo text not null check (tipo in ('confirmacion', 'reprogramacion', 'cancelacion', 'campo', 'asignacion', 'contacto')),
  actor text not null,
  texto text not null check (char_length(texto) <= 600),
  creado_en timestamptz not null default now()
);
create index cambios_contratista on public.cambios (contratista_id, seq desc);

create table public.vistos_contratista (
  contratista_id text primary key references public.contratistas(id),
  seq bigint not null default 0
);

-- Conversación con el cliente.
create table public.mensajes (
  id bigserial primary key,
  solicitud_id text not null references public.solicitudes(id) on delete cascade,
  de text not null check (de in ('pluz', 'cliente')),
  texto text not null check (char_length(texto) <= 1000),
  datos jsonb not null default '{}'::jsonb,  -- enlace, respuestas rápidas, opciones
  creado_en timestamptz not null default now()
);
create index mensajes_solicitud on public.mensajes (solicitud_id, id);

create table public.sesiones_formulario (
  id uuid primary key default gen_random_uuid(),
  solicitud_id text references public.solicitudes(id) on delete set null,
  origen text check (origen in ('link', 'qr')),
  campana text,
  paso_max integer not null default 0,
  iniciado_en timestamptz not null default now(),
  terminado_en timestamptz,
  errores jsonb not null default '{}'::jsonb
);

create table public.resultados_visita (
  solicitud_id text primary key references public.solicitudes(id) on delete cascade,
  resultado text not null check (resultado in ('realizada', 'ausente', 'no_realizada')),
  motivo text,
  codigo_ok boolean,
  foto_path text,
  comentario text,
  registrado_en timestamptz not null default now()
);

create table public.incidentes (
  id bigserial primary key,
  tipo text not null,
  lat double precision not null,
  lng double precision not null,
  radio_m integer not null default 150,
  reportado_por text,
  creado_en timestamptz not null default now(),
  vence_en timestamptz not null default now() + interval '60 minutes',
  confirmaciones integer not null default 0
);

create table public.posiciones_tecnico (
  id bigserial primary key,
  cuadrilla_id text not null references public.cuadrillas(id),
  lat double precision not null,
  lng double precision not null,
  registrado_en timestamptz not null default now()
);

create table public.auditoria_dni (
  id bigserial primary key,
  usuario text not null,
  solicitud_id text not null,
  revelado_en timestamptz not null default now()
);

create table public.exportaciones (
  id bigserial primary key,
  usuario text not null,
  tipo text not null,
  filas integer not null,
  creado_en timestamptz not null default now()
);

-- Límite de intentos (por enlace, celular o sesión).
create table privado.intentos (
  clave text not null,
  creado_en timestamptz not null default now()
);
create index intentos_clave on privado.intentos (clave, creado_en);
