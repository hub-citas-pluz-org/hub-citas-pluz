#!/usr/bin/env node
/* Aplica las migraciones (y opcionalmente la semilla) a un proyecto de Supabase usando la
 * API de administración (HTTPS), sin instalar nada más. Recuerda cuáles ya se aplicaron.
 *
 * Uso:
 *   SUPABASE_PROJECT_REF=abcd1234 SUPABASE_ACCESS_TOKEN=... node scripts/supabase-aplicar.mjs [--semilla] [--revisar]
 *     --revisar   solo muestra qué falta aplicar (no cambia nada)
 *     --semilla   además carga supabase/seed.sql (las 34 citas inventadas; reemplaza la semilla anterior)
 *
 * SUPABASE_ACCESS_TOKEN es un token personal (supabase.com → Account → Access Tokens). Es SECRETO:
 * no lo pegues en el chat ni lo subas al repositorio. Detrás de un proxy, usa NODE_USE_ENV_PROXY=1. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ref = process.env.SUPABASE_PROJECT_REF;
const token = process.env.SUPABASE_ACCESS_TOKEN || 'inyectado-por-el-proxy';
const revisar = process.argv.includes('--revisar');
const semilla = process.argv.includes('--semilla');
if (!ref || !/^[a-z0-9]{20}$/.test(ref)) {
  console.error('Falta SUPABASE_PROJECT_REF (las 20 letras y números de la URL https://<ref>.supabase.co).');
  process.exit(1);
}

async function sql(query) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query })
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${text.slice(0, 800)}`);
  return text ? JSON.parse(text) : null;
}

const dir = join(import.meta.dirname, '..', 'supabase', 'migrations');
const archivos = readdirSync(dir).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();

await sql(`create schema if not exists privado;
create table if not exists privado.migraciones_aplicadas (version text primary key, nombre text not null, aplicada_en timestamptz not null default now());
revoke all on privado.migraciones_aplicadas from public;`);
const hechas = new Set((await sql('select version from privado.migraciones_aplicadas')).map((r) => r.version));
const pendientes = archivos.filter((f) => !hechas.has(f.split('_')[0]));

console.warn(`Proyecto ${ref}: ${archivos.length - pendientes.length} migraciones aplicadas, ${pendientes.length} pendientes.`);
for (const f of pendientes) console.warn('  · pendiente: ' + f);
if (revisar) process.exit(0);

for (const f of pendientes) {
  const [version, ...resto] = f.replace(/\.sql$/, '').split('_');
  const cuerpo = readFileSync(join(dir, f), 'utf8');
  process.stderr.write(`Aplicando ${f}… `);
  await sql(`begin;\n${cuerpo}\ninsert into privado.migraciones_aplicadas (version, nombre) values ('${version}', '${resto.join('_')}');\ncommit;`);
  console.warn('listo');
}

if (semilla) {
  process.stderr.write('Cargando supabase/seed.sql… ');
  await sql(readFileSync(join(import.meta.dirname, '..', 'supabase', 'seed.sql'), 'utf8'));
  console.warn('listo');
}
console.warn('Terminado.');
