
-- Migration 002B: Create moderation audit history
-- Separate recovery migration for the failed second table.

CREATE TABLE moderation_audit_logs (
    id BIGINT NOT NULL AUTO_INCREMENT,
    post_id INT DEFAULT NULL,
    queue_id BIGINT DEFAULT NULL,

    actor_type ENUM('AI', 'SYSTEM', 'USER') NOT NULL,
    actor_user_id INT DEFAULT NULL,

    action VARCHAR(100) NOT NULL,
    previous_status VARCHAR(32) DEFAULT NULL,
    new_status VARCHAR(32) DEFAULT NULL,
    details JSON DEFAULT NULL,

    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    KEY idx_audit_post (post_id, created_at),
    KEY idx_audit_queue (queue_id),
    KEY idx_audit_actor (actor_user_id, created_at),

    CONSTRAINT fk_moderation_audit_post
        FOREIGN KEY (post_id)
        REFERENCES posts(id)
        ON DELETE SET NULL,

    CONSTRAINT fk_moderation_audit_queue
        FOREIGN KEY (queue_id)
        REFERENCES post_moderation_queue(id)
        ON DELETE SET NULL,

    CONSTRAINT fk_moderation_audit_actor_user
        FOREIGN KEY (actor_user_id)
        REFERENCES users(id)
        ON DELETE SET NULL

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
