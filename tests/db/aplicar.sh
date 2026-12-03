#!/usr/bin/env bash
# Crea una base de datos de prueba y aplica el simulador de Supabase + todas las migraciones.
# Uso: PGHOST=... PGPORT=... PGUSER=postgres tests/db/aplicar.sh [nombre_bd]
set -euo pipefail
DB="${1:-hubtest}"
cd "$(dirname "$0")/../.."
psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/db/shim.sql 2>/dev/null
for f in supabase/migrations/*.sql; do
  psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f" >/dev/null 2>&1 || { psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f"; exit 1; }
done
echo "Migraciones aplicadas en $DB"
