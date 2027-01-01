/**
 * Phase 4 Slice 5C staff invitation lifecycle integration tests.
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

  // Keep acceptance tests independent of the production rate-limit window.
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
  const email = `phase4-lifecycle-${label}-${suffix}@example.com`;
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
    [`Phase 4 Lifecycle ${label}`, email, passwordHash],
  );

  const user = {
    id: result.rows[0].id,
    email,
  };

  users.push(user);

  return user;
}

async function createOrganization(label) {
  const result = await pool.query(
    `INSERT INTO organizations (
       name,
       slug,
       category,
       timezone,
       approval_status
     )
     VALUES ($1, $2, 'Testing', 'Asia/Kolkata', 'APPROVED')
     RETURNING id`,
    [`Phase 4 Lifecycle ${label}`, `phase4-lifecycle-${suffix}-${label}`],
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

async function createInvitation(
  organizationId,
  email,
  { expired = false, revoked = false, accepted = false } = {},
) {
  const token = crypto.randomBytes(32).toString("hex");

  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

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

function invitationPath(organizationId, invitationId) {
  const collectionPath = `/api/v1/owner/organizations/${organizationId}/staff-invitations`;

  return invitationId ? `${collectionPath}/${invitationId}` : collectionPath;
}

async function run() {
  if (env.NODE_ENV !== "development") {
    throw new Error("These tests require NODE_ENV=development.");
  }

  console.log("\n=== PHASE 4 STAFF INVITATION LIFECYCLE TESTS ===\n");

  const owner = await createUser("owner");
  const staff = await createUser("staff");
  const outsider = await createUser("outsider");
  const invitee = await createUser("invitee");

  const organizationA = await createOrganization("a");
  const organizationB = await createOrganization("b");

  await addMembership(organizationA, owner.id, "OWNER");
  await addMembership(organizationB, owner.id, "OWNER");
  await addMembership(organizationA, staff.id, "STAFF");

  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const ownerSession = await login(owner);
  const staffSession = await login(staff);
  const outsiderSession = await login(outsider);
  const inviteeSession = await login(invitee);

  // ---------------------------------------------------------
  // 1. Revoke a pending invitation.
  // ---------------------------------------------------------

  const pendingInvitation = await createInvitation(
    organizationA,
    invitee.email,
  );

  const revokeResponse = await request(
    `${invitationPath(organizationA, pendingInvitation.id)}/revoke`,
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
    },
  );

  const revokeData = await revokeResponse.json();

  check(
    "1. Owner successfully revokes a pending invitation",
    revokeResponse.status === 200 &&
      revokeData.data?.invitation?.status === "REVOKED" &&
      Boolean(revokeData.data?.invitation?.revokedAt),
  );

  // ---------------------------------------------------------
  // 2. A revoked invitation token cannot be accepted.
  // ---------------------------------------------------------

  const revokedAcceptanceResponse = await request(
    "/api/v1/staff/invitations/accept",
    {
      method: "POST",
      cookie: inviteeSession.cookie,
      csrf: inviteeSession.csrf,
      body: { token: pendingInvitation.token },
    },
  );

  const revokedAcceptanceData = await revokedAcceptanceResponse.json();

  check(
    "2. Revoked invitation token cannot be accepted",
    revokedAcceptanceResponse.status === 410 &&
      revokedAcceptanceData.error?.code === "INVITATION_REVOKED",
  );

  // ---------------------------------------------------------
  // 3. Revoke an already revoked invitation.
  // ---------------------------------------------------------

  const revokeAgainResponse = await request(
    `${invitationPath(organizationA, pendingInvitation.id)}/revoke`,
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
    },
  );

  const revokeAgainData = await revokeAgainResponse.json();

  check(
    "3. Already revoked invitation cannot be revoked again",
    revokeAgainResponse.status === 409 &&
      revokeAgainData.error?.code === "INVITATION_ALREADY_REVOKED",
  );

  // ---------------------------------------------------------
  // 4. An expired invitation cannot be revoked.
  // ---------------------------------------------------------

  const expiredInvitation = await createInvitation(
    organizationA,
    invitee.email,
    { expired: true },
  );

  const revokeExpiredResponse = await request(
    `${invitationPath(organizationA, expiredInvitation.id)}/revoke`,
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
    },
  );

  const revokeExpiredData = await revokeExpiredResponse.json();

  check(
    "4. Expired invitation cannot be revoked",
    revokeExpiredResponse.status === 409 &&
      revokeExpiredData.error?.code === "INVITATION_EXPIRED",
  );

  // ---------------------------------------------------------
  // 5. Resend an expired invitation.
  // ---------------------------------------------------------

  const resendExpiredResponse = await request(
    `${invitationPath(organizationA, expiredInvitation.id)}/resend`,
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
    },
  );

  const resendExpiredData = await resendExpiredResponse.json();

  const expiredReplacement = resendExpiredData.data?.invitation;

  const expiredReplacementUrl = resendExpiredData.data?.developmentInviteUrl;

  check(
    "5. Owner can resend an expired invitation",
    resendExpiredResponse.status === 200 &&
      expiredReplacement?.status === "PENDING" &&
      expiredReplacement.id !== expiredInvitation.id &&
      Boolean(expiredReplacementUrl),
  );

  if (!expiredReplacement || !expiredReplacementUrl) {
    throw new Error("Expired invitation replacement data is missing.");
  }

  const expiredReplacementToken = new URL(
    expiredReplacementUrl,
  ).searchParams.get("token");

  const expiredReplacementRecord = await pool.query(
    `SELECT token_hash, expires_at
     FROM organization_invitations
     WHERE id = $1
       AND organization_id = $2`,
    [expiredReplacement.id, organizationA],
  );

  const expectedExpiredReplacementHash = crypto
    .createHash("sha256")
    .update(expiredReplacementToken)
    .digest("hex");

  const expiredReplacementValidity =
    new Date(expiredReplacementRecord.rows[0].expires_at).getTime() -
    Date.now();

  const sevenDaysInMs = 7 * 24 * 60 * 60 * 1000;

  check(
    "6. Replacement token is stored as SHA-256 hash",
    /^[a-f0-9]{64}$/.test(expiredReplacementToken) &&
      expiredReplacementRecord.rows[0].token_hash ===
        expectedExpiredReplacementHash &&
      expiredReplacementRecord.rows[0].token_hash !== expiredReplacementToken,
  );

  check(
    "7. Replacement invitation receives a new seven-day expiry",
    expiredReplacementValidity > sevenDaysInMs - 60_000 &&
      expiredReplacementValidity <= sevenDaysInMs + 60_000,
  );

  const expiredOldRecord = await pool.query(
    `SELECT revoked_at
     FROM organization_invitations
     WHERE id = $1`,
    [expiredInvitation.id],
  );

  check(
    "8. Previous expired invitation is invalidated during resend",
    expiredOldRecord.rows[0]?.revoked_at !== null,
  );

  const oldExpiredAcceptanceResponse = await request(
    "/api/v1/staff/invitations/accept",
    {
      method: "POST",
      cookie: inviteeSession.cookie,
      csrf: inviteeSession.csrf,
      body: { token: expiredInvitation.token },
    },
  );

  const oldExpiredAcceptanceData = await oldExpiredAcceptanceResponse.json();

  check(
    "9. Old expired invitation token remains unusable",
    oldExpiredAcceptanceResponse.status === 410 &&
      oldExpiredAcceptanceData.error?.code === "INVITATION_REVOKED",
  );

  // ---------------------------------------------------------
  // 6. A pending invitation cannot be resent.
  // ---------------------------------------------------------

  const resendPendingResponse = await request(
    `${invitationPath(organizationA, expiredReplacement.id)}/resend`,
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
    },
  );

  const resendPendingData = await resendPendingResponse.json();

  check(
    "10. Pending invitation cannot be resent",
    resendPendingResponse.status === 409 &&
      resendPendingData.error?.code === "INVITATION_STILL_PENDING",
  );

  // ---------------------------------------------------------
  // 7. Revoke and resend a revoked invitation.
  // ---------------------------------------------------------

  const revokeReplacementResponse = await request(
    `${invitationPath(organizationA, expiredReplacement.id)}/revoke`,
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
    },
  );

  check(
    "11. Replacement invitation can be revoked",
    revokeReplacementResponse.status === 200,
  );

  const resendRevokedResponse = await request(
    `${invitationPath(organizationA, expiredReplacement.id)}/resend`,
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
    },
  );

  const resendRevokedData = await resendRevokedResponse.json();

  const revokedReplacement = resendRevokedData.data?.invitation;

  const revokedReplacementUrl = resendRevokedData.data?.developmentInviteUrl;

  check(
    "12. Owner can resend a revoked invitation",
    resendRevokedResponse.status === 200 &&
      revokedReplacement?.status === "PENDING" &&
      revokedReplacement.id !== expiredReplacement.id &&
      Boolean(revokedReplacementUrl),
  );

  if (!revokedReplacement || !revokedReplacementUrl) {
    throw new Error("Revoked invitation replacement data is missing.");
  }

  const revokedReplacementToken = new URL(
    revokedReplacementUrl,
  ).searchParams.get("token");

  const revokedReplacementRecord = await pool.query(
    `SELECT token_hash, expires_at
     FROM organization_invitations
     WHERE id = $1
       AND organization_id = $2`,
    [revokedReplacement.id, organizationA],
  );

  const expectedRevokedReplacementHash = crypto
    .createHash("sha256")
    .update(revokedReplacementToken)
    .digest("hex");

  check(
    "13. Resending generates a different secure token",
    revokedReplacementToken !== expiredReplacementToken &&
      /^[a-f0-9]{64}$/.test(revokedReplacementToken) &&
      revokedReplacementRecord.rows[0].token_hash ===
        expectedRevokedReplacementHash,
  );

  const oldRevokedAcceptanceResponse = await request(
    "/api/v1/staff/invitations/accept",
    {
      method: "POST",
      cookie: inviteeSession.cookie,
      csrf: inviteeSession.csrf,
      body: { token: expiredReplacementToken },
    },
  );

  const oldRevokedAcceptanceData = await oldRevokedAcceptanceResponse.json();

  check(
    "14. Old token cannot be used after a revoked invitation is resent",
    oldRevokedAcceptanceResponse.status === 410 &&
      oldRevokedAcceptanceData.error?.code === "INVITATION_REVOKED",
  );

  // ---------------------------------------------------------
  // 8. Accept the new invitation, then reject further changes.
  // ---------------------------------------------------------

  const newAcceptanceResponse = await request(
    "/api/v1/staff/invitations/accept",
    {
      method: "POST",
      cookie: inviteeSession.cookie,
      csrf: inviteeSession.csrf,
      body: { token: revokedReplacementToken },
    },
  );

  const newAcceptanceData = await newAcceptanceResponse.json();

  check(
    "15. New replacement token can be accepted",
    newAcceptanceResponse.status === 200 &&
      newAcceptanceData.data?.membership?.role === "STAFF" &&
      newAcceptanceData.data?.membership?.status === "ACTIVE",
  );

  const revokeAcceptedResponse = await request(
    `${invitationPath(organizationA, revokedReplacement.id)}/revoke`,
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
    },
  );

  const revokeAcceptedData = await revokeAcceptedResponse.json();

  check(
    "16. Accepted invitation cannot be revoked",
    revokeAcceptedResponse.status === 409 &&
      revokeAcceptedData.error?.code === "INVITATION_ALREADY_ACCEPTED",
  );

  const resendAcceptedResponse = await request(
    `${invitationPath(organizationA, revokedReplacement.id)}/resend`,
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
    },
  );

  const resendAcceptedData = await resendAcceptedResponse.json();

  check(
    "17. Accepted invitation cannot be resent",
    resendAcceptedResponse.status === 409 &&
      resendAcceptedData.error?.code === "INVITATION_ALREADY_ACCEPTED",
  );

  // ---------------------------------------------------------
  // 9. Organization isolation.
  // ---------------------------------------------------------

  const crossOrganizationInvitation = await createInvitation(
    organizationB,
    `cross-org-${suffix}@example.com`,
  );

  const crossOrganizationResponse = await request(
    `${invitationPath(organizationA, crossOrganizationInvitation.id)}/revoke`,
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
    },
  );

  check(
    "18. Invitation from another organization cannot be accessed",
    crossOrganizationResponse.status === 404,
  );

  // ---------------------------------------------------------
  // 10. Role-based authorization.
  // ---------------------------------------------------------

  const authorizationInvitation = await createInvitation(
    organizationA,
    `authorization-${suffix}@example.com`,
  );

  const staffRevokeResponse = await request(
    `${invitationPath(organizationA, authorizationInvitation.id)}/revoke`,
    {
      method: "PATCH",
      cookie: staffSession.cookie,
      csrf: staffSession.csrf,
    },
  );

  check(
    "19. Staff cannot revoke invitations",
    staffRevokeResponse.status === 403,
  );

  const staffResendResponse = await request(
    `${invitationPath(organizationA, authorizationInvitation.id)}/resend`,
    {
      method: "POST",
      cookie: staffSession.cookie,
      csrf: staffSession.csrf,
    },
  );

  check(
    "20. Staff cannot resend invitations",
    staffResendResponse.status === 403,
  );

  const outsiderRevokeResponse = await request(
    `${invitationPath(organizationA, authorizationInvitation.id)}/revoke`,
    {
      method: "PATCH",
      cookie: outsiderSession.cookie,
      csrf: outsiderSession.csrf,
    },
  );

  check(
    "21. Non-member cannot revoke invitations",
    outsiderRevokeResponse.status === 403,
  );

  // ---------------------------------------------------------
  // 11. Invalid invitation ID.
  // ---------------------------------------------------------

  const invalidIdResponse = await request(
    `${invitationPath(organizationA, "not-a-uuid")}/revoke`,
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
    },
  );

  const invalidIdData = await invalidIdResponse.json();

  check(
    "22. Invalid invitation ID is rejected",
    invalidIdResponse.status === 400 &&
      invalidIdData.error?.code === "INVALID_INVITATION_ID",
  );

  console.log("\nALL PHASE 4 STAFF INVITATION LIFECYCLE TESTS PASSED\n");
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
  console.error("\nPHASE 4 STAFF INVITATION LIFECYCLE TEST FAILED:", error);

  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error("Phase 4 staff invitation lifecycle cleanup failed:", error);

    process.exitCode = 1;
  }
}
