-- =====================================================================
-- Funciones (RPC) que usa la aplicación. Validan rol, permisos por campo y
-- límites de intentos en el servidor; las reglas de agenda las aplica el
-- disparador validar_solicitud (20261203000200_reglas.sql).
-- =====================================================================

-- ---------- Utilidades internas ----------
create or replace function privado.token_nuevo(p_largo integer default 10) returns text
language plpgsql volatile set search_path = '' as $$
declare
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  b bytea := extensions.gen_random_bytes(p_largo);
  t text := '';
begin
  for i in 0 .. p_largo - 1 loop
    t := t || substr(abc, (get_byte(b, i) % length(abc)) + 1, 1);
  end loop;
  return t;
end;
$$;

create or replace function privado.ts(p timestamptz) returns text
language sql immutable set search_path = '' as $$
  select to_char(p at time zone 'America/Lima', 'YYYY-MM-DD"T"HH24:MI:SS') || '-05:00';
$$;

-- Límite de intentos. Ojo: si la función termina en error, PostgreSQL deshace también
-- el registro del intento; por eso los casos de "enlace no válido" responden sin error.
create or replace function privado.excede(p_clave text, p_max integer, p_ventana interval) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(*) from privado.intentos where clave = p_clave and creado_en > now() - p_ventana) >= p_max;
$$;

create or replace function privado.registrar_intento(p_clave text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into privado.intentos (clave) values (left(p_clave, 120));
  delete from privado.intentos where creado_en < now() - interval '1 day';
end;
$$;

-- Lanza un error si se supera `p_max` en la ventana; si no, cuenta el intento.
create or replace function privado.limitar(p_clave text, p_max integer, p_ventana interval) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if privado.excede(p_clave, p_max, p_ventana) then
    raise exception 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.' using errcode = 'P0001';
  end if;
  perform privado.registrar_intento(p_clave);
end;
$$;

-- IP de quien llama (Supabase la pasa en los encabezados de la petición).
create or replace function privado.ip() returns text
language sql stable set search_path = '' as $$
  select coalesce(split_part(nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ',', 1), 'local');
$$;

-- Una solicitud en el formato de la aplicación (src/lib/rules/types.ts → Appt), según quién la mira.
create or replace function privado.cita_json(p_id text, p_rol text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', s.id,
    'name', coalesce(p.nombre, 'Datos borrados'),
    'phone', case when p_rol = 'tecnico' then p.celular else privado.mascara_celular(p.celular) end,
    'dni', case when p_rol = 'pluz' and p.dni_ultimos4 is not null then '****' || p.dni_ultimos4 else '' end,
    'zone', s.distrito,
    'address', coalesce(d.texto, ''),
    'pt', jsonb_build_array(coalesce(d.lat, 0), coalesce(d.lng, 0)),
    'node', coalesce(d.nodo, 0),
    'status', s.estado,
    'contractor', s.contratista_id,
    'crew', right(s.cuadrilla_id, 1),
    'requested', s.solicitada_en,
    'date', s.fecha,
    'slot', s.franja,
    'attempts', s.intentos,
    'addressValid', coalesce(d.estado_validacion = 'ok', false),
    'token', case when p_rol in ('pluz', 'cliente') then s.token else '' end,
    'history', case when p_rol = 'cliente' then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('kind', e.tipo, 'text', e.texto, 'actor', e.actor, 'at', privado.ts(e.creado_en)) order by e.creado_en, e.id)
        from public.eventos e where e.solicitud_id = s.id), '[]'::jsonb) end,
    'chat', case when p_rol in ('pluz', 'cliente') then coalesce((
      select jsonb_agg(jsonb_build_object('from', m.de, 'text', m.texto, 'at', privado.ts(m.creado_en)) || m.datos order by m.id)
        from public.mensajes m where m.solicitud_id = s.id), '[]'::jsonb) else '[]'::jsonb end,
    'representative', s.representante,
    'comment', s.comentario,
    'arrived', s.llegada,
    'needsConfirm', s.requiere_confirmacion,
    'assign', s.asignacion,
    'eta', s.eta,
    'result', s.resultado,
    'quick', case when s.rapida then true end,
    'version', s.version
  ))
  from public.solicitudes s
  left join public.personas p on p.id = s.persona_id
  left join public.direcciones d on d.solicitud_id = s.id
  where s.id = p_id;
$$;

-- Aplica los cambios de una solicitud con la lista de campos que cada rol puede tocar.
create or replace function privado.aplicar_cita(p_rol text, p_cita jsonb, p_perfil public.perfiles, p_id_permitido text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.solicitudes;
  c jsonb := coalesce(p_cita -> 'campos', '{}'::jsonb);
  k text;
  permitidos text[];
  estados_destino text[];
begin
  select * into s from public.solicitudes where id = p_cita ->> 'id' for update;
  if not found then
    raise exception 'La solicitud % no existe.', p_cita ->> 'id' using errcode = 'P0002';
  end if;
  if s.datos_borrados_en is not null then
    raise exception 'Los datos de esta solicitud fueron borrados.' using errcode = 'P0001';
  end if;

  -- ¿Puede tocar esta solicitud?
  if not coalesce((case p_rol
      when 'pluz' then true
      when 'contratista' then s.contratista_id = p_perfil.contratista_id
      when 'tecnico' then s.cuadrilla_id = p_perfil.cuadrilla_id and s.fecha = privado.hoy_lima()
      when 'cliente' then s.id = p_id_permitido
      else false end), false) then
    raise exception 'No tienes permiso para cambiar esta solicitud.' using errcode = '42501';
  end if;

  -- Cambios simultáneos: si otra persona la actualizó antes, se rechaza.
  if p_cita ? 'version' and (p_cita ->> 'version')::integer <> s.version then
    raise exception 'Otra persona actualizó esta cita hace un momento. Se recargó la información; vuelve a intentarlo.' using errcode = '40001';
  end if;

  permitidos := case p_rol
    when 'pluz' then array['status', 'date', 'slot', 'crew', 'assign', 'attempts', 'needsConfirm', 'representative', 'comment', 'arrived', 'eta', 'result', 'addressValid']
    when 'contratista' then array['status', 'date', 'slot', 'crew', 'assign', 'needsConfirm', 'arrived']
    when 'tecnico' then array['status', 'eta', 'arrived', 'result', 'comment']
    when 'cliente' then array['status', 'date', 'slot', 'crew', 'assign', 'needsConfirm', 'representative', 'arrived']
  end;
  for k in select jsonb_object_keys(c) loop
    if not (k = any (permitidos)) then
      raise exception 'Tu rol no puede cambiar el dato «%».', k using errcode = '42501';
    end if;
  end loop;

  estados_destino := case p_rol
    when 'contratista' then array['Reprogramada']
    when 'tecnico' then array['En camino', 'Realizada', 'Cliente ausente', 'No realizada']
    when 'cliente' then array['Confirmada', 'Reprogramada', 'Cancelada']
    else null end;
  if c ? 'status' and c ->> 'status' <> s.estado and estados_destino is not null and not ((c ->> 'status') = any (estados_destino)) then
    raise exception 'Tu rol no puede pasar la cita a «%».', c ->> 'status' using errcode = '42501';
  end if;
  if p_rol = 'cliente' and c ? 'arrived' and (c ->> 'arrived')::boolean then
    raise exception 'Dato no permitido.' using errcode = '42501';
  end if;

  update public.solicitudes set
    estado = case when c ? 'status' then c ->> 'status' else estado end,
    fecha = case when c ? 'date' then (c ->> 'date')::date else fecha end,
    franja = case when c ? 'slot' then c ->> 'slot' else franja end,
    cuadrilla_id = case when c ? 'crew' then case when jsonb_typeof(c -> 'crew') = 'null' then null else s.contratista_id || (c ->> 'crew') end else cuadrilla_id end,
    asignacion = case when c ? 'assign' then nullif(c -> 'assign', 'null'::jsonb) else asignacion end,
    modo_asignacion = case when c ? 'assign' then c -> 'assign' ->> 'mode' else modo_asignacion end,
    intentos = case when c ? 'attempts' then (c ->> 'attempts')::integer else intentos end,
    requiere_confirmacion = case when c ? 'needsConfirm' then coalesce((c ->> 'needsConfirm')::boolean, false) else requiere_confirmacion end,
    representante = case when c ? 'representative' then left(nullif(trim(c ->> 'representative'), ''), 120) else representante end,
    comentario = case when c ? 'comment' then left(coalesce(c ->> 'comment', ''), 500) else comentario end,
    llegada = case when c ? 'arrived' then coalesce((c ->> 'arrived')::boolean, false) else llegada end,
    eta = case when c ? 'eta' then left(c ->> 'eta', 10) else eta end,
    resultado = case when c ? 'result' then c ->> 'result' else resultado end
  where id = s.id;

  if c ? 'addressValid' then
    update public.direcciones set estado_validacion = case when (c ->> 'addressValid')::boolean then 'ok' else 'por_validar' end
     where solicitud_id = s.id and estado_validacion <> 'fuera_de_cobertura';
  end if;
end;
$$;

-- Historial, conversación y cambios que acompañan a una acción.
create or replace function privado.agregar_registros(p_rol text, p jsonb, p_ids text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
  v_actor text;
begin
  if jsonb_array_length(coalesce(p -> 'eventos', '[]')) > 20 or jsonb_array_length(coalesce(p -> 'mensajes', '[]')) > 12
     or jsonb_array_length(coalesce(p -> 'cambios', '[]')) > 10 then
    raise exception 'Demasiados registros en una sola acción.' using errcode = 'P0001';
  end if;
  for r in select * from jsonb_array_elements(coalesce(p -> 'eventos', '[]')) loop
    if not ((r ->> 'id') = any (p_ids)) then raise exception 'Registro de otra solicitud.' using errcode = '42501'; end if;
    v_actor := left(coalesce(r ->> 'actor', ''), 60);
    if p_rol = 'cliente' and v_actor not in ('Cliente', 'Sistema') then v_actor := 'Cliente'; end if;
    insert into public.eventos (solicitud_id, tipo, actor, texto, datos)
    values (r ->> 'id', left(r ->> 'kind', 30), v_actor, left(r ->> 'text', 600), jsonb_build_object('rol', p_rol));
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p -> 'mensajes', '[]')) loop
    if not ((r ->> 'id') = any (p_ids)) then raise exception 'Mensaje de otra solicitud.' using errcode = '42501'; end if;
    insert into public.mensajes (solicitud_id, de, texto, datos)
    values (r ->> 'id', r ->> 'from', left(r ->> 'text', 1000),
            jsonb_strip_nulls(jsonb_build_object('link', r -> 'link', 'quick', r -> 'quick', 'options', r -> 'options')));
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p -> 'cambios', '[]')) loop
    if not ((r ->> 'id') = any (p_ids)) then raise exception 'Cambio de otra solicitud.' using errcode = '42501'; end if;
    v_actor := left(coalesce(r ->> 'actor', ''), 60);
    if p_rol = 'cliente' and v_actor not in ('Cliente', 'Sistema') then v_actor := 'Cliente'; end if;
    insert into public.cambios (solicitud_id, contratista_id, tipo, actor, texto)
    select s.id, s.contratista_id, r ->> 'kind', v_actor, left(r ->> 'text', 600)
      from public.solicitudes s where s.id = r ->> 'id';
  end loop;
end;
$$;

-- Borra los datos personales de una solicitud y conserva solo lo necesario para los reportes.
create or replace function privado.anonimizar(p_id text, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_persona uuid;
begin
  select persona_id into v_persona from public.solicitudes where id = p_id for update;
  perform set_config('hub.sin_validar', 'on', true);
  update public.solicitudes set persona_id = null, representante = null, comentario = '', eta = null,
         codigo_visita_hash = null, datos_borrados_en = now() where id = p_id;
  perform set_config('hub.sin_validar', 'off', true);
  update public.direcciones set texto = null, referencia = null, lat = null, lng = null, nodo = null where solicitud_id = p_id;
  delete from public.mensajes where solicitud_id = p_id;
  delete from public.eventos where solicitud_id = p_id;
  delete from public.cambios where solicitud_id = p_id;
  delete from public.receptores where solicitud_id = p_id;
  delete from public.suscripciones_push where solicitud_id = p_id;
  update public.resultados_visita set foto_path = null, comentario = null where solicitud_id = p_id;
  if v_persona is not null and not exists (select 1 from public.solicitudes where persona_id = v_persona) then
    delete from public.personas where id = v_persona;
  end if;
  insert into public.eventos (solicitud_id, tipo, actor, texto) values (p_id, 'datos_borrados', 'Sistema', p_motivo);
end;
$$;

-- ---------- Personal (Pluz, Contratista, Técnico) ----------
create or replace function public.mi_perfil() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('email', p.email, 'rol', p.rol, 'nombre', p.nombre,
         'contratista', p.contratista_id, 'cuadrilla', right(p.cuadrilla_id, 1)))
  from (select (privado.perfil_actual()).*) p where p.email is not null;
$$;

-- Todo lo que necesita la pantalla del rol, en una sola consulta.
create or replace function public.obtener_tablero() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v public.perfiles := privado.perfil_actual();
begin
  if v.rol is null then
    raise exception 'Tu usuario no tiene un perfil asignado.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'hoy', privado.hoy_lima(),
    'citas', coalesce((select jsonb_agg(privado.cita_json(s.id, v.rol) order by s.id)
                        from public.solicitudes s
                       where privado.puede_ver(s.contratista_id, s.cuadrilla_id, s.fecha)), '[]'::jsonb),
    'cambios', case when v.rol in ('pluz', 'contratista') then coalesce((
       select jsonb_agg(jsonb_build_object('seq', c.seq, 'id', c.solicitud_id, 'contractor', c.contratista_id, 'kind', c.tipo,
                                           'text', c.texto, 'actor', c.actor, 'at', privado.ts(c.creado_en)) order by c.seq desc)
         from public.cambios c
        where v.rol = 'pluz' or c.contratista_id = v.contratista_id), '[]'::jsonb) else '[]'::jsonb end,
    'seq', coalesce((select max(seq) from public.cambios), 0),
    'vistos', jsonb_build_object(
       'A', coalesce((select seq from public.vistos_contratista where contratista_id = 'A'), 0),
       'B', coalesce((select seq from public.vistos_contratista where contratista_id = 'B'), 0))
  );
end;
$$;

-- Guarda una acción del personal: cambios de citas + historial + conversación + cambios del contratista.
create or replace function public.guardar_cambios(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v public.perfiles := privado.perfil_actual();
  r jsonb;
  ids text[] := '{}';
begin
  if v.rol is null then
    raise exception 'Tu usuario no tiene un perfil asignado.' using errcode = '42501';
  end if;
  perform privado.limitar('personal:' || v.email, 120, interval '1 minute');
  for r in select * from jsonb_array_elements(coalesce(p -> 'citas', '[]')) loop
    perform privado.aplicar_cita(v.rol, r, v, null);
    ids := ids || (r ->> 'id');
  end loop;
  -- Registros de solicitudes que el rol puede ver aunque no cambien sus datos.
  select ids || coalesce(array_agg(distinct x), '{}') into ids
    from (select jsonb_array_elements(coalesce(p -> 'eventos', '[]') || coalesce(p -> 'mensajes', '[]') || coalesce(p -> 'cambios', '[]')) ->> 'id' as x) q
   where privado.puede_ver_solicitud(x);
  perform privado.agregar_registros(v.rol, p, ids);
  return jsonb_build_object('ok', true);
end;
$$;

-- Pluz registra una solicitud nueva (agendamiento rápido). Devuelve el número y el enlace.
create or replace function public.crear_solicitud(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v public.perfiles := privado.perfil_actual();
  c jsonb := p -> 'cita';
  v_persona uuid;
  v_id text;
  v_token text := privado.token_nuevo(10);
begin
  if v.rol is distinct from 'pluz' then
    raise exception 'Solo Pluz puede registrar solicitudes.' using errcode = '42501';
  end if;
  perform privado.limitar('crear:' || v.email, 30, interval '1 minute');
  if coalesce(trim(c ->> 'name'), '') = '' then raise exception 'Escribe el nombre del cliente.' using errcode = 'P0001'; end if;
  if (c ->> 'phone') !~ '^9[0-9]{2} [0-9]{3} [0-9]{3}$' then raise exception 'Usa el formato 9XX XXX XXX.' using errcode = 'P0001'; end if;

  insert into public.personas (nombre, dni_cifrado, dni_ultimos4, celular)
  values (trim(c ->> 'name'), privado.cifrar_dni(c ->> 'dni'), right(c ->> 'dni', 4), c ->> 'phone')
  returning id into v_persona;

  insert into public.solicitudes (token, persona_id, origen, estado, distrito, contratista_id, cuadrilla_id, modo_asignacion,
    asignacion, fecha, franja, solicitada_en, requiere_confirmacion, intentos, rapida)
  values (v_token, v_persona, 'pluz', c ->> 'status', c ->> 'zone', c ->> 'contractor',
    case when c ->> 'crew' is null then null else (c ->> 'contractor') || (c ->> 'crew') end,
    c -> 'assign' ->> 'mode', nullif(c -> 'assign', 'null'::jsonb), (c ->> 'date')::date, c ->> 'slot', privado.hoy_lima(),
    coalesce((c ->> 'needsConfirm')::boolean, false), coalesce((c ->> 'attempts')::integer, 0), true)
  returning id into v_id;

  insert into public.direcciones (solicitud_id, texto, lat, lng, nodo, distrito_detectado, origen_pin, estado_validacion)
  values (v_id, left(c ->> 'address', 200), (c -> 'pt' ->> 0)::double precision, (c -> 'pt' ->> 1)::double precision,
          (c ->> 'node')::integer, c ->> 'zone', 'manual', 'ok');

  -- Los registros llegan con el número provisional del navegador: se reemplaza por el definitivo.
  perform privado.agregar_registros('pluz',
    jsonb_build_object(
      'eventos', (select coalesce(jsonb_agg(e || jsonb_build_object('id', v_id, 'text', replace(e ->> 'text', coalesce(p ->> 'provisional', v_id), v_id))), '[]') from jsonb_array_elements(coalesce(p -> 'eventos', '[]')) e),
      'mensajes', (select coalesce(jsonb_agg(e || jsonb_build_object('id', v_id, 'text', replace(e ->> 'text', coalesce(p ->> 'provisional', v_id), v_id))), '[]') from jsonb_array_elements(coalesce(p -> 'mensajes', '[]')) e),
      'cambios', (select coalesce(jsonb_agg(e || jsonb_build_object('id', v_id, 'text', replace(e ->> 'text', coalesce(p ->> 'provisional', v_id), v_id))), '[]') from jsonb_array_elements(coalesce(p -> 'cambios', '[]')) e)),
    array[v_id]);
  return jsonb_build_object('id', v_id, 'token', v_token);
end;
$$;

-- Marca como vistos todos los cambios registrados hasta ahora.
create or replace function public.marcar_vistos(p_contratista text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.perfiles := privado.perfil_actual();
begin
  if not (v.rol = 'pluz' or (v.rol = 'contratista' and v.contratista_id = p_contratista)) then
    raise exception 'No tienes permiso.' using errcode = '42501';
  end if;
  insert into public.vistos_contratista (contratista_id, seq)
  values (p_contratista, coalesce((select max(seq) from public.cambios), 0))
  on conflict (contratista_id) do update set seq = greatest(public.vistos_contratista.seq, excluded.seq);
end;
$$;

-- El técnico valida el código de 4 dígitos que le dicta el cliente, sin verlo antes.
create or replace function public.validar_codigo_visita(p_id text, p_codigo text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v public.perfiles := privado.perfil_actual();
  s public.solicitudes;
  ok boolean;
begin
  select * into s from public.solicitudes where id = p_id;
  if v.rol is distinct from 'tecnico' or s.cuadrilla_id is distinct from v.cuadrilla_id or s.fecha is distinct from privado.hoy_lima() then
    raise exception 'No tienes permiso.' using errcode = '42501';
  end if;
  perform privado.limitar('codigo:' || p_id, 5, interval '1 hour');
  ok := s.codigo_visita_hash is not null and p_codigo ~ '^[0-9]{4}$'
        and extensions.crypt(p_codigo, s.codigo_visita_hash) = s.codigo_visita_hash;
  if ok then
    perform set_config('hub.sin_validar', 'on', true);
    update public.solicitudes set banderas = banderas || '{"verificada_con_codigo": true}' where id = p_id;
    perform set_config('hub.sin_validar', 'off', true);
  end if;
  return ok;
end;
$$;

-- ---------- Cliente (enlace único, sin cuenta) ----------
-- Devuelve null si el enlace no existe o sus datos ya se borraron.
create or replace function privado.solicitud_por_token(p_token text) returns public.solicitudes
language plpgsql stable security definer set search_path = '' as $$
declare s public.solicitudes;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9]{6,32}$' then return null; end if;
  select * into s from public.solicitudes where token = p_token and datos_borrados_en is null;
  return s;
end;
$$;

-- Control común de las funciones del cliente: límite por IP y bloqueo tras 10 enlaces falsos
-- en 15 minutos. Devuelve la solicitud, o null si hay que responder con error.
create or replace function privado.entrada_cliente(p_token text, p_accion text, p_max integer, p_ventana interval)
returns public.solicitudes
language plpgsql security definer set search_path = '' as $$
declare
  v_ip text := privado.ip();
  s public.solicitudes;
begin
  if privado.excede('ip:' || v_ip, 300, interval '1 minute') or privado.excede('invalido:' || v_ip, 10, interval '15 minutes')
     or privado.excede(p_accion || ':' || left(coalesce(p_token, ''), 32), p_max, p_ventana) then
    perform set_config('hub.motivo', 'demasiados_intentos', true);
    return null;
  end if;
  perform privado.registrar_intento('ip:' || v_ip);
  s := privado.solicitud_por_token(p_token);
  if s.id is null then
    perform privado.registrar_intento('invalido:' || v_ip);
    perform set_config('hub.motivo', 'enlace_no_valido', true);
    return null;
  end if;
  perform privado.registrar_intento(p_accion || ':' || p_token);
  return s;
end;
$$;

create or replace function privado.error_cliente() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('error', coalesce(nullif(current_setting('hub.motivo', true), ''), 'enlace_no_valido'));
$$;

-- Su propia cita y, para calcular horarios, la ocupación de las rutas sin datos de nadie.
-- Respuesta: {hoy, cita, ocupacion} o {error: 'enlace_no_valido' | 'demasiados_intentos'}.
create or replace function public.cliente_obtener(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.solicitudes;
begin
  s := privado.entrada_cliente(p_token, 'ver', 60, interval '1 minute');
  if s.id is null then return privado.error_cliente(); end if;
  return jsonb_build_object(
    'hoy', privado.hoy_lima(),
    'cita', privado.cita_json(s.id, 'cliente'),
    'ocupacion', coalesce((
      select jsonb_agg(jsonb_build_object('crew', right(o.cuadrilla_id, 1), 'date', o.fecha, 'slot', o.franja, 'node', d.nodo, 'status', o.estado))
        from public.solicitudes o join public.direcciones d on d.solicitud_id = o.id
       where o.contratista_id = s.contratista_id and o.id <> s.id and o.cuadrilla_id is not null
         and o.fecha between privado.hoy_lima() and s.solicitada_en + 4
         and privado.estado_en_ruta(o.estado) and d.nodo is not null), '[]'::jsonb)
  );
end;
$$;

-- Respuesta: {ok: true} o {error}. Un cambio no permitido sí termina en error (y se deshace).
create or replace function public.cliente_guardar(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.solicitudes;
  r jsonb;
begin
  s := privado.entrada_cliente(p_token, 'guardar', 20, interval '1 hour');
  if s.id is null then return privado.error_cliente(); end if;
  for r in select * from jsonb_array_elements(coalesce(p -> 'citas', '[]')) loop
    perform privado.aplicar_cita('cliente', r, null, s.id);
  end loop;
  perform privado.agregar_registros('cliente', p, array[s.id]);
  return jsonb_build_object('ok', true);
end;
$$;

-- Respuesta: {ok: true} o {error}.
create or replace function public.borrar_mis_datos(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.solicitudes;
  cancelada boolean := false;
begin
  s := privado.entrada_cliente(p_token, 'borrar', 5, interval '1 hour');
  if s.id is null then return privado.error_cliente(); end if;
  if s.estado not in ('Realizada', 'Cancelada', 'Cliente ausente', 'No realizada') then
    perform set_config('hub.sin_validar', 'on', true);
    update public.solicitudes set estado = 'Cancelada' where id = s.id;
    perform set_config('hub.sin_validar', 'off', true);
    cancelada := true;
  end if;
  perform privado.anonimizar(s.id, 'El cliente pidió borrar sus datos');
  -- Después de anonimizar, para que el contratista vea que el cupo quedó libre.
  if cancelada then
    insert into public.cambios (solicitud_id, contratista_id, tipo, actor, texto)
    values (s.id, s.contratista_id, 'cancelacion', 'Cliente', 'El cliente borró sus datos y canceló la visita');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- Permisos de ejecución ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.mi_perfil(), public.obtener_tablero(), public.guardar_cambios(jsonb),
  public.crear_solicitud(jsonb), public.marcar_vistos(text), public.validar_codigo_visita(text, text),
  public.revelar_dni(text) to authenticated;
grant execute on function public.cliente_obtener(text), public.cliente_guardar(text, jsonb), public.borrar_mis_datos(text) to anon, authenticated;

-- Las funciones internas («privado») no se pueden llamar directamente; solo las que usan las políticas de RLS.
revoke execute on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.puede_ver(text, text, date), privado.puede_ver_solicitud(text),
  privado.rol_actual(), privado.perfil_actual(), privado.hoy_lima() to authenticated;
