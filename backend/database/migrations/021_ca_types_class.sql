-- 021_ca_types_class.sql — make C.A. (continuous-assessment) components optionally
-- PER CLASS.
--   ca_types.class_id : NULL = the school-wide DEFAULT set (unchanged behaviour);
--                       a non-NULL class_id = that class's own override set.
-- A class with no *enabled* override rows inherits the default. Grade entry, report
-- cards and the broadsheet resolve the effective set for each class (its own enabled
-- rows if it has any, otherwise the default). Existing rows all have class_id NULL,
-- so they become the default set and nothing changes until an override is created.
--
-- NOTE: Bluehost runs MySQL, which does NOT support `ADD COLUMN IF NOT EXISTS`.
-- The column + index are added conditionally so this file is safe to run more than
-- once on both MySQL and MariaDB.

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ca_types' AND COLUMN_NAME = 'class_id');
SET @s := IF(@c = 0, 'ALTER TABLE `ca_types` ADD COLUMN `class_id` INT NULL DEFAULT NULL', 'DO 0');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

SET @i := (SELECT COUNT(*) FROM information_schema.STATISTICS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ca_types' AND INDEX_NAME = 'idx_ca_types_class');
SET @s2 := IF(@i = 0, 'ALTER TABLE `ca_types` ADD INDEX `idx_ca_types_class` (`school_id`,`class_id`)', 'DO 0');
PREPARE st2 FROM @s2; EXECUTE st2; DEALLOCATE PREPARE st2;
