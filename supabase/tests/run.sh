#!/usr/bin/env bash
# Rebuilds the schema from the migrations in a throwaway local database, then checks the access rules.
# Needs a local PostgreSQL 15+ superuser, configured through PGHOST, PGPORT and PGUSER.
# It drops and recreates $TEST_DB, so it refuses to run against a remote server.
set -euo pipefail
case "${PGHOST:-/tmp}" in localhost|127.0.0.1|/*) ;; *) echo "Refusing to run against remote host $PGHOST" >&2; exit 1 ;; esac
unset PGSERVICE PGHOSTADDR
export PGHOST="${PGHOST:-/tmp}"
root="$(cd "$(dirname "$0")/../.." && pwd)"
db="${TEST_DB:-locus_access_rules_test}"
psql=(psql -X -q -v ON_ERROR_STOP=1 -d "$db")

dropdb --if-exists "$db"
createdb "$db"
trap 'dropdb --if-exists "$db"' EXIT
"${psql[@]}" -f "$root/supabase/tests/platform_stub.sql"
"${psql[@]}" -c "ALTER DATABASE \"$db\" SET search_path = public, extensions"

for file in "$root"/supabase/migrations/*.sql "$root"/drizzle/migrations/*.sql; do
  # This file alters public.settings before a later migration creates it, so it cannot run on a clean database.
  [[ "$file" == *20250215000000_update_settings_branding.sql ]] && continue
  # pg_cron needs server configuration and nothing under test depends on it.
  sed -E 's/^CREATE EXTENSION IF NOT EXISTS pg_cron;//' "$file" | PGOPTIONS='-c client_min_messages=error' "${psql[@]}" -1 >/dev/null \
    || { echo "Migration failed: $file" >&2; exit 1; }
done

"${psql[@]}" -f "$root/supabase/tests/access_rules.sql"
"${psql[@]}" -f "$root/supabase/tests/security_scope.sql"
"${psql[@]}" -f "$root/supabase/tests/family_and_messaging.sql"
"${psql[@]}" -f "$root/supabase/tests/records_and_marks.sql"
"${psql[@]}" -f "$root/supabase/tests/events_and_announcements.sql"
"${psql[@]}" -f "$root/supabase/tests/fee_rules.sql"
"${psql[@]}" -f "$root/supabase/tests/reports.sql"
"${psql[@]}" -f "$root/supabase/tests/online_payments.sql"
"${psql[@]}" -f "$root/supabase/tests/registration_limits.sql"
"${psql[@]}" -f "$root/supabase/tests/alerts.sql"
"${psql[@]}" -f "$root/supabase/tests/report_cards_and_calendar.sql"
"${psql[@]}" -f "$root/supabase/tests/ai_drafts.sql"
"${psql[@]}" -f "$root/supabase/tests/staff_and_activity.sql"
"${psql[@]}" -f "$root/supabase/tests/practice_and_warnings.sql"
"${psql[@]}" -f "$root/supabase/tests/study_library_and_doubts.sql"
"${psql[@]}" -f "$root/supabase/tests/phone_alerts.sql"
"${psql[@]}" -f "$root/supabase/tests/corrected_homework.sql"
"${psql[@]}" -f "$root/supabase/tests/late_joiners.sql"
echo "Access rule tests passed"
