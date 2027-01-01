/**
 * Owner organization configuration service.
 *
 * Handles organization overview/profile updates and service CRUD.
 * Every write rechecks the approved organization and active OWNER
 * membership inside its transaction.
 */

import pool from "../config/database.js";

const ORGANIZATION_UPDATE_COLUMNS = Object.freeze({
  name: "name",
  description: "description",
  category: "category",
  addressText: "address_text",
  contactEmail: "contact_email",
  timezone: "timezone",
});

const SERVICE_UPDATE_COLUMNS = Object.freeze({
  name: "name",
  description: "description",
  tokenPrefix: "token_prefix",
  baseDurationMinutes: "base_duration_minutes",
  maxQueueCapacity: "max_queue_capacity",
  allowCustomerCancel: "allow_customer_cancel",
  publicDisplayEnabled: "public_display_enabled",
  estimateEnabled: "estimate_enabled",
  customerInstructions: "customer_instructions",
});

function createServiceError(code, message, details) {
  const error = new Error(message);
  error.code = code;
  if (details !== undefined) error.details = details;
  return error;
}

function mapOrganization(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    category: row.category,
    description: row.description,
    addressText: row.address_text,
    contactEmail: row.contact_email,
    timezone: row.timezone,
    approvalStatus: row.approval_status,
    rejectionReason: row.rejection_reason,
  };
}

function mapService(row) {
  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    tokenPrefix: row.token_prefix,
    baseDurationMinutes: row.base_duration_minutes,
    maxQueueCapacity: row.max_queue_capacity,
    isActive: row.is_active,
    allowCustomerCancel: row.allow_customer_cancel,
    publicDisplayEnabled: row.public_display_enabled,
    estimateEnabled: row.estimate_enabled,
    customerInstructions: row.customer_instructions,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Locks and rechecks organization approval and active OWNER membership.
 * All owner-managed write operations use this lock order:
 * organization first, membership second, service third.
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
    throw createServiceError(
      "ORGANIZATION_NOT_FOUND",
      "Organization not found.",
    );
  }

  if (organizationResult.rows[0].approval_status !== "APPROVED") {
    throw createServiceError(
      "ORGANIZATION_NOT_APPROVED",
      "Organization management is available only after approval.",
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
    throw createServiceError(
      "ORGANIZATION_ACCESS_DENIED",
      "Active owner membership is required.",
    );
  }
}

/**
 * Retrieves organization overview for an active OWNER or STAFF member.
 */
export async function getOrganizationConfiguration(organizationId, userId) {
  const result = await pool.query(
    `SELECT
       o.id,
       o.name,
       o.slug,
       o.category,
       o.description,
       o.address_text,
       o.contact_email,
       o.timezone,
       o.approval_status,
       o.rejection_reason,
       (
         SELECT COUNT(*)::INTEGER
         FROM services s
         WHERE s.organization_id = o.id
       ) AS service_count,
       (
         SELECT COUNT(*)::INTEGER
         FROM services s
         WHERE s.organization_id = o.id
           AND s.is_active = TRUE
       ) AS active_service_count,
       (
         SELECT COUNT(*)::INTEGER
         FROM service_counters sc
         INNER JOIN services s ON s.id = sc.service_id
         WHERE s.organization_id = o.id
       ) AS counter_count,
       (
         SELECT COUNT(*)::INTEGER
         FROM service_counters sc
         INNER JOIN services s ON s.id = sc.service_id
         WHERE s.organization_id = o.id
           AND sc.is_active = TRUE
       ) AS active_counter_count,
       (
         SELECT COUNT(*)::INTEGER
         FROM organization_members om
         WHERE om.organization_id = o.id
           AND om.role = 'STAFF'
           AND om.membership_status = 'ACTIVE'
       ) AS active_staff_count,
       (
         SELECT COUNT(*)::INTEGER
         FROM organization_invitations oi
         WHERE oi.organization_id = o.id
           AND oi.accepted_at IS NULL
           AND oi.revoked_at IS NULL
           AND oi.expires_at > NOW()
       ) AS pending_invitation_count
     FROM organizations o
     WHERE o.id = $1
       AND EXISTS (
         SELECT 1
         FROM organization_members member
         WHERE member.organization_id = o.id
           AND member.user_id = $2
           AND member.membership_status = 'ACTIVE'
       )
     LIMIT 1`,
    [organizationId, userId],
  );

  if (result.rowCount === 0) return null;

  const row = result.rows[0];

  return {
    ...mapOrganization(row),
    counts: {
      services: row.service_count,
      activeServices: row.active_service_count,
      counters: row.counter_count,
      activeCounters: row.active_counter_count,
      activeStaff: row.active_staff_count,
      pendingInvitations: row.pending_invitation_count,
    },
  };
}

/**
 * Updates only the six approved organization profile fields.
 */
export async function updateOrganizationConfiguration(
  organizationId,
  userId,
  updates,
) {
  const updateEntries = Object.entries(updates);

  if (updateEntries.length === 0) {
    throw createServiceError(
      "EMPTY_ORGANIZATION_UPDATE",
      "At least one organization field is required.",
    );
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await lockApprovedOwner(client, organizationId, userId);

    const values = [];
    const assignments = [];

    for (const [field, value] of updateEntries) {
      const column = ORGANIZATION_UPDATE_COLUMNS[field];

      if (!column) {
        throw createServiceError(
          "INVALID_ORGANIZATION_FIELD",
          "Unsupported organization field.",
        );
      }

      values.push(value);
      assignments.push(`${column} = $${values.length}`);
    }

    values.push(organizationId);

    const result = await client.query(
      `UPDATE organizations
       SET ${assignments.join(", ")}, updated_at = NOW()
       WHERE id = $${values.length}
       RETURNING
         id, name, slug, category, description, address_text,
         contact_email, timezone, approval_status, rejection_reason`,
      values,
    );

    await client.query("COMMIT");
    return mapOrganization(result.rows[0]);
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error(
        "Organization configuration rollback failed:",
        rollbackError,
      );
    }
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Lists services for an approved organization and active owner.
 * Authorization is included in the same query to avoid a read-time
 * membership check/use gap.
 */
export async function listOrganizationServices(organizationId, userId) {
  const result = await pool.query(
    `SELECT
       s.id, s.organization_id, s.name, s.slug, s.description,
       s.token_prefix, s.base_duration_minutes, s.max_queue_capacity,
       s.is_active, s.allow_customer_cancel, s.public_display_enabled,
       s.estimate_enabled, s.customer_instructions, s.created_at, s.updated_at
     FROM services s
     INNER JOIN organizations o ON o.id = s.organization_id
     WHERE s.organization_id = $1
       AND o.approval_status = 'APPROVED'
       AND EXISTS (
         SELECT 1
         FROM organization_members om
         WHERE om.organization_id = o.id
           AND om.user_id = $2
           AND om.role = 'OWNER'
           AND om.membership_status = 'ACTIVE'
       )
     ORDER BY s.created_at ASC, s.id ASC`,
    [organizationId, userId],
  );

  return result.rows.map(mapService);
}

/**
 * Retrieves a service scoped by organization ID, service ID and owner.
 */
export async function getOrganizationService(
  organizationId,
  serviceId,
  userId,
) {
  const result = await pool.query(
    `SELECT
       s.id, s.organization_id, s.name, s.slug, s.description,
       s.token_prefix, s.base_duration_minutes, s.max_queue_capacity,
       s.is_active, s.allow_customer_cancel, s.public_display_enabled,
       s.estimate_enabled, s.customer_instructions, s.created_at, s.updated_at
     FROM services s
     INNER JOIN organizations o ON o.id = s.organization_id
     WHERE s.organization_id = $1
       AND s.id = $2
       AND o.approval_status = 'APPROVED'
       AND EXISTS (
         SELECT 1
         FROM organization_members om
         WHERE om.organization_id = o.id
           AND om.user_id = $3
           AND om.role = 'OWNER'
           AND om.membership_status = 'ACTIVE'
       )
     LIMIT 1`,
    [organizationId, serviceId, userId],
  );

  return result.rowCount === 0 ? null : mapService(result.rows[0]);
}

function createSlugBase(name) {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 160)
    .replace(/-+$/g, "");

  return slug || "service";
}

/**
 * Allocates a stable organization-unique slug.
 * The advisory lock serializes allocations for the same organization/base.
 * The database unique constraint remains the final integrity guarantee.
 */
async function generateUniqueServiceSlug(client, organizationId, name) {
  const baseSlug = createSlugBase(name);

  await client.query(
    "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))",
    [organizationId, baseSlug],
  );

  let candidate = baseSlug;
  let suffixNumber = 2;

  while (true) {
    const existing = await client.query(
      `SELECT 1
       FROM services
       WHERE organization_id = $1 AND slug = $2
       LIMIT 1`,
      [organizationId, candidate],
    );

    if (existing.rowCount === 0) return candidate;

    const suffix = `-${suffixNumber}`;
    candidate = `${baseSlug.slice(0, 180 - suffix.length).replace(/-+$/g, "")}${suffix}`;
    suffixNumber += 1;
  }
}

/**
 * Creates a service inactive, regardless of client-supplied status.
 * extra_settings is always initialized to an empty JSON object.
 */
export async function createOrganizationService(
  organizationId,
  userId,
  serviceData,
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await lockApprovedOwner(client, organizationId, userId);

    const slug = await generateUniqueServiceSlug(
      client,
      organizationId,
      serviceData.name,
    );

    const result = await client.query(
      `INSERT INTO services (
         organization_id, name, slug, description, token_prefix,
         base_duration_minutes, max_queue_capacity, is_active,
         allow_customer_cancel, public_display_enabled, estimate_enabled,
         customer_instructions, extra_settings
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, FALSE, $8, $9, $10, $11, '{}'::JSONB
       )
       RETURNING
         id, organization_id, name, slug, description, token_prefix,
         base_duration_minutes, max_queue_capacity, is_active,
         allow_customer_cancel, public_display_enabled, estimate_enabled,
         customer_instructions, created_at, updated_at`,
      [
        organizationId,
        serviceData.name,
        slug,
        serviceData.description ?? null,
        serviceData.tokenPrefix,
        serviceData.baseDurationMinutes,
        serviceData.maxQueueCapacity,
        serviceData.allowCustomerCancel,
        serviceData.publicDisplayEnabled,
        serviceData.estimateEnabled,
        serviceData.customerInstructions ?? null,
      ],
    );

    await client.query("COMMIT");
    return mapService(result.rows[0]);
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Service creation rollback failed:", rollbackError);
    }

    if (error.code === "23505") {
      throw createServiceError(
        "SERVICE_SLUG_CONFLICT",
        "A service with a conflicting slug already exists. Please try again.",
      );
    }

    throw error;
  } finally {
    client.release();
  }
}

/**
 * Updates supported service fields. Slug and active status cannot be
 * changed through this endpoint.
 */
export async function updateOrganizationService(
  organizationId,
  serviceId,
  userId,
  updates,
) {
  const updateEntries = Object.entries(updates);

  if (updateEntries.length === 0) {
    throw createServiceError(
      "EMPTY_SERVICE_UPDATE",
      "At least one service field is required.",
    );
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await lockApprovedOwner(client, organizationId, userId);

    const serviceResult = await client.query(
      `SELECT id
       FROM services
       WHERE id = $1 AND organization_id = $2
       FOR UPDATE`,
      [serviceId, organizationId],
    );

    if (serviceResult.rowCount === 0) {
      throw createServiceError("SERVICE_NOT_FOUND", "Service not found.");
    }

    const values = [];
    const assignments = [];

    for (const [field, value] of updateEntries) {
      const column = SERVICE_UPDATE_COLUMNS[field];

      if (!column) {
        throw createServiceError(
          "INVALID_SERVICE_FIELD",
          "Unsupported service field.",
        );
      }

      values.push(value);
      assignments.push(`${column} = $${values.length}`);
    }

    values.push(serviceId, organizationId);

    const result = await client.query(
      `UPDATE services
       SET ${assignments.join(", ")}, updated_at = NOW()
       WHERE id = $${values.length - 1}
         AND organization_id = $${values.length}
       RETURNING
         id, organization_id, name, slug, description, token_prefix,
         base_duration_minutes, max_queue_capacity, is_active,
         allow_customer_cancel, public_display_enabled, estimate_enabled,
         customer_instructions, created_at, updated_at`,
      values,
    );

    await client.query("COMMIT");
    return mapService(result.rows[0]);
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Service update rollback failed:", rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Activates/deactivates a service.
 *
 * Activation requires seven operating-hours rows and at least one active
 * counter. Deactivation only changes services.is_active; it does not
 * modify queue entries, sessions, or historical records.
 */
export async function updateOrganizationServiceStatus(
  organizationId,
  serviceId,
  userId,
  isActive,
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await lockApprovedOwner(client, organizationId, userId);

    const serviceResult = await client.query(
      `SELECT id
       FROM services
       WHERE id = $1 AND organization_id = $2
       FOR UPDATE`,
      [serviceId, organizationId],
    );

    if (serviceResult.rowCount === 0) {
      throw createServiceError("SERVICE_NOT_FOUND", "Service not found.");
    }

    if (isActive) {
      const requirementsResult = await client.query(
        `SELECT
           (
             SELECT COUNT(*)::INTEGER
             FROM service_operating_hours
             WHERE service_id = $1
           ) AS operating_day_count,
           (
             SELECT COUNT(*)::INTEGER
             FROM service_counters
             WHERE service_id = $1 AND is_active = TRUE
           ) AS active_counter_count`,
        [serviceId],
      );

      const requirements = requirementsResult.rows[0];
      const missing = [];

      if (requirements.operating_day_count !== 7) {
        missing.push("SEVEN_OPERATING_DAYS_REQUIRED");
      }

      if (requirements.active_counter_count < 1) {
        missing.push("ACTIVE_COUNTER_REQUIRED");
      }

      if (missing.length > 0) {
        throw createServiceError(
          "SERVICE_ACTIVATION_REQUIREMENTS_NOT_MET",
          "Configure all seven operating days and at least one active counter before activating this service.",
          { requirements: missing },
        );
      }
    }

    const result = await client.query(
      `UPDATE services
       SET is_active = $1, updated_at = NOW()
       WHERE id = $2 AND organization_id = $3
       RETURNING
         id, organization_id, name, slug, description, token_prefix,
         base_duration_minutes, max_queue_capacity, is_active,
         allow_customer_cancel, public_display_enabled, estimate_enabled,
         customer_instructions, created_at, updated_at`,
      [isActive, serviceId, organizationId],
    );

    await client.query("COMMIT");
    return mapService(result.rows[0]);
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Service status update rollback failed:", rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}
