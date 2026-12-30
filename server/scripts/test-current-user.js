/**
 * Current-user HTTP integration tests.
 *
 * Tests the real Express application and PostgreSQL session store.
 * Uses existing demo accounts. Does not modify database records.
 */

import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";

const SESSION_COOKIE_NAME = "queueless.sid";

const DEMO_ACCOUNTS = [
  {
    email: "owner@demo.queueless.local",
    password: env.SEED_OWNER_PASSWORD,
    expectedRole: "OWNER",
  },
  {
    email: "staff@demo.queueless.local",
    password: env.SEED_STAFF_PASSWORD,
    expectedRole: "STAFF",
  },
  {
    email: "customer@demo.queueless.local",
    password: env.SEED_CUSTOMER_PASSWORD,
    expectedRole: null,
  },
];

let server;
let baseUrl;

function assertTest(name, condition) {
  if (!condition) {
    throw new Error(`FAILED: ${name}`);
  }

  console.log(`${name}: PASSED`);
}

async function startServer() {
  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

function extractSessionCookie(response) {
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

async function loginAndGetCurrentUser(account) {
  // Obtain an anonymous session and its CSRF token.
  const csrfResponse = await request("/api/v1/auth/csrf-token");
  const csrfData = await csrfResponse.json();

  if (csrfResponse.status !== 200) {
    throw new Error(`CSRF initialization failed for ${account.email}.`);
  }

  const anonymousCookie = extractSessionCookie(csrfResponse);
  const csrfToken = csrfData.data?.csrfToken;

  if (!csrfToken) {
    throw new Error("CSRF token missing.");
  }

  // Authenticate using the anonymous session.
  const loginResponse = await request("/api/v1/auth/login", {
    method: "POST",
    cookie: anonymousCookie,
    csrfToken,
    body: {
      email: account.email,
      password: account.password,
    },
  });

  const loginData = await loginResponse.json();

  if (loginResponse.status !== 200 || loginData.success !== true) {
    throw new Error(`Login failed for ${account.email}.`);
  }

  // Login regenerates the session. Use the new cookie.
  const authenticatedCookie = extractSessionCookie(loginResponse);

  // Retrieve the authenticated user's profile.
  const currentUserResponse = await request("/api/v1/auth/me", {
    cookie: authenticatedCookie,
  });

  const currentUserData = await currentUserResponse.json();

  return {
    response: currentUserResponse,
    data: currentUserData,
    cookie: authenticatedCookie,
  };
}

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("Current-user tests cannot run in production.");
  }

  for (const account of DEMO_ACCOUNTS) {
    if (typeof account.password !== "string" || account.password.length < 12) {
      throw new Error(
        `Missing or invalid seed password configuration for ${account.email}.`,
      );
    }
  }

  console.log("\n=== CURRENT USER HTTP INTEGRATION TESTS ===\n");

  await startServer();

  // TEST 1: Unauthenticated access must be rejected.
  const unauthenticatedResponse = await request("/api/v1/auth/me");

  assertTest(
    "1. Unauthenticated request rejected",
    unauthenticatedResponse.status === 401,
  );

  // TEST 2: OWNER receives the correct membership.
  const ownerResult = await loginAndGetCurrentUser(DEMO_ACCOUNTS[0]);

  const ownerMemberships = ownerResult.data.data?.memberships;

  assertTest(
    "2. Owner current-user response",
    ownerResult.response.status === 200 &&
      ownerResult.data.success === true &&
      ownerResult.data.data?.user?.email === DEMO_ACCOUNTS[0].email &&
      Array.isArray(ownerMemberships) &&
      ownerMemberships.length === 1 &&
      ownerMemberships[0].role === "OWNER" &&
      ownerMemberships[0].membershipStatus === "ACTIVE" &&
      ownerMemberships[0].organizationName === "QueueLess Demo Clinic" &&
      ownerMemberships[0].organizationSlug === "queueless-demo-clinic" &&
      ownerMemberships[0].organizationApprovalStatus === "APPROVED",
  );

  // TEST 3: STAFF receives the correct membership.
  const staffResult = await loginAndGetCurrentUser(DEMO_ACCOUNTS[1]);

  const staffMemberships = staffResult.data.data?.memberships;

  assertTest(
    "3. Staff current-user response",
    staffResult.response.status === 200 &&
      staffResult.data.success === true &&
      staffResult.data.data?.user?.email === DEMO_ACCOUNTS[1].email &&
      Array.isArray(staffMemberships) &&
      staffMemberships.length === 1 &&
      staffMemberships[0].role === "STAFF" &&
      staffMemberships[0].membershipStatus === "ACTIVE" &&
      staffMemberships[0].organizationSlug === "queueless-demo-clinic",
  );

  // TEST 4: CUSTOMER receives all and only their active memberships.
  const customerResult = await loginAndGetCurrentUser(DEMO_ACCOUNTS[2]);

  const customerMemberships = customerResult.data.data?.memberships;

  // Read the expected memberships directly from the database.
  const expectedCustomerMembershipsResult = await pool.query(
    `SELECT
       o.id AS organization_id,
       o.name AS organization_name,
       o.slug AS organization_slug,
       o.category AS organization_category,
       o.approval_status AS organization_approval_status,
       om.role,
       om.membership_status
     FROM organization_members om
     INNER JOIN organizations o
       ON o.id = om.organization_id
     WHERE om.user_id = (
       SELECT id FROM users WHERE email = $1
     )
       AND om.membership_status = 'ACTIVE'
     ORDER BY om.created_at ASC`,
    [DEMO_ACCOUNTS[2].email],
  );

  const expectedCustomerMemberships =
    expectedCustomerMembershipsResult.rows.map((membership) => ({
      organizationId: membership.organization_id,
      organizationName: membership.organization_name,
      organizationSlug: membership.organization_slug,
      organizationCategory: membership.organization_category,
      organizationApprovalStatus: membership.organization_approval_status,
      role: membership.role,
      membershipStatus: membership.membership_status,
    }));

  assertTest(
    "4. Customer receives all and only their active memberships",
    customerResult.response.status === 200 &&
      customerResult.data.success === true &&
      customerResult.data.data?.user?.email === DEMO_ACCOUNTS[2].email &&
      Array.isArray(customerMemberships) &&
      JSON.stringify(customerMemberships) ===
        JSON.stringify(expectedCustomerMemberships),
  );

  // TEST 5: Query parameters cannot change the authenticated identity.
  const crossUserAttempt = await request(
    `/api/v1/auth/me?userId=${encodeURIComponent(
      ownerResult.data.data.user.id,
    )}`,
    {
      cookie: customerResult.cookie,
    },
  );

  const crossUserData = await crossUserAttempt.json();

  assertTest(
    "5. Query parameter cannot access another user's data",
    crossUserAttempt.status === 200 &&
      crossUserData.data?.user?.email === DEMO_ACCOUNTS[2].email &&
      Array.isArray(crossUserData.data?.memberships) &&
      JSON.stringify(crossUserData.data.memberships) ===
        JSON.stringify(customerMemberships),
  );

  // TEST 6: User response contains only approved public fields.
  const userKeys = Object.keys(ownerResult.data.data.user).sort();

  assertTest(
    "6. User response contains only safe fields",
    JSON.stringify(userKeys) === JSON.stringify(["email", "fullName", "id"]),
  );

  // TEST 7: Membership response contains only approved fields.
  const membershipKeys = Object.keys(ownerMemberships[0]).sort();

  const expectedMembershipKeys = [
    "organizationApprovalStatus",
    "organizationCategory",
    "organizationId",
    "organizationName",
    "organizationSlug",
    "membershipStatus",
    "role",
  ].sort();

  assertTest(
    "7. Membership response contains only approved fields",
    JSON.stringify(membershipKeys) === JSON.stringify(expectedMembershipKeys),
  );

  // TEST 8: No password or session internals are exposed.
  const serializedResponse = JSON.stringify(ownerResult.data);

  const sensitiveFields = [
    "password_hash",
    "passwordHash",
    "sessionID",
    "sessionId",
    "cookie",
    "csrfToken",
  ];

  assertTest(
    "8. Password and session internals are not exposed",
    sensitiveFields.every((field) => !serializedResponse.includes(field)),
  );

  console.log("\nALL CURRENT USER INTEGRATION TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nCURRENT USER TEST FAILED:", error.message);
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

  await pool.end();
}
