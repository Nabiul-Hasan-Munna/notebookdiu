
-- Migration 001: Add AI moderation workflow statuses
-- Preserve all existing post statuses and records.

ALTER TABLE posts
MODIFY COLUMN status
ENUM('PUBLISHED', 'PENDING', 'UNDER_REVIEW', 'HIDDEN', 'REMOVED')
COLLATE utf8mb4_unicode_ci
DEFAULT 'PUBLISHED';

-- Verify existing records remain published.
SELECT status, COUNT(*) AS total
FROM posts
GROUP BY status;
