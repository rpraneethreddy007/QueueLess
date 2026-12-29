/**
 * Deactivated account session integration test.
 *
 * Verifies that an already authenticated user loses access
 * immediately after their account is deactivated.
 *
 * Uses the real Express application and PostgreSQL database.
 * Run only in local development.
 */

import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";

const TEST_PASSWORD = "DeactivatedSession123!";
const testEmail = `deactivated-${crypto.randomUUID()}@example.com`;

let testUserId;
let server;
let baseUrl;
let authenticatedCookie;
let authenticatedCsrfToken;

function assertTest(name, condition) {
  if (!condition) {
    throw new Error(`FAILED: ${name}`);
  }

  console.log(`${name}: PASSED`);
}

async function startServer() {
  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

async function stopServer() {
  if (!server) return;

  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });

    server.closeAllConnections();
  });

  server = null;
}

function getSessionCookie(response) {
  const cookies = response.headers.getSetCookie();

  const cookie = cookies.find((item) => item.startsWith("queueless.sid="));

  if (!cookie) {
    throw new Error("Session cookie was not returned.");
  }

  return cookie.split(";")[0];
}

async function sendRequest(
  path,
  { method = "GET", cookie, csrfToken, body } = {},
) {
  const headers = {};

  if (cookie) {
    headers.Cookie = cookie;
  }

  if (csrfToken) {
    headers["X-CSRF-Token"] = csrfToken;
  }

  const options = { method, headers };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  return fetch(`${baseUrl}${path}`, options);
}

async function createTestUser() {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 12);

  const result = await pool.query(
    `INSERT INTO users (
       full_name,
       email,
       password_hash,
       email_verified_at,
       account_status
     )
     VALUES ($1, $2, $3, NOW(), 'ACTIVE')
     RETURNING id`,
    ["Deactivated Session Test User", testEmail, passwordHash],
  );

  testUserId = result.rows[0].id;
}

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("This test cannot run in production.");
  }

  console.log("\n=== DEACTIVATED SESSION INTEGRATION TEST ===\n");

  await createTestUser();
  await startServer();

  // TEST 1: Generate an anonymous session and CSRF token.
  const csrfResponse = await sendRequest("/api/v1/auth/csrf-token");
  const csrfData = await csrfResponse.json();

  assertTest(
    "1. Initial CSRF token generated",
    csrfResponse.status === 200 && typeof csrfData.data?.csrfToken === "string",
  );

  const anonymousCookie = getSessionCookie(csrfResponse);
  const initialCsrfToken = csrfData.data.csrfToken;

  // TEST 2: Login with the temporary active account.
  const loginResponse = await sendRequest("/api/v1/auth/login", {
    method: "POST",
    cookie: anonymousCookie,
    csrfToken: initialCsrfToken,
    body: {
      email: testEmail,
      password: TEST_PASSWORD,
    },
  });

  const loginData = await loginResponse.json();

  assertTest(
    "2. Active account login successful",
    loginResponse.status === 200 &&
      loginData.success === true &&
      loginData.data?.user?.email === testEmail,
  );

  authenticatedCookie = getSessionCookie(loginResponse);
  authenticatedCsrfToken = loginData.data?.csrfToken;

  assertTest(
    "3. Authenticated session and CSRF token received",
    Boolean(authenticatedCookie) && typeof authenticatedCsrfToken === "string",
  );

  // TEST 4: Confirm the session can access the protected endpoint.
  const beforeDeactivation = await sendRequest("/api/v1/auth/me", {
    cookie: authenticatedCookie,
  });

  assertTest(
    "4. Active account can access protected endpoint",
    beforeDeactivation.status === 200,
  );

  // TEST 5: Deactivate the account directly in PostgreSQL.
  const updateResult = await pool.query(
    `UPDATE users
     SET account_status = 'DEACTIVATED'
     WHERE id = $1
     RETURNING account_status`,
    [testUserId],
  );

  assertTest(
    "5. Account deactivated in database",
    updateResult.rowCount === 1 &&
      updateResult.rows[0].account_status === "DEACTIVATED",
  );

  // TEST 6: Reuse the same authenticated session.
  // It must now be rejected by requireAuth.
  const afterDeactivation = await sendRequest("/api/v1/auth/me", {
    cookie: authenticatedCookie,
  });

  const rejectedData = await afterDeactivation.json();

  assertTest(
    "6. Existing session rejected after deactivation",
    afterDeactivation.status === 401 &&
      rejectedData.success === false &&
      rejectedData.error?.code === "UNAUTHORIZED",
  );

  // TEST 7: Confirm the session cookie itself was not needed
  // to be deleted for the middleware to reject the account.
  assertTest(
    "7. Rejection is caused by account status check",
    rejectedData.error?.message === "Your session is no longer valid.",
  );

  console.log("\nALL DEACTIVATED SESSION TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nDeactivated session test failed:", error.message);
  process.exitCode = 1;
} finally {
  // Destroy the authenticated session, even if the account is deactivated.
  if (server && authenticatedCookie && authenticatedCsrfToken) {
    try {
      await sendRequest("/api/v1/auth/logout", {
        method: "POST",
        cookie: authenticatedCookie,
        csrfToken: authenticatedCsrfToken,
      });
    } catch (error) {
      console.error("Session cleanup failed:", error.message);
      process.exitCode = 1;
    }
  }

  await stopServer();

  // Delete only the temporary test account.
  if (testUserId) {
    try {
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
    } catch (error) {
      console.error("Database cleanup failed:", error.message);
      process.exitCode = 1;
    }
  }

  await pool.end();
}
