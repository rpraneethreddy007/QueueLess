/**
 * Counter configuration database operations.
 *
 * All operations are scoped to an approved organization and its service.
 * Owner mutations use transactions and a consistent lock order:
 *
 * 1. Organization
 * 2. Owner membership
 * 3. Service
 * 4. Counter
 *
 * Counter deactivation and staff reassignment are blocked while the
 * counter has an active CALLED or SERVING ticket.
 */

import pool from "../config/database.js";

function createCounterError(code, message) {
  const error = new Error(message);
  error.code = code;

  return error;
}

function mapCounter(row) {
  return {
    id: row.id,
    serviceId: row.service_id,
    name: row.name,
    assignedStaffUserId: row.assigned_staff_user_id,
    assignedStaff: row.assigned_staff_user_id
      ? {
          id: row.assigned_staff_user_id,
          fullName: row.assigned_staff_name,
        }
      : null,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

async function lockApprovedOwner(client, organizationId, userId) {
  const organizationResult = await client.query(
    `SELECT id, approval_status
     FROM organizations
     WHERE id = $1
     FOR UPDATE`,
    [organizationId],
  );

  if (organizationResult.rowCount === 0) {
    throw createCounterError(
      "ORGANIZATION_NOT_FOUND",
      "Organization not found.",
    );
  }

  if (organizationResult.rows[0].approval_status !== "APPROVED") {
    throw createCounterError(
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
    throw createCounterError(
      "ORGANIZATION_ACCESS_DENIED",
      "Active owner membership is required.",
    );
  }
}

async function getServiceForOwner(
  client,
  organizationId,
  serviceId,
  userId,
  { lock = false } = {},
) {
  const result = await client.query(
    `SELECT s.id
     FROM services s
     INNER JOIN organizations o
       ON o.id = s.organization_id
     WHERE s.id = $1
       AND s.organization_id = $2
       AND o.approval_status = 'APPROVED'
       AND EXISTS (
         SELECT 1
         FROM organization_members om
         WHERE om.organization_id = o.id
           AND om.user_id = $3
           AND om.role = 'OWNER'
           AND om.membership_status = 'ACTIVE'
       )
     LIMIT 1
     ${lock ? "FOR UPDATE OF s" : ""}`,
    [serviceId, organizationId, userId],
  );

  return result.rowCount > 0;
}

async function getCounterForService(
  client,
  organizationId,
  serviceId,
  counterId,
  { lock = false } = {},
) {
  const result = await client.query(
    `SELECT
       sc.id,
       sc.service_id,
       sc.name,
       sc.assigned_staff_user_id,
       sc.is_active,
       sc.created_at,
       u.full_name AS assigned_staff_name
     FROM service_counters sc
     INNER JOIN services s
       ON s.id = sc.service_id
     LEFT JOIN users u
       ON u.id = sc.assigned_staff_user_id
     WHERE sc.id = $1
       AND sc.service_id = $2
       AND s.organization_id = $3
     LIMIT 1
     ${lock ? "FOR UPDATE OF sc" : ""}`,
    [counterId, serviceId, organizationId],
  );

  return result.rows[0] || null;
}

async function assertEligibleStaff(client, organizationId, staffUserId) {
  if (staffUserId === null) return;

  const result = await client.query(
    `SELECT om.id
     FROM organization_members om
     INNER JOIN users u
       ON u.id = om.user_id
     WHERE om.organization_id = $1
       AND om.user_id = $2
       AND om.role = 'STAFF'
       AND om.membership_status = 'ACTIVE'
       AND u.account_status = 'ACTIVE'
     LIMIT 1`,
    [organizationId, staffUserId],
  );

  if (result.rowCount === 0) {
    throw createCounterError(
      "STAFF_NOT_ELIGIBLE",
      "The selected user must be an active STAFF member of this organization.",
    );
  }
}

async function hasActiveTicket(client, counterId) {
  const result = await client.query(
    `SELECT id
     FROM queue_entries
     WHERE counter_id = $1
       AND status IN ('CALLED', 'SERVING')
     LIMIT 1`,
    [counterId],
  );

  return result.rowCount > 0;
}

/**
 * Returns counters and active staff who can be assigned.
 */
export async function listServiceCounters(organizationId, serviceId, userId) {
  const serviceResult = await pool.query(
    `SELECT s.id
     FROM services s
     INNER JOIN organizations o
       ON o.id = s.organization_id
     WHERE s.id = $1
       AND s.organization_id = $2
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
    [serviceId, organizationId, userId],
  );

  if (serviceResult.rowCount === 0) {
    return null;
  }

  const [counterResult, staffResult] = await Promise.all([
    pool.query(
      `SELECT
         sc.id,
         sc.service_id,
         sc.name,
         sc.assigned_staff_user_id,
         sc.is_active,
         sc.created_at,
         u.full_name AS assigned_staff_name
       FROM service_counters sc
       LEFT JOIN users u
         ON u.id = sc.assigned_staff_user_id
       WHERE sc.service_id = $1
       ORDER BY sc.created_at ASC, sc.id ASC`,
      [serviceId],
    ),

    pool.query(
      `SELECT
         u.id,
         u.full_name
       FROM organization_members om
       INNER JOIN users u
         ON u.id = om.user_id
       WHERE om.organization_id = $1
         AND om.role = 'STAFF'
         AND om.membership_status = 'ACTIVE'
         AND u.account_status = 'ACTIVE'
       ORDER BY u.full_name ASC, u.id ASC`,
      [organizationId],
    ),
  ]);

  return {
    serviceId,
    counters: counterResult.rows.map(mapCounter),
    availableStaff: staffResult.rows.map((row) => ({
      id: row.id,
      fullName: row.full_name,
    })),
  };
}

/**
 * Creates an active, unassigned or staff-assigned counter.
 *
 * The database default sets is_active to TRUE.
 */
export async function createServiceCounter(
  organizationId,
  serviceId,
  userId,
  data,
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await lockApprovedOwner(client, organizationId, userId);

    const serviceExists = await getServiceForOwner(
      client,
      organizationId,
      serviceId,
      userId,
      { lock: true },
    );

    if (!serviceExists) {
      throw createCounterError("SERVICE_NOT_FOUND", "Service not found.");
    }

    await assertEligibleStaff(client, organizationId, data.assignedStaffUserId);

    const insertResult = await client.query(
      `INSERT INTO service_counters (
         service_id,
         name,
         assigned_staff_user_id
       )
       VALUES ($1, $2, $3)
       RETURNING id`,
      [serviceId, data.name, data.assignedStaffUserId],
    );

    const counter = await getCounterForService(
      client,
      organizationId,
      serviceId,
      insertResult.rows[0].id,
    );

    await client.query("COMMIT");

    return mapCounter(counter);
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Counter creation rollback failed:", rollbackError);
    }

    throw error;
  } finally {
    client.release();
  }
}

/**
 * Updates the counter name and/or staff assignment.
 *
 * Reassignment is blocked while a CALLED or SERVING ticket is attached
 * to the counter. This prevents changing the responsible staff member
 * during an active service operation.
 */
export async function updateServiceCounter(
  organizationId,
  serviceId,
  counterId,
  userId,
  data,
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await lockApprovedOwner(client, organizationId, userId);

    const serviceExists = await getServiceForOwner(
      client,
      organizationId,
      serviceId,
      userId,
      { lock: true },
    );

    if (!serviceExists) {
      throw createCounterError("SERVICE_NOT_FOUND", "Service not found.");
    }

    const currentCounter = await getCounterForService(
      client,
      organizationId,
      serviceId,
      counterId,
      { lock: true },
    );

    if (!currentCounter) {
      throw createCounterError("COUNTER_NOT_FOUND", "Counter not found.");
    }

    if (Object.hasOwn(data, "assignedStaffUserId")) {
      const assignmentChanged =
        data.assignedStaffUserId !== currentCounter.assigned_staff_user_id;

      if (assignmentChanged) {
        if (await hasActiveTicket(client, counterId)) {
          throw createCounterError(
            "COUNTER_HAS_ACTIVE_TICKET",
            "Staff assignment cannot be changed while this counter has an active ticket. Resolve the ticket first.",
          );
        }

        await assertEligibleStaff(
          client,
          organizationId,
          data.assignedStaffUserId,
        );
      }
    }

    const nextName = Object.hasOwn(data, "name")
      ? data.name
      : currentCounter.name;

    const nextStaffUserId = Object.hasOwn(data, "assignedStaffUserId")
      ? data.assignedStaffUserId
      : currentCounter.assigned_staff_user_id;

    await client.query(
      `UPDATE service_counters
       SET name = $1,
           assigned_staff_user_id = $2
       WHERE id = $3
         AND service_id = $4`,
      [nextName, nextStaffUserId, counterId, serviceId],
    );

    const updatedCounter = await getCounterForService(
      client,
      organizationId,
      serviceId,
      counterId,
    );

    await client.query("COMMIT");

    return mapCounter(updatedCounter);
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Counter update rollback failed:", rollbackError);
    }

    throw error;
  } finally {
    client.release();
  }
}

/**
 * Activates or deactivates a counter.
 *
 * A counter cannot be deactivated while a CALLED or SERVING ticket
 * is assigned to it.
 */
export async function updateServiceCounterStatus(
  organizationId,
  serviceId,
  counterId,
  userId,
  isActive,
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await lockApprovedOwner(client, organizationId, userId);

    const serviceExists = await getServiceForOwner(
      client,
      organizationId,
      serviceId,
      userId,
      { lock: true },
    );

    if (!serviceExists) {
      throw createCounterError("SERVICE_NOT_FOUND", "Service not found.");
    }

    const currentCounter = await getCounterForService(
      client,
      organizationId,
      serviceId,
      counterId,
      { lock: true },
    );

    if (!currentCounter) {
      throw createCounterError("COUNTER_NOT_FOUND", "Counter not found.");
    }

    if (!isActive && (await hasActiveTicket(client, counterId))) {
      throw createCounterError(
        "COUNTER_HAS_ACTIVE_TICKET",
        "This counter cannot be deactivated while it has an active CALLED or SERVING ticket. Resolve the ticket first.",
      );
    }

    await client.query(
      `UPDATE service_counters
       SET is_active = $1
       WHERE id = $2
         AND service_id = $3`,
      [isActive, counterId, serviceId],
    );

    const updatedCounter = await getCounterForService(
      client,
      organizationId,
      serviceId,
      counterId,
    );

    await client.query("COMMIT");

    return mapCounter(updatedCounter);
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Counter status rollback failed:", rollbackError);
    }

    throw error;
  } finally {
    client.release();
  }
}
