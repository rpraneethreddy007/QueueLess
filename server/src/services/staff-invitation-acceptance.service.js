import { createHash } from "node:crypto";

import pool from "../config/database.js";

class InvitationAcceptanceError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "InvitationAcceptanceError";
    this.code = code;
  }
}

function fail(code, message) {
  throw new InvitationAcceptanceError(code, message);
}

/**
 * Accepts a staff invitation for the authenticated user.
 *
 * All invitation and membership changes happen in one transaction.
 * The invitation row lock makes the token single-use under concurrent
 * requests. The organization row lock serializes membership changes
 * for the same organization.
 */
export async function acceptStaffInvitation(userId, userEmail, token) {
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock the invitation first. A second request using the same token
    // must wait and then observe accepted_at after the first commits.
    const invitationResult = await client.query(
      `SELECT
         id,
         organization_id,
         email,
         role,
         expires_at,
         accepted_at,
         revoked_at,
        (expires_at <= NOW()) AS is_expired
       FROM organization_invitations
       WHERE token_hash = $1
       FOR UPDATE`,
      [tokenHash],
    );

    if (invitationResult.rowCount === 0) {
      fail(
        "INVITATION_INVALID",
        "This invitation is invalid or no longer available.",
      );
    }

    const invitation = invitationResult.rows[0];

    if (invitation.accepted_at) {
      fail(
        "INVITATION_ALREADY_ACCEPTED",
        "This invitation has already been accepted.",
      );
    }

    if (invitation.revoked_at) {
      fail("INVITATION_REVOKED", "This invitation has been revoked.");
    }

    if (invitation.is_expired) {
      fail("INVITATION_EXPIRED", "This invitation has expired.");
    }

    // The authenticated account must be the exact email address invited.
    if (
      invitation.email.trim().toLowerCase() !== userEmail.trim().toLowerCase()
    ) {
      fail(
        "INVITATION_EMAIL_MISMATCH",
        "Sign in with the email address that received this invitation.",
      );
    }

    // The database constraint currently permits STAFF invitations only.
    if (invitation.role !== "STAFF") {
      fail(
        "INVITATION_INVALID",
        "This invitation is invalid or no longer available.",
      );
    }

    // Lock the organization so concurrent acceptance operations for this
    // organization cannot race while creating/reactivating memberships.
    const organizationResult = await client.query(
      `SELECT id, name, slug, approval_status
       FROM organizations
       WHERE id = $1
       FOR UPDATE`,
      [invitation.organization_id],
    );

    if (organizationResult.rowCount === 0) {
      fail(
        "ORGANIZATION_NOT_FOUND",
        "The organization associated with this invitation no longer exists.",
      );
    }

    const organization = organizationResult.rows[0];

    if (organization.approval_status !== "APPROVED") {
      fail(
        "ORGANIZATION_NOT_APPROVED",
        "This organization is not approved to add staff members.",
      );
    }

    // The unique constraint on (organization_id, user_id) means an
    // existing inactive membership must be updated, not duplicated.
    const membershipResult = await client.query(
      `SELECT id, role, membership_status
       FROM organization_members
       WHERE organization_id = $1
         AND user_id = $2
       FOR UPDATE`,
      [invitation.organization_id, userId],
    );

    let membership;

    if (membershipResult.rowCount > 0) {
      const existingMembership = membershipResult.rows[0];

      // Never downgrade an OWNER or duplicate an active membership.
      if (existingMembership.membership_status === "ACTIVE") {
        fail(
          "USER_ALREADY_ORGANIZATION_MEMBER",
          "You already have an active membership in this organization.",
        );
      }

      if (existingMembership.role === "OWNER") {
        fail(
          "OWNER_MEMBERSHIP_EXISTS",
          "An existing owner membership cannot be changed through a staff invitation.",
        );
      }

      const updateResult = await client.query(
        `UPDATE organization_members
         SET role = 'STAFF',
             membership_status = 'ACTIVE'
         WHERE id = $1
         RETURNING id, role, membership_status`,
        [existingMembership.id],
      );

      membership = updateResult.rows[0];
    } else {
      const insertResult = await client.query(
        `INSERT INTO organization_members (
           organization_id,
           user_id,
           role,
           membership_status
         )
         VALUES ($1, $2, 'STAFF', 'ACTIVE')
         RETURNING id, role, membership_status`,
        [invitation.organization_id, userId],
      );

      membership = insertResult.rows[0];
    }

    // Mark accepted only after membership creation/reactivation succeeds.
    const acceptedResult = await client.query(
      `UPDATE organization_invitations
       SET accepted_at = NOW()
       WHERE id = $1
         AND accepted_at IS NULL
         AND revoked_at IS NULL
       RETURNING accepted_at`,
      [invitation.id],
    );

    if (acceptedResult.rowCount !== 1) {
      fail(
        "INVITATION_ALREADY_ACCEPTED",
        "This invitation has already been accepted.",
      );
    }

    await client.query("COMMIT");

    return {
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
      },
      membership: {
        id: membership.id,
        role: membership.role,
        status: membership.membership_status,
      },
      acceptedAt: acceptedResult.rows[0].accepted_at,
    };
  } catch (error) {
    await client.query("ROLLBACK");

    // A concurrent or unexpected uniqueness conflict should not expose
    // PostgreSQL details to the client.
    if (error.code === "23505") {
      fail(
        "USER_ALREADY_ORGANIZATION_MEMBER",
        "You already have a membership in this organization.",
      );
    }

    throw error;
  } finally {
    client.release();
  }
}
