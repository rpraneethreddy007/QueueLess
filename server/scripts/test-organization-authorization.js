/**
 * Integration tests for organization authorization.
 *
 * Tests the real middleware against existing development demo data.
 * No database records are created or modified.
 */

import pool from "../src/config/database.js";
import { requireOrganizationRole } from "../src/middleware/organization.middleware.js";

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

async function getOrganizationId() {
  const result = await pool.query(
    `SELECT id
     FROM organizations
     WHERE slug = $1`,
    ["queueless-demo-clinic"],
  );

  if (result.rowCount === 0) {
    throw new Error("Demo organization not found.");
  }

  return result.rows[0].id;
}

async function runMiddleware(middleware, userId, organizationId) {
  let statusCode = 200;
  let responseBody = null;
  let nextCalled = false;
  let nextError = null;

  const req = {
    user: userId ? { id: userId } : undefined,
    params: organizationId ? { organizationId } : {},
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

  await middleware(req, res, (error) => {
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
    organizationMembership: req.organizationMembership,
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
  const organizationId = await getOrganizationId();

  const ownerOnly = requireOrganizationRole("OWNER");
  const staffOnly = requireOrganizationRole("STAFF");
  const ownerAndStaff = requireOrganizationRole("OWNER", "STAFF");

  console.log("\nORGANIZATION AUTHORIZATION TESTS\n");

  // Test 1: Unauthenticated user.
  const unauthenticated = await runMiddleware(
    ownerAndStaff,
    null,
    organizationId,
  );

  assertTest(
    "Unauthenticated request rejected",
    unauthenticated.statusCode === 401 &&
      unauthenticated.responseBody?.error?.code === "UNAUTHORIZED",
  );

  // Test 2: Missing organization ID.
  const missingOrganization = await runMiddleware(ownerAndStaff, ownerId, null);

  assertTest(
    "Missing organization ID rejected",
    missingOrganization.statusCode === 400 &&
      missingOrganization.responseBody?.error?.code === "INVALID_ORGANIZATION",
  );

  // Test: Malformed organization UUID.
  const malformedOrganization = await runMiddleware(
    ownerAndStaff,
    ownerId,
    "not-a-valid-uuid",
  );

  assertTest(
    "Malformed organization UUID rejected",
    malformedOrganization.statusCode === 400 &&
      malformedOrganization.responseBody?.error?.code ===
        "INVALID_ORGANIZATION",
  );

  // Test 3: Owner can access an OWNER-only route.
  const ownerAccess = await runMiddleware(ownerOnly, ownerId, organizationId);

  assertTest(
    "Active OWNER authorized for OWNER route",
    ownerAccess.nextCalled &&
      ownerAccess.organizationMembership?.role === "OWNER" &&
      ownerAccess.organizationMembership?.organizationId === organizationId,
  );

  // Test 4: Staff cannot access an OWNER-only route.
  const staffOwnerDenied = await runMiddleware(
    ownerOnly,
    staffId,
    organizationId,
  );

  assertTest(
    "STAFF denied OWNER-only route",
    staffOwnerDenied.statusCode === 403 &&
      staffOwnerDenied.responseBody?.error?.code ===
        "INSUFFICIENT_ORGANIZATION_ROLE",
  );

  // Test 5: Staff can access a STAFF-only route.
  const staffAccess = await runMiddleware(staffOnly, staffId, organizationId);

  assertTest(
    "Active STAFF authorized for STAFF route",
    staffAccess.nextCalled &&
      staffAccess.organizationMembership?.role === "STAFF",
  );

  // Test 6: Owner cannot access a STAFF-only route.
  const ownerStaffDenied = await runMiddleware(
    staffOnly,
    ownerId,
    organizationId,
  );

  assertTest(
    "OWNER denied STAFF-only route",
    ownerStaffDenied.statusCode === 403 &&
      ownerStaffDenied.responseBody?.error?.code ===
        "INSUFFICIENT_ORGANIZATION_ROLE",
  );

  // Test 7: Customer has no organization membership.
  const customerDenied = await runMiddleware(
    ownerAndStaff,
    customerId,
    organizationId,
  );

  assertTest(
    "Customer without membership denied",
    customerDenied.statusCode === 403 &&
      customerDenied.responseBody?.error?.code === "ORGANIZATION_ACCESS_DENIED",
  );

  // Test 8: A member cannot access a different organization.
  const differentOrganizationDenied = await runMiddleware(
    ownerAndStaff,
    ownerId,
    "00000000-0000-0000-0000-000000000000",
  );

  assertTest(
    "Membership in another organization does not grant access",
    differentOrganizationDenied.statusCode === 403 &&
      differentOrganizationDenied.responseBody?.error?.code ===
        "ORGANIZATION_ACCESS_DENIED",
  );

  // Test 9: Invalid role configuration is rejected.
  let invalidRoleRejected = false;

  try {
    requireOrganizationRole("CUSTOMER");
  } catch (error) {
    invalidRoleRejected =
      error.message === "Invalid organization role configuration.";
  }

  assertTest(
    "Invalid organization role configuration rejected",
    invalidRoleRejected,
  );

  // Test 10: Empty role configuration is rejected.
  let emptyRolesRejected = false;

  try {
    requireOrganizationRole();
  } catch (error) {
    emptyRolesRejected =
      error.message === "Invalid organization role configuration.";
  }

  assertTest(
    "Empty organization role configuration rejected",
    emptyRolesRejected,
  );

  console.log("\nALL ORGANIZATION AUTHORIZATION TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nORGANIZATION AUTHORIZATION TEST FAILED:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
