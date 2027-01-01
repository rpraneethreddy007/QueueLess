-- Up Migration

-- New services must be configured before they can become available.
-- Existing service rows keep their current is_active values.
ALTER TABLE services
    ALTER COLUMN is_active SET DEFAULT FALSE;

-- Support explicit staff invitation revocation.
ALTER TABLE organization_invitations
    ADD COLUMN revoked_at TIMESTAMPTZ;

ALTER TABLE organization_invitations
    ADD CONSTRAINT chk_invitation_not_accepted_and_revoked
    CHECK (accepted_at IS NULL OR revoked_at IS NULL);

-- Do not delete or silently merge existing invitations. Stop the
-- migration with a clear error if duplicate pending records exist.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM organization_invitations
        WHERE accepted_at IS NULL
          AND revoked_at IS NULL
        GROUP BY organization_id, email
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION
            'Cannot create Phase 4 invitation index: duplicate unaccepted invitations exist.';
    END IF;
END;
$$;

CREATE UNIQUE INDEX uq_pending_staff_invitation_per_org_email
    ON organization_invitations (organization_id, email)
    WHERE accepted_at IS NULL
      AND revoked_at IS NULL;


-- Down Migration

-- A revoked invitation must remain unusable if revoked_at is removed.
UPDATE organization_invitations
SET expires_at = LEAST(expires_at, NOW())
WHERE revoked_at IS NOT NULL;

DROP INDEX IF EXISTS uq_pending_staff_invitation_per_org_email;

ALTER TABLE organization_invitations
    DROP CONSTRAINT IF EXISTS chk_invitation_not_accepted_and_revoked;

ALTER TABLE organization_invitations
    DROP COLUMN IF EXISTS revoked_at;

ALTER TABLE services
    ALTER COLUMN is_active SET DEFAULT TRUE;
