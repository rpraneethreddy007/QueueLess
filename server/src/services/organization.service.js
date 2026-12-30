/**
 * Organization service.
 *
 * Contains database operations for:
 * - Public organization discovery.
 * - Public organization details and services.
 * - Organization application creation.
 */

import { randomUUID } from "node:crypto";

import pool from "../config/database.js";

/**
 * Retrieves approved organizations using optional search and category filters.
 *
 * @param {Object} filters - Validated search and pagination values.
 * @returns {Promise<Object>} Organizations and pagination metadata.
 */
export async function getPublicOrganizations({
  search,
  category,
  page,
  limit,
}) {
  const conditions = ["approval_status = 'APPROVED'"];
  const values = [];

  // Search organization names without treating user input as SQL patterns.
  if (search) {
    values.push(search);

    conditions.push(`POSITION(LOWER($${values.length}) IN LOWER(name)) > 0`);
  }

  // Match the category without case sensitivity.
  if (category) {
    values.push(category);
    conditions.push(
      `POSITION(LOWER($${values.length}) IN LOWER(category)) > 0`,
    );
  }

  const whereClause = conditions.join(" AND ");

  // Count matching organizations for pagination metadata.
  const countResult = await pool.query(
    `SELECT COUNT(*)::INTEGER AS total
     FROM organizations
     WHERE ${whereClause}`,
    values,
  );

  const total = countResult.rows[0].total;
  const offset = (page - 1) * limit;

  // Fetch only fields intended for public organization discovery.
  const organizationValues = [...values, limit, offset];

  const organizationResult = await pool.query(
    `SELECT
       id,
       name,
       slug,
       category,
       description,
       address_text
     FROM organizations
     WHERE ${whereClause}
     ORDER BY name ASC, id ASC
     LIMIT $${values.length + 1}
     OFFSET $${values.length + 2}`,
    organizationValues,
  );

  const organizations = organizationResult.rows.map((organization) => ({
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    category: organization.category,
    description: organization.description,
    addressText: organization.address_text,
  }));

  return {
    organizations,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Retrieves one approved organization using its public slug.
 *
 * Unapproved organizations are treated exactly like missing organizations.
 *
 * @param {string} slug - Organization's public slug.
 * @returns {Promise<Object|null>} Public organization details or null.
 */
export async function getPublicOrganizationBySlug(slug) {
  const result = await pool.query(
    `SELECT
       name,
       slug,
       category,
       description,
       address_text
     FROM organizations
     WHERE slug = $1
       AND approval_status = 'APPROVED'
     LIMIT 1`,
    [slug],
  );

  if (result.rows.length === 0) {
    return null;
  }

  const organization = result.rows[0];

  return {
    name: organization.name,
    slug: organization.slug,
    category: organization.category,
    description: organization.description,
    addressText: organization.address_text,
  };
}

/**
 * Retrieves active services belonging to an approved organization.
 *
 * A LEFT JOIN distinguishes an approved organization with no active
 * services from an organization that is missing or not publicly approved.
 *
 * @param {string} slug - Organization's public slug.
 * @returns {Promise<Array<Object>|null>} Services, or null if unavailable.
 */
export async function getPublicOrganizationServicesBySlug(slug) {
  const result = await pool.query(
    `SELECT
       s.id AS service_id,
       s.name,
       s.slug,
       s.description,
       s.base_duration_minutes,
       s.allow_customer_cancel,
       s.public_display_enabled,
       s.estimate_enabled,
       s.customer_instructions
     FROM organizations o
     LEFT JOIN services s
       ON s.organization_id = o.id
       AND s.is_active = TRUE
     WHERE o.slug = $1
       AND o.approval_status = 'APPROVED'
     ORDER BY s.name ASC NULLS LAST, s.id ASC NULLS LAST`,
    [slug],
  );

  // No rows means the organization is missing or not publicly approved.
  if (result.rows.length === 0) {
    return null;
  }

  // The organization exists, but has no active services.
  const services = result.rows
    .filter((row) => row.service_id !== null)
    .map((service) => ({
      id: service.service_id,
      name: service.name,
      slug: service.slug,
      description: service.description,
      baseDurationMinutes: service.base_duration_minutes,
      allowCustomerCancel: service.allow_customer_cancel,
      publicDisplayEnabled: service.public_display_enabled,
      estimateEnabled: service.estimate_enabled,
      customerInstructions: service.customer_instructions,
    }));

  return services;
}

/**
 * Generates a unique-looking public organization slug.
 *
 * The UUID suffix prevents organizations with identical names
 * from competing for the same slug.
 *
 * @param {string} name - Organization name.
 * @returns {string} Lowercase URL-friendly slug.
 */
function generateOrganizationSlug(name) {
  const baseSlug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  // Leave enough space for the UUID suffix within VARCHAR(180).
  const safeBase = (baseSlug || "organization")
    .slice(0, 143)
    .replace(/-+$/g, "");

  return `${safeBase}-${randomUUID()}`;
}

/**
 * Creates a pending organization application and its OWNER membership.
 *
 * Both database records are created inside one transaction.
 * If either operation fails, neither record is retained.
 *
 * @param {Object} application - Validated organization application data.
 * @param {string} application.userId - Authenticated user's UUID.
 * @param {Object} application.organization - Validated organization details.
 * @returns {Promise<Object>} Newly created organization details.
 *
 * @throws {Error} DUPLICATE_PENDING_APPLICATION when the user already
 * has an organization application awaiting review.
 */
export async function createOrganizationApplication({ userId, organization }) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Serialize application submissions from the same user.
    // This prevents concurrent requests from creating duplicate
    // pending applications.
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
      [userId],
    );

    // A user may submit again after rejection, but cannot have
    // multiple applications awaiting approval.
    const existingApplication = await client.query(
      `SELECT o.id
       FROM organizations o
       INNER JOIN organization_members om
         ON om.organization_id = o.id
       WHERE om.user_id = $1
         AND om.role = 'OWNER'
         AND om.membership_status = 'ACTIVE'
         AND o.approval_status = 'PENDING_APPROVAL'
       LIMIT 1`,
      [userId],
    );

    if (existingApplication.rows.length > 0) {
      const error = new Error(
        "You already have an organization application awaiting review.",
      );

      error.code = "DUPLICATE_PENDING_APPLICATION";

      throw error;
    }

    const slug = generateOrganizationSlug(organization.name);

    // Create the organization in pending state.
    const organizationResult = await client.query(
      `INSERT INTO organizations (
         name,
         slug,
         category,
         description,
         address_text,
         contact_email,
         approval_status
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'PENDING_APPROVAL')
       RETURNING
         id,
         name,
         slug,
         category,
         approval_status,
         created_at`,
      [
        organization.name,
        slug,
        organization.category,
        organization.description,
        organization.addressText,
        organization.contactEmail,
      ],
    );

    const createdOrganization = organizationResult.rows[0];

    // Assign the authenticated user as the active organization owner.
    await client.query(
      `INSERT INTO organization_members (
         organization_id,
         user_id,
         role,
         membership_status
       )
       VALUES ($1, $2, 'OWNER', 'ACTIVE')`,
      [createdOrganization.id, userId],
    );

    // Both records are now safely created.
    await client.query("COMMIT");

    return {
      id: createdOrganization.id,
      name: createdOrganization.name,
      slug: createdOrganization.slug,
      category: createdOrganization.category,
      approvalStatus: createdOrganization.approval_status,
      createdAt: createdOrganization.created_at,
    };
  } catch (error) {
    // Attempt to undo all changes if a transaction operation fails.
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      // Preserve the original error for proper error handling.
      console.error("Organization application rollback failed:", rollbackError);
    }

    // Convert a slug uniqueness collision into a stable application error.
    if (
      error.code === "23505" &&
      error.constraint === "organizations_slug_key"
    ) {
      const slugError = new Error(
        "Unable to generate a unique organization URL. Please try again.",
      );

      slugError.code = "ORGANIZATION_SLUG_CONFLICT";

      throw slugError;
    }

    throw error;
  } finally {
    // Always return the connection to the PostgreSQL pool.
    client.release();
  }
}
