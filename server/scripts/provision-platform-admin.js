/**
 * Securely grants platform-admin access to an existing user.
 *
 * Usage:
 * node scripts/provision-platform-admin.js user@example.com
 *
 * Requirements:
 * - The user must already exist.
 * - The user's email must be verified.
 * - The user's account must be ACTIVE.
 *
 * This is a backend-only CLI script, not a public API route.
 */

import pool from "../src/config/database.js";

// Read and normalize the email supplied through the terminal.
const email = process.argv[2]?.trim().toLowerCase();

// Basic email validation before querying the database.
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

if (!email || !emailPattern.test(email)) {
  console.error("Usage: node scripts/provision-platform-admin.js <email>");

  process.exitCode = 1;
} else {
  try {
    // Grant admin access only if the account exists,
    // has verified its email, and is currently active.
    //
    // ON CONFLICT makes this operation safe to run again.
    const result = await pool.query(
      `WITH eligible_user AS MATERIALIZED (
         SELECT id
         FROM users
         WHERE email = $1
           AND email_verified_at IS NOT NULL
           AND account_status = 'ACTIVE'
       ),
       inserted_admin AS (
         INSERT INTO platform_admins (user_id)
         SELECT id
         FROM eligible_user
         ON CONFLICT (user_id) DO NOTHING
         RETURNING user_id
       )
       SELECT
         CASE
           WHEN EXISTS (SELECT 1 FROM inserted_admin)
             THEN 'GRANTED'
           WHEN EXISTS (SELECT 1 FROM eligible_user)
             THEN 'ALREADY_ADMIN'
           ELSE 'NOT_ELIGIBLE'
         END AS status;`,
      [email],
    );

    const status = result.rows[0].status;

    if (status === "GRANTED") {
      console.log("Platform-admin access granted successfully.");
    } else if (status === "ALREADY_ADMIN") {
      console.log("This user is already a platform administrator.");
    } else {
      console.error(
        "No access granted. The account may not exist, may be unverified, or may be inactive.",
      );

      process.exitCode = 1;
    }
  } catch (error) {
    console.error("Failed to provision platform administrator.");
    console.error(error.message);

    process.exitCode = 1;
  } finally {
    // Close the PostgreSQL connection pool after execution.
    await pool.end();
  }
}
