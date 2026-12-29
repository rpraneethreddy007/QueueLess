/**
 * Registration service integration test.
 *
 * Tests:
 * 1. User creation.
 * 2. Password hashing.
 * 3. Verification token hashing.
 * 4. Duplicate email handling.
 * 5. Cleanup of temporary database records.
 *
 * Run only against the local development database.
 */

import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import pool from "../src/config/database.js";
import { registerUser } from "../src/services/auth.service.js";
import env from "../src/config/env.js";

// Use a unique email so existing accounts are never affected.
const testEmail = `registration-test-${crypto.randomUUID()}@example.com`;

let testUserId;

async function runTests() {
  // Safety check: never execute this script in production.
  if (env.NODE_ENV === "production") {
    throw new Error("Registration tests cannot run in production.");
  }

  console.log("\n=== QUEUELESS REGISTRATION TESTS ===\n");

  try {
    // --------------------------------------------------------
    // TEST 1: Successful registration
    // --------------------------------------------------------

    const result = await registerUser({
      fullName: "Registration Test User",
      email: testEmail,
      password: "TestPassword123",
    });

    if (!result.created) {
      throw new Error("User registration unexpectedly failed.");
    }

    testUserId = result.userId;

    console.log("1. User registration: PASSED");

    // --------------------------------------------------------
    // TEST 2: Password hashing
    // --------------------------------------------------------

    const userResult = await pool.query(
      `SELECT password_hash
       FROM users
       WHERE id = $1`,
      [testUserId],
    );

    const passwordHash = userResult.rows[0]?.password_hash;

    const passwordMatches = await bcrypt.compare(
      "TestPassword123",
      passwordHash,
    );

    if (!passwordMatches || passwordHash === "TestPassword123") {
      throw new Error("Password hashing verification failed.");
    }

    console.log("2. Password hashing: PASSED");

    // --------------------------------------------------------
    // TEST 3: Verification token hashing
    // --------------------------------------------------------

    const expectedTokenHash = crypto
      .createHash("sha256")
      .update(result.verificationToken)
      .digest("hex");

    const tokenResult = await pool.query(
      `SELECT token_hash, expires_at, used_at
       FROM email_verification_tokens
       WHERE user_id = $1`,
      [testUserId],
    );

    const tokenRecord = tokenResult.rows[0];

    if (!tokenRecord) {
      throw new Error("Verification token record was not created.");
    }

    if (
      tokenRecord.token_hash !== expectedTokenHash ||
      tokenRecord.token_hash === result.verificationToken
    ) {
      throw new Error("Verification token hashing failed.");
    }

    if (new Date(tokenRecord.expires_at) <= new Date()) {
      throw new Error("Verification token expiry is invalid.");
    }

    if (tokenRecord.used_at !== null) {
      throw new Error("New verification token should not be used.");
    }

    console.log("3. Verification token hashing: PASSED");

    // --------------------------------------------------------
    // TEST 4: Duplicate email handling
    // --------------------------------------------------------

    const duplicateResult = await registerUser({
      fullName: "Duplicate Test User",
      email: testEmail.toUpperCase(),
      password: "AnotherPassword123",
    });

    if (duplicateResult.created !== false) {
      throw new Error("Duplicate email was not handled correctly.");
    }

    console.log("4. Duplicate email handling: PASSED");

    console.log("\nAll registration tests passed.");
  } finally {
    // --------------------------------------------------------
    // CLEANUP: Delete only the test account created here.
    // --------------------------------------------------------

    if (testUserId) {
      await pool.query(
        `DELETE FROM email_verification_tokens
         WHERE user_id = $1`,
        [testUserId],
      );

      await pool.query(
        `DELETE FROM users
         WHERE id = $1`,
        [testUserId],
      );

      console.log("Test database cleanup: COMPLETED");
    }
  }
}

try {
  await runTests();
} catch (error) {
  console.error("\nRegistration test failed:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
