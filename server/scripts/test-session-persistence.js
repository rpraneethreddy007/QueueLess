/**
 * PostgreSQL session persistence integration test.
 *
 * Logs in on one Express server, restarts the server,
 * and verifies the authenticated session survives.
 *
 * Uses a temporary account and cleans up after testing.
 */

import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";

const TEST_PASSWORD = "SessionPersistence123!";
const SESSION_COOKIE_NAME = "queueless.sid";
const testEmail = `session-test-${crypto.randomUUID()}@example.com`;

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
    ["Session Persistence Test User", testEmail, passwordHash],
  );

  testUserId = result.rows[0].id;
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
  if (!server?.listening) {
    return;
  }

  const currentServer = server;
  server = undefined;

  await new Promise((resolve, reject) => {
    currentServer.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });

    currentServer.closeAllConnections();
  });
}

function extractSessionCookie(response) {
  const cookies = response.headers.getSetCookie();

  const sessionCookie = cookies.find((cookie) =>
    cookie.startsWith(`${SESSION_COOKIE_NAME}=`),
  );

  if (!sessionCookie) {
    throw new Error("Session cookie was not returned.");
  }

  return sessionCookie.split(";")[0];
}

async function request(path, options = {}) {
  const headers = {};

  if (options.cookie) {
    headers.Cookie = options.cookie;
  }

  if (options.csrfToken) {
    headers["X-CSRF-Token"] = options.csrfToken;
  }

  const fetchOptions = {
    method: options.method || "GET",
    headers,
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    fetchOptions.body = JSON.stringify(options.body);
  }

  return fetch(`${baseUrl}${path}`, fetchOptions);
}

async function login() {
  const csrfResponse = await request("/api/v1/auth/csrf-token");
  const csrfData = await csrfResponse.json();

  if (csrfResponse.status !== 200) {
    throw new Error("Initial CSRF request failed.");
  }

  const anonymousCookie = extractSessionCookie(csrfResponse);

  const loginResponse = await request("/api/v1/auth/login", {
    method: "POST",
    cookie: anonymousCookie,
    csrfToken: csrfData.data?.csrfToken,
    body: {
      email: testEmail,
      password: TEST_PASSWORD,
    },
  });

  const loginData = await loginResponse.json();

  if (loginResponse.status !== 200 || !loginData.success) {
    throw new Error("Test account login failed.");
  }

  authenticatedCookie = extractSessionCookie(loginResponse);
  authenticatedCsrfToken = loginData.data?.csrfToken;

  if (!authenticatedCsrfToken) {
    throw new Error("Authenticated CSRF token was not returned.");
  }
}

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("Session persistence tests cannot run in production.");
  }

  console.log("\n=== POSTGRESQL SESSION PERSISTENCE TEST ===\n");

  await createTestUser();

  // Start the first server and authenticate.
  await startServer();
  await login();

  console.log("1. Login on server A: PASSED");

  // Stop the first server completely.
  await stopServer();

  console.log("2. Server A stopped: PASSED");

  // Start a fresh Express server instance.
  await startServer();

  console.log("3. Server B started: PASSED");

  // Reuse the session cookie issued by server A.
  const currentUserResponse = await request("/api/v1/auth/me", {
    cookie: authenticatedCookie,
  });

  const currentUserData = await currentUserResponse.json();

  assertTest(
    "4. Session survives backend restart",
    currentUserResponse.status === 200 &&
      currentUserData.success === true &&
      currentUserData.data?.user?.email === testEmail,
  );

  // Logout and verify the persisted session is destroyed.
  const logoutResponse = await request("/api/v1/auth/logout", {
    method: "POST",
    cookie: authenticatedCookie,
    csrfToken: authenticatedCsrfToken,
  });

  assertTest(
    "5. Logout after restart",
    logoutResponse.status === 200,
  );

  const afterLogoutResponse = await request("/api/v1/auth/me", {
    cookie: authenticatedCookie,
  });

  assertTest(
    "6. Destroyed session rejected",
    afterLogoutResponse.status === 401,
  );

  console.log("\nALL SESSION PERSISTENCE TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nSESSION PERSISTENCE TEST FAILED:", error.message);
  process.exitCode = 1;
} finally {
  // If a test fails after login, attempt to destroy the test session.
  if (authenticatedCookie && authenticatedCsrfToken && server?.listening) {
    try {
      await request("/api/v1/auth/logout", {
        method: "POST",
        cookie: authenticatedCookie,
        csrfToken: authenticatedCsrfToken,
      });
    } catch (error) {
      console.error("Session cleanup request failed:", error.message);
    }
  }

  try {
    await stopServer();
  } catch (error) {
    console.error("Server cleanup failed:", error.message);
    process.exitCode = 1;
  }

  try {
    if (testUserId) {
      await pool.query(
        "DELETE FROM email_verification_tokens WHERE user_id = $1",
        [testUserId],
      );

      await pool.query(
        "DELETE FROM users WHERE id = $1",
        [testUserId],
      );

      console.log("Test database cleanup: COMPLETED");
    }
  } catch (error) {
    console.error("Database cleanup failed:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
