/**
 * Session controller.
 *
 * Handles current-user requests and logout.
 */

import pool from "../config/database.js";
import env from "../config/env.js";

/**
 * GET /api/v1/auth/me
 *
 * Returns the authenticated user's safe account information
 * and active organization memberships.
 *
 * requireAuth middleware attaches the verified user to req.user.
 */

export async function getCurrentUser(req, res, next) {
  try {
    // Retrieve active organization memberships.
    const membershipResult = await pool.query(
      `SELECT
         o.id AS organization_id,
         o.name AS organization_name,
         o.slug AS organization_slug,
         o.category AS organization_category,
         o.approval_status AS organization_approval_status,
         om.role,
         om.membership_status
       FROM organization_members om
       INNER JOIN organizations o
         ON o.id = om.organization_id
       WHERE om.user_id = $1
         AND om.membership_status = 'ACTIVE'
       ORDER BY om.created_at ASC`,
      [req.user.id],
    );

    const memberships = membershipResult.rows.map((membership) => ({
      organizationId: membership.organization_id,
      organizationName: membership.organization_name,
      organizationSlug: membership.organization_slug,
      organizationCategory: membership.organization_category,
      organizationApprovalStatus: membership.organization_approval_status,
      role: membership.role,
      membershipStatus: membership.membership_status,
    }));

    // Check platform-admin access independently of organization roles.
    const adminResult = await pool.query(
      `SELECT EXISTS (
         SELECT 1
         FROM platform_admins
         WHERE user_id = $1
       ) AS is_platform_admin`,
      [req.user.id],
    );

    return res.status(200).json({
      success: true,
      data: {
        user: req.user,
        memberships,
        isPlatformAdmin: adminResult.rows[0].is_platform_admin,
      },
    });
  } catch (error) {
    return next(error);
  }
}


/**
 * POST /api/v1/auth/logout
 *
 * Destroys the server-side session and clears the browser cookie.
 */
export function logout(req, res, next) {
  // Destroy the current session in the configured session store.
  req.session.destroy((error) => {
    if (error) {
      return next(error);
    }

    // Clear the session cookie using matching cookie settings.
    res.clearCookie("queueless.sid", {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });

    return res.status(200).json({
      success: true,
      message: "Logout successful.",
    });
  });
}
