/**
 * Authentication service.
 *
 * Handles customer registration, password hashing,
 * and creation of email verification tokens.
 */

import bcrypt from "bcryptjs";
import crypto from "node:crypto";

import pool from "../config/database.js";

// Keep password hashing consistent with the existing seed script.
const SALT_ROUNDS = 12;

// Verification links expire after 24 hours.
const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Registers a new customer.
 *
 * The input is expected to have passed registration validation.
 *
 * Returns:
 * - created: true, userId and verificationToken on success.
 * - created: false when the email already exists.
 *
 * The raw verification token is only returned internally.
 */
export async function registerUser({ fullName, email, password }) {
  // Enforce normalized values before database insertion.
  const normalizedName = fullName.trim();
  const normalizedEmail = email.trim().toLowerCase();

  // Hash the password before opening the database transaction.
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  // Generate a secure, unpredictable verification token.
  const verificationToken = crypto.randomBytes(32).toString("hex");

  // Store only the SHA-256 hash of the verification token.
  const tokenHash = crypto
    .createHash("sha256")
    .update(verificationToken)
    .digest("hex");

  // Calculate the token expiry time.
  const expiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);

  // Get a dedicated database connection for the transaction.
  const client = await pool.connect();

  let transactionStarted = false;

  try {
    // Start the transaction so both inserts succeed or fail together.
    await client.query("BEGIN");
    transactionStarted = true;

    // Create the user account with normalized values.
    const userResult = await client.query(
      `INSERT INTO users (
        full_name,
        email,
        password_hash
      )
      VALUES ($1, $2, $3)
      RETURNING id`,
      [normalizedName, normalizedEmail, passwordHash],
    );

    const userId = userResult.rows[0].id;

    // Create the associated email verification record.
    await client.query(
      `INSERT INTO email_verification_tokens (
        user_id,
        token_hash,
        expires_at
      )
      VALUES ($1, $2, $3)`,
      [userId, tokenHash, expiresAt],
    );

    // Save both records permanently.
    await client.query("COMMIT");
    transactionStarted = false;

    return {
      created: true,
      userId,
      verificationToken,
    };
  } catch (error) {
    // Undo all transaction changes if anything fails.
    if (transactionStarted) {
      await client.query("ROLLBACK");
    }

    // Handle duplicate email without exposing account existence.
    if (error.code === "23505" && error.constraint === "uq_users_email") {
      return {
        created: false,
      };
    }

    // Forward unexpected errors to the controller.
    throw error;
  } finally {
    // Always release the database connection.
    client.release();
  }
}
