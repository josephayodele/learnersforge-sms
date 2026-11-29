-- 019_parents.sql — parent ↔ child links for the parent portal / mobile app.
--   parent_students : maps a parent (users.role='parent') to each of their
--                     children (students.id). This is the ONLY source of truth
--                     for parent access — the free-text guardian_* fields on
--                     students are never used for authentication.
--
-- An admin creates the links (and, if needed, the parent user) via POST /parents.
-- A parent then reads only their linked children through /parent/children/*.
--
-- CREATE TABLE IF NOT EXISTS works on MySQL and MariaDB; safe to run repeatedly.

CREATE TABLE IF NOT EXISTS `parent_students` (
  `id`              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `parent_user_id`  INT UNSIGNED NOT NULL,
  `student_id`      INT UNSIGNED NOT NULL,
  `created_at`      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_parent_student` (`parent_user_id`,`student_id`),
  KEY `idx_parent` (`parent_user_id`),
  KEY `idx_student` (`student_id`),
  FOREIGN KEY (`parent_user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`student_id`)     REFERENCES `students`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
