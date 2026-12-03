// Crea las cuentas del personal (Pluz, contratistas y técnicos) con su rol.
// Uso (en tu computadora, NUNCA en el frontend):
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... CLAVE_INICIAL='...' node supabase/scripts/crear-usuarios.mjs
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY, pass = process.env.CLAVE_INICIAL;
if (!url || !key || !pass) { console.error('Faltan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o CLAVE_INICIAL'); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false } });

const cuentas = [
  { email: 'pluz@hubcitas.test', rol: 'pluz', nombre: 'Ejecutivo comercial' },
  { email: 'contratista.a@hubcitas.test', rol: 'contratista', contratista: 'A', nombre: 'Planificación A' },
  { email: 'contratista.b@hubcitas.test', rol: 'contratista', contratista: 'B', nombre: 'Planificación B' },
  ...['A', 'B'].flatMap((c) => ['1', '2', '3'].map((n) => ({ email: `tecnico.${c.toLowerCase()}${n}@hubcitas.test`, rol: 'tecnico', contratista: c, cuadrilla: n, nombre: `Técnico ${c}${n}` })))
];

for (const c of cuentas) {
  let { data, error } = await sb.auth.admin.createUser({ email: c.email, password: pass, email_confirm: true });
  if (error && /already/i.test(error.message)) {
    const list = await sb.auth.admin.listUsers({ perPage: 1000 });
    data = { user: list.data.users.find((u) => u.email === c.email) };
    error = null;
  }
  if (error) { console.error(c.email, error.message); continue; }
  const r = await sb.from('perfiles').upsert({ user_id: data.user.id, rol: c.rol, contratista: c.contratista ?? null, cuadrilla: c.cuadrilla ?? null, nombre: c.nombre });
  console.log(r.error ? '✗ ' + c.email + ' ' + r.error.message : '✓ ' + c.email);
}
