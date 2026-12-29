/**
 * Email verification integration tests.
 *
 * Tests:
 * 1. Concurrent token protection.
 * 2. User and token database updates.
 * 3. Reused token rejection.
 * 4. Expired token rejection.
 * 5. Malformed token rejection.
 * 6. HTTP verification endpoint with CSRF protection.
 *
 * Creates temporary users and removes them after testing.
 */

import crypto from "node:crypto";

import bcrypt from "bcryptjs";

import pool from "../src/config/database.js";
import app from "../src/app.js";
import { verifyEmail } from "../src/services/verification.service.js";
import env from "../src/config/env.js";

const testUsers = [];
let testServer;

// Generate a raw token and its SHA-256 hash.
// The database stores only the hash, never the raw token.
function createToken() {
  const rawToken = crypto.randomBytes(32).toString("hex");

  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

  return { rawToken, tokenHash };
}

// Create a temporary user and an associated verification token.
async function createTestUser(label, tokenExpiry) {
  const email = `verification-${crypto.randomUUID()}@example.com`;
  const passwordHash = await bcrypt.hash("TestPassword123", 12);

  const userResult = await pool.query(
    `INSERT INTO users (full_name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [label, email, passwordHash],
  );

  const userId = userResult.rows[0].id;
  testUsers.push(userId);

  const { rawToken, tokenHash } = createToken();

  await pool.query(
    `INSERT INTO email_verification_tokens (
       user_id,
       token_hash,
       expires_at,
       created_at
     )
     VALUES ($1, $2, $3, $4)`,
    [userId, tokenHash, tokenExpiry.expiresAt, tokenExpiry.createdAt],
  );

  return { userId, rawToken };
}

// Start the actual Express application on an available local port.
async function startTestServer() {
  testServer = app.listen(0);

  await new Promise((resolve, reject) => {
    testServer.once("listening", resolve);
    testServer.once("error", reject);
  });

  const address = testServer.address();

  return `http://127.0.0.1:${address.port}`;
}

// Obtain a session cookie and its matching CSRF token.
async function getSessionAndCsrfToken(baseUrl) {
  const response = await fetch(`${baseUrl}/api/v1/auth/csrf-token`);

  if (!response.ok) {
    throw new Error("Could not obtain a CSRF token.");
  }

  const body = await response.json();
  const cookies = response.headers.getSetCookie();
  const sessionCookie = cookies[0]?.split(";")[0];

  if (!body.data?.csrfToken || !sessionCookie) {
    throw new Error("CSRF token or session cookie was not returned.");
  }

  return {
    csrfToken: body.data.csrfToken,
    sessionCookie,
  };
}

// Verify that a test assertion succeeds.
function assertTest(name, condition) {
  if (!condition) {
    throw new Error(`FAILED: ${name}`);
  }

  console.log(`${name}: PASSED`);
}

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("Tests cannot run in production.");
  }

  console.log("\n=== EMAIL VERIFICATION TESTS ===\n");

  // TEST 1: Concurrent token protection.
  const validExpiry = {
    createdAt: new Date(Date.now() - 60_000),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  };

  const validUser = await createTestUser("Verification Test User", validExpiry);

  const concurrentResults = await Promise.all([
    verifyEmail(validUser.rawToken),
    verifyEmail(validUser.rawToken),
  ]);

  const successCount = concurrentResults.filter(
    (result) => result.verified,
  ).length;

  const failureCount = concurrentResults.filter(
    (result) => !result.verified,
  ).length;

  assertTest(
    "1. Concurrent token protection",
    successCount === 1 && failureCount === 1,
  );

  // TEST 2: Verify that the user and token were updated.
  const validState = await pool.query(
    `SELECT
       u.email_verified_at,
       t.used_at
     FROM users u
     JOIN email_verification_tokens t
       ON t.user_id = u.id
     WHERE u.id = $1`,
    [validUser.userId],
  );

  assertTest(
    "2. User and token database updates",
    Boolean(
      validState.rows[0]?.email_verified_at && validState.rows[0]?.used_at,
    ),
  );

  // TEST 3: Reusing a consumed token must fail.
  const reusedResult = await verifyEmail(validUser.rawToken);

  assertTest("3. Reused token rejection", !reusedResult.verified);

  // TEST 4: Expired token must fail.
  const expiredUser = await createTestUser("Expired Verification User", {
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    expiresAt: new Date(Date.now() - 60 * 60 * 1000),
  });

  const expiredResult = await verifyEmail(expiredUser.rawToken);

  assertTest("4. Expired token rejection", !expiredResult.verified);

  // TEST 5: Malformed token must fail.
  const malformedResult = await verifyEmail("invalid-token");

  assertTest("5. Malformed token rejection", !malformedResult.verified);

  // TEST 6: Verify the actual HTTP endpoint.
  // This uses a separate user because the earlier tests consume their tokens.
  const httpUser = await createTestUser("HTTP Verification Test User", {
    createdAt: new Date(Date.now() - 60_000),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });

  const baseUrl = await startTestServer();

  const { csrfToken, sessionCookie } = await getSessionAndCsrfToken(baseUrl);

  // Submit the raw token through the real POST endpoint.
  const httpResponse = await fetch(`${baseUrl}/api/v1/auth/verify-email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrfToken,
      Cookie: sessionCookie,
    },
    body: JSON.stringify({
      token: httpUser.rawToken,
    }),
  });

  const httpBody = await httpResponse.json();

  assertTest(
    "6. HTTP verification endpoint accepts valid token",
    httpResponse.status === 200 && httpBody.success === true,
  );

  // Confirm the HTTP request actually updated PostgreSQL.
  const httpState = await pool.query(
    `SELECT
       u.email_verified_at,
       t.used_at
     FROM users u
     JOIN email_verification_tokens t
       ON t.user_id = u.id
     WHERE u.id = $1`,
    [httpUser.userId],
  );

  assertTest(
    "7. HTTP verification updates database",
    Boolean(httpState.rows[0]?.email_verified_at && httpState.rows[0]?.used_at),
  );

  // The same HTTP token must not be accepted twice.
  const replayResponse = await fetch(`${baseUrl}/api/v1/auth/verify-email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": csrfToken,
      Cookie: sessionCookie,
    },
    body: JSON.stringify({
      token: httpUser.rawToken,
    }),
  });

  assertTest(
    "8. HTTP endpoint rejects reused token",
    replayResponse.status === 400,
  );

  console.log("\nALL EMAIL VERIFICATION TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nVerification test failed:", error.message);
  process.exitCode = 1;
} finally {
  // Close the HTTP server before closing the database pool.
  if (testServer) {
    await new Promise((resolve, reject) => {
      testServer.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    }).catch((error) => {
      console.error("HTTP server cleanup failed:", error.message);
      process.exitCode = 1;
    });
  }

  // Delete only users created by this test script.
  try {
    for (const userId of testUsers) {
      await pool.query(
        "DELETE FROM email_verification_tokens WHERE user_id = $1",
        [userId],
      );

      await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    }

    if (testUsers.length > 0) {
      console.log("Test database cleanup: COMPLETED");
    }
  } catch (cleanupError) {
    console.error("Test cleanup failed:", cleanupError.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
