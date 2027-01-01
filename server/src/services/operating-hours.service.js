/**
 * Operating-hours database operations.
 *
 * Every query is scoped to the organization and service.
 * Updates lock the organization, owner membership and service row.
 * All seven day records are written inside one transaction.
 */

import pool from "../config/database.js";

function createServiceError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function mapOperatingDay(row) {
  return {
    dayOfWeek: row.day_of_week,
    isClosed: row.is_closed,
    opensAt: row.opens_at ? row.opens_at.slice(0, 5) : null,
    closesAt: row.closes_at ? row.closes_at.slice(0, 5) : null,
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
     INNER JOIN organizations o ON o.id = s.organization_id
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

/**
 * Returns the seven configured days.
 * An unconfigured service returns an empty days array.
 */
export async function getServiceOperatingHours(
  organizationId,
  serviceId,
  userId,
) {
  const serviceResult = await pool.query(
    `SELECT s.id
     FROM services s
     INNER JOIN organizations o ON o.id = s.organization_id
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

  const hoursResult = await pool.query(
    `SELECT day_of_week, is_closed, opens_at, closes_at
     FROM service_operating_hours
     WHERE service_id = $1
     ORDER BY day_of_week ASC`,
    [serviceId],
  );

  return {
    serviceId,
    days: hoursResult.rows.map(mapOperatingDay),
  };
}

/**
 * Atomically replaces all seven operating-day records.
 *
 * Locking the service row coordinates this update with the service
 * activation operation, which also locks the same service row.
 */
export async function replaceServiceOperatingHours(
  organizationId,
  serviceId,
  userId,
  days,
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
      throw createServiceError("SERVICE_NOT_FOUND", "Service not found.");
    }

    for (const day of days) {
      await client.query(
        `INSERT INTO service_operating_hours (
           service_id,
           day_of_week,
           opens_at,
           closes_at,
           is_closed
         )
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (service_id, day_of_week)
         DO UPDATE SET
           opens_at = EXCLUDED.opens_at,
           closes_at = EXCLUDED.closes_at,
           is_closed = EXCLUDED.is_closed`,
        [serviceId, day.dayOfWeek, day.opensAt, day.closesAt, day.isClosed],
      );
    }

    const result = await client.query(
      `SELECT day_of_week, is_closed, opens_at, closes_at
       FROM service_operating_hours
       WHERE service_id = $1
       ORDER BY day_of_week ASC`,
      [serviceId],
    );

    // Defensive check: the response must contain exactly seven rows.
    if (result.rowCount !== 7) {
      throw createServiceError(
        "OPERATING_HOURS_SAVE_FAILED",
        "The seven operating days could not be saved.",
      );
    }

    await client.query("COMMIT");

    return {
      serviceId,
      days: result.rows.map(mapOperatingDay),
    };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Operating-hours rollback failed:", rollbackError);
    }

    throw error;
  } finally {
    client.release();
  }
}
