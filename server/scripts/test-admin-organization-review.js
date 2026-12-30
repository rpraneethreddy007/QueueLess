/**
 * Admin organization review integration tests.
 *
 * Tests the real Express API using HTTP, sessions, CSRF,
 * temporary users, and temporary PostgreSQL records.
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

const fixtureKey = crypto.randomUUID().slice(0, 8);

const users = {
  admin: null,
  customer: null,
  owner: null,
  staff: null,
};

const organizationIds = [];
const serverState = {
  server: null,
  baseUrl: null,
};

// --------------------------------------------------
// Test helpers
// --------------------------------------------------

function assertTest(name, condition) {
  if (!condition) {
    throw new Error(`FAILED: ${name}`);
  }

  console.log(`${name}: PASSED`);
}

async function startTestServer() {
  serverState.server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    serverState.server.once("listening", resolve);
    serverState.server.once("error", reject);
  });

  serverState.baseUrl = `http://127.0.0.1:${serverState.server.address().port}`;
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

  return fetch(`${serverState.baseUrl}${path}`, options);
}

// --------------------------------------------------
// Temporary database fixtures
// --------------------------------------------------

async function createTestUser(role) {
  const email = `admin-review-${role}-${fixtureKey}@example.com`;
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
    [`Admin Review ${role}`, email, passwordHash],
  );

  const user = {
    id: result.rows[0].id,
    email,
  };

  users[role] = user;

  return user;
}

async function createOrganization(suffix, status) {
  const slug = `admin-review-${fixtureKey}-${suffix.toLowerCase()}`;

  const result = await pool.query(
    `INSERT INTO organizations (
       name,
       slug,
       category,
       description,
       address_text,
       timezone,
       approval_status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      `Admin Review ${fixtureKey} ${suffix}`,
      slug,
      "Testing",
      "Temporary organization for admin integration testing.",
      "Temporary test address",
      "Asia/Kolkata",
      status,
    ],
  );

  const organization = {
    id: result.rows[0].id,
    slug,
  };

  organizationIds.push(organization.id);

  return organization;
}

async function createMembership(organizationId, userId, role) {
  await pool.query(
    `INSERT INTO organization_members (
       organization_id,
       user_id,
       role,
       membership_status
     )
     VALUES ($1, $2, $3, 'ACTIVE')`,
    [organizationId, userId, role],
  );
}

async function createAuthenticatedSession(user) {
  // Generate an anonymous session and CSRF token first.
  const tokenResponse = await sendRequest("/api/v1/auth/csrf-token");
  const tokenData = await tokenResponse.json();

  assertTest(
    `${user.email}: CSRF token generated`,
    tokenResponse.status === 200 &&
      typeof tokenData.data?.csrfToken === "string",
  );

  const anonymousCookie = getSessionCookie(tokenResponse);

  // Authenticate using the temporary test account.
  const loginResponse = await sendRequest("/api/v1/auth/login", {
    method: "POST",
    cookie: anonymousCookie,
    csrfToken: tokenData.data.csrfToken,
    body: {
      email: user.email,
      password: TEST_PASSWORD,
    },
  });

  const loginData = await loginResponse.json();

  assertTest(
    `${user.email}: login successful`,
    loginResponse.status === 200 && loginData.success === true,
  );

  return {
    cookie: getSessionCookie(loginResponse),
    csrfToken: loginData.data.csrfToken,
  };
}

async function getJson(response) {
  return response.json();
}

// --------------------------------------------------
// Test execution
// --------------------------------------------------

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("These tests cannot run in production.");
  }

  console.log("\n=== ADMIN ORGANIZATION REVIEW TESTS ===\n");

  // Create four isolated test accounts.
  await createTestUser("admin");
  await createTestUser("customer");
  await createTestUser("owner");
  await createTestUser("staff");

  // Only the temporary admin receives platform-admin access.
  await pool.query("INSERT INTO platform_admins (user_id) VALUES ($1)", [
    users.admin.id,
  ]);

  // Create one approved organization for owner/staff memberships.
  const membershipOrganization = await createOrganization(
    "Membership",
    "APPROVED",
  );

  await createMembership(membershipOrganization.id, users.owner.id, "OWNER");

  await createMembership(membershipOrganization.id, users.staff.id, "STAFF");

  // Create two pending applications for review.
  const approvalOrganization = await createOrganization(
    "Approval",
    "PENDING_APPROVAL",
  );

  const rejectionOrganization = await createOrganization(
    "Rejection",
    "PENDING_APPROVAL",
  );

  await startTestServer();

  const adminSession = await createAuthenticatedSession(users.admin);
  const customerSession = await createAuthenticatedSession(users.customer);
  const ownerSession = await createAuthenticatedSession(users.owner);
  const staffSession = await createAuthenticatedSession(users.staff);

  const applicationPath = "/api/v1/admin/organization-applications";

  // TEST 1: Anonymous users cannot access admin routes.
  const anonymousResponse = await sendRequest(applicationPath);

  assertTest(
    "1. Anonymous admin request rejected",
    anonymousResponse.status === 401,
  );

  // TEST 2: Normal customer cannot access admin routes.
  const customerResponse = await sendRequest(applicationPath, {
    cookie: customerSession.cookie,
  });

  assertTest("2. Customer access rejected", customerResponse.status === 403);

  // TEST 3: Organization owner cannot access admin routes.
  const ownerResponse = await sendRequest(applicationPath, {
    cookie: ownerSession.cookie,
  });

  assertTest(
    "3. Organization owner access rejected",
    ownerResponse.status === 403,
  );

  // TEST 4: Organization staff cannot access admin routes.
  const staffResponse = await sendRequest(applicationPath, {
    cookie: staffSession.cookie,
  });

  assertTest(
    "4. Organization staff access rejected",
    staffResponse.status === 403,
  );

  // TEST 5: Platform administrator can list applications.
  const adminResponse = await sendRequest(applicationPath, {
    cookie: adminSession.cookie,
  });

  const adminData = await getJson(adminResponse);

  assertTest(
    "5. Platform administrator can access admin route",
    adminResponse.status === 200 && adminData.success === true,
  );

  // TEST 6: Pagination returns the requested number of records.
  const paginationResponse = await sendRequest(
    `${applicationPath}?page=1&limit=1`,
    {
      cookie: adminSession.cookie,
    },
  );

  const paginationData = await getJson(paginationResponse);

  assertTest(
    "6. Pagination returns at most one application",
    paginationResponse.status === 200 &&
      paginationData.data?.applications?.length <= 1 &&
      paginationData.data?.pagination?.page === 1 &&
      paginationData.data?.pagination?.limit === 1,
  );

  // TEST 7: Both temporary pending applications appear in the list.
  const allApplicationsResponse = await sendRequest(
    `${applicationPath}?page=1&limit=50`,
    {
      cookie: adminSession.cookie,
    },
  );

  const allApplicationsData = await getJson(allApplicationsResponse);

  const listedIds = (allApplicationsData.data?.applications ?? []).map(
    (application) => application.id,
  );

  assertTest(
    "7. Both pending test applications are listed",
    allApplicationsResponse.status === 200 &&
      listedIds.includes(approvalOrganization.id) &&
      listedIds.includes(rejectionOrganization.id),
  );

  // TEST 8: Invalid pagination is rejected.
  const invalidPaginationResponse = await sendRequest(
    `${applicationPath}?page=abc`,
    {
      cookie: adminSession.cookie,
    },
  );

  assertTest(
    "8. Invalid pagination rejected",
    invalidPaginationResponse.status === 400,
  );

  const decisionPath = (id) => `/api/v1/admin/organizations/${id}/decision`;

  // TEST 9: PATCH without CSRF token is rejected.
  const missingCsrfResponse = await sendRequest(
    decisionPath(approvalOrganization.id),
    {
      method: "PATCH",
      cookie: adminSession.cookie,
      body: {
        decision: "APPROVE",
      },
    },
  );

  assertTest(
    "9. Missing CSRF token rejected",
    missingCsrfResponse.status === 403,
  );

  // TEST 10: Invalid organization UUID is rejected.
  const invalidIdResponse = await sendRequest(
    decisionPath("not-a-valid-uuid"),
    {
      method: "PATCH",
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: {
        decision: "APPROVE",
      },
    },
  );

  assertTest(
    "10. Invalid organization ID rejected",
    invalidIdResponse.status === 400,
  );

  // TEST 11: Invalid decision is rejected.
  const invalidDecisionResponse = await sendRequest(
    decisionPath(approvalOrganization.id),
    {
      method: "PATCH",
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: {
        decision: "INVALID",
      },
    },
  );

  assertTest(
    "11. Invalid decision rejected",
    invalidDecisionResponse.status === 400,
  );

  // TEST 12: Reject an excessively long rejection reason.
  const longReasonResponse = await sendRequest(
    decisionPath(rejectionOrganization.id),
    {
      method: "PATCH",
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: {
        decision: "REJECT",
        rejectionReason: "x".repeat(1001),
      },
    },
  );

  assertTest(
    "12. Excessively long rejection reason rejected",
    longReasonResponse.status === 400,
  );

  // TEST 13: Approve the first pending application.
  const approvalResponse = await sendRequest(
    decisionPath(approvalOrganization.id),
    {
      method: "PATCH",
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: {
        decision: "APPROVE",
      },
    },
  );

  const approvalData = await getJson(approvalResponse);

  assertTest(
    "13. Pending organization approved",
    approvalResponse.status === 200 &&
      approvalData.success === true &&
      approvalData.data?.organization?.approvalStatus === "APPROVED",
  );

  // Verify approval directly in PostgreSQL.
  const approvalDbResult = await pool.query(
    `SELECT approval_status, rejection_reason
     FROM organizations
     WHERE id = $1`,
    [approvalOrganization.id],
  );

  assertTest(
    "14. Approval saved correctly in database",
    approvalDbResult.rows[0]?.approval_status === "APPROVED" &&
      approvalDbResult.rows[0]?.rejection_reason === null,
  );

  // TEST 15: Reject the second pending application.
  const rejectionReason = "The submitted organization details are incomplete.";

  const rejectionResponse = await sendRequest(
    decisionPath(rejectionOrganization.id),
    {
      method: "PATCH",
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: {
        decision: "REJECT",
        rejectionReason,
      },
    },
  );

  const rejectionData = await getJson(rejectionResponse);

  assertTest(
    "15. Pending organization rejected",
    rejectionResponse.status === 200 &&
      rejectionData.success === true &&
      rejectionData.data?.organization?.approvalStatus === "REJECTED",
  );

  // Verify rejection reason in the database.
  const rejectionDbResult = await pool.query(
    `SELECT approval_status, rejection_reason
     FROM organizations
     WHERE id = $1`,
    [rejectionOrganization.id],
  );

  assertTest(
    "16. Rejection reason saved correctly",
    rejectionDbResult.rows[0]?.approval_status === "REJECTED" &&
      rejectionDbResult.rows[0]?.rejection_reason === rejectionReason,
  );

  // TEST 17: A decided application cannot be decided again.
  const repeatedDecisionResponse = await sendRequest(
    decisionPath(approvalOrganization.id),
    {
      method: "PATCH",
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: {
        decision: "REJECT",
      },
    },
  );

  assertTest(
    "17. Repeated decision rejected",
    repeatedDecisionResponse.status === 409,
  );

  // TEST 18: Approved organization becomes publicly accessible.
  const approvedPublicResponse = await sendRequest(
    `/api/v1/organizations/${approvalOrganization.slug}`,
  );

  const approvedPublicData = await getJson(approvedPublicResponse);

  assertTest(
    "18. Approved organization becomes publicly visible",
    approvedPublicResponse.status === 200 &&
      approvedPublicData.success === true &&
      approvedPublicData.data?.slug === approvalOrganization.slug,
  );

  // TEST 19: Rejected organization remains hidden.
  const rejectedPublicResponse = await sendRequest(
    `/api/v1/organizations/${rejectionOrganization.slug}`,
  );

  const rejectedPublicData = await getJson(rejectedPublicResponse);

  assertTest(
    "19. Rejected organization remains publicly hidden",
    rejectedPublicResponse.status === 404 &&
      rejectedPublicData.error?.code === "ORGANIZATION_NOT_FOUND",
  );

  console.log("\nALL ADMIN ORGANIZATION REVIEW TESTS PASSED");
}

// --------------------------------------------------
// Run tests and clean up temporary data
// --------------------------------------------------

try {
  await runTests();
} catch (error) {
  console.error("\nADMIN ORGANIZATION REVIEW TEST FAILED:", error);
  process.exitCode = 1;
} finally {
  const cleanupErrors = [];

  // Stop the temporary HTTP server.
  if (serverState.server?.listening) {
    try {
      await new Promise((resolve, reject) => {
        serverState.server.close((error) => {
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        });
      });
    } catch (error) {
      cleanupErrors.push(error);
    }
  }

  // Delete the temporary platform-admin record first.
  if (users.admin?.id) {
    try {
      await pool.query("DELETE FROM platform_admins WHERE user_id = $1", [
        users.admin.id,
      ]);
    } catch (error) {
      cleanupErrors.push(error);
    }
  }

  // Delete temporary memberships before organizations.
  if (organizationIds.length > 0) {
    try {
      await pool.query(
        `DELETE FROM organization_members
         WHERE organization_id = ANY($1::uuid[])`,
        [organizationIds],
      );
    } catch (error) {
      cleanupErrors.push(error);
    }

    try {
      await pool.query(
        `DELETE FROM organizations
         WHERE id = ANY($1::uuid[])`,
        [organizationIds],
      );
    } catch (error) {
      cleanupErrors.push(error);
    }
  }

  // Delete temporary users and their verification records.
  const userIds = Object.values(users)
    .filter(Boolean)
    .map((user) => user.id);

  if (userIds.length > 0) {
    try {
      await pool.query(
        `DELETE FROM email_verification_tokens
         WHERE user_id = ANY($1::uuid[])`,
        [userIds],
      );

      await pool.query(
        `DELETE FROM users
         WHERE id = ANY($1::uuid[])`,
        [userIds],
      );
    } catch (error) {
      cleanupErrors.push(error);
    }
  }

  try {
    await pool.end();
  } catch (error) {
    cleanupErrors.push(error);
  }

  if (cleanupErrors.length > 0) {
    console.error("\nTEST CLEANUP ERRORS:", cleanupErrors);
    process.exitCode = 1;
  } else {
    console.log("\nTest database cleanup: COMPLETED");
  }
}
