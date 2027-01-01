/**
 * Staff invitation service.
 *
 * Creates, lists, revokes and resends organization staff invitations.
 * Raw invitation tokens are generated only for development links;
 * only their SHA-256 hashes are stored in PostgreSQL.
 */

import { createHash, randomBytes } from "node:crypto";

import pool from "../config/database.js";
import env from "../config/env.js";

const INVITATION_VALIDITY_DAYS = 7;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createInvitationError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

/**
 * Locks the organization first and its active OWNER membership second.
 * Call this after locking an invitation row in revoke/resend operations.
 */
async function lockApprovedOwner(client, organizationId, userId) {
  const organizationResult = await client.query(
    `SELECT id, approval_status
     FROM organizations
     WHERE id = $1
     FOR UPDATE`,
    [organizationId],
  );

  if (organizationResult.rowCount === 0) {
    throw createInvitationError(
      "ORGANIZATION_NOT_FOUND",
      "Organization not found.",
    );
  }

  if (organizationResult.rows[0].approval_status !== "APPROVED") {
    throw createInvitationError(
      "ORGANIZATION_NOT_APPROVED",
      "Staff invitations are available only for approved organizations.",
    );
  }

  const membershipResult = await client.query(
    `SELECT id
     FROM organization_members
     WHERE organization_id = $1
       AND user_id = $2
       AND role = 'OWNER'
       AND membership_status = 'ACTIVE'
     FOR UPDATE`,
    [organizationId, userId],
  );

  if (membershipResult.rowCount === 0) {
    throw createInvitationError(
      "ORGANIZATION_ACCESS_DENIED",
      "Active owner membership is required.",
    );
  }
}

/**
 * Maps database fields to the public invitation response.
 * Never include token_hash in an API response.
 */
function mapInvitation(row) {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    status: row.status,
    expiresAt: row.expires_at,
    acceptedAt: row.accepted_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
  };
}

function getInvitationStatus(invitation) {
  if (invitation.accepted_at !== null) {
    return "ACCEPTED";
  }

  if (invitation.revoked_at !== null) {
    return "REVOKED";
  }

  if (invitation.is_expired) {
    return "EXPIRED";
  }

  return "PENDING";
}

/**
 * Locks an invitation within the requested organization.
 *
 * Invitation rows are locked before organization rows. This matches the
 * acceptance service's lock order and avoids an invitation/org lock-order
 * inversion between acceptance and owner management operations.
 */
async function lockInvitation(client, organizationId, invitationId) {
  if (!UUID_REGEX.test(invitationId)) {
    throw createInvitationError(
      "INVALID_INVITATION_ID",
      "Invalid invitation ID.",
    );
  }

  const result = await client.query(
    `SELECT
       id,
       organization_id,
       email,
       role,
       expires_at,
       accepted_at,
       revoked_at,
       created_at,
       (expires_at <= NOW()) AS is_expired
     FROM organization_invitations
     WHERE id = $1
       AND organization_id = $2
     FOR UPDATE`,
    [invitationId, organizationId],
  );

  if (result.rowCount === 0) {
    throw createInvitationError(
      "INVITATION_NOT_FOUND",
      "Staff invitation not found.",
    );
  }

  const invitation = result.rows[0];

  invitation.status = getInvitationStatus(invitation);

  return invitation;
}

function createDevelopmentInvitationUrl(token) {
  const invitationUrl = new URL("/invitations/accept", env.CLIENT_ORIGIN);

  invitationUrl.searchParams.set("token", token);

  return invitationUrl.toString();
}

/**
 * Creates a seven-day staff invitation.
 *
 * Raw tokens are returned only inside development URLs. In other
 * environments creation is blocked until the Phase 8 email provider exists.
 */
export async function createStaffInvitation(organizationId, userId, email) {
  if (env.NODE_ENV !== "development") {
    throw createInvitationError(
      "INVITATION_DELIVERY_NOT_CONFIGURED",
      "Staff invitation delivery is not configured in this environment.",
    );
  }

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");

  const client = await pool.connect();

  let invitation;

  try {
    await client.query("BEGIN");

    await lockApprovedOwner(client, organizationId, userId);

    // Prevent inviting an email address that already has an active
    // membership in this organization.
    const existingMemberResult = await client.query(
      `SELECT om.id
       FROM users u
       INNER JOIN organization_members om
         ON om.user_id = u.id
       WHERE u.email = $1
         AND om.organization_id = $2
         AND om.membership_status = 'ACTIVE'
       LIMIT 1`,
      [email, organizationId],
    );

    if (existingMemberResult.rowCount > 0) {
      throw createInvitationError(
        "USER_ALREADY_ORGANIZATION_MEMBER",
        "This user is already an active member of the organization.",
      );
    }

    const result = await client.query(
      `INSERT INTO organization_invitations (
         organization_id,
         email,
         role,
         token_hash,
         expires_at,
         invited_by_user_id
       )
       VALUES (
         $1,
         $2,
         'STAFF',
         $3,
         NOW() + ($4 * INTERVAL '1 day'),
         $5
       )
       RETURNING
         id,
         email,
         role,
         expires_at,
         accepted_at,
         revoked_at,
         created_at`,
      [organizationId, email, tokenHash, INVITATION_VALIDITY_DAYS, userId],
    );

    invitation = mapInvitation({
      ...result.rows[0],
      status: "PENDING",
    });

    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Staff invitation rollback failed:", rollbackError);
    }

    if (error.code === "23505") {
      throw createInvitationError(
        "INVITATION_ALREADY_EXISTS",
        "A pending invitation already exists for this email address.",
      );
    }

    throw error;
  } finally {
    client.release();
  }

  return {
    invitation,
    developmentInviteUrl: createDevelopmentInvitationUrl(token),
  };
}

/**
 * Lists invitations belonging to an approved organization.
 *
 * The owner middleware protects this endpoint. The query also checks the
 * organization and active OWNER membership so the service remains scoped.
 */
export async function listStaffInvitations(organizationId, userId) {
  const result = await pool.query(
    `SELECT
       oi.id,
       oi.email,
       oi.role,
       oi.expires_at,
       oi.accepted_at,
       oi.revoked_at,
       oi.created_at,
       CASE
         WHEN oi.accepted_at IS NOT NULL THEN 'ACCEPTED'
         WHEN oi.revoked_at IS NOT NULL THEN 'REVOKED'
         WHEN oi.expires_at <= NOW() THEN 'EXPIRED'
         ELSE 'PENDING'
       END AS status
     FROM organization_invitations oi
     INNER JOIN organizations o
       ON o.id = oi.organization_id
     WHERE oi.organization_id = $1
       AND o.approval_status = 'APPROVED'
       AND EXISTS (
         SELECT 1
         FROM organization_members om
         WHERE om.organization_id = o.id
           AND om.user_id = $2
           AND om.role = 'OWNER'
           AND om.membership_status = 'ACTIVE'
       )
     ORDER BY oi.created_at DESC, oi.id DESC`,
    [organizationId, userId],
  );

  return result.rows.map(mapInvitation);
}

/**
 * Revokes a pending staff invitation.
 */
export async function revokeStaffInvitation(
  organizationId,
  userId,
  invitationId,
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const invitation = await lockInvitation(
      client,
      organizationId,
      invitationId,
    );

    await lockApprovedOwner(client, organizationId, userId);

    if (invitation.role !== "STAFF") {
      throw createInvitationError(
        "INVITATION_NOT_FOUND",
        "Staff invitation not found.",
      );
    }

    if (invitation.status === "ACCEPTED") {
      throw createInvitationError(
        "INVITATION_ALREADY_ACCEPTED",
        "An accepted invitation cannot be revoked.",
      );
    }

    if (invitation.status === "REVOKED") {
      throw createInvitationError(
        "INVITATION_ALREADY_REVOKED",
        "This invitation has already been revoked.",
      );
    }

    if (invitation.status === "EXPIRED") {
      throw createInvitationError(
        "INVITATION_EXPIRED",
        "An expired invitation cannot be revoked.",
      );
    }

    const result = await client.query(
      `UPDATE organization_invitations
       SET revoked_at = NOW()
       WHERE id = $1
         AND organization_id = $2
         AND accepted_at IS NULL
         AND revoked_at IS NULL
         AND expires_at > NOW()
       RETURNING
         id,
         email,
         role,
         expires_at,
         accepted_at,
         revoked_at,
         created_at`,
      [invitationId, organizationId],
    );

    if (result.rowCount !== 1) {
      throw createInvitationError(
        "INVITATION_NOT_REVOCABLE",
        "The invitation can no longer be revoked.",
      );
    }

    const revokedInvitation = mapInvitation({
      ...result.rows[0],
      status: "REVOKED",
    });

    await client.query("COMMIT");

    return revokedInvitation;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error(
        "Staff invitation revocation rollback failed:",
        rollbackError,
      );
    }

    throw error;
  } finally {
    client.release();
  }
}

/**
 * Resends an expired or revoked staff invitation.
 *
 * The previous invitation is retained for history. An expired invitation
 * is marked revoked to release the existing partial unique index, which
 * otherwise includes expired, unrevoked invitations.
 *
 * Both the previous invitation update and replacement insert occur in
 * one transaction.
 */
export async function resendStaffInvitation(
  organizationId,
  userId,
  invitationId,
) {
  if (env.NODE_ENV !== "development") {
    throw createInvitationError(
      "INVITATION_DELIVERY_NOT_CONFIGURED",
      "Staff invitation delivery is not configured in this environment.",
    );
  }

  const client = await pool.connect();

  let invitation;
  let token;

  try {
    await client.query("BEGIN");

    const previousInvitation = await lockInvitation(
      client,
      organizationId,
      invitationId,
    );

    await lockApprovedOwner(client, organizationId, userId);

    if (previousInvitation.role !== "STAFF") {
      throw createInvitationError(
        "INVITATION_NOT_FOUND",
        "Staff invitation not found.",
      );
    }

    if (previousInvitation.status === "ACCEPTED") {
      throw createInvitationError(
        "INVITATION_ALREADY_ACCEPTED",
        "An accepted invitation cannot be resent.",
      );
    }

    if (previousInvitation.status === "PENDING") {
      throw createInvitationError(
        "INVITATION_STILL_PENDING",
        "This invitation is still pending. Revoke it before creating a replacement.",
      );
    }

    // The invitee may have become an active member since the original
    // invitation was created. Do not issue another invitation in that case.
    const existingMemberResult = await client.query(
      `SELECT om.id
       FROM users u
       INNER JOIN organization_members om
         ON om.user_id = u.id
       WHERE u.email = $1
         AND om.organization_id = $2
         AND om.membership_status = 'ACTIVE'
       LIMIT 1`,
      [previousInvitation.email, organizationId],
    );

    if (existingMemberResult.rowCount > 0) {
      throw createInvitationError(
        "USER_ALREADY_ORGANIZATION_MEMBER",
        "This user is already an active member of the organization.",
      );
    }

    // An expired invitation is still covered by the partial unique index
    // until revoked_at is populated. Mark it revoked inside this transaction.
    if (previousInvitation.status === "EXPIRED") {
      await client.query(
        `UPDATE organization_invitations
         SET revoked_at = NOW()
         WHERE id = $1
           AND organization_id = $2
           AND accepted_at IS NULL
           AND revoked_at IS NULL
           AND expires_at <= NOW()`,
        [invitationId, organizationId],
      );
    }

    token = randomBytes(32).toString("hex");

    const tokenHash = createHash("sha256").update(token).digest("hex");

    const result = await client.query(
      `INSERT INTO organization_invitations (
         organization_id,
         email,
         role,
         token_hash,
         expires_at,
         invited_by_user_id
       )
       VALUES (
         $1,
         $2,
         'STAFF',
         $3,
         NOW() + ($4 * INTERVAL '1 day'),
         $5
       )
       RETURNING
         id,
         email,
         role,
         expires_at,
         accepted_at,
         revoked_at,
         created_at`,
      [
        organizationId,
        previousInvitation.email,
        tokenHash,
        INVITATION_VALIDITY_DAYS,
        userId,
      ],
    );

    invitation = mapInvitation({
      ...result.rows[0],
      status: "PENDING",
    });

    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Staff invitation resend rollback failed:", rollbackError);
    }

    if (error.code === "23505") {
      throw createInvitationError(
        "INVITATION_ALREADY_EXISTS",
        "A pending invitation already exists for this email address.",
      );
    }

    throw error;
  } finally {
    client.release();
  }

  return {
    invitation,
    developmentInviteUrl: createDevelopmentInvitationUrl(token),
  };
}
