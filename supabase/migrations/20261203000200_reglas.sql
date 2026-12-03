-- =====================================================================
-- Reglas de agenda en la base de datos (las mismas de src/lib/rules):
-- calendario, máquina de estados, plazo de visita y capacidad.
-- La base de datos rechaza cualquier cambio que las rompa, venga de donde venga.
-- La verificación de la ruta (desvío y llegada a tiempo) la hace el motor de rutas.
-- =====================================================================

-- Día de trabajo en Lima: si es domingo, se trabaja con el lunes.
create or replace function privado.hoy_lima() returns date
language sql stable set search_path = '' as $$
  select case when extract(isodow from d) = 7 then d + 1 else d end
  from (select (now() at time zone 'America/Lima')::date as d) x;
$$;

-- Franjas de 2 h: lunes a viernes 08:00–18:00, sábado 08:00–14:00, domingo sin visitas.
create or replace function privado.franjas(p_fecha date) returns text[]
language sql immutable set search_path = '' as $$
  select case
    when extract(isodow from p_fecha) between 1 and 5 then array['08:00–10:00', '10:00–12:00', '12:00–14:00', '14:00–16:00', '16:00–18:00']
    when extract(isodow from p_fecha) = 6 then array['08:00–10:00', '10:00–12:00', '12:00–14:00']
    else array[]::text[]
  end;
$$;

-- Estados que ocupan un lugar en la ruta de una cuadrilla.
create or replace function privado.estado_en_ruta(p_estado text) returns boolean
language sql immutable set search_path = '' as $$
  select p_estado in ('Franja ofrecida', 'Confirmada', 'Recordada', 'Reprogramada', 'En camino', 'Realizada', 'Cliente ausente');
$$;

-- ---------- Máquina de estados (sección 6.2) ----------
create table privado.estados (nombre text primary key);
insert into privado.estados values
  ('Pendiente de contacto'), ('Franja ofrecida'), ('Confirmada'), ('Recordada'), ('En camino'),
  ('Realizada'), ('Cliente ausente'), ('No realizada'), ('Reprogramada'), ('Cancelada');

alter table public.solicitudes add constraint estado_valido foreign key (estado) references privado.estados(nombre);

create table privado.transiciones (
  desde text not null references privado.estados(nombre),
  hacia text not null references privado.estados(nombre),
  primary key (desde, hacia)
);
-- Debe coincidir con TRANSICIONES en src/lib/rules/transitions.ts (lo verifican las pruebas).
insert into privado.transiciones values
  ('Pendiente de contacto', 'Franja ofrecida'),
  ('Pendiente de contacto', 'Confirmada'),
  ('Pendiente de contacto', 'Reprogramada'),
  ('Pendiente de contacto', 'Cancelada'),
  ('Franja ofrecida', 'Confirmada'),
  ('Franja ofrecida', 'Reprogramada'),
  ('Franja ofrecida', 'Cancelada'),
  ('Confirmada', 'Recordada'),
  ('Confirmada', 'En camino'),
  ('Confirmada', 'Reprogramada'),
  ('Confirmada', 'Cancelada'),
  ('Recordada', 'En camino'),
  ('Recordada', 'Reprogramada'),
  ('Recordada', 'Cancelada'),
  ('Reprogramada', 'Confirmada'),
  ('Reprogramada', 'Recordada'),
  ('Reprogramada', 'En camino'),
  ('Reprogramada', 'Cancelada'),
  ('En camino', 'Realizada'),
  ('En camino', 'Cliente ausente'),
  ('En camino', 'No realizada'),
  ('En camino', 'Reprogramada'),
  ('En camino', 'Cancelada'),
  ('Cliente ausente', 'Reprogramada');

create or replace function privado.validar_solicitud() returns trigger
language plpgsql set search_path = '' as $$
declare
  n integer;
  ocupadas integer;
  del_dia integer;
  cambia_agenda boolean;
begin
  -- Carga de datos de prueba o tareas internas: sin validación.
  if coalesce(current_setting('hub.sin_validar', true), '') = 'on' then
    new.actualizado_en := now();
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.estado is distinct from old.estado
       and not exists (select 1 from privado.transiciones t where t.desde = old.estado and t.hacia = new.estado) then
      raise exception 'No se puede pasar de «%» a «%».', old.estado, new.estado using errcode = 'P0001';
    end if;
    if new.solicitada_en is distinct from old.solicitada_en or new.contratista_id is distinct from old.contratista_id
       or new.token is distinct from old.token or new.id is distinct from old.id then
      raise exception 'Estos datos de la solicitud no se pueden cambiar.' using errcode = 'P0001';
    end if;
    cambia_agenda := new.fecha is distinct from old.fecha or new.franja is distinct from old.franja;
  else
    if new.estado not in ('Pendiente de contacto', 'Franja ofrecida', 'Confirmada') then
      raise exception 'Una solicitud nueva no puede empezar en «%».', new.estado using errcode = 'P0001';
    end if;
    cambia_agenda := new.fecha is not null;
  end if;

  if (new.fecha is null) <> (new.franja is null) then
    raise exception 'La fecha y la franja van juntas.' using errcode = 'P0001';
  end if;

  if new.fecha is not null and (cambia_agenda or tg_op = 'INSERT') then
    if not (new.franja = any (privado.franjas(new.fecha))) then
      raise exception 'La franja % no existe ese día.', new.franja using errcode = 'P0001';
    end if;
    if new.fecha < privado.hoy_lima() then
      raise exception 'No se puede agendar en una fecha pasada.' using errcode = 'P0001';
    end if;
    n := new.fecha - new.solicitada_en;
    if n < 1 or n > 4 then
      raise exception 'Fuera del plazo: sería el día % desde la solicitud (visita del día 1 al 3; el día 4 solo si cabe en una ruta).', n using errcode = 'P0001';
    end if;
    if n = 4 and not exists (
      select 1 from public.solicitudes s
      where s.id <> new.id and s.contratista_id = new.contratista_id and s.fecha = new.fecha
        and privado.estado_en_ruta(s.estado)
        and (new.cuadrilla_id is null or s.cuadrilla_id = new.cuadrilla_id)
    ) then
      raise exception 'El día 4 solo se acepta si ya hay una ruta programada ese día.' using errcode = 'P0001';
    end if;
  end if;

  -- Capacidad: 2 visitas por cuadrilla y franja, 5 por cuadrilla y día.
  if new.cuadrilla_id is not null and new.fecha is not null and privado.estado_en_ruta(new.estado)
     and (tg_op = 'INSERT' or cambia_agenda or new.cuadrilla_id is distinct from old.cuadrilla_id
          or privado.estado_en_ruta(old.estado) is distinct from true) then
    select count(*) filter (where s.franja = new.franja), count(*)
      into ocupadas, del_dia
      from public.solicitudes s
     where s.id <> new.id and s.cuadrilla_id = new.cuadrilla_id and s.fecha = new.fecha and privado.estado_en_ruta(s.estado);
    if ocupadas >= 2 then
      raise exception 'La Cuadrilla % ya tiene % visitas en %.', right(new.cuadrilla_id, 1), ocupadas, new.franja using errcode = 'P0001';
    end if;
    if del_dia >= 5 then
      raise exception 'La Cuadrilla % ya tiene 5 visitas ese día.', right(new.cuadrilla_id, 1) using errcode = 'P0001';
    end if;
  end if;

  new.banderas := coalesce(new.banderas, '{}'::jsonb)
    || jsonb_build_object('sin_cuadrilla', new.modo_asignacion = 'sin' and new.fecha is not null);
  if tg_op = 'UPDATE' then
    new.version := old.version + 1;
  end if;
  new.actualizado_en := now();
  return new;
end;
$$;

create trigger validar_solicitud
  before insert or update on public.solicitudes
  for each row execute function privado.validar_solicitud();
