/**
 * Phase 4 organization management integration tests.
 *
 * Tests organization overview and profile update authorization through the
 * real Express API. Run only against the local development database after
 * applying the Phase 4 migration.
 */

import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";

const SESSION_COOKIE_NAME = "queueless.sid";
const TEST_PASSWORD = "TestPassword123";
const fixtureKey = crypto.randomUUID().slice(0, 8);

const users = [];
const organizationIds = [];
let server;
let baseUrl;

function assertTest(name, condition) {
  if (!condition) {
    throw new Error(`FAILED: ${name}`);
  }

  console.log(`${name}: PASSED`);
}

async function startTestServer() {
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

async function sendRequest(
  path,
  { method = "GET", cookie, csrfToken, body } = {},
) {
  const headers = {};

  if (cookie) headers.Cookie = cookie;
  if (csrfToken) headers["X-CSRF-Token"] = csrfToken;

  const options = { method, headers };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  return fetch(`${baseUrl}${path}`, options);
}

async function createTestUser(label) {
  const email = `phase4-org-${label}-${fixtureKey}@example.com`;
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
    [`Phase 4 Organization ${label}`, email, passwordHash],
  );

  const user = { id: result.rows[0].id, email };
  users.push(user);
  return user;
}

async function createOrganization(label, approvalStatus) {
  const slug = `phase4-org-${fixtureKey}-${label}`;

  const result = await pool.query(
    `INSERT INTO organizations (
       name,
       slug,
       category,
       description,
       address_text,
       contact_email,
       timezone,
       approval_status,
       rejection_reason
     )
     VALUES ($1, $2, 'Testing', 'Initial description', 'Initial address',
             'initial@example.com', 'Asia/Kolkata', $3, $4)
     RETURNING id`,
    [
      `Phase 4 ${label}`,
      slug,
      approvalStatus,
      approvalStatus === "REJECTED" ? "Test rejection reason" : null,
    ],
  );

  organizationIds.push(result.rows[0].id);
  return { id: result.rows[0].id, slug };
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
  const csrfResponse = await sendRequest("/api/v1/auth/csrf-token");
  const csrfData = await csrfResponse.json();

  assertTest(
    `${user.email}: initial CSRF token generated`,
    csrfResponse.status === 200 &&
      typeof csrfData.data?.csrfToken === "string",
  );

  const loginResponse = await sendRequest("/api/v1/auth/login", {
    method: "POST",
    cookie: getSessionCookie(csrfResponse),
    csrfToken: csrfData.data.csrfToken,
    body: {
      email: user.email,
      password: TEST_PASSWORD,
    },
  });

  const loginData = await loginResponse.json();

  assertTest(
    `${user.email}: authenticated session created`,
    loginResponse.status === 200 && loginData.success === true,
  );

  return {
    cookie: getSessionCookie(loginResponse),
    csrfToken: loginData.data.csrfToken,
  };
}

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("These tests cannot run in production.");
  }

  console.log("\n=== PHASE 4 ORGANIZATION MANAGEMENT TESTS ===\n");

  const owner = await createTestUser("owner");
  const staff = await createTestUser("staff");
  const outsider = await createTestUser("outsider");

  const approvedOrganization = await createOrganization(
    "approved",
    "APPROVED",
  );
  const pendingOrganization = await createOrganization(
    "pending",
    "PENDING_APPROVAL",
  );
  const unrelatedOrganization = await createOrganization(
    "unrelated",
    "APPROVED",
  );

  await createMembership(approvedOrganization.id, owner.id, "OWNER");
  await createMembership(approvedOrganization.id, staff.id, "STAFF");
  await createMembership(pendingOrganization.id, owner.id, "OWNER");

  await startTestServer();

  const ownerSession = await createAuthenticatedSession(owner);
  const staffSession = await createAuthenticatedSession(staff);
  const outsiderSession = await createAuthenticatedSession(outsider);

  const organizationPath = (id) =>
    `/api/v1/owner/organizations/${id}`;

  // Active owner can read approved organization profile and safe counts.
  const approvedReadResponse = await sendRequest(
    organizationPath(approvedOrganization.id),
    { cookie: ownerSession.cookie },
  );
  const approvedReadData = await approvedReadResponse.json();

  assertTest(
    "1. Active owner can read approved organization overview",
    approvedReadResponse.status === 200 &&
      approvedReadData.data?.organization?.approvalStatus === "APPROVED" &&
      approvedReadData.data?.organization?.counts?.services === 0 &&
      approvedReadData.data?.organization?.counts?.pendingInvitations === 0,
  );

  // Pending owner can read status but cannot change the profile.
  const pendingReadResponse = await sendRequest(
    organizationPath(pendingOrganization.id),
    { cookie: ownerSession.cookie },
  );
  const pendingReadData = await pendingReadResponse.json();

  assertTest(
    "2. Pending owner can read application status",
    pendingReadResponse.status === 200 &&
      pendingReadData.data?.organization?.approvalStatus === "PENDING_APPROVAL",
  );

  const pendingUpdateResponse = await sendRequest(
    organizationPath(pendingOrganization.id),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrfToken: ownerSession.csrfToken,
      body: { name: "Should Not Update" },
    },
  );

  assertTest(
    "3. Pending owner cannot update organization profile",
    pendingUpdateResponse.status === 403,
  );

  // Staff may read the organization but cannot update its profile.
  const staffReadResponse = await sendRequest(
    organizationPath(approvedOrganization.id),
    { cookie: staffSession.cookie },
  );

  assertTest(
    "4. Active staff can read organization overview",
    staffReadResponse.status === 200,
  );

  const staffUpdateResponse = await sendRequest(
    organizationPath(approvedOrganization.id),
    {
      method: "PATCH",
      cookie: staffSession.cookie,
      csrfToken: staffSession.csrfToken,
      body: { name: "Staff Must Not Update" },
    },
  );

  assertTest(
    "5. Staff cannot update organization profile",
    staffUpdateResponse.status === 403,
  );

  // Owner can update the approved six-field profile, partially or together.
  const updateResponse = await sendRequest(
    organizationPath(approvedOrganization.id),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrfToken: ownerSession.csrfToken,
      body: {
        name: "Updated Phase 4 Organization",
        description: "Updated description",
        category: "Education",
        addressText: "Updated address",
        contactEmail: "CONTACT@EXAMPLE.COM",
        timezone: "Asia/Kolkata",
      },
    },
  );
  const updateData = await updateResponse.json();

  assertTest(
    "6. Approved owner can update all six allowed fields",
    updateResponse.status === 200 &&
      updateData.data?.organization?.name === "Updated Phase 4 Organization" &&
      updateData.data?.organization?.category === "Education" &&
      updateData.data?.organization?.contactEmail === "contact@example.com" &&
      updateData.data?.organization?.timezone === "Asia/Kolkata",
  );

  // The public slug remains stable after the organization name changes.
  const slugResult = await pool.query(
    "SELECT slug FROM organizations WHERE id = $1",
    [approvedOrganization.id],
  );

  assertTest(
    "7. Organization slug remains unchanged",
    slugResult.rows[0]?.slug === approvedOrganization.slug,
  );

  // Unknown fields, including protected status/slug fields, are rejected.
  const unknownFieldResponse = await sendRequest(
    organizationPath(approvedOrganization.id),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrfToken: ownerSession.csrfToken,
      body: {
        name: "Another Name",
        approvalStatus: "APPROVED",
        slug: "owner-cannot-change-slug",
      },
    },
  );

  assertTest(
    "8. Unknown and protected fields are rejected",
    unknownFieldResponse.status === 400,
  );

  const invalidTimezoneResponse = await sendRequest(
    organizationPath(approvedOrganization.id),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrfToken: ownerSession.csrfToken,
      body: { timezone: "Not/A_Real_Timezone" },
    },
  );

  assertTest(
    "9. Invalid IANA timezone is rejected",
    invalidTimezoneResponse.status === 400,
  );

  // An organization ID without a matching membership cannot be accessed.
  const crossOrganizationResponse = await sendRequest(
    organizationPath(unrelatedOrganization.id),
    { cookie: ownerSession.cookie },
  );

  assertTest(
    "10. Cross-organization access is rejected",
    crossOrganizationResponse.status === 403,
  );

  const outsiderResponse = await sendRequest(
    organizationPath(approvedOrganization.id),
    { cookie: outsiderSession.cookie },
  );

  assertTest(
    "11. Non-member cannot read organization overview",
    outsiderResponse.status === 403,
  );

  const invalidIdResponse = await sendRequest(
    organizationPath("not-a-uuid"),
    { cookie: ownerSession.cookie },
  );

  assertTest(
    "12. Invalid organization ID is rejected",
    invalidIdResponse.status === 400,
  );

  const missingCsrfResponse = await sendRequest(
    organizationPath(approvedOrganization.id),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      body: { name: "Missing CSRF" },
    },
  );

  assertTest(
    "13. Profile update without CSRF token is rejected",
    missingCsrfResponse.status === 403,
  );

  // Confirm invalid requests did not mutate protected fields.
  const finalOrganizationResult = await pool.query(
    `SELECT name, slug, approval_status, rejection_reason, contact_email
     FROM organizations
     WHERE id = $1`,
    [approvedOrganization.id],
  );

  const finalOrganization = finalOrganizationResult.rows[0];

  assertTest(
    "14. Rejected requests leave organization profile unchanged",
    finalOrganization.name === "Updated Phase 4 Organization" &&
      finalOrganization.slug === approvedOrganization.slug &&
      finalOrganization.approval_status === "APPROVED" &&
      finalOrganization.rejection_reason === null &&
      finalOrganization.contact_email === "contact@example.com",
  );

  console.log("\nALL PHASE 4 ORGANIZATION MANAGEMENT TESTS PASSED\n");
}

async function cleanup() {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  if (organizationIds.length > 0) {
    await pool.query(
      "DELETE FROM organization_members WHERE organization_id = ANY($1::UUID[])",
      [organizationIds],
    );

    await pool.query(
      "DELETE FROM organizations WHERE id = ANY($1::UUID[])",
      [organizationIds],
    );
  }

  if (users.length > 0) {
    await pool.query("DELETE FROM users WHERE id = ANY($1::UUID[])", [
      users.map((user) => user.id),
    ]);
  }

  await pool.end();
}

try {
  await runTests();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (cleanupError) {
    console.error("Phase 4 organization test cleanup failed:", cleanupError);
    process.exitCode = 1;
  }
}
