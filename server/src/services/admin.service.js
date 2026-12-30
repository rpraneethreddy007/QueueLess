/**
 * Admin service.
 *
 * Contains database operations for platform administration.
 */

import pool from "../config/database.js";

/**
 * Retrieves pending organization applications with pagination.
 */
export async function getPendingOrganizationApplications({ page, limit }) {
  const countResult = await pool.query(
    `SELECT COUNT(*)::INTEGER AS total
     FROM organizations
     WHERE approval_status = 'PENDING_APPROVAL'`,
  );

  const total = countResult.rows[0].total;
  const offset = (page - 1) * limit;


  const result = await pool.query(
    `SELECT
       o.id,
       o.name,
       o.slug,
       o.category,
       o.description,
       o.address_text,
       o.contact_email,
       o.created_at,
       u.full_name AS applicant_name,
       u.email AS applicant_email
     FROM organizations o
     LEFT JOIN organization_members om
       ON om.organization_id = o.id
       AND om.role = 'OWNER'
       AND om.membership_status = 'ACTIVE'
     LEFT JOIN users u
       ON u.id = om.user_id
     WHERE o.approval_status = 'PENDING_APPROVAL'
     ORDER BY o.created_at ASC, o.id ASC
     LIMIT $1
     OFFSET $2`,
    [limit, offset],
  );

  const applications = result.rows.map((organization) => ({
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    category: organization.category,
    description: organization.description,
    addressText: organization.address_text,
    contactEmail: organization.contact_email,
    createdAt: organization.created_at,
    applicantName: organization.applicant_name,
    applicantEmail: organization.applicant_email,
  }));


  return {
    applications,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Approves or rejects a pending organization application.
 *
 * The row lock prevents concurrent administrators from deciding
 * the same application simultaneously.
 */
export async function decideOrganizationApplication({
  organizationId,
  decision,
  rejectionReason,
}) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock this organization until the transaction finishes.
    const organizationResult = await client.query(
      `SELECT id, name, slug, approval_status
       FROM organizations
       WHERE id = $1
       FOR UPDATE`,
      [organizationId],
    );

    if (organizationResult.rowCount === 0) {
      const error = new Error("Organization application not found.");
      error.code = "ORGANIZATION_NOT_FOUND";
      throw error;
    }

    const organization = organizationResult.rows[0];

    // Only pending applications can receive a decision.
    if (organization.approval_status !== "PENDING_APPROVAL") {
      const error = new Error(
        "This organization application has already been decided.",
      );
      error.code = "APPLICATION_ALREADY_DECIDED";
      throw error;
    }

    const approvalStatus = decision === "APPROVE" ? "APPROVED" : "REJECTED";

    const reason = decision === "REJECT" ? rejectionReason || null : null;

    const updateResult = await client.query(
      `UPDATE organizations
       SET
         approval_status = $1,
         rejection_reason = $2
       WHERE id = $3
       RETURNING
         id,
         name,
         slug,
         approval_status,
         rejection_reason`,
      [approvalStatus, reason, organizationId],
    );

    await client.query("COMMIT");

    const updatedOrganization = updateResult.rows[0];

    return {
      id: updatedOrganization.id,
      name: updatedOrganization.name,
      slug: updatedOrganization.slug,
      approvalStatus: updatedOrganization.approval_status,
      rejectionReason: updatedOrganization.rejection_reason,
    };
  } catch (error) {
    // Preserve the original error if rollback itself fails.
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Admin decision rollback failed:", rollbackError);
    }

    throw error;
  } finally {
    client.release();
  }
}
