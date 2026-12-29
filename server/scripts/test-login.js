/**
 * Login service integration tests.
 *
 * Tests:
 * 1. Correct credentials for an active, verified user.
 * 2. Incorrect password.
 * 3. Unverified account.
 * 4. Deactivated account.
 * 5. Unknown email.
 *
 * All temporary users are removed after testing.
 */

import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import pool from "../src/config/database.js";
import env from "../src/config/env.js";
import { authenticateUser } from "../src/services/login.service.js";

const testPassword = "TestPassword123";
const testUserIds = [];

async function createTestUser({
  fullName,
  email,
  verified = true,
  status = "ACTIVE",
}) {
  const passwordHash = await bcrypt.hash(testPassword, 12);

  const result = await pool.query(
    `INSERT INTO users (
      full_name,
      email,
      password_hash,
      email_verified_at,
      account_status
    )
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id`,
    [fullName, email, passwordHash, verified ? new Date() : null, status],
  );

  const userId = result.rows[0].id;
  testUserIds.push(userId);

  return { userId, email };
}

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("Login tests cannot run in production.");
  }

  console.log("\n=== LOGIN SERVICE TESTS ===\n");

  const uniqueId = crypto.randomUUID();

  const activeUser = await createTestUser({
    fullName: "Active Test User",
    email: `login-active-${uniqueId}@example.com`,
  });

  const unverifiedUser = await createTestUser({
    fullName: "Unverified Test User",
    email: `login-unverified-${uniqueId}@example.com`,
    verified: false,
  });

  const deactivatedUser = await createTestUser({
    fullName: "Deactivated Test User",
    email: `login-deactivated-${uniqueId}@example.com`,
    status: "DEACTIVATED",
  });

  // TEST 1: Correct credentials.
  const validResult = await authenticateUser({
    email: activeUser.email,
    password: testPassword,
  });

  if (
    !validResult.authenticated ||
    validResult.user.email !== activeUser.email ||
    validResult.user.fullName !== "Active Test User" ||
    "password_hash" in validResult.user
  ) {
    throw new Error("Valid login test failed.");
  }

  console.log("1. Valid credentials: PASSED");

  // TEST 2: Incorrect password.
  const wrongPasswordResult = await authenticateUser({
    email: activeUser.email,
    password: "IncorrectPassword123",
  });

  if (wrongPasswordResult.authenticated) {
    throw new Error("Incorrect password was accepted.");
  }

  console.log("2. Incorrect password rejection: PASSED");

  // TEST 3: Unverified account.
  const unverifiedResult = await authenticateUser({
    email: unverifiedUser.email,
    password: testPassword,
  });

  if (unverifiedResult.authenticated) {
    throw new Error("Unverified account was allowed to log in.");
  }

  console.log("3. Unverified account rejection: PASSED");

  // TEST 4: Deactivated account.
  const deactivatedResult = await authenticateUser({
    email: deactivatedUser.email,
    password: testPassword,
  });

  if (deactivatedResult.authenticated) {
    throw new Error("Deactivated account was allowed to log in.");
  }

  console.log("4. Deactivated account rejection: PASSED");

  // TEST 5: Unknown email.
  const unknownResult = await authenticateUser({
    email: `unknown-${uniqueId}@example.com`,
    password: testPassword,
  });

  if (unknownResult.authenticated) {
    throw new Error("Unknown email was authenticated.");
  }

  console.log("5. Unknown email rejection: PASSED");

  // TEST 6: Invalid input.
  const invalidResult = await authenticateUser({
    email: "",
    password: "",
  });

  if (invalidResult.authenticated) {
    throw new Error("Invalid login input was accepted.");
  }

  console.log("6. Invalid input rejection: PASSED");

  console.log("\nAll login service tests passed.");
}

try {
  await runTests();
} catch (error) {
  console.error("\nLogin test failed:", error.message);
  process.exitCode = 1;
} finally {
  try {
    // Remove only the temporary users created by this script.
    for (const userId of testUserIds) {
      await pool.query(
        "DELETE FROM email_verification_tokens WHERE user_id = $1",
        [userId],
      );

      await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    }

    if (testUserIds.length > 0) {
      console.log("Test database cleanup: COMPLETED");
    }
  } catch (cleanupError) {
    console.error("Test cleanup failed:", cleanupError.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
