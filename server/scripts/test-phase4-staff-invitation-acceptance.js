/**
 * Phase 4 Slice 5B staff invitation acceptance integration tests.
 *
 * Run only against the local development database.
 * Temporary test records are removed during cleanup.
 */

import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";

import { invitationAcceptanceLimiter } from "../src/middleware/rate-limit.middleware.js";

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

  // Keep acceptance integration tests independent of the production
  // rate-limit window. This does not change the configured production limit.
  if (path === "/api/v1/staff/invitations/accept") {
    invitationAcceptanceLimiter.resetKey("127.0.0.1");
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
  const email = `phase4-accept-${label}-${suffix}@example.com`;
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
    [`Phase 4 Acceptance ${label}`, email, passwordHash],
  );

  const user = {
    id: result.rows[0].id,
    email,
  };

  users.push(user);
  return user;
}

async function createOrganization(label, approvalStatus = "APPROVED") {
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
    [
      `Phase 4 Acceptance ${label}`,
      `phase4-accept-${suffix}-${label}`,
      approvalStatus,
    ],
  );

  organizations.push(result.rows[0].id);
  return result.rows[0].id;
}

async function addMembership(
  organizationId,
  userId,
  role = "STAFF",
  status = "ACTIVE",
) {
  await pool.query(
    `INSERT INTO organization_members (
       organization_id,
       user_id,
       role,
       membership_status
     )
     VALUES ($1, $2, $3, $4)`,
    [organizationId, userId, role, status],
  );
}

async function createInvitation(organizationId, email, options = {}) {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  const { expired = false, revoked = false, accepted = false } = options;

  const result = await pool.query(
    `INSERT INTO organization_invitations (
       organization_id,
       email,
       role,
       token_hash,
       expires_at,
       created_at,
       accepted_at,
       revoked_at,
       invited_by_user_id
     )
     VALUES (
       $1,
       $2,
       'STAFF',
       $3,
       CASE
         WHEN $4 THEN NOW() - INTERVAL '1 day'
         ELSE NOW() + INTERVAL '7 days'
       END,
       CASE
         WHEN $4 THEN NOW() - INTERVAL '8 days'
         ELSE NOW()
       END,
       CASE WHEN $5 THEN NOW() ELSE NULL END,
       CASE WHEN $6 THEN NOW() ELSE NULL END,
       $7
     )
     RETURNING id`,
    [organizationId, email, tokenHash, expired, accepted, revoked, users[0].id],
  );

  return {
    id: result.rows[0].id,
    token,
  };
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
    throw new Error("These tests require NODE_ENV=development.");
  }

  console.log("\n=== PHASE 4 STAFF INVITATION ACCEPTANCE TESTS ===\n");

  const owner = await createUser("owner");
  const invitee = await createUser("invitee");
  const wrongUser = await createUser("wrong-email");
  const removedUser = await createUser("removed-member");
  const activeUser = await createUser("active-member");

  const organization = await createOrganization("approved");
  const pendingOrganization = await createOrganization(
    "pending",
    "PENDING_APPROVAL",
  );

  await addMembership(organization, owner.id, "OWNER");
  await addMembership(organization, removedUser.id, "STAFF", "REMOVED");
  await addMembership(organization, activeUser.id, "STAFF", "ACTIVE");

  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const inviteeSession = await login(invitee);
  const wrongUserSession = await login(wrongUser);
  const removedUserSession = await login(removedUser);
  const activeUserSession = await login(activeUser);

  const acceptPath = "/api/v1/staff/invitations/accept";

  // 1. Unauthenticated acceptance is rejected.
  // Initialize an anonymous session and valid CSRF token first.
  // Do not log in: requireAuth must reject the request with 401.
  const anonymousCsrfResponse = await request("/api/v1/auth/csrf-token");

  const anonymousCsrfData = await anonymousCsrfResponse.json();

  check(
    "1. Anonymous CSRF session initialized",
    anonymousCsrfResponse.status === 200 &&
      Boolean(anonymousCsrfData.data?.csrfToken),
  );

  const unauthenticatedResponse = await request(acceptPath, {
    method: "POST",
    cookie: getSessionCookie(anonymousCsrfResponse),
    csrf: anonymousCsrfData.data.csrfToken,
    body: { token: "a".repeat(64) },
  });

  check(
    "2. Unauthenticated acceptance is rejected",
    unauthenticatedResponse.status === 401,
  );

  // 2. Malformed token is rejected.
  const malformedResponse = await request(acceptPath, {
    method: "POST",
    cookie: inviteeSession.cookie,
    csrf: inviteeSession.csrf,
    body: { token: "invalid-token" },
  });

  check("2. Malformed token is rejected", malformedResponse.status === 400);

  // 3. Unsupported fields are rejected.
  const unsupportedResponse = await request(acceptPath, {
    method: "POST",
    cookie: inviteeSession.cookie,
    csrf: inviteeSession.csrf,
    body: {
      token: "a".repeat(64),
      organizationId: organization,
    },
  });

  check(
    "3. Unsupported request fields are rejected",
    unsupportedResponse.status === 400,
  );

  // Prepare invitation tokens for the remaining tests.
  const validInvitation = await createInvitation(organization, invitee.email);

  const expiredInvitation = await createInvitation(
    organization,
    wrongUser.email,
    { expired: true },
  );

  const revokedInvitation = await createInvitation(
    organization,
    wrongUser.email,
    { revoked: true },
  );

  const acceptedInvitation = await createInvitation(
    organization,
    wrongUser.email,
    { accepted: true },
  );

  const pendingInvitation = await createInvitation(
    pendingOrganization,
    wrongUser.email,
  );

  const removedInvitation = await createInvitation(
    organization,
    removedUser.email,
  );

  const activeInvitation = await createInvitation(
    organization,
    activeUser.email,
  );

  // 4. Wrong account email is rejected.
  const wrongEmailResponse = await request(acceptPath, {
    method: "POST",
    cookie: wrongUserSession.cookie,
    csrf: wrongUserSession.csrf,
    body: { token: validInvitation.token },
  });

  const wrongEmailData = await wrongEmailResponse.json();

  check(
    "4. Invitation cannot be accepted by a different email account",
    wrongEmailResponse.status === 403 &&
      wrongEmailData.error?.code === "INVITATION_EMAIL_MISMATCH",
  );

  // 5. Expired invitation is rejected.
  const expiredResponse = await request(acceptPath, {
    method: "POST",
    cookie: wrongUserSession.cookie,
    csrf: wrongUserSession.csrf,
    body: { token: expiredInvitation.token },
  });

  const expiredData = await expiredResponse.json();

  check(
    "5. Expired invitation is rejected",
    expiredResponse.status === 410 &&
      expiredData.error?.code === "INVITATION_EXPIRED",
  );

  // 6. Revoked invitation is rejected.
  const revokedResponse = await request(acceptPath, {
    method: "POST",
    cookie: wrongUserSession.cookie,
    csrf: wrongUserSession.csrf,
    body: { token: revokedInvitation.token },
  });

  const revokedData = await revokedResponse.json();

  check(
    "6. Revoked invitation is rejected",
    revokedResponse.status === 410 &&
      revokedData.error?.code === "INVITATION_REVOKED",
  );

  // 7. Previously accepted invitation is rejected.
  const acceptedResponse = await request(acceptPath, {
    method: "POST",
    cookie: wrongUserSession.cookie,
    csrf: wrongUserSession.csrf,
    body: { token: acceptedInvitation.token },
  });

  const acceptedData = await acceptedResponse.json();

  check(
    "7. Previously accepted invitation cannot be reused",
    acceptedResponse.status === 409 &&
      acceptedData.error?.code === "INVITATION_ALREADY_ACCEPTED",
  );

  // 8. Pending organization cannot accept staff invitations.
  const pendingResponse = await request(acceptPath, {
    method: "POST",
    cookie: wrongUserSession.cookie,
    csrf: wrongUserSession.csrf,
    body: { token: pendingInvitation.token },
  });

  const pendingData = await pendingResponse.json();

  check(
    "8. Invitation for a pending organization is rejected",
    pendingResponse.status === 403 &&
      pendingData.error?.code === "ORGANIZATION_NOT_APPROVED",
  );

  // 9. Valid invitation creates an active STAFF membership.
  const validResponse = await request(acceptPath, {
    method: "POST",
    cookie: inviteeSession.cookie,
    csrf: inviteeSession.csrf,
    body: { token: validInvitation.token },
  });

  const validData = await validResponse.json();

  check(
    "9. Valid invitation creates an active STAFF membership",
    validResponse.status === 200 &&
      validData.data?.membership?.role === "STAFF" &&
      validData.data?.membership?.status === "ACTIVE" &&
      validData.data?.organization?.id === organization,
  );

  // Verify accepted_at was saved.
  const acceptedRecord = await pool.query(
    `SELECT accepted_at
     FROM organization_invitations
     WHERE id = $1`,
    [validInvitation.id],
  );

  check(
    "10. Successful acceptance marks invitation as accepted",
    acceptedRecord.rows[0]?.accepted_at !== null,
  );

  // 11. Reusing a successfully accepted token is rejected.
  const reuseResponse = await request(acceptPath, {
    method: "POST",
    cookie: inviteeSession.cookie,
    csrf: inviteeSession.csrf,
    body: { token: validInvitation.token },
  });

  const reuseData = await reuseResponse.json();

  check(
    "11. Successfully accepted token cannot be reused",
    reuseResponse.status === 409 &&
      reuseData.error?.code === "INVITATION_ALREADY_ACCEPTED",
  );

  // 12. Removed membership is reactivated, not duplicated.
  const removedResponse = await request(acceptPath, {
    method: "POST",
    cookie: removedUserSession.cookie,
    csrf: removedUserSession.csrf,
    body: { token: removedInvitation.token },
  });

  const removedData = await removedResponse.json();

  const membershipCount = await pool.query(
    `SELECT COUNT(*)::INTEGER AS count
     FROM organization_members
     WHERE organization_id = $1
       AND user_id = $2`,
    [organization, removedUser.id],
    );


  check(
    "12. Removed membership is reactivated without duplication",
    removedResponse.status === 200 &&
      removedData.data?.membership?.status === "ACTIVE" &&
      membershipCount.rows[0].count === 1,
  );

  // 13. Existing active membership is not duplicated.
  const activeResponse = await request(acceptPath, {
    method: "POST",
    cookie: activeUserSession.cookie,
    csrf: activeUserSession.csrf,
    body: { token: activeInvitation.token },
  });

  const activeData = await activeResponse.json();

  check(
    "13. Existing active membership is rejected",
    activeResponse.status === 409 &&
      activeData.error?.code === "USER_ALREADY_ORGANIZATION_MEMBER",
  );

  console.log("\nALL PHASE 4 STAFF INVITATION ACCEPTANCE TESTS PASSED\n");
}

async function cleanup() {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  if (organizations.length > 0) {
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
  console.error("\nPHASE 4 STAFF INVITATION ACCEPTANCE TEST FAILED:", error);
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error("Phase 4 staff invitation acceptance cleanup failed:", error);
    process.exitCode = 1;
  }
}
