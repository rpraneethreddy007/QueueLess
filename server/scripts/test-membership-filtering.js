/**
 * Membership filtering HTTP integration tests.
 *
 * Creates one temporary user and membership.
 * Verifies INVITED and REMOVED memberships are excluded.
 * Removes all temporary database records during cleanup.
 */

import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";

const TEST_PASSWORD = "MembershipTest123!";
const ORGANIZATION_SLUG = "queueless-demo-clinic";
const SESSION_COOKIE_NAME = "queueless.sid";

const testEmail = `membership-test-${crypto.randomUUID()}@example.com`;

let testUserId;
let membershipId;
let server;
let baseUrl;

function assertTest(name, condition) {
  if (!condition) {
    throw new Error(`FAILED: ${name}`);
  }

  console.log(`${name}: PASSED`);
}

async function createTestRecords() {
  const organizationResult = await pool.query(
    `SELECT id
     FROM organizations
     WHERE slug = $1
     LIMIT 1`,
    [ORGANIZATION_SLUG],
  );

  if (organizationResult.rowCount !== 1) {
    throw new Error("Demo organization was not found.");
  }

  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 12);

  const userResult = await pool.query(
    `INSERT INTO users (
       full_name,
       email,
       password_hash,
       email_verified_at,
       account_status
     )
     VALUES ($1, $2, $3, NOW(), 'ACTIVE')
     RETURNING id`,
    ["Membership Filter Test User", testEmail, passwordHash],
  );

  testUserId = userResult.rows[0].id;

  const membershipResult = await pool.query(
    `INSERT INTO organization_members (
       organization_id,
       user_id,
       role,
       membership_status
     )
     VALUES ($1, $2, 'STAFF', 'INVITED')
     RETURNING id`,
    [organizationResult.rows[0].id, testUserId],
  );

  membershipId = membershipResult.rows[0].id;
}

async function startServer() {
  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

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

async function authenticateTestUser() {
  const csrfResponse = await request("/api/v1/auth/csrf-token");
  const csrfData = await csrfResponse.json();

  if (csrfResponse.status !== 200) {
    throw new Error("Failed to initialize CSRF session.");
  }

  const anonymousCookie = getSessionCookie(csrfResponse);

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
    throw new Error("Temporary test-user login failed.");
  }

  return getSessionCookie(loginResponse);
}

async function getMemberships(cookie) {
  const response = await request("/api/v1/auth/me", { cookie });
  const data = await response.json();

  if (response.status !== 200 || !data.success) {
    throw new Error("Current-user request failed.");
  }

  return data.data?.memberships;
}

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("Membership tests cannot run in production.");
  }

  console.log("\n=== MEMBERSHIP FILTERING TESTS ===\n");

  await createTestRecords();
  await startServer();

  const cookie = await authenticateTestUser();

  // TEST 1: INVITED membership must not be returned.
  const invitedMemberships = await getMemberships(cookie);

  assertTest(
    "1. INVITED membership excluded",
    Array.isArray(invitedMemberships) &&
      invitedMemberships.length === 0,
  );

  // Change only the temporary membership to REMOVED.
  await pool.query(
    `UPDATE organization_members
     SET membership_status = 'REMOVED'
     WHERE id = $1`,
    [membershipId],
  );

  // TEST 2: REMOVED membership must not be returned.
  const removedMemberships = await getMemberships(cookie);

  assertTest(
    "2. REMOVED membership excluded",
    Array.isArray(removedMemberships) &&
      removedMemberships.length === 0,
  );

  console.log("\nALL MEMBERSHIP FILTERING TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nMEMBERSHIP FILTERING TEST FAILED:", error.message);
  process.exitCode = 1;
} finally {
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

  try {
    if (testUserId) {
      await pool.query(
        "DELETE FROM organization_members WHERE user_id = $1",
        [testUserId],
      );

      await pool.query(
        "DELETE FROM users WHERE id = $1",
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
