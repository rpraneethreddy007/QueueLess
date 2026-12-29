/**
 * CSRF and session lifecycle integration tests.
 *
 * Tests the real Express application over HTTP.
 *
 * Tests:
 * 1. CSRF token generation and session cookie.
 * 2. Missing CSRF token rejection.
 * 3. Invalid CSRF token rejection.
 * 4. Valid CSRF token acceptance.
 * 5. Login and session regeneration.
 * 6. Fresh CSRF token generation after login.
 * 7. Old session rejection.
 * 8. Logout without CSRF token rejection.
 * 9. Successful logout with a valid CSRF token.
 *
 * Run only against the local development database.
 */

import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";

const SESSION_COOKIE_NAME = "queueless.sid";
const TEST_PASSWORD = "TestPassword123";

const testEmail = `csrf-test-${crypto.randomUUID()}@example.com`;

let testUserId;
let server;
let baseUrl;

// Start the real Express application on an available local port.
async function startTestServer() {
  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
}

// Extract the session cookie from an HTTP response.
function getSessionCookie(response) {
  const cookies = response.headers.getSetCookie();

  const sessionCookie = cookies.find((cookie) =>
    cookie.startsWith(`${SESSION_COOKIE_NAME}=`),
  );

  if (!sessionCookie) {
    throw new Error("Session cookie was not returned.");
  }

  // Send only the cookie name and value in subsequent requests.
  return sessionCookie.split(";")[0];
}

// Send HTTP requests while maintaining the session cookie manually.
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

  const options = {
    method,
    headers,
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  return fetch(`${baseUrl}${path}`, options);
}

// Create a temporary verified account for login testing.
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
    ["CSRF Integration Test User", testEmail, passwordHash],
  );

  testUserId = result.rows[0].id;
}

// Assert a test condition and display its result.
function assertTest(name, condition) {
  if (!condition) {
    throw new Error(`FAILED: ${name}`);
  }

  console.log(`${name}: PASSED`);
}

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("CSRF tests cannot run in production.");
  }

  console.log("\n=== QUEUELESS CSRF INTEGRATION TESTS ===\n");

  // Create the test account and start the actual Express application.
  await createTestUser();
  await startTestServer();

  // --------------------------------------------------------
  // TEST 1: Generate CSRF token and session cookie.
  // --------------------------------------------------------

  const tokenResponse = await sendRequest("/api/v1/auth/csrf-token");

  const tokenData = await tokenResponse.json();

  assertTest(
    "1. CSRF token generation",
    tokenResponse.status === 200 &&
      typeof tokenData.data?.csrfToken === "string" &&
      /^[a-f0-9]{64}$/i.test(tokenData.data.csrfToken),
  );

  const originalCookie = getSessionCookie(tokenResponse);
  const originalToken = tokenData.data.csrfToken;

  // --------------------------------------------------------
  // TEST 2: Reject a request without a CSRF token.
  // --------------------------------------------------------

  const missingTokenResponse = await sendRequest("/api/v1/auth/register", {
    method: "POST",
    cookie: originalCookie,
    body: {},
  });

  assertTest(
    "2. Missing CSRF token rejected",
    missingTokenResponse.status === 403,
  );

  // --------------------------------------------------------
  // TEST 3: Reject an incorrect CSRF token.
  // --------------------------------------------------------

  const invalidTokenResponse = await sendRequest("/api/v1/auth/register", {
    method: "POST",
    cookie: originalCookie,
    csrfToken: "0".repeat(64),
    body: {},
  });

  assertTest(
    "3. Invalid CSRF token rejected",
    invalidTokenResponse.status === 403,
  );

  // --------------------------------------------------------
  // TEST 4: Accept a valid token.
  // An invalid registration body should reach the controller.
  // --------------------------------------------------------

  const validTokenResponse = await sendRequest("/api/v1/auth/register", {
    method: "POST",
    cookie: originalCookie,
    csrfToken: originalToken,
    body: {},
  });

  assertTest("4. Valid CSRF token accepted", validTokenResponse.status === 400);

  // --------------------------------------------------------
  // TEST 5: Login using the existing anonymous session.
  // --------------------------------------------------------

  const loginResponse = await sendRequest("/api/v1/auth/login", {
    method: "POST",
    cookie: originalCookie,
    csrfToken: originalToken,
    body: {
      email: testEmail,
      password: TEST_PASSWORD,
    },
  });

  const loginData = await loginResponse.json();

  assertTest(
    "5. Login with valid CSRF token",
    loginResponse.status === 200 &&
      loginData.success === true &&
      loginData.data?.user?.email === testEmail,
  );

  // --------------------------------------------------------
  // TEST 6: Verify new session and fresh CSRF token.
  // --------------------------------------------------------

  const authenticatedCookie = getSessionCookie(loginResponse);
  const authenticatedToken = loginData.data?.csrfToken;

  assertTest(
    "6. Session regenerated after login",
    authenticatedCookie !== originalCookie,
  );

  assertTest(
    "7. Fresh CSRF token generated after login",
    typeof authenticatedToken === "string" &&
      /^[a-f0-9]{64}$/i.test(authenticatedToken) &&
      authenticatedToken !== originalToken,
  );

  // --------------------------------------------------------
  // TEST 7: Old session must no longer authenticate.
  // --------------------------------------------------------

  const oldSessionResponse = await sendRequest("/api/v1/auth/me", {
    cookie: originalCookie,
  });

  assertTest("8. Old session rejected", oldSessionResponse.status === 401);

  // Verify the new session works.
  const currentUserResponse = await sendRequest("/api/v1/auth/me", {
    cookie: authenticatedCookie,
  });

  assertTest(
    "9. New authenticated session accepted",
    currentUserResponse.status === 200,
  );

  // --------------------------------------------------------
  // TEST 8: Reject logout without a CSRF token.
  // --------------------------------------------------------

  const missingLogoutTokenResponse = await sendRequest("/api/v1/auth/logout", {
    method: "POST",
    cookie: authenticatedCookie,
  });

  assertTest(
    "10. Logout without CSRF token rejected",
    missingLogoutTokenResponse.status === 403,
  );

  // Confirm rejected logout did not destroy the session.
  const sessionAfterRejectedLogout = await sendRequest("/api/v1/auth/me", {
    cookie: authenticatedCookie,
  });

  assertTest(
    "11. Session preserved after rejected logout",
    sessionAfterRejectedLogout.status === 200,
  );

  // --------------------------------------------------------
  // TEST 9: Successful logout with a valid CSRF token.
  // --------------------------------------------------------

  const logoutResponse = await sendRequest("/api/v1/auth/logout", {
    method: "POST",
    cookie: authenticatedCookie,
    csrfToken: authenticatedToken,
  });

  assertTest("12. Logout with valid CSRF token", logoutResponse.status === 200);

  // Verify the destroyed session cannot be reused.
  const reusedSessionResponse = await sendRequest("/api/v1/auth/me", {
    cookie: authenticatedCookie,
  });

  assertTest(
    "13. Logged-out session rejected",
    reusedSessionResponse.status === 401,
  );

  console.log("\nALL CSRF INTEGRATION TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nCSRF INTEGRATION TEST FAILED:", error.message);
  process.exitCode = 1;
} finally {
  // Stop the temporary HTTP server.
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    });
  }

  // Remove only the temporary account created by this test.
  try {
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
  } catch (cleanupError) {
    console.error("Test cleanup failed:", cleanupError.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
