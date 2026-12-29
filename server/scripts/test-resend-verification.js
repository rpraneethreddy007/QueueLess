/**
 * Email verification resend integration tests.
 *
 * Tests:
 * 1. New token creation.
 * 2. Previous unused token invalidation.
 * 3. Token hash storage.
 * 4. Account cooldown.
 * 5. Unknown email handling.
 * 6. Verified account handling.
 * 7. HTTP response consistency.
 * 8. CSRF protection.
 * 9. HTTP rate limiting.
 *
 * Uses temporary users and removes them after testing.
 */

import crypto from "node:crypto";

import pool from "../src/config/database.js";
import app from "../src/app.js";
import env from "../src/config/env.js";

import { resendVerification } from "../src/services/verification.service.js";

const testUsers = [];
let testServer;

// Create a temporary user with an older unused verification token.
async function createTestUser(label) {
  const email = `resend-${crypto.randomUUID()}@example.com`;

  const userResult = await pool.query(
    `INSERT INTO users (
       full_name,
       email,
       password_hash
     )
     VALUES ($1, $2, $3)
     RETURNING id`,
    [label, email, "test-only-password-hash"],
  );

  const userId = userResult.rows[0].id;
  testUsers.push(userId);

  // Create a previous token older than the 60-second cooldown.
  const oldRawToken = crypto.randomBytes(32).toString("hex");

  const oldTokenHash = crypto
    .createHash("sha256")
    .update(oldRawToken)
    .digest("hex");

  await pool.query(
    `INSERT INTO email_verification_tokens (
       user_id,
       token_hash,
       expires_at,
       created_at
     )
     VALUES (
       $1,
       $2,
       NOW() + INTERVAL '24 hours',
       NOW() - INTERVAL '2 minutes'
     )`,
    [userId, oldTokenHash],
  );

  return {
    userId,
    email,
    oldTokenHash,
  };
}

// Start the actual Express application on an available local port.
async function startTestServer() {
  testServer = app.listen(0);

  await new Promise((resolve, reject) => {
    testServer.once("listening", resolve);
    testServer.once("error", reject);
  });

  return `http://127.0.0.1:${testServer.address().port}`;
}

// Obtain an anonymous session cookie and its CSRF token.
async function getSessionAndCsrfToken(baseUrl) {
  const response = await fetch(`${baseUrl}/api/v1/auth/csrf-token`);

  if (!response.ok) {
    throw new Error("Could not obtain CSRF token.");
  }

  const body = await response.json();
  const cookies = response.headers.getSetCookie();
  const sessionCookie = cookies[0]?.split(";")[0];

  if (!body.data?.csrfToken || !sessionCookie) {
    throw new Error("Session cookie or CSRF token missing.");
  }

  return {
    csrfToken: body.data.csrfToken,
    sessionCookie,
  };
}

// Send an HTTP resend request.
async function postResend(baseUrl, email, session) {
  return fetch(`${baseUrl}/api/v1/auth/resend-verification`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": session.csrfToken,
      Cookie: session.sessionCookie,
    },
    body: JSON.stringify({ email }),
  });
}

// Print an assertion result or stop the test.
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

  console.log("\n=== RESEND VERIFICATION TESTS ===\n");

  // TEST 1: Resend creates a replacement token.
  const serviceUser = await createTestUser("Resend Service Test User");

  const resendResult = await resendVerification(serviceUser.email);

  assertTest(
    "1. New verification token created",
    resendResult.resent === true &&
      /^[a-f0-9]{64}$/i.test(resendResult.verificationToken),
  );

  // TEST 2: Previous unused token must be invalidated.
  const serviceTokens = await pool.query(
    `SELECT token_hash, used_at
     FROM email_verification_tokens
     WHERE user_id = $1
     ORDER BY created_at ASC`,
    [serviceUser.userId],
  );

  const oldToken = serviceTokens.rows.find(
    (token) => token.token_hash === serviceUser.oldTokenHash,
  );

  const newTokenHash = crypto
    .createHash("sha256")
    .update(resendResult.verificationToken)
    .digest("hex");

  const newToken = serviceTokens.rows.find(
    (token) => token.token_hash === newTokenHash,
  );

  assertTest(
    "2. Previous unused token invalidated",
    Boolean(oldToken?.used_at),
  );

  // TEST 3: New token hash is stored, not the raw token.
  assertTest(
    "3. Only new token hash stored in database",
    Boolean(newToken && !newToken.used_at) &&
      !serviceTokens.rows.some(
        (token) => token.token_hash === resendResult.verificationToken,
      ),
  );

  // TEST 4: Immediate second resend must be blocked.
  const countBeforeCooldown = await pool.query(
    `SELECT COUNT(*)::INTEGER AS count
     FROM email_verification_tokens
     WHERE user_id = $1`,
    [serviceUser.userId],
  );

  const cooldownResult = await resendVerification(serviceUser.email);

  const countAfterCooldown = await pool.query(
    `SELECT COUNT(*)::INTEGER AS count
     FROM email_verification_tokens
     WHERE user_id = $1`,
    [serviceUser.userId],
  );

  assertTest(
    "4. Account resend cooldown enforced",
    cooldownResult.resent === false &&
      countBeforeCooldown.rows[0].count === countAfterCooldown.rows[0].count,
  );

  // TEST 5: Unknown email must not produce a token.
  const unknownResult = await resendVerification(
    `unknown-${crypto.randomUUID()}@example.com`,
  );

  assertTest("5. Unknown email handled safely", unknownResult.resent === false);

  // TEST 6: Verified account must not receive a new token.
  const verifiedUser = await createTestUser("Already Verified Test User");

  await pool.query(
    `UPDATE users
     SET email_verified_at = NOW()
     WHERE id = $1`,
    [verifiedUser.userId],
  );

  const verifiedResult = await resendVerification(verifiedUser.email);

  assertTest(
    "6. Verified account cannot request another token",
    verifiedResult.resent === false,
  );

  // Create a separate user for the actual HTTP endpoint test.
  const httpUser = await createTestUser("HTTP Resend Test User");

  const baseUrl = await startTestServer();

  const session = await getSessionAndCsrfToken(baseUrl);

  // TEST 7: Missing CSRF token must be rejected.
  const csrfResponse = await fetch(
    `${baseUrl}/api/v1/auth/resend-verification`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: httpUser.email,
      }),
    },
  );

  assertTest(
    "7. Resend request without CSRF token rejected",
    csrfResponse.status === 403,
  );

  // TEST 8: Existing email receives the generic HTTP response.
  const existingResponse = await postResend(baseUrl, httpUser.email, session);

  const existingBody = await existingResponse.json();

  assertTest(
    "8. HTTP resend accepts valid request",
    existingResponse.status === 202 && existingBody.success === true,
  );

  // Confirm that the HTTP request invalidated the previous token.
  const httpTokens = await pool.query(
    `SELECT token_hash, used_at
     FROM email_verification_tokens
     WHERE user_id = $1
     ORDER BY created_at ASC`,
    [httpUser.userId],
  );

  const httpOldToken = httpTokens.rows.find(
    (token) => token.token_hash === httpUser.oldTokenHash,
  );

  assertTest(
    "9. HTTP resend invalidates previous token",
    Boolean(httpOldToken?.used_at),
  );

  // TEST 10: Unknown email receives the same public response.
  const unknownResponse = await postResend(
    baseUrl,
    `unknown-${crypto.randomUUID()}@example.com`,
    session,
  );

  const unknownBody = await unknownResponse.json();

  assertTest(
    "10. Existing and unknown emails receive same response",
    unknownResponse.status === 202 &&
      JSON.stringify(existingBody) === JSON.stringify(unknownBody),
  );

  // TEST 11: Verified account receives the same public response.
  const verifiedResponse = await postResend(
    baseUrl,
    verifiedUser.email,
    session,
  );

  const verifiedBody = await verifiedResponse.json();

  assertTest(
    "11. Verified account receives generic response",
    verifiedResponse.status === 202 &&
      JSON.stringify(existingBody) === JSON.stringify(verifiedBody),
  );

  // TEST 12: Fourth request from the same IP must be rate-limited.
  const rateLimitedResponse = await postResend(
    baseUrl,
    httpUser.email,
    session,
  );

  assertTest(
    "12. Fourth HTTP resend request rejected with HTTP 429",
    rateLimitedResponse.status === 429,
  );

  console.log("\nALL RESEND VERIFICATION TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nResend verification test failed:", error.message);
  process.exitCode = 1;
} finally {
  // Close the test HTTP server before closing the database pool.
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

  // Delete only the users created by this test script.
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
