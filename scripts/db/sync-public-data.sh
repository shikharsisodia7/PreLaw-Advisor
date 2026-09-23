#!/usr/bin/env bash
# Replace the PUBLIC reference data in a target database (e.g. production) with the data in
# the local ingestion database, without touching accounts or anyone's workspace.
#
# Why this exists: ingestion keeps raw source files (PDF/XLSX) as evidence. Hosted free-tier
# databases are too small for that archive, so data is ingested locally and copied here with
# binary snapshot bytes removed (hash, URL and size are kept, so evidence stays re-fetchable).
#
# Safety:
#   - refuses to run once the target has admin review activity (reviewed candidates, overrides
#     or audit entries), because this copy would overwrite those decisions
#   - never copies or truncates auth_*, user_roles, rate_limits, admin_audit_log,
#     manual_overrides or any workspace table
#   - runs in ONE transaction; foreign keys are dropped and re-added (re-adding validates every
#     row), so any integrity problem rolls the whole copy back
#
# Usage: scripts/db/sync-public-data.sh <target-env-file>   (e.g. .env.neon-prod)
# Requires the local Docker container "prelaw-pg" with the ingestion database "prelaw".
set -euo pipefail
export MSYS_NO_PATHCONV=1

ENV_FILE="${1:?usage: $0 <target-env-file>}"
TARGET_URL="$(sed -n 's/^DATABASE_URL=//p' "$ENV_FILE" | head -1)"
[ -n "$TARGET_URL" ] || { echo "DATABASE_URL not found in $ENV_FILE" >&2; exit 1; }
PG="docker exec -i prelaw-pg"

PUBLIC_TABLES=(
  aba509_basics accreditation_records admissions_cycles admissions_requirements
  admissions_statistics application_deadlines attrition_statistics bar_passage_outcomes
  bar_passage_reports candidate_changes conditional_scholarship_statistics
  cost_of_attendance_components crawl_targets curricular_statistics data_sources
  employment_outcomes employment_reports enrollment_statistics essay_prompts
  faculty_statistics ingestion_errors ingestion_runs law_school_aliases law_schools programs
  recommendation_requirements record_revisions scholarship_statistics source_snapshots
  test_policies transfer_statistics tuition_costs verification_records
)

echo "Checking the target for admin review activity…"
activity="$($PG psql "$TARGET_URL" -Atc "select
  (select count(*) from candidate_changes where reviewed_by is not null)
  + (select count(*) from manual_overrides)
  + (select count(*) from admin_audit_log)")"
if [ "$activity" != "0" ]; then
  echo "Refusing: the target has $activity admin review/override/audit rows that this copy would overwrite." >&2
  exit 1
fi

echo "Preparing a scrubbed local copy…"
$PG psql -U prelaw -d postgres -v ON_ERROR_STOP=1 -q \
  -c "DROP DATABASE IF EXISTS prelaw_sync" -c "CREATE DATABASE prelaw_sync TEMPLATE prelaw"
$PG psql -U prelaw -d prelaw_sync -v ON_ERROR_STOP=1 -q \
  -c "UPDATE source_snapshots SET raw_content = NULL WHERE content_type IS NULL OR content_type !~* 'html|text|json'"

echo "Dumping public data…"
TABLE_ARGS=()
for t in "${PUBLIC_TABLES[@]}"; do TABLE_ARGS+=(-t "public.$t"); done
$PG pg_dump -U prelaw -d prelaw_sync --data-only --no-owner --no-privileges "${TABLE_ARGS[@]}" \
  -f /tmp/prelaw_sync_data.sql 2>&1 | grep -v "circular\|detail:\|hint:" || true

TRUNCATE_LIST="$(IFS=,; echo "${PUBLIC_TABLES[*]}")"
$PG sh -c "cat > /tmp/prelaw_sync_apply.sql" <<SQL
\\set ON_ERROR_STOP on
BEGIN;
SET search_path = public;
CREATE TEMP TABLE _fks AS
  SELECT c.relname AS tbl, con.conname, pg_get_constraintdef(con.oid) AS def
  FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid
  WHERE con.contype = 'f' AND con.connamespace = 'public'::regnamespace;
DO \$\$ DECLARE r record; BEGIN
  FOR r IN SELECT * FROM _fks LOOP
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', r.tbl, r.conname);
  END LOOP;
END \$\$;
TRUNCATE ${TRUNCATE_LIST};
\\i /tmp/prelaw_sync_data.sql
SET search_path = public;
DO \$\$ DECLARE r record; BEGIN
  FOR r IN SELECT * FROM _fks LOOP
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I %s', r.tbl, r.conname, r.def);
  END LOOP;
END \$\$;
COMMIT;
SQL
echo "Applying to the target in one transaction…"
$PG psql "$TARGET_URL" -q -f /tmp/prelaw_sync_apply.sql

$PG psql -U prelaw -d postgres -q -c "DROP DATABASE IF EXISTS prelaw_sync"
$PG rm -f /tmp/prelaw_sync_data.sql /tmp/prelaw_sync_apply.sql
echo "Done."
