/**
 * Phase 4 Slice 5A staff invitation integration tests.
 *
 * Exercises staff invitation creation and listing through the real Express API.
 * Run only against the local development database with NODE_ENV=development.
 * Temporary test records are removed during cleanup.
 */

import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";

const cookieName = "queueless.sid";
const password = "TestPassword123";
const suffix = crypto.randomUUID().slice(0, 8);

const users = [];
const organizations = [];

let server;
let baseUrl;

function check(label, condition) {
  if (!condition) {
    throw new Error(`FAILED: ${label}`);
  }

  console.log(`${label}: PASSED`);
}

async function request(path, options = {}) {
  const { method = "GET", cookie, csrf, body } = options;
  const headers = {};

  if (cookie) headers.Cookie = cookie;
  if (csrf) headers["X-CSRF-Token"] = csrf;

  const requestOptions = { method, headers };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    requestOptions.body = JSON.stringify(body);
  }

  return fetch(`${baseUrl}${path}`, requestOptions);
}

function getSessionCookie(response) {
  const value = response.headers
    .getSetCookie()
    .find((item) => item.startsWith(`${cookieName}=`));

  if (!value) {
    throw new Error("Session cookie missing.");
  }

  return value.split(";")[0];
}

async function createUser(label) {
  const email = `phase4-invitation-${label}-${suffix}@example.com`;
  const passwordHash = await bcrypt.hash(password, 12);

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
    [`Phase 4 Invitation ${label}`, email, passwordHash],
  );

  const user = {
    id: result.rows[0].id,
    email,
  };

  users.push(user);
  return user;
}

async function createOrganization(label, approvalStatus = "APPROVED") {
  const slug = `phase4-invitation-${suffix}-${label}`;

  const result = await pool.query(
    `INSERT INTO organizations (
       name,
       slug,
       category,
       timezone,
       approval_status
     )
     VALUES ($1, $2, 'Testing', 'Asia/Kolkata', $3)
     RETURNING id`,
    [`Phase 4 Invitation ${label}`, slug, approvalStatus],
  );

  organizations.push(result.rows[0].id);
  return result.rows[0].id;
}

async function addMembership(organizationId, userId, role) {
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

async function login(user) {
  const csrfResponse = await request("/api/v1/auth/csrf-token");
  const csrfData = await csrfResponse.json();

  check(`${user.email}: CSRF initialized`, csrfResponse.status === 200);

  const response = await request("/api/v1/auth/login", {
    method: "POST",
    cookie: getSessionCookie(csrfResponse),
    csrf: csrfData.data.csrfToken,
    body: {
      email: user.email,
      password,
    },
  });

  const data = await response.json();

  check(`${user.email}: login succeeded`, response.status === 200);

  return {
    cookie: getSessionCookie(response),
    csrf: data.data.csrfToken,
  };
}

async function run() {
  if (env.NODE_ENV !== "development") {
    throw new Error(
      "These tests require NODE_ENV=development because invitation URLs " +
        "are intentionally returned only in development.",
    );
  }

  console.log("\n=== PHASE 4 STAFF INVITATION TESTS ===\n");

  const owner = await createUser("owner");
  const staff = await createUser("staff");
  const outsider = await createUser("outsider");

  const organizationA = await createOrganization("a");
  const organizationB = await createOrganization("b");
  const pendingOrganization = await createOrganization(
    "pending",
    "PENDING_APPROVAL",
  );

  await addMembership(organizationA, owner.id, "OWNER");
  await addMembership(organizationA, staff.id, "STAFF");

  await addMembership(organizationB, owner.id, "OWNER");
  await addMembership(pendingOrganization, owner.id, "OWNER");

  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const ownerSession = await login(owner);
  const staffSession = await login(staff);
  const outsiderSession = await login(outsider);

  const invitationPath = (organizationId) =>
    `/api/v1/owner/organizations/${organizationId}/staff-invitations`;

  // 1. Owner creates an invitation with a normalized email address.
  const invitedEmail = `  INVITEE-${suffix}@EXAMPLE.COM  `;

  const createResponse = await request(invitationPath(organizationA), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: { email: invitedEmail },
  });

  const createData = await createResponse.json();
  const invitation = createData.data?.invitation;
  const developmentInviteUrl = createData.data?.developmentInviteUrl;

  check(
    "1. Owner creates a staff invitation",
    createResponse.status === 201 &&
      invitation?.email === invitedEmail.trim().toLowerCase() &&
      invitation?.role === "STAFF",
  );

  if (!invitation?.id || !developmentInviteUrl) {
    throw new Error(
      "Invitation ID or development invitation URL missing from response.",
    );
  }

  // 2. Verify that the returned URL contains a usable development token.
  const inviteUrl = new URL(developmentInviteUrl);
  const rawToken = inviteUrl.searchParams.get("token");

  check(
    "2. Development invitation URL contains a token",
    inviteUrl.pathname === "/invitations/accept" &&
      typeof rawToken === "string" &&
      /^[a-f0-9]{64}$/.test(rawToken),
  );

  // 3. Verify that only the SHA-256 token hash is stored.
  const storedInvitationResult = await pool.query(
    `SELECT
       id,
       email,
       role,
       token_hash,
       expires_at,
       accepted_at,
       revoked_at
     FROM organization_invitations
     WHERE id = $1
       AND organization_id = $2`,
    [invitation.id, organizationA],
  );

  const storedInvitation = storedInvitationResult.rows[0];
  const expectedTokenHash = crypto
    .createHash("sha256")
    .update(rawToken)
    .digest("hex");

  check(
    "3. Database stores the SHA-256 token hash, not the raw token",
    storedInvitationResult.rowCount === 1 &&
      storedInvitation.token_hash === expectedTokenHash &&
      storedInvitation.token_hash !== rawToken,
  );

  // 4. Verify the invitation expiry is approximately seven days.
  const remainingValidity =
    new Date(storedInvitation.expires_at).getTime() - Date.now();

  const sevenDaysInMs = 7 * 24 * 60 * 60 * 1000;

  check(
    "4. Invitation expires after seven days",
    remainingValidity > sevenDaysInMs - 60_000 &&
      remainingValidity <= sevenDaysInMs + 60_000,
  );

  check(
    "5. New invitation is initially pending",
    storedInvitation.accepted_at === null &&
      storedInvitation.revoked_at === null &&
      invitation.status === "PENDING",
  );

  // 6. API response must never expose the stored token hash.
  check(
    "6. Invitation response does not expose token_hash",
    !Object.hasOwn(invitation, "token_hash") &&
      !Object.hasOwn(createData.data, "token_hash"),
  );

  // 7. Duplicate pending invitation for the same organization/email.
  const duplicateResponse = await request(invitationPath(organizationA), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: {
      email: invitedEmail.trim().toLowerCase(),
    },
  });

  const duplicateData = await duplicateResponse.json();

  check(
    "7. Duplicate pending invitation is rejected",
    duplicateResponse.status === 409 &&
      duplicateData.error?.code === "INVITATION_ALREADY_EXISTS",
  );

  // 8. Invalid email must be rejected.
  const invalidEmailResponse = await request(invitationPath(organizationA), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: { email: "not-an-email" },
  });

  check(
    "8. Invalid invitation email is rejected",
    invalidEmailResponse.status === 400,
  );

  // 9. Unsupported fields must be rejected.
  const unsupportedFieldResponse = await request(
    invitationPath(organizationA),
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: {
        email: `another-${suffix}@example.com`,
        role: "OWNER",
      },
    },
  );

  check(
    "9. Unsupported invitation fields are rejected",
    unsupportedFieldResponse.status === 400,
  );

  // 10. Existing active organization member cannot be invited.
  const existingMemberResponse = await request(invitationPath(organizationA), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: { email: staff.email },
  });

  const existingMemberData = await existingMemberResponse.json();

  check(
    "10. Existing active organization member cannot be invited",
    existingMemberResponse.status === 409 &&
      existingMemberData.error?.code === "USER_ALREADY_ORGANIZATION_MEMBER",
  );

  // 11. Owner lists invitations.
  const listResponse = await request(invitationPath(organizationA), {
    cookie: ownerSession.cookie,
  });

  const listData = await listResponse.json();
  const listedInvitation = listData.data?.invitations?.find(
    (item) => item.id === invitation.id,
  );

  check(
    "11. Owner lists invitations for their organization",
    listResponse.status === 200 &&
      Array.isArray(listData.data?.invitations) &&
      Boolean(listedInvitation) &&
      listedInvitation.email === invitedEmail.trim().toLowerCase() &&
      listedInvitation.status === "PENDING",
  );

  // 12. List response must not expose token hashes.
  check(
    "12. Invitation list does not expose token_hash",
    listData.data.invitations.every(
      (item) => !Object.hasOwn(item, "token_hash"),
    ),
  );

  // 13. Create an invitation in another organization.
  const otherEmail = `other-${suffix}@example.com`;

  const otherCreateResponse = await request(invitationPath(organizationB), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: { email: otherEmail },
  });

  const otherCreateData = await otherCreateResponse.json();
  const otherInvitation = otherCreateData.data?.invitation;

  check(
    "13. Owner can create an invitation in another owned organization",
    otherCreateResponse.status === 201 && Boolean(otherInvitation?.id),
  );

  // 14. Organization A's list must not contain organization B's invitation.
  const refreshedListResponse = await request(invitationPath(organizationA), {
    cookie: ownerSession.cookie,
  });

  const refreshedListData = await refreshedListResponse.json();

  check(
    "14. Invitation listing is organization-scoped",
    refreshedListResponse.status === 200 &&
      !refreshedListData.data.invitations.some(
        (item) => item.id === otherInvitation.id,
      ),
  );

  // 15. Staff cannot list invitations.
  const staffListResponse = await request(invitationPath(organizationA), {
    cookie: staffSession.cookie,
  });

  check(
    "15. Staff cannot manage invitations",
    staffListResponse.status === 403,
  );

  // 16. Non-member cannot list invitations.
  const outsiderListResponse = await request(invitationPath(organizationA), {
    cookie: outsiderSession.cookie,
  });

  check(
    "16. Non-member cannot list invitations",
    outsiderListResponse.status === 403,
  );

  // 17. Staff cannot create invitations.
  const staffCreateResponse = await request(invitationPath(organizationA), {
    method: "POST",
    cookie: staffSession.cookie,
    csrf: staffSession.csrf,
    body: { email: `staff-created-${suffix}@example.com` },
  });

  check(
    "17. Staff cannot create invitations",
    staffCreateResponse.status === 403,
  );

  // 18. Non-member cannot create invitations.
  const outsiderCreateResponse = await request(invitationPath(organizationA), {
    method: "POST",
    cookie: outsiderSession.cookie,
    csrf: outsiderSession.csrf,
    body: { email: `outsider-created-${suffix}@example.com` },
  });

  check(
    "18. Non-member cannot create invitations",
    outsiderCreateResponse.status === 403,
  );

  // 19. Pending organization cannot create invitations.
  const pendingCreateResponse = await request(
    invitationPath(pendingOrganization),
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { email: `pending-${suffix}@example.com` },
    },
  );

  check(
    "19. Pending organization cannot create invitations",
    pendingCreateResponse.status === 403,
  );

  // 20. Malformed organization ID must be rejected.
  const malformedIdResponse = await request(invitationPath("not-a-uuid"), {
    cookie: ownerSession.cookie,
  });

  check(
    "20. Malformed organization ID is rejected",
    malformedIdResponse.status === 400,
  );

  console.log("\nALL PHASE 4 STAFF INVITATION TESTS PASSED\n");
}

async function cleanup() {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  if (organizations.length > 0) {
    // Remove invitation rows before their organization and inviter records.
    await pool.query(
      `DELETE FROM organization_invitations
       WHERE organization_id = ANY($1::UUID[])`,
      [organizations],
    );

    await pool.query(
      `DELETE FROM organization_members
       WHERE organization_id = ANY($1::UUID[])`,
      [organizations],
    );

    await pool.query(
      `DELETE FROM organizations
       WHERE id = ANY($1::UUID[])`,
      [organizations],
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
  await run();
} catch (error) {
  console.error("\nPHASE 4 STAFF INVITATION TEST FAILED:", error);
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error("Phase 4 staff invitation test cleanup failed:", error);
    process.exitCode = 1;
  }
}
