-- =============================================================================
-- Hub de citas · Esquema de la base de datos (Supabase / PostgreSQL)
--
-- Cada cita se guarda como un documento (columna `datos`, JSON) más unas columnas
-- calculadas para filtrar y proteger por rol. Las reglas de agenda (plazo, día 4,
-- capacidad y asignación por zona) se calculan en la aplicación; la base de datos
-- valida formatos, transiciones de estado y quién puede ver o cambiar qué.
--
-- Datos personales (Ley 29733): el DNI NUNCA se guarda dentro de `datos`. Va cifrado
-- en `citas_privado` con una clave guardada en Supabase Vault (`hubcitas_clave`) y
-- solo el rol Pluz puede revelarlo, dejando registro en `auditoria`.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Perfiles: rol, contratista y cuadrilla de cada usuario de Supabase Auth.
-- ---------------------------------------------------------------------------
create table if not exists public.perfiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  rol text not null check (rol in ('pluz', 'contratista', 'tecnico')),
  contratista text check (contratista in ('A', 'B')),
  cuadrilla text check (cuadrilla in ('1', '2', '3')),
  nombre text not null default ''
);

create or replace function public.mi_rol() returns text
language sql stable security definer set search_path = public as $$
  select rol from public.perfiles where user_id = auth.uid()
$$;
create or replace function public.mi_contratista() returns text
language sql stable security definer set search_path = public as $$
  select contratista from public.perfiles where user_id = auth.uid()
$$;
create or replace function public.mi_cuadrilla() returns text
language sql stable security definer set search_path = public as $$
  select cuadrilla from public.perfiles where user_id = auth.uid()
$$;

-- Clave de cifrado (Supabase Vault). Si falta, las funciones que la usan fallan con un
-- mensaje claro en lugar de guardar el DNI sin cifrar.
create or replace function public._clave() returns text
language plpgsql stable security definer set search_path = public, vault as $$
declare k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'hubcitas_clave' limit 1;
  if k is null or length(k) < 16 then
    raise exception 'Falta la clave de cifrado hubcitas_clave en Supabase Vault (ver README).';
  end if;
  return k;
end $$;

-- ---------------------------------------------------------------------------
-- Citas
-- ---------------------------------------------------------------------------
create sequence if not exists public.citas_numero_seq start 5000;

create table if not exists public.citas (
  id text primary key,
  token text not null unique,
  contratista text not null check (contratista in ('A', 'B')),
  cuadrilla text,
  fecha date,
  estado text not null,
  origen text,
  campana text,
  datos jsonb not null,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create index if not exists citas_contratista_idx on public.citas (contratista, cuadrilla, fecha);

create table if not exists public.citas_privado (
  cita_id text primary key references public.citas (id) on delete cascade,
  dni_cifrado bytea,
  dni_ultimos4 text,
  dni_huella text
);
create index if not exists citas_privado_huella_idx on public.citas_privado (dni_huella);

create or replace function public._estados() returns text[]
language sql immutable as $$
  select array['Pendiente de contacto', 'Franja ofrecida', 'Confirmada', 'Recordada', 'En camino',
               'Realizada', 'Reprogramada', 'Cancelada', 'Cliente ausente', 'No realizada']
$$;

-- Transiciones de estado permitidas (máquina de estados de docs/flujo-cliente.md).
create or replace function public._transicion_valida(viejo text, nuevo text) returns boolean
language sql immutable as $$
  select viejo = nuevo or case viejo
    when 'Pendiente de contacto' then nuevo in ('Franja ofrecida', 'Confirmada', 'Cancelada')
    when 'Franja ofrecida' then nuevo in ('Confirmada', 'Reprogramada', 'Cancelada')
    when 'Confirmada' then nuevo in ('Recordada', 'En camino', 'Reprogramada', 'Cancelada')
    when 'Recordada' then nuevo in ('En camino', 'Reprogramada', 'Cancelada')
    when 'Reprogramada' then nuevo in ('Confirmada', 'Recordada', 'En camino', 'Cancelada')
    when 'En camino' then nuevo in ('Realizada', 'Cliente ausente', 'No realizada', 'Reprogramada', 'Cancelada')
    when 'Cliente ausente' then nuevo in ('Reprogramada', 'Cancelada')
    when 'No realizada' then nuevo in ('Reprogramada', 'Cancelada')
    else false
  end
$$;

-- Mantiene las columnas calculadas, quita el DNI del documento y valida el estado.
create or replace function public._citas_antes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.datos := jsonb_set(new.datos, '{dni}', '""'::jsonb, true);
  new.id := coalesce(new.datos ->> 'id', new.id);
  new.token := coalesce(new.datos ->> 'token', new.token);
  new.contratista := new.datos ->> 'contractor';
  new.cuadrilla := nullif(new.datos ->> 'crew', '');
  new.fecha := nullif(new.datos ->> 'date', '')::date;
  new.estado := new.datos ->> 'status';
  new.origen := coalesce(new.datos ->> 'origin', new.origen);
  new.campana := coalesce(new.datos ->> 'campaign', new.campana);
  new.actualizado := now();
  if new.estado is null or not (new.estado = any (public._estados())) then
    raise exception 'Estado no válido: %', new.estado;
  end if;
  if tg_op = 'UPDATE' then
    if new.id <> old.id or new.token <> old.token then
      raise exception 'No se puede cambiar el número ni el enlace de una cita.';
    end if;
    -- Pluz puede corregir cualquier estado; el resto sigue la máquina de estados.
    if coalesce(public.mi_rol(), '') <> 'pluz' and not public._transicion_valida(old.estado, new.estado) then
      raise exception 'Cambio de estado no permitido: % → %', old.estado, new.estado;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists citas_antes on public.citas;
create trigger citas_antes before insert or update on public.citas
  for each row execute function public._citas_antes();

-- ---------------------------------------------------------------------------
-- Cambios (lo que ve el contratista en "Cambios"), configuración, embudo, incidentes
-- ---------------------------------------------------------------------------
create table if not exists public.cambios (
  seq bigserial primary key,
  cita_id text not null references public.citas (id) on delete cascade,
  contratista text not null,
  tipo text not null,
  texto text not null,
  actor text not null,
  creado timestamptz not null,
  unique (cita_id, tipo, creado, texto)
);

create table if not exists public.config (
  clave text primary key,
  valor jsonb not null,
  actualizado timestamptz not null default now()
);

create table if not exists public.eventos_formulario (
  id bigserial primary key,
  sesion text not null,
  origen text,
  campana text,
  paso text,
  tipo text,
  campo text,
  detalle text,
  cita_id text,
  creado timestamptz not null default now()
);

create table if not exists public.incidentes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('trafico', 'obra', 'accidente', 'cerrada', 'lluvia', 'peligro', 'otro')),
  lat double precision not null check (lat between -12.2 and -11.9),
  lng double precision not null check (lng between -77.1 and -76.8),
  radio_m integer not null default 250 check (radio_m between 50 and 2000),
  nota text check (length(nota) <= 140),
  reportado_por text not null,
  creado timestamptz not null default now(),
  vence timestamptz not null default now() + interval '60 minutes',
  confirmaciones integer not null default 0
);

create table if not exists public.consentimientos (
  id bigserial primary key,
  cita_id text references public.citas (id) on delete cascade,
  version text not null,
  acepta_datos boolean not null,
  acepta_recordatorios boolean not null,
  agente text,
  creado timestamptz not null default now()
);

create table if not exists public.suscripciones_push (
  endpoint text primary key,
  cita_token text not null,
  datos jsonb not null,
  creado timestamptz not null default now()
);

create table if not exists public.otp (
  celular text primary key,
  codigo_huella text,
  vence timestamptz,
  intentos integer not null default 0,
  enviados integer not null default 0,
  bloqueado_hasta timestamptz
);

create table if not exists public.intentos_identidad (
  token text primary key,
  intentos integer not null default 0,
  bloqueado_hasta timestamptz
);

create table if not exists public.auditoria (
  id bigserial primary key,
  usuario uuid,
  accion text not null,
  cita_id text,
  creado timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Seguridad por filas (RLS)
-- ---------------------------------------------------------------------------
alter table public.perfiles enable row level security;
alter table public.citas enable row level security;
alter table public.citas_privado enable row level security;
alter table public.cambios enable row level security;
alter table public.config enable row level security;
alter table public.eventos_formulario enable row level security;
alter table public.incidentes enable row level security;
alter table public.consentimientos enable row level security;
alter table public.suscripciones_push enable row level security;
alter table public.otp enable row level security;
alter table public.intentos_identidad enable row level security;
alter table public.auditoria enable row level security;

-- Las tablas sin política no se pueden leer ni escribir directamente: solo por funciones.
revoke all on public.citas_privado, public.otp, public.intentos_identidad, public.suscripciones_push from anon, authenticated;

drop policy if exists perfiles_ver on public.perfiles;
create policy perfiles_ver on public.perfiles for select to authenticated
  using (user_id = auth.uid() or public.mi_rol() = 'pluz');

-- Citas: Pluz ve todo; el contratista, las suyas; el técnico, las de su cuadrilla.
create or replace function public._puede_ver_cita(c_contratista text, c_cuadrilla text) returns boolean
language sql stable security definer set search_path = public as $$
  select case public.mi_rol()
    when 'pluz' then true
    when 'contratista' then c_contratista = public.mi_contratista()
    when 'tecnico' then c_contratista = public.mi_contratista() and c_cuadrilla = public.mi_cuadrilla()
    else false
  end
$$;

drop policy if exists citas_ver on public.citas;
create policy citas_ver on public.citas for select to authenticated
  using (public._puede_ver_cita(contratista, cuadrilla));
drop policy if exists citas_crear on public.citas;
create policy citas_crear on public.citas for insert to authenticated
  with check (public.mi_rol() = 'pluz');
drop policy if exists citas_cambiar on public.citas;
create policy citas_cambiar on public.citas for update to authenticated
  using (public._puede_ver_cita(contratista, cuadrilla))
  -- El técnico puede cerrar la visita; el contratista puede reasignar dentro de su empresa.
  with check (public.mi_rol() = 'pluz' or contratista = public.mi_contratista());

drop policy if exists cambios_ver on public.cambios;
create policy cambios_ver on public.cambios for select to authenticated
  using (public.mi_rol() = 'pluz' or contratista = public.mi_contratista());
drop policy if exists cambios_crear on public.cambios;
create policy cambios_crear on public.cambios for insert to authenticated
  with check (public.mi_rol() = 'pluz' or contratista = public.mi_contratista());

drop policy if exists config_ver on public.config;
create policy config_ver on public.config for select to authenticated using (true);
drop policy if exists config_cambiar on public.config;
create policy config_cambiar on public.config for all to authenticated
  using (public.mi_rol() = 'pluz' or clave = 'ruta:' || public.mi_contratista())
  with check (public.mi_rol() = 'pluz' or clave = 'ruta:' || public.mi_contratista());

drop policy if exists eventos_ver on public.eventos_formulario;
create policy eventos_ver on public.eventos_formulario for select to authenticated
  using (public.mi_rol() = 'pluz');

drop policy if exists incidentes_ver on public.incidentes;
create policy incidentes_ver on public.incidentes for select to authenticated using (true);
drop policy if exists incidentes_crear on public.incidentes;
create policy incidentes_crear on public.incidentes for insert to authenticated with check (true);
drop policy if exists incidentes_cambiar on public.incidentes;
create policy incidentes_cambiar on public.incidentes for update to authenticated using (true) with check (true);

drop policy if exists consentimientos_ver on public.consentimientos;
create policy consentimientos_ver on public.consentimientos for select to authenticated
  using (public.mi_rol() = 'pluz');

drop policy if exists auditoria_ver on public.auditoria;
create policy auditoria_ver on public.auditoria for select to authenticated
  using (public.mi_rol() = 'pluz');

-- ---------------------------------------------------------------------------
-- Validaciones compartidas (se repiten en el navegador; la base de datos es la barrera final)
-- ---------------------------------------------------------------------------
create or replace function public._valida_datos_cliente(d jsonb) returns void
language plpgsql immutable as $$
begin
  if coalesce(d ->> 'name', '') !~ '^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ'' -]{2,}( [A-Za-zÁÉÍÓÚÜÑáéíóúüñ'' -]{2,})+$'
     or length(d ->> 'name') > 80 then
    raise exception 'Nombre no válido: escribe nombre y apellido.';
  end if;
  if coalesce(d ->> 'phone', '') !~ '^9[0-9]{2} [0-9]{3} [0-9]{3}$' then
    raise exception 'Celular no válido: 9 dígitos que empiezan con 9.';
  end if;
  if length(coalesce(d ->> 'address', '')) not between 4 and 160 then
    raise exception 'Dirección no válida.';
  end if;
  if (d -> 'pt' ->> 0)::double precision not between -12.2 and -11.9
     or (d -> 'pt' ->> 1)::double precision not between -77.1 and -76.8 then
    raise exception 'La ubicación está fuera de Lima.';
  end if;
  if not (coalesce(d ->> 'status', '') = any (array['Pendiente de contacto', 'Confirmada', 'Franja ofrecida'])) then
    raise exception 'Estado inicial no válido.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Funciones del cliente (sin iniciar sesión). El token del enlace identifica la cita.
-- ---------------------------------------------------------------------------

-- Ocupación de las cuadrillas sin datos personales (para calcular cupos y rutas).
create or replace function public.ocupacion() returns setof jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', 'X-' || substr(md5(c.id), 1, 10), 'name', 'Reservado', 'phone', '', 'zone', c.datos -> 'zone',
    'address', '', 'pt', jsonb_build_array(0, 0), 'node', c.datos -> 'node', 'status', c.estado,
    'contractor', c.contratista, 'crew', c.cuadrilla, 'requested', c.datos -> 'requested',
    'date', c.datos -> 'date', 'slot', c.datos -> 'slot', 'attempts', 0, 'addressValid', true,
    'dni', '', 'token', '', 'history', '[]'::jsonb, 'chat', '[]'::jsonb, 'representative', null,
    'comment', '', 'arrived', false)
  from public.citas c
  where c.estado in ('Franja ofrecida', 'Confirmada', 'Recordada', 'Reprogramada', 'En camino', 'Realizada', 'Cliente ausente')
    and c.fecha >= current_date - 1
$$;

create or replace function public.cita_publica(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select c.datos from public.citas c where c.token = p_token and length(p_token) between 6 and 40
$$;

-- Confirmación de identidad con los últimos 3 dígitos del DNI (3 intentos, luego 15 min).
create or replace function public.cliente_verificar(p_token text, p_ultimos3 text) returns text
language plpgsql security definer set search_path = public as $$
declare v_id text; v_ult text; v_int public.intentos_identidad;
begin
  select c.id, p.dni_ultimos4 into v_id, v_ult
    from public.citas c left join public.citas_privado p on p.cita_id = c.id where c.token = p_token;
  if v_id is null then return 'no_existe'; end if;
  select * into v_int from public.intentos_identidad where token = p_token;
  if v_int.bloqueado_hasta is not null and v_int.bloqueado_hasta > now() then return 'bloqueado'; end if;
  if v_ult is not null and right(v_ult, 3) = p_ultimos3 then
    delete from public.intentos_identidad where token = p_token;
    return 'ok';
  end if;
  insert into public.intentos_identidad as t (token, intentos) values (p_token, 1)
    on conflict (token) do update set intentos = t.intentos + 1,
      bloqueado_hasta = case when t.intentos + 1 >= 3 then now() + interval '15 minutes' else null end;
  select * into v_int from public.intentos_identidad where token = p_token;
  if v_int.intentos >= 3 then
    update public.intentos_identidad set intentos = 0 where token = p_token;
    insert into public.cambios (cita_id, contratista, tipo, texto, actor, creado)
      select id, contratista, 'contacto', 'Enlace bloqueado 15 min por 3 intentos fallidos de identidad', 'Sistema', now()
      from public.citas where token = p_token on conflict do nothing;
    return 'bloqueado';
  end if;
  return 'incorrecto';
end $$;

-- El cliente guarda los cambios de SU cita (confirmar, reprogramar, quién recibe, cancelar…).
create or replace function public.cliente_guardar(p_token text, p_datos jsonb, p_cambios jsonb default '[]'::jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v public.citas; ch jsonb;
begin
  select * into v from public.citas where token = p_token;
  if v.id is null then raise exception 'Enlace no válido.'; end if;
  if p_datos ->> 'id' <> v.id or p_datos ->> 'token' <> v.token or p_datos ->> 'contractor' <> v.contratista then
    raise exception 'Datos de la cita no coinciden.';
  end if;
  if not (p_datos ->> 'status' = v.estado or p_datos ->> 'status' in ('Confirmada', 'Reprogramada', 'Cancelada'))
     or not public._transicion_valida(v.estado, p_datos ->> 'status') then
    raise exception 'Cambio de estado no permitido.';
  end if;
  -- El cliente no puede cambiar su nombre, DNI ni el resultado de la visita.
  if p_datos ->> 'name' <> v.datos ->> 'name' or coalesce(p_datos ->> 'verified', '') <> coalesce(v.datos ->> 'verified', '') then
    raise exception 'Datos protegidos.';
  end if;
  update public.citas set datos = p_datos where id = v.id;
  for ch in select * from jsonb_array_elements(coalesce(p_cambios, '[]'::jsonb)) loop
    insert into public.cambios (cita_id, contratista, tipo, texto, actor, creado)
      values (v.id, v.contratista, left(ch ->> 'kind', 30), left(ch ->> 'text', 400), 'Cliente', (ch ->> 'at')::timestamptz)
      on conflict do nothing;
  end loop;
end $$;

-- Registro desde el QR: valida, cifra el DNI y devuelve el número y el enlace definitivos.
create or replace function public.cliente_registrar(p_datos jsonb, p_dni text, p_consentimiento jsonb, p_cambios jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_id text; v_token text; v_datos jsonb; v_huella text; ch jsonb; v_recientes int;
begin
  perform public._valida_datos_cliente(p_datos);
  if coalesce(p_dni, '') !~ '^[0-9]{8}$' then raise exception 'El DNI debe tener 8 dígitos.'; end if;
  if coalesce((p_consentimiento ->> 'data')::boolean, false) is not true then
    raise exception 'Sin consentimiento no se pueden guardar los datos.';
  end if;
  -- Límite: 3 registros por celular por hora (antispam).
  select count(*) into v_recientes from public.citas
    where datos ->> 'phone' = p_datos ->> 'phone' and creado > now() - interval '1 hour';
  if v_recientes >= 3 then raise exception 'Demasiados registros con este celular. Intenta más tarde.'; end if;
  v_id := 'FT-2026-' || nextval('public.citas_numero_seq');
  v_token := substr(translate(encode(gen_random_bytes(9), 'base64'), '+/=', 'xyz'), 1, 10);
  v_datos := p_datos || jsonb_build_object('id', v_id, 'token', v_token, 'dni', '');
  insert into public.citas (id, token, contratista, estado, datos) values (v_id, v_token, p_datos ->> 'contractor', p_datos ->> 'status', v_datos);
  v_huella := encode(hmac(p_dni, public._clave(), 'sha256'), 'hex');
  insert into public.citas_privado (cita_id, dni_cifrado, dni_ultimos4, dni_huella)
    values (v_id, pgp_sym_encrypt(p_dni, public._clave()), right(p_dni, 4), v_huella);
  insert into public.consentimientos (cita_id, version, acepta_datos, acepta_recordatorios, agente)
    values (v_id, coalesce(p_consentimiento ->> 'version', 'v1'), true, coalesce((p_consentimiento ->> 'reminders')::boolean, false), left(p_consentimiento ->> 'agent', 200));
  for ch in select * from jsonb_array_elements(coalesce(p_cambios, '[]'::jsonb)) loop
    insert into public.cambios (cita_id, contratista, tipo, texto, actor, creado)
      values (v_id, p_datos ->> 'contractor', left(ch ->> 'kind', 30), left(ch ->> 'text', 400), 'Cliente', (ch ->> 'at')::timestamptz)
      on conflict do nothing;
  end loop;
  return jsonb_build_object('id', v_id, 'token', v_token);
end $$;

-- ¿Ya tiene una solicitud abierta? Requiere DNI y celular para no revelar datos de otros.
create or replace function public.cliente_existente(p_dni text, p_celular text) returns text
language sql stable security definer set search_path = public, extensions as $$
  select c.token from public.citas c join public.citas_privado p on p.cita_id = c.id
  where p.dni_huella = encode(hmac(p_dni, public._clave(), 'sha256'), 'hex')
    and c.datos ->> 'phone' = p_celular
    and c.estado not in ('Realizada', 'Cancelada', 'No realizada')
  order by c.creado desc limit 1
$$;

-- Derecho de cancelación (ARCO): borra los datos personales y deja la cita anonimizada.
create or replace function public.cliente_borrar(p_token text) returns void
language plpgsql security definer set search_path = public as $$
declare v public.citas;
begin
  select * into v from public.citas where token = p_token;
  if v.id is null then raise exception 'Enlace no válido.'; end if;
  update public.citas set datos = datos || jsonb_build_object(
      'name', 'Datos eliminados', 'phone', '', 'address', 'Datos eliminados', 'representative', null,
      'receiver', null, 'chat', '[]'::jsonb, 'flags', coalesce(datos -> 'flags', '{}'::jsonb) || '{"datosBorrados": true}'::jsonb,
      'status', case when estado in ('Realizada', 'Cancelada', 'No realizada', 'Cliente ausente') then estado else 'Cancelada' end)
    where id = v.id;
  delete from public.citas_privado where cita_id = v.id;
  delete from public.suscripciones_push where cita_token = p_token;
  insert into public.auditoria (accion, cita_id) values ('borrado por el titular', v.id);
end $$;

-- Embudo del formulario: el público solo puede agregar eventos con campos acotados.
create or replace function public.registrar_evento(p jsonb) returns void
language sql security definer set search_path = public as $$
  insert into public.eventos_formulario (sesion, origen, campana, paso, tipo, campo, detalle, cita_id)
  values (left(p ->> 'session', 40), left(p ->> 'origin', 10), left(p ->> 'campaign', 40), left(p ->> 'step', 30),
          left(p ->> 'type', 12), left(p ->> 'field', 30), left(p ->> 'detail', 160), left(p ->> 'apptId', 20))
$$;

-- Código de verificación del celular (modo simulado: la función devuelve el código).
create or replace function public.otp_enviar(p_celular text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_codigo text; v public.otp; v_modo text;
begin
  if p_celular !~ '^9[0-9]{2} [0-9]{3} [0-9]{3}$' then raise exception 'Celular no válido.'; end if;
  select * into v from public.otp where celular = p_celular;
  if v.bloqueado_hasta is not null and v.bloqueado_hasta > now() then raise exception 'Demasiados intentos. Espera 15 minutos.'; end if;
  if coalesce(v.enviados, 0) >= 5 and v.vence > now() - interval '1 hour' then raise exception 'Demasiados códigos enviados. Intenta en una hora.'; end if;
  v_codigo := lpad((floor(random() * 1000000))::int::text, 6, '0');
  insert into public.otp as o (celular, codigo_huella, vence, intentos, enviados)
    values (p_celular, encode(digest(v_codigo || p_celular, 'sha256'), 'hex'), now() + interval '10 minutes', 0, 1)
    on conflict (celular) do update set codigo_huella = excluded.codigo_huella, vence = excluded.vence, intentos = 0,
      enviados = case when o.vence > now() - interval '1 hour' then o.enviados + 1 else 1 end;
  select valor #>> '{}' into v_modo from public.config where clave = 'otp_modo';
  -- En modo "real" el código solo lo recibe la Edge Function (con service_role), que lo envía por SMS.
  if coalesce(v_modo, 'simulado') = 'simulado' or auth.role() = 'service_role' then return v_codigo; end if;
  return null;
end $$;

create or replace function public.otp_verificar(p_celular text, p_codigo text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v public.otp;
begin
  select * into v from public.otp where celular = p_celular;
  if v.celular is null or v.vence < now() then return 'vencido'; end if;
  if v.bloqueado_hasta is not null and v.bloqueado_hasta > now() then return 'bloqueado'; end if;
  if v.codigo_huella = encode(digest(p_codigo || p_celular, 'sha256'), 'hex') then
    update public.otp set codigo_huella = null, intentos = 0 where celular = p_celular;
    return 'ok';
  end if;
  update public.otp set intentos = intentos + 1,
    bloqueado_hasta = case when intentos + 1 >= 3 then now() + interval '15 minutes' else null end
    where celular = p_celular;
  return case when v.intentos + 1 >= 3 then 'bloqueado' else 'incorrecto' end;
end $$;

create or replace function public.guardar_push(p_token text, p_sub jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.citas where token = p_token) then raise exception 'Enlace no válido.'; end if;
  insert into public.suscripciones_push (endpoint, cita_token, datos) values (p_sub ->> 'endpoint', p_token, p_sub)
    on conflict (endpoint) do update set cita_token = excluded.cita_token, datos = excluded.datos;
end $$;

-- ---------------------------------------------------------------------------
-- Funciones del personal
-- ---------------------------------------------------------------------------

-- Pluz guarda el DNI de una cita creada en el agendamiento rápido o con los datos semilla.
create or replace function public.guardar_dni(p_cita text, p_dni text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if public.mi_rol() <> 'pluz' then raise exception 'Solo Pluz puede guardar el DNI.'; end if;
  if p_dni !~ '^[0-9]{8}$' then raise exception 'El DNI debe tener 8 dígitos.'; end if;
  insert into public.citas_privado (cita_id, dni_cifrado, dni_ultimos4, dni_huella)
    values (p_cita, pgp_sym_encrypt(p_dni, public._clave()), right(p_dni, 4), encode(hmac(p_dni, public._clave(), 'sha256'), 'hex'))
    on conflict (cita_id) do update set dni_cifrado = excluded.dni_cifrado, dni_ultimos4 = excluded.dni_ultimos4, dni_huella = excluded.dni_huella;
end $$;

-- Últimos 4 dígitos (para mostrarlo enmascarado) de las citas que ve Pluz.
create or replace function public.dni_enmascarados() returns table (cita_id text, ultimos4 text)
language sql stable security definer set search_path = public as $$
  select p.cita_id, p.dni_ultimos4 from public.citas_privado p where public.mi_rol() = 'pluz'
$$;

create or replace function public.revelar_dni(p_cita text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v text;
begin
  if public.mi_rol() <> 'pluz' then raise exception 'Solo Pluz puede ver el DNI.'; end if;
  select pgp_sym_decrypt(dni_cifrado, public._clave()) into v from public.citas_privado where cita_id = p_cita;
  insert into public.auditoria (usuario, accion, cita_id) values (auth.uid(), 'reveló el DNI', p_cita);
  return v;
end $$;

-- Exportación registrada (quién y cuándo).
create or replace function public.registrar_exportacion(p_detalle text) returns void
language sql security definer set search_path = public as $$
  insert into public.auditoria (usuario, accion) select auth.uid(), 'exportó ' || left(p_detalle, 60) where public.mi_rol() = 'pluz'
$$;

-- Borrado programado (Ley 29733): datos personales de citas cerradas hace más de N días.
create or replace function public.borrado_programado(p_dias integer default 30) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with viejas as (
    select id from public.citas
    where estado in ('Realizada', 'Cancelada', 'No realizada', 'Cliente ausente') and actualizado < now() - make_interval(days => p_dias)
      and coalesce((datos -> 'flags' ->> 'datosBorrados')::boolean, false) = false
  )
  update public.citas c set datos = c.datos || jsonb_build_object('name', 'Datos eliminados', 'phone', '', 'address', 'Datos eliminados',
      'representative', null, 'receiver', null, 'chat', '[]'::jsonb, 'flags', coalesce(c.datos -> 'flags', '{}'::jsonb) || '{"datosBorrados": true}'::jsonb)
    from viejas where c.id = viejas.id;
  get diagnostics n = row_count;
  delete from public.citas_privado p using public.citas c where p.cita_id = c.id and (c.datos -> 'flags' ->> 'datosBorrados')::boolean;
  delete from public.eventos_formulario where creado < now() - make_interval(days => p_dias * 3);
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Permisos de ejecución
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public;
grant execute on function public.ocupacion(), public.cita_publica(text), public.cliente_verificar(text, text),
  public.cliente_guardar(text, jsonb, jsonb), public.cliente_registrar(jsonb, text, jsonb, jsonb),
  public.cliente_existente(text, text), public.cliente_borrar(text), public.registrar_evento(jsonb),
  public.otp_enviar(text), public.otp_verificar(text, text), public.guardar_push(text, jsonb)
  to anon, authenticated;
grant execute on function public.mi_rol(), public.mi_contratista(), public.mi_cuadrilla(),
  public._puede_ver_cita(text, text), public.guardar_dni(text, text), public.dni_enmascarados(),
  public.revelar_dni(text), public.registrar_exportacion(text)
  to authenticated;
grant execute on function public.borrado_programado(integer) to service_role;
grant usage, select on sequence public.cambios_seq_seq, public.citas_numero_seq to authenticated;

-- ---------------------------------------------------------------------------
-- Tiempo real: los cambios llegan al instante a Pluz, contratistas y técnicos.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.citas; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.cambios; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.incidentes; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.config; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.eventos_formulario; exception when duplicate_object then null; end;
  end if;
end $$;

insert into public.config (clave, valor) values ('otp_modo', '"simulado"') on conflict do nothing;
