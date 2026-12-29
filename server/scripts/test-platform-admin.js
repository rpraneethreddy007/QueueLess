/**
 * Integration tests for platform-admin authorization.
 *
 * Tests the real middleware against the development database.
 * No database records are created or modified.
 */

import pool from "../src/config/database.js";
import { requirePlatformAdmin } from "../src/middleware/platform-admin.middleware.js";

// Find an existing demo user's ID.
async function getUserId(email) {
  const result = await pool.query(
    `SELECT id
     FROM users
     WHERE email = $1`,
    [email],
  );

  if (result.rowCount === 0) {
    throw new Error(`Test account not found: ${email}`);
  }

  return result.rows[0].id;
}

// Run the middleware with a simulated request and response.
async function runMiddleware(userId) {
  let statusCode = 200;
  let responseBody = null;
  let nextCalled = false;
  let nextError = null;

  const req = {
    user: userId ? { id: userId } : undefined,
  };

  const res = {
    status(code) {
      statusCode = code;
      return this;
    },

    json(body) {
      responseBody = body;
      return this;
    },
  };

  await requirePlatformAdmin(req, res, (error) => {
    nextCalled = true;
    nextError = error || null;
  });

  if (nextError) {
    throw nextError;
  }

  return {
    statusCode,
    responseBody,
    nextCalled,
    isPlatformAdmin: req.isPlatformAdmin === true,
  };
}

function assertTest(name, condition) {
  if (!condition) {
    throw new Error(`FAILED: ${name}`);
  }

  console.log(`${name}: PASSED`);
}

async function runTests() {
  const ownerId = await getUserId("owner@demo.queueless.local");
  const staffId = await getUserId("staff@demo.queueless.local");
  const customerId = await getUserId("customer@demo.queueless.local");

  console.log("\nPLATFORM ADMIN AUTHORIZATION TESTS\n");

  // Test 1: Missing authentication.
  const unauthenticated = await runMiddleware(null);

  assertTest(
    "Unauthenticated request rejected",
    unauthenticated.statusCode === 401 &&
      unauthenticated.responseBody?.error?.code === "UNAUTHORIZED",
  );

  // Test 2: Normal customer denied.
  const customer = await runMiddleware(customerId);

  assertTest(
    "Normal customer denied",
    customer.statusCode === 403 &&
      customer.responseBody?.error?.code === "PLATFORM_ADMIN_ACCESS_DENIED",
  );

  // Test 3: Organization STAFF must not automatically receive admin access.
  const staff = await runMiddleware(staffId);

  assertTest(
    "Organization STAFF denied platform-admin access",
    staff.statusCode === 403 &&
      staff.responseBody?.error?.code === "PLATFORM_ADMIN_ACCESS_DENIED",
  );

  // Test 4: Provisioned platform admin authorized.
  const admin = await runMiddleware(ownerId);

  assertTest(
    "Provisioned platform admin authorized",
    admin.nextCalled && admin.isPlatformAdmin && admin.statusCode === 200,
  );

  console.log("\nALL PLATFORM ADMIN TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nPLATFORM ADMIN TEST FAILED:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
