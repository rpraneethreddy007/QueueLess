/**
 * Tests that inactive organization memberships cannot access an organization.
 *
 * Creates temporary users and memberships.
 * Removes only records created by this test.
 */

import crypto from "node:crypto";

import pool from "../src/config/database.js";
import env from "../src/config/env.js";

import { requireOrganizationRole } from "../src/middleware/organization.middleware.js";

const createdUserIds = [];
const createdMembershipIds = [];

async function createTestUser(email) {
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
    ["Organization Membership Test", email, "temporary-test-password-hash"],
  );

  const userId = result.rows[0].id;
  createdUserIds.push(userId);

  return userId;
}

async function createMembership(organizationId, userId, status) {
  const result = await pool.query(
    `INSERT INTO organization_members (
       organization_id,
       user_id,
       role,
       membership_status
     )
     VALUES ($1, $2, 'STAFF', $3)
     RETURNING id`,
    [organizationId, userId, status],
  );

  createdMembershipIds.push(result.rows[0].id);
}

async function getDemoOrganizationId() {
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
    user: { id: userId },
    params: { organizationId },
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

  return { statusCode, responseBody, nextCalled };
}

function assertTest(name, condition) {
  if (!condition) {
    throw new Error(`FAILED: ${name}`);
  }

  console.log(`${name}: PASSED`);
}

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("These tests cannot run in production.");
  }

  const uniqueId = crypto.randomUUID();
  const organizationId = await getDemoOrganizationId();

  const invitedUserId = await createTestUser(
    `invited-test-${uniqueId}@example.com`,
  );

  const removedUserId = await createTestUser(
    `removed-test-${uniqueId}@example.com`,
  );

  await createMembership(organizationId, invitedUserId, "INVITED");
  await createMembership(organizationId, removedUserId, "REMOVED");

  const middleware = requireOrganizationRole("OWNER", "STAFF");

  console.log("\nINACTIVE ORGANIZATION MEMBERSHIP TESTS\n");

  const invitedResult = await runMiddleware(
    middleware,
    invitedUserId,
    organizationId,
  );

  assertTest(
    "INVITED membership denied organization access",
    invitedResult.statusCode === 403 &&
      invitedResult.responseBody?.error?.code === "ORGANIZATION_ACCESS_DENIED",
  );

  const removedResult = await runMiddleware(
    middleware,
    removedUserId,
    organizationId,
  );

  assertTest(
    "REMOVED membership denied organization access",
    removedResult.statusCode === 403 &&
      removedResult.responseBody?.error?.code === "ORGANIZATION_ACCESS_DENIED",
  );

  console.log("\nALL INACTIVE ORGANIZATION MEMBERSHIP TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nINACTIVE MEMBERSHIP TEST FAILED:", error.message);
  process.exitCode = 1;
} finally {
  try {
    for (const membershipId of createdMembershipIds) {
      await pool.query("DELETE FROM organization_members WHERE id = $1", [
        membershipId,
      ]);
    }

    for (const userId of createdUserIds) {
      await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    }

    if (createdUserIds.length > 0) {
      console.log("Test database cleanup: COMPLETED");
    }
  } catch (cleanupError) {
    console.error("Test cleanup failed:", cleanupError.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
