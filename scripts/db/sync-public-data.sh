#!/usr/bin/env bash
# Replace the PUBLIC reference data in a target database (e.g. production) with the data in
# the local ingestion database, without touching accounts or anyone's workspace.
#
# Why this exists: ingestion keeps raw source files (PDF/XLSX) as evidence. Hosted free-tier
# databases are too small for that archive, so data is ingested locally and copied here with
# binary snapshot bytes removed (hash, URL and size are kept, so evidence stays re-fetchable).
#
# Safety:
#   - refuses to run when the target holds a review decision that the local database does not
#     hold with the same outcome, or any manual override, because this copy would undo them.
#     Decisions made on the target are first replayed locally (npm run admin:review -- apply),
#     after which the copy carries them back unchanged.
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
[[ -n "$TARGET_URL" ]] || { echo "DATABASE_URL not found in $ENV_FILE" >&2; exit 1; }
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
  program_types practice_areas practice_area_aliases practice_area_relationships
  practice_area_sources program_practice_area_links cip_fields cip_field_aliases
  school_coverage_states world_law_schools world_school_facts state_bar_schools
  enrollment_demographics external_scholarships
)

echo "Checking the target for review decisions the local database does not hold…"
overrides="$($PG psql "$TARGET_URL" -Atc "select count(*) from manual_overrides")"
if [[ "$overrides" != "0" ]]; then
  echo "Refusing: the target has $overrides manual override(s) that this copy would undo." >&2
  exit 1
fi
decided="$($PG psql "$TARGET_URL" -Atc "select id || ':' || status from candidate_changes where status in ('approved','rejected') order by 1")"
local_decided="$($PG psql -U prelaw -d prelaw -Atc "select id || ':' || status from candidate_changes where status in ('approved','rejected') order by 1")"
missing="$(comm -23 <(printf '%s\n' "$decided" | sed '/^$/d' | sort) <(printf '%s\n' "$local_decided" | sed '/^$/d' | sort) | wc -l | tr -d ' ')"
if [[ "$missing" != "0" ]]; then
  echo "Refusing: $missing review decision(s) on the target are not in the local database." >&2
  echo "Replay them locally first (npm run admin:review -- apply <decisions.json>)." >&2
  exit 1
fi

echo "Preparing a scrubbed local copy…"
$PG psql -U prelaw -d postgres -v ON_ERROR_STOP=1 -q \
  -c "DROP DATABASE IF EXISTS prelaw_sync" -c "CREATE DATABASE prelaw_sync TEMPLATE prelaw"
$PG psql -U prelaw -d prelaw_sync -v ON_ERROR_STOP=1 -q \
  -c "UPDATE source_snapshots SET raw_content = NULL WHERE content_type IS NULL OR content_type !~* 'html|text|json'"
# Crawled pages are kept only when a row that is published or awaiting review cites them.
# Pages that produced nothing keep their URL, hash and retrieval time, and can be fetched again.
$PG psql -U prelaw -d prelaw_sync -v ON_ERROR_STOP=1 -q <<'SQL'
CREATE TEMP TABLE _cited (id uuid PRIMARY KEY);
DO $$ DECLARE r record; BEGIN
  FOR r IN
    SELECT table_name FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name = 'snapshot_id'
      AND table_name NOT IN ('source_snapshots', 'ingestion_errors', 'school_coverage_states')
      AND table_name IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public')
  LOOP
    EXECUTE format(
      'INSERT INTO _cited SELECT DISTINCT snapshot_id FROM public.%I WHERE snapshot_id IS NOT NULL ON CONFLICT DO NOTHING',
      r.table_name);
  END LOOP;
END $$;
DELETE FROM _cited c USING candidate_changes cc
  WHERE cc.snapshot_id = c.id AND cc.status NOT IN ('pending', 'approved')
    AND NOT EXISTS (
      SELECT 1 FROM candidate_changes k
      WHERE k.snapshot_id = c.id AND k.status IN ('pending', 'approved'))
    AND NOT EXISTS (SELECT 1 FROM programs p WHERE p.snapshot_id = c.id)
    AND NOT EXISTS (SELECT 1 FROM admissions_requirements a WHERE a.snapshot_id = c.id)
    AND NOT EXISTS (SELECT 1 FROM application_deadlines d WHERE d.snapshot_id = c.id);
UPDATE source_snapshots s SET raw_content = NULL
  WHERE s.raw_content IS NOT NULL AND s.content_type ~* 'html'
    AND NOT EXISTS (SELECT 1 FROM _cited c WHERE c.id = s.id);
SQL
$PG psql -U prelaw -d prelaw_sync -Atc "select 'stored page content after scrub: ' || pg_size_pretty(coalesce(sum(pg_column_size(raw_content)),0)::bigint) from source_snapshots"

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
