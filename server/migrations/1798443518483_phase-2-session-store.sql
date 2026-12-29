
-- Up Migration

-- ============================================================
-- 1. EXPRESS SESSION STORAGE
-- ============================================================

-- Store Express sessions in PostgreSQL so sessions survive
-- backend restarts and are shared across server instances.
CREATE TABLE "session" (
    sid VARCHAR NOT NULL,
    sess JSON NOT NULL,
    expire TIMESTAMP(6) NOT NULL,

    CONSTRAINT session_pkey PRIMARY KEY (sid)
);

-- Automatically supports cleanup and lookup of expired sessions.
CREATE INDEX "IDX_session_expire"
ON "session" (expire);


-- Down Migration

-- Remove the expiry index before removing the session table.
DROP INDEX IF EXISTS "IDX_session_expire";

DROP TABLE IF EXISTS "session";
