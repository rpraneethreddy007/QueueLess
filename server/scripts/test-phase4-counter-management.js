/**
 * Phase 4 Slice 4 — Counter management integration tests.
 *
 * Run only against the local development database.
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

async function request(path, { method = "GET", cookie, csrf, body } = {}) {
  const headers = {};

  if (cookie) headers.Cookie = cookie;
  if (csrf) headers["X-CSRF-Token"] = csrf;

  const options = { method, headers };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  return fetch(`${baseUrl}${path}`, options);
}

function sessionCookie(response) {
  const value = response.headers
    .getSetCookie()
    .find((item) => item.startsWith(`${cookieName}=`));

  if (!value) {
    throw new Error("Session cookie missing.");
  }

  return value.split(";")[0];
}

async function createUser(label) {
  const email = `phase4-counter-${label}-${suffix}@example.com`;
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
    [`Phase 4 Counter ${label}`, email, passwordHash],
  );

  const user = {
    id: result.rows[0].id,
    email,
  };

  users.push(user);

  return user;
}

async function createOrganization(label) {
  const slug = `phase4-counter-${suffix}-${label}`;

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
    [`Phase 4 Counter ${label}`, slug],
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
    cookie: sessionCookie(csrfResponse),
    csrf: csrfData.data.csrfToken,
    body: {
      email: user.email,
      password,
    },
  });

  const data = await response.json();

  check(`${user.email}: login succeeded`, response.status === 200);

  return {
    cookie: sessionCookie(response),
    csrf: data.data.csrfToken,
  };
}

function serviceBody(name) {
  return {
    name,
    description: "Counter management test service",
    tokenPrefix: "CNT",
    baseDurationMinutes: 15,
    maxQueueCapacity: 30,
    allowCustomerCancel: true,
    publicDisplayEnabled: true,
    estimateEnabled: true,
    customerInstructions: null,
  };
}

async function createService(organizationId, session, name) {
  const response = await request(
    `/api/v1/owner/organizations/${organizationId}/services`,
    {
      method: "POST",
      cookie: session.cookie,
      csrf: session.csrf,
      body: serviceBody(name),
    },
  );

  const data = await response.json();

  if (response.status !== 201 || !data.data?.service?.id) {
    throw new Error(
      `Service setup failed: ${response.status} ${JSON.stringify(data)}`,
    );
  }

  return data.data.service.id;
}

async function run() {
  if (env.NODE_ENV === "production") {
    throw new Error("Cannot run counter tests in production.");
  }

  console.log("\n=== PHASE 4 COUNTER MANAGEMENT TESTS ===\n");

  const owner = await createUser("owner");
  const staffA = await createUser("staff-a");
  const staffA2 = await createUser("staff-a2");
  const staffB = await createUser("staff-b");
  const outsider = await createUser("outsider");

  const organizationA = await createOrganization("a");
  const organizationB = await createOrganization("b");

  await addMembership(organizationA, owner.id, "OWNER");
  await addMembership(organizationA, staffA.id, "STAFF");
  await addMembership(organizationA, staffA2.id, "STAFF");

  await addMembership(organizationB, owner.id, "OWNER");
  await addMembership(organizationB, staffB.id, "STAFF");

  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const ownerSession = await login(owner);
  const staffSession = await login(staffA);
  const outsiderSession = await login(outsider);

  const serviceA = await createService(
    organizationA,
    ownerSession,
    "Counter Test Service A",
  );

  const serviceB = await createService(
    organizationB,
    ownerSession,
    "Counter Test Service B",
  );

  const collectionPath = (organizationId, serviceId) =>
    `/api/v1/owner/organizations/${organizationId}/services/${serviceId}/counters`;

  const counterPath = (organizationId, serviceId, counterId) =>
    `${collectionPath(organizationId, serviceId)}/${counterId}`;

  const statusPath = (organizationId, serviceId, counterId) =>
    `${counterPath(organizationId, serviceId, counterId)}/status`;

  // 1. Create an unassigned counter.
  const createResponse = await request(
    collectionPath(organizationA, serviceA),
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { name: "Counter One" },
    },
  );

  const createData = await createResponse.json();
  const counterId = createData.data?.counter?.id;

  check(
    "1. Owner creates an unassigned counter",
    createResponse.status === 201 &&
      Boolean(counterId) &&
      createData.data.counter.isActive === true &&
      createData.data.counter.assignedStaffUserId === null,
  );

  if (!counterId) {
    throw new Error("Counter ID was not returned.");
  }

  // 2. List counters and eligible staff.
  const listResponse = await request(collectionPath(organizationA, serviceA), {
    cookie: ownerSession.cookie,
  });

  const listData = await listResponse.json();

  check(
    "2. Owner lists counters and available staff",
    listResponse.status === 200 &&
      listData.data.counters.length === 1 &&
      listData.data.availableStaff.length === 2,
  );

  // 3. Create an assigned counter.
  const assignedCreateResponse = await request(
    collectionPath(organizationA, serviceA),
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: {
        name: "Counter Two",
        assignedStaffUserId: staffA.id,
      },
    },
  );

  const assignedCreateData = await assignedCreateResponse.json();
  const assignedCounterId = assignedCreateData.data?.counter?.id;

  check(
    "3. Owner creates a counter assigned to active organization staff",
    assignedCreateResponse.status === 201 &&
      assignedCreateData.data.counter.assignedStaffUserId === staffA.id,
  );

  if (!assignedCounterId) {
    throw new Error("Assigned counter ID was not returned.");
  }

  // 4. A staff member may be assigned to multiple counters.
  const secondAssignedResponse = await request(
    collectionPath(organizationA, serviceA),
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: {
        name: "Counter Three",
        assignedStaffUserId: staffA.id,
      },
    },
  );

  const secondAssignedData = await secondAssignedResponse.json();

  check(
    "4. One staff member can be assigned to multiple counters",
    secondAssignedResponse.status === 201 &&
      secondAssignedData.data.counter.assignedStaffUserId === staffA.id,
  );

  // 5. Reject an organization owner as assigned STAFF.
  const ownerAssignmentResponse = await request(
    collectionPath(organizationA, serviceA),
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: {
        name: "Invalid Owner Assignment",
        assignedStaffUserId: owner.id,
      },
    },
  );

  check(
    "5. Organization owner cannot be assigned as STAFF",
    ownerAssignmentResponse.status === 422,
  );

  // 6. Reject staff from another organization.
  const crossOrgStaffResponse = await request(
    collectionPath(organizationA, serviceA),
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: {
        name: "Invalid Cross Organization Assignment",
        assignedStaffUserId: staffB.id,
      },
    },
  );

  check(
    "6. Staff from another organization cannot be assigned",
    crossOrgStaffResponse.status === 422,
  );

  // 7. Reject invalid counter names.
  const invalidNameResponse = await request(
    collectionPath(organizationA, serviceA),
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { name: "   " },
    },
  );

  check(
    "7. Empty counter name is rejected",
    invalidNameResponse.status === 400,
  );

  // 8. Reject a name longer than the database column.
  const longNameResponse = await request(
    collectionPath(organizationA, serviceA),
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { name: "A".repeat(81) },
    },
  );

  check(
    "8. Counter name over 80 characters is rejected",
    longNameResponse.status === 400,
  );

  // 9. Reject malformed staff UUID.
  const malformedStaffResponse = await request(
    collectionPath(organizationA, serviceA),
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: {
        name: "Invalid Staff UUID",
        assignedStaffUserId: "not-a-uuid",
      },
    },
  );

  check(
    "9. Malformed staff ID is rejected",
    malformedStaffResponse.status === 400,
  );

  // 10. Update counter name.
  const renameResponse = await request(
    counterPath(organizationA, serviceA, counterId),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { name: "Reception Counter" },
    },
  );

  const renameData = await renameResponse.json();

  check(
    "10. Owner updates counter name",
    renameResponse.status === 200 &&
      renameData.data.counter.name === "Reception Counter",
  );

  // 11. Assign another eligible staff member.
  const assignmentResponse = await request(
    counterPath(organizationA, serviceA, counterId),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { assignedStaffUserId: staffA2.id },
    },
  );

  const assignmentData = await assignmentResponse.json();

  check(
    "11. Owner assigns another active organization staff member",
    assignmentResponse.status === 200 &&
      assignmentData.data.counter.assignedStaffUserId === staffA2.id,
  );

  // 12. Unassign staff.
  const unassignResponse = await request(
    counterPath(organizationA, serviceA, counterId),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { assignedStaffUserId: null },
    },
  );

  const unassignData = await unassignResponse.json();

  check(
    "12. Owner can unassign staff from a counter",
    unassignResponse.status === 200 &&
      unassignData.data.counter.assignedStaffUserId === null,
  );

  // 13. Reject unsupported fields.
  const unsupportedFieldResponse = await request(
    counterPath(organizationA, serviceA, counterId),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { isActive: false },
    },
  );

  check(
    "13. Counter status cannot be changed through the profile endpoint",
    unsupportedFieldResponse.status === 400,
  );

  // 14. Deactivate counter.
  const deactivateResponse = await request(
    statusPath(organizationA, serviceA, counterId),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { isActive: false },
    },
  );

  const deactivateData = await deactivateResponse.json();

  check(
    "14. Owner deactivates a counter without an active ticket",
    deactivateResponse.status === 200 &&
      deactivateData.data.counter.isActive === false,
  );

  // 15. Reactivate counter.
  const activateResponse = await request(
    statusPath(organizationA, serviceA, counterId),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { isActive: true },
    },
  );

  const activateData = await activateResponse.json();

  check(
    "15. Owner reactivates a counter",
    activateResponse.status === 200 &&
      activateData.data.counter.isActive === true,
  );

  // 16. Reject invalid status payload.
  const invalidStatusResponse = await request(
    statusPath(organizationA, serviceA, counterId),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { isActive: "false" },
    },
  );

  check(
    "16. Non-boolean counter status is rejected",
    invalidStatusResponse.status === 400,
  );

  // 17. Staff cannot manage counters.
  const staffResponse = await request(collectionPath(organizationA, serviceA), {
    cookie: staffSession.cookie,
  });

  check(
    "17. Staff cannot list owner counter configuration",
    staffResponse.status === 403,
  );

  // 18. Non-member cannot manage counters.
  const outsiderResponse = await request(
    collectionPath(organizationA, serviceA),
    { cookie: outsiderSession.cookie },
  );

  check("18. Non-member cannot list counters", outsiderResponse.status === 403);

  // 19. Cross-organization service ID must not expose counters.
  const crossOrgServiceResponse = await request(
    collectionPath(organizationA, serviceB),
    { cookie: ownerSession.cookie },
  );

  check(
    "19. Cross-organization service ID returns 404",
    crossOrgServiceResponse.status === 404,
  );

  // 20. Cross-organization counter ID must not be accessible.
  const counterInOrganizationBResponse = await request(
    collectionPath(organizationB, serviceB),
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { name: "Organization B Counter" },
    },
  );

  const counterInOrganizationBData =
    await counterInOrganizationBResponse.json();

  const counterInOrganizationBId = counterInOrganizationBData.data?.counter?.id;

  check(
    "20. Owner creates a counter in second organization",
    counterInOrganizationBResponse.status === 201 &&
      Boolean(counterInOrganizationBId),
  );

  const crossOrgCounterResponse = await request(
    counterPath(organizationA, serviceA, counterInOrganizationBId),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { name: "Unauthorized Rename" },
    },
  );

  check(
    "21. Cross-organization counter ID returns 404",
    crossOrgCounterResponse.status === 404,
  );

  // 22. Malformed counter ID.
  const malformedCounterResponse = await request(
    counterPath(organizationA, serviceA, "not-a-uuid"),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { name: "Invalid ID" },
    },
  );

  check(
    "22. Malformed counter ID is rejected",
    malformedCounterResponse.status === 400,
  );

  // 23. Malformed service ID.
  const malformedServiceResponse = await request(
    collectionPath(organizationA, "not-a-uuid"),
    { cookie: ownerSession.cookie },
  );

  check(
    "23. Malformed service ID is rejected",
    malformedServiceResponse.status === 400,
  );

  // Prepare an active ticket for the assigned counter.
  const ticketCounterId = assignedCounterId;

  const sessionResult = await pool.query(
    `INSERT INTO queue_sessions (
       service_id,
       organization_id,
       session_date
     )
     VALUES ($1, $2, CURRENT_DATE)
     RETURNING id`,
    [serviceA, organizationA],
  );

  const queueSessionId = sessionResult.rows[0].id;

  await pool.query(
    `INSERT INTO queue_entries (
       queue_session_id,
       service_id,
       organization_id,
       customer_user_id,
       token_number,
       token_code,
       queue_order,
       status,
       counter_id
     )
     VALUES ($1, $2, $3, $4, 1, $5, 1, 'CALLED', $6)`,
    [
      queueSessionId,
      serviceA,
      organizationA,
      outsider.id,
      `TST-${suffix}`,
      ticketCounterId,
    ],
  );

  // 24. Deactivation must be blocked.
  const blockedDeactivateResponse = await request(
    statusPath(organizationA, serviceA, ticketCounterId),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { isActive: false },
    },
  );

  const blockedDeactivateData = await blockedDeactivateResponse.json();

  check(
    "24. Counter with a CALLED ticket cannot be deactivated",
    blockedDeactivateResponse.status === 409 &&
      blockedDeactivateData.error?.code === "COUNTER_HAS_ACTIVE_TICKET",
  );

  // 25. Reassignment must also be blocked while the ticket is active.
  const blockedAssignmentResponse = await request(
    counterPath(organizationA, serviceA, ticketCounterId),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { assignedStaffUserId: staffA2.id },
    },
  );

  check(
    "25. Counter with an active ticket cannot be reassigned",
    blockedAssignmentResponse.status === 409,
  );

  // 26. The counter must remain active after the failed deactivation.
  const finalCounterResult = await pool.query(
    `SELECT is_active
     FROM service_counters
     WHERE id = $1`,
    [ticketCounterId],
  );

  check(
    "26. Failed deactivation leaves counter active",
    finalCounterResult.rows[0]?.is_active === true,
  );

  console.log("\nALL PHASE 4 COUNTER MANAGEMENT TESTS PASSED\n");
}

async function cleanup() {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  if (organizations.length > 0) {
    // Remove queue entries before their counters and queue sessions.
    await pool.query(
      `DELETE FROM queue_entries
       WHERE organization_id = ANY($1::UUID[])`,
      [organizations],
    );

    await pool.query(
      `DELETE FROM queue_sessions
       WHERE organization_id = ANY($1::UUID[])`,
      [organizations],
    );

    await pool.query(
      `DELETE FROM service_counters
       WHERE service_id IN (
         SELECT id
         FROM services
         WHERE organization_id = ANY($1::UUID[])
       )`,
      [organizations],
    );

    await pool.query(
      `DELETE FROM service_operating_hours
       WHERE service_id IN (
         SELECT id
         FROM services
         WHERE organization_id = ANY($1::UUID[])
       )`,
      [organizations],
    );

    await pool.query(
      "DELETE FROM services WHERE organization_id = ANY($1::UUID[])",
      [organizations],
    );

    await pool.query(
      "DELETE FROM organization_members WHERE organization_id = ANY($1::UUID[])",
      [organizations],
    );

    await pool.query("DELETE FROM organizations WHERE id = ANY($1::UUID[])", [
      organizations,
    ]);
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
  console.error("\nPHASE 4 COUNTER MANAGEMENT TEST FAILED:", error);
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error("Counter test cleanup failed:", error);
    process.exitCode = 1;
  }
}
