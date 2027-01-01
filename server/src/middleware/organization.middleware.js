/**
 * Organization authorization middleware.
 *
 * Checks whether the authenticated user has an active membership and the
 * required role in an organization. The organization approval status is
 * attached to the request for downstream authorization decisions.
 *
 * requireAuth must run before this middleware.
 */

import pool from "../config/database.js";

const ALLOWED_ROLES = ["OWNER", "STAFF"];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Requires an active organization membership with one of the supplied roles.
 *
 * @param {...("OWNER"|"STAFF")} allowedRoles
 * @returns {import("express").RequestHandler}
 */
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
           om.id AS membership_id,
           om.organization_id,
           om.role,
           o.approval_status
         FROM organization_members om
         INNER JOIN organizations o
           ON o.id = om.organization_id
         WHERE om.organization_id = $1
           AND om.user_id = $2
           AND om.membership_status = 'ACTIVE'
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
        id: membership.membership_id,
        organizationId: membership.organization_id,
        role: membership.role,
        approvalStatus: membership.approval_status,
      };

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

/**
 * Requires the organization to be approved.
 *
 * Place this middleware after requireOrganizationRole. It is intended for
 * configuration and management operations, not the read-only organization
 * overview used by owners of pending applications.
 */
export function requireApprovedOrganization(req, res, next) {
  if (!req.organizationMembership) {
    return next(
      new Error(
        "requireApprovedOrganization must run after requireOrganizationRole.",
      ),
    );
  }

  if (req.organizationMembership.approvalStatus !== "APPROVED") {
    return res.status(403).json({
      success: false,
      error: {
        code: "ORGANIZATION_NOT_APPROVED",
        message: "Organization management is available only after approval.",
      },
    });
  }

  return next();
}
