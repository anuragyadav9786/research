#!/usr/bin/env bash
# Copies the site's tables (the `public` schema) from OLD_DATABASE_URL to
# NEW_DATABASE_URL, then compares every table. The old database is only read.
# Refuses to run if the new database already holds tables.
#
# pg_cron jobs live outside `public` and are recreated by hand
# (see docs/deployment.md, "Kept awake by the database").
set -euo pipefail

old=${OLD_DATABASE_URL:?OLD_DATABASE_URL is not set}
new=${NEW_DATABASE_URL:?NEW_DATABASE_URL is not set}
# The app's form names a Python driver, which the Postgres tools do not know.
old=${old/#postgresql+psycopg2:/postgresql:}
new=${new/#postgresql+psycopg2:/postgresql:}
if [ -n "${GITHUB_ACTIONS:-}" ]; then
  echo "::add-mask::$old"
  echo "::add-mask::$new"
fi

fail() { echo "::error::$1"; exit 1; }
run() { psql -X -q -At -v ON_ERROR_STOP=1 "$@"; }

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

[ "$old" != "$new" ] || fail "The old and new addresses are the same."
tables=$(run "$new" -c "select count(*) from pg_tables where schemaname = 'public'")
[ "$tables" = 0 ] || fail "The new database already holds $tables tables. Nothing was copied."

echo "Reading the old database"
pg_dump "$old" --format=custom --schema=public --no-owner --file="$work/copy.dump"

# The new database already has a public schema, and its default grants belong
# to Supabase. Everything else, with each table's own grants, is restored.
pg_restore --list "$work/copy.dump" \
  | grep -vE ' (SCHEMA - public|COMMENT - SCHEMA public|ACL - SCHEMA public|DEFAULT ACL) ' > "$work/list"

echo "Writing the new database"
run "$new" -c "create extension if not exists pg_trgm with schema public"
pg_restore --dbname="$new" --use-list="$work/list" --no-owner \
  --single-transaction --exit-on-error "$work/copy.dump"

# One line per table: rows, a fingerprint of their contents, and whether
# access protection (row level security) is on. Then indexes, constraints
# and the next number of each sequence.
cat > "$work/describe.sql" <<'SQL'
set timezone = 'UTC';
set extra_float_digits = 1;
select format(
  'select %L, count(*), coalesce(sum(hashtextextended(t::text, 0)), 0), %L from public.%I t',
  'table ' || c.relname, 'protected=' || c.relrowsecurity, c.relname)
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
order by c.relname
\gexec
select 'index', indexdef from pg_indexes where schemaname = 'public' order by indexdef;
select 'constraint', conrelid::regclass, conname, convalidated,
  -- Postgres respells a check's list of values on restore, so compare its name.
  case when contype = 'c' then 'check' else pg_get_constraintdef(oid) end
from pg_constraint where connamespace = 'public'::regnamespace
order by conrelid::regclass::text, conname;
select 'sequence', sequencename, last_value
from pg_sequences where schemaname = 'public' order by sequencename;
select 'grant', table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated', 'service_role')
order by 2, 3, 4;
SQL

echo "Comparing"
run "$old" -f "$work/describe.sql" > "$work/old.txt"
run "$new" -f "$work/describe.sql" > "$work/new.txt"
grep '^table ' "$work/new.txt" | awk -F'|' '{print $1 ": " $2 " rows, " $4}'
if ! diff "$work/old.txt" "$work/new.txt" > "$work/diff.txt"; then
  head -40 "$work/diff.txt"
  fail "The copy differs from the old database. Do not switch to it."
fi
run "$new" -c "analyze"
echo "The copy matches: $(grep -c '^table ' "$work/new.txt") tables."
