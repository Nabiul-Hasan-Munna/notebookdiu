
-- Migration 002: Moderation Queue and Audit History

CREATE TABLE post_moderation_queue (
    id BIGINT NOT NULL AUTO_INCREMENT,
    post_id INT NOT NULL,

    ai_decision ENUM(
        'AUTO_PUBLISH',
        'HUMAN_REVIEW',
        'REJECT_RECOMMENDED'
    ) DEFAULT NULL,

    risk_level ENUM(
        'LOW',
        'MEDIUM',
        'HIGH',
        'CRITICAL'
    ) DEFAULT NULL,

    confidence DECIMAL(5,4) DEFAULT NULL,
    ai_reasons JSON DEFAULT NULL,
    ai_model VARCHAR(100) DEFAULT NULL,
    ai_checked_at DATETIME DEFAULT NULL,

    review_status ENUM(
        'NOT_REQUIRED',
        'PENDING',
        'IN_REVIEW',
        'APPROVED',
        'REJECTED'
    ) NOT NULL DEFAULT 'PENDING',

    assigned_to INT DEFAULT NULL,
    reviewed_by INT DEFAULT NULL,
    reviewed_at DATETIME DEFAULT NULL,
    review_notes TEXT DEFAULT NULL,

    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE KEY uq_moderation_post (post_id),
    KEY idx_moderation_review (review_status, created_at),
    KEY idx_moderation_assigned (assigned_to),

    CONSTRAINT fk_moderation_post
        FOREIGN KEY (post_id)
        REFERENCES posts(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_moderation_assigned
        FOREIGN KEY (assigned_to)
        REFERENCES users(id)
        ON DELETE SET NULL,

    CONSTRAINT fk_moderation_reviewer
        FOREIGN KEY (reviewed_by)
        REFERENCES users(id)
        ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;


CREATE TABLE moderation_audit_logs (
    id BIGINT NOT NULL AUTO_INCREMENT,

    post_id INT DEFAULT NULL,
    queue_id BIGINT DEFAULT NULL,

    actor_type ENUM(
        'AI',
        'SYSTEM',
        'USER'
    ) NOT NULL,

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

    CONSTRAINT fk_audit_post
        FOREIGN KEY (post_id)
        REFERENCES posts(id)
        ON DELETE SET NULL,

    CONSTRAINT fk_audit_queue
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
