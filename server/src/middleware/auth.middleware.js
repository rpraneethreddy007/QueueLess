/**
 * Authentication middleware.
 *
 * Protects routes that require a logged-in user.
 * Reads the user ID from the server-side session.
 */

import pool from "../config/database.js";

/**
 * Requires an authenticated and active user.
 */
export async function requireAuth(req, res, next) {
  try {
    // Reject requests without an authenticated session.
    if (!req.session?.userId) {
      return res.status(401).json({
        success: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication is required.",
        },
      });
    }

    // Retrieve the current user from the database.
    const result = await pool.query(
      `SELECT
         id,
         full_name,
         email,
         email_verified_at,
         account_status
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [req.session.userId],
    );

    // Reject missing, unverified, or deactivated accounts.
    if (
      result.rowCount === 0 ||
      !result.rows[0].email_verified_at ||
      result.rows[0].account_status !== "ACTIVE"
    ) {
      return res.status(401).json({
        success: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Your session is no longer valid.",
        },
      });
    }

    const user = result.rows[0];

    // Attach safe user information to the request.
    req.user = {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
    };

    next();
  } catch (error) {
    next(error);
  }
}
