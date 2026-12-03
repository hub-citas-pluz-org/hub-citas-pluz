-- =====================================================================
-- Seguridad: perfiles por rol, Row Level Security en TODAS las tablas,
-- vistas sin DNI para el contratista y el técnico, y permisos mínimos.
-- Nadie escribe directo en las tablas: solo por funciones (RPC).
-- =====================================================================

-- Perfil del usuario que llama (por el correo verificado del token de Supabase Auth).
create or replace function privado.perfil_actual() returns public.perfiles
language sql stable security definer set search_path = '' as $$
  select p.* from public.perfiles p
  where p.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1;
$$;

create or replace function privado.rol_actual() returns text
language sql stable security definer set search_path = '' as $$
  select (privado.perfil_actual()).rol;
$$;

-- ¿El usuario actual puede ver esta solicitud?
--   Pluz: todas. Contratista: las de su empresa. Técnico: las de su cuadrilla y del día.
create or replace function privado.puede_ver(p_contratista text, p_cuadrilla text, p_fecha date) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p.rol
    when 'pluz' then true
    when 'contratista' then p_contratista = p.contratista_id
    when 'tecnico' then p_cuadrilla = p.cuadrilla_id and p_fecha = privado.hoy_lima()
    else false end
  from (select (privado.perfil_actual()).*) p;
$$;

create or replace function privado.puede_ver_solicitud(p_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select privado.puede_ver(s.contratista_id, s.cuadrilla_id, s.fecha) from public.solicitudes s where s.id = p_id), false);
$$;

-- Celular parcial: 9** *** 214.
create or replace function privado.mascara_celular(p text) returns text
language sql immutable set search_path = '' as $$
  select case when p is null then null else left(p, 1) || '** *** ' || right(p, 3) end;
$$;

grant usage on schema privado to authenticated, anon;
revoke execute on all functions in schema privado from public;
grant execute on function privado.puede_ver(text, text, date), privado.puede_ver_solicitud(text),
  privado.rol_actual(), privado.perfil_actual(), privado.hoy_lima() to authenticated;

-- ---------- Row Level Security en todas las tablas ----------
-- (Sin FORCE: las funciones SECURITY DEFINER, del dueño de las tablas, sí pueden escribir.)
do $$
declare t text;
begin
  foreach t in array array['contratistas', 'cuadrillas', 'perfiles', 'personas', 'solicitudes', 'direcciones', 'receptores',
    'consentimientos', 'recordatorios', 'suscripciones_push', 'eventos', 'cambios', 'vistos_contratista', 'mensajes',
    'sesiones_formulario', 'resultados_visita', 'incidentes', 'posiciones_tecnico', 'auditoria_dni', 'exportaciones'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
alter table privado.intentos enable row level security;
alter table privado.estados enable row level security;
alter table privado.transiciones enable row level security;

-- Permisos: el público (anon) no lee ni escribe ninguna tabla.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all tables in schema privado from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant select on public.contratistas, public.cuadrillas, public.solicitudes, public.direcciones, public.eventos,
  public.cambios, public.vistos_contratista, public.mensajes, public.perfiles, public.auditoria_dni,
  public.exportaciones, public.consentimientos, public.recordatorios, public.receptores, public.resultados_visita,
  public.incidentes, public.sesiones_formulario to authenticated;
-- personas: sin la columna cifrada del DNI.
grant select (id, nombre, dni_ultimos4, celular, celular_verificado, creado_en) on public.personas to authenticated;

create policy leer on public.contratistas for select to authenticated using (privado.rol_actual() is not null);
create policy leer on public.cuadrillas for select to authenticated using (privado.rol_actual() is not null);
create policy propio on public.perfiles for select to authenticated using (email = lower(coalesce(auth.jwt() ->> 'email', '')));

create policy por_rol on public.solicitudes for select to authenticated
  using (privado.puede_ver(contratista_id, cuadrilla_id, fecha));
create policy por_rol on public.direcciones for select to authenticated
  using (privado.puede_ver_solicitud(solicitud_id));
create policy por_rol on public.eventos for select to authenticated
  using (privado.puede_ver_solicitud(solicitud_id));
create policy por_rol on public.cambios for select to authenticated
  using (privado.rol_actual() = 'pluz' or (privado.rol_actual() = 'contratista' and contratista_id = (privado.perfil_actual()).contratista_id));
create policy por_rol on public.vistos_contratista for select to authenticated
  using (privado.rol_actual() = 'pluz' or contratista_id = (privado.perfil_actual()).contratista_id);
create policy por_rol on public.incidentes for select to authenticated using (privado.rol_actual() is not null);

-- Solo Pluz: personas (sin DNI en claro), conversación y registros.
create policy solo_pluz on public.personas for select to authenticated using (privado.rol_actual() = 'pluz');
create policy solo_pluz on public.mensajes for select to authenticated using (privado.rol_actual() = 'pluz');
create policy solo_pluz on public.auditoria_dni for select to authenticated using (privado.rol_actual() = 'pluz');
create policy solo_pluz on public.exportaciones for select to authenticated using (privado.rol_actual() = 'pluz');
create policy solo_pluz on public.consentimientos for select to authenticated using (privado.rol_actual() = 'pluz');
create policy solo_pluz on public.recordatorios for select to authenticated using (privado.rol_actual() = 'pluz');
create policy solo_pluz on public.receptores for select to authenticated using (privado.rol_actual() = 'pluz');
create policy solo_pluz on public.resultados_visita for select to authenticated using (privado.rol_actual() = 'pluz');
create policy solo_pluz on public.sesiones_formulario for select to authenticated using (privado.rol_actual() = 'pluz');
-- suscripciones_push y posiciones_tecnico: sin política = nadie las lee directo.

-- ---------- Vistas sin DNI ----------
-- Contratista: solo su empresa. Nombre, celular parcial, dirección, franja y estado.
create view public.v_solicitudes_contratista with (security_barrier = true) as
select s.id, s.estado, s.distrito, s.contratista_id, s.cuadrilla_id, s.modo_asignacion, s.fecha, s.franja,
       s.solicitada_en, s.vence_en, s.representante, p.nombre, privado.mascara_celular(p.celular) as celular,
       d.texto as direccion, d.lat, d.lng
  from public.solicitudes s
  left join public.personas p on p.id = s.persona_id
  left join public.direcciones d on d.solicitud_id = s.id
 where s.contratista_id = (privado.perfil_actual()).contratista_id
   and privado.rol_actual() = 'contratista';

-- Técnico: solo su cuadrilla y el día de hoy. Celular completo (para llamar al cliente).
create view public.v_solicitudes_tecnico with (security_barrier = true) as
select s.id, s.estado, s.distrito, s.cuadrilla_id, s.fecha, s.franja, s.representante, s.llegada, s.eta,
       p.nombre, p.celular, d.texto as direccion, d.referencia, d.lat, d.lng
  from public.solicitudes s
  left join public.personas p on p.id = s.persona_id
  left join public.direcciones d on d.solicitud_id = s.id
 where s.cuadrilla_id = (privado.perfil_actual()).cuadrilla_id
   and s.fecha = privado.hoy_lima()
   and privado.rol_actual() = 'tecnico';

revoke all on public.v_solicitudes_contratista, public.v_solicitudes_tecnico from anon;
grant select on public.v_solicitudes_contratista, public.v_solicitudes_tecnico to authenticated;
