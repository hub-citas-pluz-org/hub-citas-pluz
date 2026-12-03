-- =====================================================================
-- Tiempo real (Supabase Realtime) y borrado programado de datos personales.
-- =====================================================================

-- Realtime respeta RLS: cada rol solo recibe los cambios que puede leer.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.solicitudes, public.eventos, public.cambios, public.incidentes, public.recordatorios;
  end if;
end $$;

-- Conservación (D9): los datos personales se borran 7 días después de la visita
-- (o de la solicitud, si nunca tuvo fecha).
create or replace function privado.borrar_datos_vencidos(p_dias integer default 7) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n integer := 0;
begin
  for r in select id from public.solicitudes
            where datos_borrados_en is null
              and coalesce(fecha, solicitada_en) < privado.hoy_lima() - p_dias loop
    perform privado.anonimizar(r.id, 'Plazo de conservación cumplido (' || p_dias || ' días)');
    n := n + 1;
  end loop;
  delete from public.posiciones_tecnico where registrado_en < now() - interval '1 day';
  delete from public.incidentes where vence_en < now() - interval '1 day';
  return n;
end;
$$;
revoke execute on function privado.borrar_datos_vencidos(integer) from public, anon, authenticated;

-- Tarea diaria a las 03:17 de Lima (08:17 UTC), si pg_cron está disponible.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('borrar-datos-vencidos', '17 8 * * *', 'select privado.borrar_datos_vencidos(7)');
  else
    raise notice 'pg_cron no está disponible: el borrado programado no se agenda.';
  end if;
end $$;
