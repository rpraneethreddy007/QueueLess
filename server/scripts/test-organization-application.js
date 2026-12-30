/**
 * Organization application integration tests.
 *
 * Tests the real Express API using HTTP, sessions, and CSRF.
 *
 * Run only against the local development database.
 */

import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";
import { createOrganizationApplication } from "../src/services/organization.service.js";

const SESSION_COOKIE_NAME = "queueless.sid";
const TEST_PASSWORD = "TestPassword123";

const testEmail = `org-application-${crypto.randomUUID()}@example.com`;

let testUserId;
let organizationId;
let server;
let baseUrl;

// Start the real Express application on an available local port.
async function startTestServer() {
  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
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

// Create a temporary verified and active account.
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
    ["Organization Application Test User", testEmail, passwordHash],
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

// Obtain an authenticated session and its CSRF token.
async function createAuthenticatedSession() {
  const tokenResponse = await sendRequest("/api/v1/auth/csrf-token");
  const tokenData = await tokenResponse.json();

  assertTest(
    "CSRF token generated",
    tokenResponse.status === 200 &&
      typeof tokenData.data?.csrfToken === "string",
  );

  const anonymousCookie = getSessionCookie(tokenResponse);
  const anonymousToken = tokenData.data.csrfToken;

  const loginResponse = await sendRequest("/api/v1/auth/login", {
    method: "POST",
    cookie: anonymousCookie,
    csrfToken: anonymousToken,
    body: {
      email: testEmail,
      password: TEST_PASSWORD,
    },
  });

  const loginData = await loginResponse.json();

  assertTest(
    "Test user login",
    loginResponse.status === 200 && loginData.success === true,
  );

  return {
    cookie: getSessionCookie(loginResponse),
    csrfToken: loginData.data.csrfToken,
  };
}

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("Organization application tests cannot run in production.");
  }

  console.log("\n=== ORGANIZATION APPLICATION INTEGRATION TESTS ===\n");

  await createTestUser();
  await startTestServer();

  // Obtain an anonymous session and CSRF token.
  const tokenResponse = await sendRequest("/api/v1/auth/csrf-token");
  const tokenData = await tokenResponse.json();

  assertTest(
    "Anonymous CSRF token generated",
    tokenResponse.status === 200 &&
      typeof tokenData.data?.csrfToken === "string",
  );

  const anonymousCookie = getSessionCookie(tokenResponse);
  const anonymousToken = tokenData.data.csrfToken;

  const applicationPath = "/api/v1/owner/organizations";

  // TEST 1: An unauthenticated user cannot apply.
  const unauthenticatedResponse = await sendRequest(applicationPath, {
    method: "POST",
    cookie: anonymousCookie,
    csrfToken: anonymousToken,
    body: {
      name: "Unauthenticated Test Organization",
      category: "Education",
    },
  });

  assertTest(
    "1. Unauthenticated request rejected",
    unauthenticatedResponse.status === 401,
  );

  // Create an authenticated session for the verified test user.
  const authenticatedSession = await createAuthenticatedSession();

  // TEST 2: Invalid application data is rejected.
  const invalidResponse = await sendRequest(applicationPath, {
    method: "POST",
    cookie: authenticatedSession.cookie,
    csrfToken: authenticatedSession.csrfToken,
    body: {
      name: "",
      category: "Education",
    },
  });

  assertTest("2. Invalid application rejected", invalidResponse.status === 400);

  // TEST 3: Submit a valid application.
  const applicationData = {
    name: "QueueLess Integration Test Organization",
    category: "Education",
    description: "Temporary organization created by an integration test.",
    addressText: "Test address",
    contactEmail: testEmail,
  };

  const applicationResponse = await sendRequest(applicationPath, {
    method: "POST",
    cookie: authenticatedSession.cookie,
    csrfToken: authenticatedSession.csrfToken,
    body: applicationData,
  });

  const applicationResult = await applicationResponse.json();

  assertTest(
    "3. Valid application created",
    applicationResponse.status === 201 && applicationResult.success === true,
  );

  organizationId = applicationResult.data?.organization?.id;

  assertTest(
    "4. Organization starts pending approval",
    applicationResult.data?.organization?.approvalStatus === "PENDING_APPROVAL",
  );

  assertTest("5. Organization ID returned", typeof organizationId === "string");

  // Verify the owner membership was created in the database.
  const membershipResult = await pool.query(
    `SELECT role, membership_status
     FROM organization_members
     WHERE organization_id = $1
       AND user_id = $2`,
    [organizationId, testUserId],
  );

  assertTest(
    "6. Active OWNER membership created",
    membershipResult.rowCount === 1 &&
      membershipResult.rows[0].role === "OWNER" &&
      membershipResult.rows[0].membership_status === "ACTIVE",
  );

  // TEST 4: A second pending application must be rejected.
  const duplicateResponse = await sendRequest(applicationPath, {
    method: "POST",
    cookie: authenticatedSession.cookie,
    csrfToken: authenticatedSession.csrfToken,
    body: {
      ...applicationData,
      name: "Another Test Organization",
    },
  });

  const duplicateResult = await duplicateResponse.json();

  assertTest(
    "7. Duplicate pending application rejected",
    duplicateResponse.status === 409 &&
      duplicateResult.error?.code === "DUPLICATE_PENDING_APPLICATION",
  );

  // TEST 5: An existing session must stop working when the
  // account becomes unverified.
  await pool.query("UPDATE users SET email_verified_at = NULL WHERE id = $1", [
    testUserId,
  ]);

  const unverifiedResponse = await sendRequest(applicationPath, {
    method: "POST",
    cookie: authenticatedSession.cookie,
    csrfToken: authenticatedSession.csrfToken,
    body: {
      name: "Unverified Test Organization",
      category: "Education",
    },
  });

  assertTest(
    "8. Unverified account rejected",
    unverifiedResponse.status === 401,
  );

  // Restore verification before cleanup.
  await pool.query("UPDATE users SET email_verified_at = NOW() WHERE id = $1", [
    testUserId,
  ]);

  // TEST 9: Verify transaction rollback when owner membership fails.
  // Use a valid UUID that does not belong to any existing user.
  const nonExistingUserId = crypto.randomUUID();

  const rollbackTestName = `Rollback Test ${crypto.randomUUID()}`;

  let rollbackError;

  try {
    await createOrganizationApplication({
      userId: nonExistingUserId,
      organization: {
        name: rollbackTestName,
        category: "Testing",
        description: null,
        addressText: null,
        contactEmail: null,
      },
    });
  } catch (error) {
    rollbackError = error;
  }

  assertTest(
    "9. Invalid owner membership causes database failure",
    rollbackError?.code === "23503",
  );

  const rollbackCheck = await pool.query(
    "SELECT id FROM organizations WHERE name = $1",
    [rollbackTestName],
  );

  assertTest(
    "10. Organization insert rolled back after membership failure",
    rollbackCheck.rowCount === 0,
  );

  console.log("\nALL ORGANIZATION APPLICATION TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nORGANIZATION APPLICATION TEST FAILED:", error);
  process.exitCode = 1;
} finally {
  // Stop the temporary HTTP server.
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }

  // Delete only records created by this test.
  try {
    if (organizationId) {
      await pool.query(
        "DELETE FROM organization_members WHERE organization_id = $1",
        [organizationId],
      );

      await pool.query("DELETE FROM organizations WHERE id = $1", [
        organizationId,
      ]);
    }

    if (testUserId) {
      await pool.query(
        "DELETE FROM email_verification_tokens WHERE user_id = $1",
        [testUserId],
      );

      await pool.query("DELETE FROM users WHERE id = $1", [testUserId]);
    }

    console.log("Test database cleanup: COMPLETED");
  } catch (cleanupError) {
    console.error("Test cleanup failed:", cleanupError);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
