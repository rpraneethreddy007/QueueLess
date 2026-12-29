/**
 * Platform-admin authorization middleware.
 *
 * Checks whether the authenticated user has platform-admin access.
 *
 * requireAuth must run before this middleware.
 */

import pool from "../config/database.js";

export async function requirePlatformAdmin(req, res, next) {
  try {
    // A user must be authenticated before checking admin access.
    if (!req.user?.id) {
      return res.status(401).json({
        success: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication is required.",
        },
      });
    }

    // Check whether this user has platform-admin access.
    const result = await pool.query(
      `SELECT user_id
       FROM platform_admins
       WHERE user_id = $1
       LIMIT 1`,
      [req.user.id],
    );

    // Deny access when the user is not a platform administrator.
    if (result.rowCount === 0) {
      return res.status(403).json({
        success: false,
        error: {
          code: "PLATFORM_ADMIN_ACCESS_DENIED",
          message: "Platform administrator access is required.",
        },
      });
    }

    // Mark the request as platform-admin authorized.
    req.isPlatformAdmin = true;

    return next();
  } catch (error) {
    return next(error);
  }
}
