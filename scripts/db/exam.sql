-- Run inside the db container with psql -X -v ON_ERROR_STOP=1 -f /scripts/exam.sql
\pset pager off
BEGIN READ ONLY;
\echo 1. Public schema and application-only constraints
WITH tables AS (
  SELECT oid, relname ~ '^(core_notification$|accounts_(user|teacherrequest)$|classes_|puzzles_|rating_|assignments_|onboarding_)' AS domain
  FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
)
SELECT count(DISTINCT t.oid) AS all_tables,
       count(DISTINCT t.oid) FILTER (WHERE domain) AS domain_tables,
       count(*) FILTER (WHERE domain AND contype = 'p') AS domain_pk,
       count(*) FILTER (WHERE domain AND contype = 'f') AS domain_fk
FROM tables t LEFT JOIN pg_constraint c ON c.conrelid = t.oid;

\echo 2. Accounts by role and plan
SELECT role, access_tier, count(*) AS accounts
FROM accounts_user GROUP BY role, access_tier ORDER BY role, access_tier;

\echo 3. Courses, membership and lessons
SELECT c.title, c.type, count(DISTINCT m.id) FILTER (WHERE m.status = 'approved') AS approved,
       count(DISTINCT l.id) AS lessons
FROM classes_classroom c LEFT JOIN classes_membership m ON m.classroom_id = c.id
LEFT JOIN classes_lesson l ON l.classroom_id = c.id
GROUP BY c.id ORDER BY c.id;

\echo 4. Assignment to puzzle to attempt to rating for the demonstration student
SELECT a.title, t.source_id, p.id AS attempt, p.status, p.is_rated,
       e.delta, e.rating_after, e.classroom_id = a.classroom_id AS tagged
FROM assignments_assignment a
JOIN assignments_assignmenttask x ON x.assignment_id = a.id
JOIN puzzles_task t ON t.id = x.task_id
JOIN accounts_user u ON u.username = 'aigerim'
LEFT JOIN puzzles_attempt p ON p.task_id = t.id AND p.user_id = u.id
LEFT JOIN rating_ratingevent e ON e.attempt_id = p.id
WHERE t.source_id = '006pe' ORDER BY a.id, p.id;

\echo 5. Check stored rating against the ledger
SELECT u.username, u.rating, 1500 + coalesce(sum(e.delta), 0) AS reconstructed,
       u.rating = 1500 + coalesce(sum(e.delta), 0) AS matches
FROM accounts_user u LEFT JOIN rating_ratingevent e ON e.user_id = u.id
WHERE u.username = 'aigerim' GROUP BY u.id;
COMMIT;
