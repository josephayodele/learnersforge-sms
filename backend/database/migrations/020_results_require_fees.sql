-- 020_results_require_fees.sql — opt-in: withhold in-app exam results from a
-- student (and their linked parent) until the CURRENT term's school fees are
-- cleared.
--   schools.results_require_fees : 0/1 master switch (admin → Settings → Results Access).
-- When on, /my/results, /my/results/{id} and /parent/children/{id}/results return
-- 403 for a student who still has an outstanding balance on the current term's
-- invoice; the parent overview hides that child's recent results too. Admin-side
-- report cards are NOT affected.
--
-- NOTE: Bluehost runs MySQL, which does NOT support `ADD COLUMN IF NOT EXISTS`.
-- The column is added conditionally via information_schema, so this file is safe
-- to run more than once on both MySQL and MariaDB.

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'schools' AND COLUMN_NAME = 'results_require_fees');
SET @s := IF(@c = 0, 'ALTER TABLE `schools` ADD COLUMN `results_require_fees` TINYINT(1) NOT NULL DEFAULT 0', 'DO 0');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;
