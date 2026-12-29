/**
 * Login service.
 *
 * Checks user credentials and account eligibility.
 * Session creation is handled separately by the controller.
 */

import bcrypt from "bcryptjs";

import pool from "../config/database.js";

/**
 * Authenticates a user using email and password.
 *
 * Returns:
 * - { authenticated: true, user } for valid credentials.
 * - { authenticated: false } for invalid credentials,
 *   unverified accounts, or deactivated accounts.
 */
export async function authenticateUser({ email, password }) {
  // Reject invalid input before querying the database.
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  ) {
    return { authenticated: false };
  }

  // Normalize email consistently with registration.
  const normalizedEmail = email.trim().toLowerCase();

  // Find the account using a parameterized query.
  const result = await pool.query(
    `SELECT
       id,
       full_name,
       email,
       password_hash,
       email_verified_at,
       account_status
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [normalizedEmail],
  );

  // Do not reveal whether the email exists.
  if (result.rowCount === 0) {
    return { authenticated: false };
  }

  const user = result.rows[0];

  // Compare the supplied password with the stored bcrypt hash.
  const passwordMatches = await bcrypt.compare(password, user.password_hash);

  if (!passwordMatches) {
    return { authenticated: false };
  }

  // Only verified and active accounts may log in.
  if (!user.email_verified_at || user.account_status !== "ACTIVE") {
    return { authenticated: false };
  }

  // Return only the fields required by the application.
  // Never return password_hash or internal database details.
  return {
    authenticated: true,
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
    },
  };
}
