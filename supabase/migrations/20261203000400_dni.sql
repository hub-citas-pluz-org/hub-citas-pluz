-- =====================================================================
-- DNI cifrado con pgcrypto. La clave se genera dentro de la base de datos y
-- se guarda en Supabase Vault: nunca pasa por el repositorio ni por el navegador.
-- Solo Pluz puede ver un DNI completo, con una RPC que deja registro.
-- =====================================================================

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'dni_clave') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'base64'), 'dni_clave', 'Clave para cifrar los DNI (pgcrypto).');
  end if;
end $$;

create or replace function privado.clave_dni() returns text
language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'dni_clave' limit 1;
$$;

create or replace function privado.cifrar_dni(p_dni text) returns bytea
language plpgsql security definer set search_path = '' as $$
begin
  if p_dni is null then return null; end if;
  if p_dni !~ '^[0-9]{8}$' then
    raise exception 'El DNI debe tener 8 dígitos.' using errcode = 'P0001';
  end if;
  return extensions.pgp_sym_encrypt(p_dni, privado.clave_dni(), 'cipher-algo=aes256');
end;
$$;

create or replace function privado.descifrar_dni(p bytea) returns text
language sql stable security definer set search_path = '' as $$
  select case when p is null then null else extensions.pgp_sym_decrypt(p, privado.clave_dni()) end;
$$;

revoke execute on function privado.clave_dni(), privado.cifrar_dni(text), privado.descifrar_dni(bytea) from public, anon, authenticated;

-- RPC exclusiva de Pluz: devuelve el DNI completo y registra quién lo vio.
create or replace function public.revelar_dni(p_id text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_dni text;
  v_perfil public.perfiles;
begin
  v_perfil := privado.perfil_actual();
  if v_perfil.rol is distinct from 'pluz' then
    raise exception 'Solo Pluz puede ver el DNI completo.' using errcode = '42501';
  end if;
  select privado.descifrar_dni(p.dni_cifrado) into v_dni
    from public.solicitudes s join public.personas p on p.id = s.persona_id
   where s.id = p_id;
  if v_dni is null then
    raise exception 'No hay DNI registrado para esta solicitud.' using errcode = 'P0002';
  end if;
  insert into public.auditoria_dni (usuario, solicitud_id) values (v_perfil.email, p_id);
  return v_dni;
end;
$$;
revoke execute on function public.revelar_dni(text) from public, anon;
grant execute on function public.revelar_dni(text) to authenticated;
