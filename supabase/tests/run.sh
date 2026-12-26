#!/usr/bin/env bash
# Applies every migration to a new database on a throwaway Postgres server, then runs the tests here.
# Connection comes from the usual PG* variables. Never point it at your Supabase project.
set -euo pipefail
cd "$(dirname "$0")"
db="venture_test_$$"
createdb "$db"
trap 'dropdb "$db"' EXIT
run() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" -f "$1" >/dev/null; }
run bootstrap.sql
for f in ../migrations/*.sql; do run "$f"; done
run helpers.sql
for f in cap_table.sql safes.sql options.sql; do echo "== $f"; run "$f"; done
echo "Database tests passed"
