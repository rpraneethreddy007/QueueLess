/**
 * Organization authorization middleware.
 *
 * Checks whether the authenticated user has an active
 * membership and the required role in an organization.
 *
 * requireAuth must run before this middleware.
 */

import pool from "../config/database.js";

const ALLOWED_ROLES = ["OWNER", "STAFF"];

// Validate PostgreSQL UUID format before querying the database.
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function requireOrganizationRole(...allowedRoles) {
  if (
    allowedRoles.length === 0 ||
    allowedRoles.some((role) => !ALLOWED_ROLES.includes(role))
  ) {
    throw new Error("Invalid organization role configuration.");
  }

  return async function organizationRoleMiddleware(req, res, next) {
    try {
      if (!req.user?.id) {
        return res.status(401).json({
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "Authentication is required.",
          },
        });
      }

      const organizationId = req.params.organizationId;

      if (!organizationId || !UUID_REGEX.test(organizationId)) {
        return res.status(400).json({
          success: false,
          error: {
            code: "INVALID_ORGANIZATION",
            message: "A valid organization ID is required.",
          },
        });
      }

      const result = await pool.query(
        `SELECT
           id,
           organization_id,
           role
         FROM organization_members
         WHERE organization_id = $1
           AND user_id = $2
           AND membership_status = 'ACTIVE'
         LIMIT 1`,
        [organizationId, req.user.id],
      );

      if (result.rowCount === 0) {
        return res.status(403).json({
          success: false,
          error: {
            code: "ORGANIZATION_ACCESS_DENIED",
            message: "You do not have access to this organization.",
          },
        });
      }

      const membership = result.rows[0];

      if (!allowedRoles.includes(membership.role)) {
        return res.status(403).json({
          success: false,
          error: {
            code: "INSUFFICIENT_ORGANIZATION_ROLE",
            message: "You do not have permission to perform this action.",
          },
        });
      }

      req.organizationMembership = {
        id: membership.id,
        organizationId: membership.organization_id,
        role: membership.role,
      };

      return next();
    } catch (error) {
      return next(error);
    }
  };
}
