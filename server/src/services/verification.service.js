/**
 * Email verification service.
 *
 * Verifies email addresses and safely issues replacement
 * verification tokens using PostgreSQL transactions.
 */

import crypto from "node:crypto";

import pool from "../config/database.js";

// Verification tokens expire after 24 hours.
const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

// Prevent repeated token generation for the same account.
// const RESEND_COOLDOWN_MS = 60 * 1000;

/**
 * Verifies a user's email address.
 *
 * Returns { verified: true } on success.
 * Returns { verified: false } for invalid, expired or used tokens.
 */
export async function verifyEmail(token) {
  // Registration generates 32 random bytes encoded as 64 hex characters.
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) {
    return { verified: false };
  }

  // Hash the supplied token before looking it up.
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock the token row to prevent concurrent consumption.
    const tokenResult = await client.query(
      `SELECT id, user_id
       FROM email_verification_tokens
       WHERE token_hash = $1
         AND used_at IS NULL
         AND expires_at > NOW()
       FOR UPDATE`,
      [tokenHash],
    );

    if (tokenResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return { verified: false };
    }

    const verificationRecord = tokenResult.rows[0];

    // Verify the user only if the email has not already been verified.
    const userResult = await client.query(
      `UPDATE users
       SET email_verified_at = NOW()
       WHERE id = $1
         AND email_verified_at IS NULL
       RETURNING id`,
      [verificationRecord.user_id],
    );

    if (userResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return { verified: false };
    }

    // Consume the token after the user update succeeds.
    await client.query(
      `UPDATE email_verification_tokens
       SET used_at = NOW()
       WHERE id = $1`,
      [verificationRecord.id],
    );

    await client.query("COMMIT");

    return { verified: true };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Issues a replacement verification token.
 *
 * The email is normalized before lookup.
 *
 * Returns:
 * - { resent: true, verificationToken } when a token is created.
 * - { resent: false } for unknown, verified, deactivated,
 *   or cooldown-protected accounts.
 *
 * The raw token is returned internally only.
 */
export async function resendVerification(email) {
  const normalizedEmail = email.trim().toLowerCase();

  // Generate a new secure token and its hash.
  const verificationToken = crypto.randomBytes(32).toString("hex");

  const tokenHash = crypto
    .createHash("sha256")
    .update(verificationToken)
    .digest("hex");

  const expiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);

  const client = await pool.connect();

  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    // Lock the account row.
    // Concurrent resend requests for the same account must wait here.
    const userResult = await client.query(
      `SELECT id, email_verified_at, account_status
       FROM users
       WHERE email = $1
       FOR UPDATE`,
      [normalizedEmail],
    );

    // Do not reveal whether an account exists.
    if (userResult.rowCount === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return { resent: false };
    }

    const user = userResult.rows[0];

    // Verified or deactivated accounts do not receive new tokens.
    if (user.email_verified_at || user.account_status !== "ACTIVE") {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return { resent: false };
    }

    // Check when the most recent token was created.
    const recentTokenResult = await client.query(
      `SELECT id
       FROM email_verification_tokens
       WHERE user_id = $1
         AND created_at > NOW() - INTERVAL '60 seconds'
       ORDER BY created_at DESC
       LIMIT 1`,
      [user.id],
    );

    // Enforce the account-level resend cooldown.
    if (recentTokenResult.rowCount > 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return { resent: false };
    }

    // Invalidate all previous unused tokens.
    await client.query(
      `UPDATE email_verification_tokens
       SET used_at = NOW()
       WHERE user_id = $1
         AND used_at IS NULL`,
      [user.id],
    );

    // Store only the hash of the new token.
    await client.query(
      `INSERT INTO email_verification_tokens (
         user_id,
         token_hash,
         expires_at
       )
       VALUES ($1, $2, $3)`,
      [user.id, tokenHash, expiresAt],
    );

    await client.query("COMMIT");
    transactionStarted = false;

    return {
      resent: true,
      verificationToken,
    };
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK");
    }

    throw error;
  } finally {
    client.release();
  }
}
