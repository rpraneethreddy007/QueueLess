-- Up Migration

-- ============================================================
-- PLATFORM ADMINISTRATORS
-- ============================================================

-- Platform administrators manage QueueLess itself.
-- They are separate from organization OWNER and STAFF roles.
-- A user must already exist before platform-admin access is granted.

CREATE TABLE platform_admins (
    user_id UUID PRIMARY KEY,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_platform_admin_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT
);


-- Down Migration

-- Remove platform-admin access table.
DROP TABLE IF EXISTS platform_admins;