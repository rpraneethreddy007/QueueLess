/**
 * Phase 4 Slice 2 service CRUD integration tests.
 *
 * Exercises service operations through the real Express API.
 * Run only against the local development database.
 * Temporary test records are removed in cleanup.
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
  if (!condition) throw new Error(`FAILED: ${label}`);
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

  if (!value) throw new Error("Session cookie missing.");
  return value.split(";")[0];
}

async function createUser(label) {
  const email = `phase4-service-${label}-${suffix}@example.com`;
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
    [`Phase 4 Service ${label}`, email, passwordHash],
  );

  const user = { id: result.rows[0].id, email };
  users.push(user);
  return user;
}

async function createOrganization(label) {
  const slug = `phase4-service-${suffix}-${label}`;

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
    [`Phase 4 Service ${label}`, slug],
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

function validServiceBody(overrides = {}) {
  return {
    name: "General Consultation",
    description: "General service description",
    tokenPrefix: "GEN",
    baseDurationMinutes: 15,
    maxQueueCapacity: 30,
    allowCustomerCancel: true,
    publicDisplayEnabled: true,
    estimateEnabled: true,
    customerInstructions: "Bring previous reports.",
    ...overrides,
  };
}

async function run() {
  if (env.NODE_ENV === "production") {
    throw new Error("Cannot run these tests in production.");
  }

  console.log("\n=== PHASE 4 SERVICE MANAGEMENT TESTS ===\n");

  const owner = await createUser("owner");
  const staff = await createUser("staff");
  const outsider = await createUser("outsider");

  const organizationA = await createOrganization("a");
  const organizationB = await createOrganization("b");

  await addMembership(organizationA, owner.id, "OWNER");
  await addMembership(organizationA, staff.id, "STAFF");
  await addMembership(organizationB, owner.id, "OWNER");

  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const ownerSession = await login(owner);
  const staffSession = await login(staff);
  const outsiderSession = await login(outsider);

  const listPath = (organizationId) =>
    `/api/v1/owner/organizations/${organizationId}/services`;

  const itemPath = (organizationId, serviceId) =>
    `${listPath(organizationId)}/${serviceId}`;

  // 1. Create a service. It must always start inactive.
  const createdResponse = await request(listPath(organizationA), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: validServiceBody(),
  });

  const createdData = await createdResponse.json();
  const service = createdData.data?.service;

  check(
    "1. Owner creates service inactive with stable slug",
    createdResponse.status === 201 &&
      service?.isActive === false &&
      service?.slug === "general-consultation",
  );

  if (!service?.id) {
    throw new Error("Service ID missing from create response.");
  }

  // 2. Creating another service with the same name must create a unique slug.
  const duplicateNameResponse = await request(listPath(organizationA), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: validServiceBody(),
  });

  const duplicateNameData = await duplicateNameResponse.json();

  check(
    "2. Multiple services receive unique slugs",
    duplicateNameResponse.status === 201 &&
      duplicateNameData.data?.service?.slug === "general-consultation-2" &&
      duplicateNameData.data?.service?.isActive === false,
  );

  // 3–7. Reject unsupported and invalid create input.
  const rejectActive = await request(listPath(organizationA), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: validServiceBody({
      name: "Active Attempt",
      isActive: true,
    }),
  });

  check("3. Client cannot set isActive on create", rejectActive.status === 400);

  const rejectPrefix = await request(listPath(organizationA), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: validServiceBody({ tokenPrefix: "bad-prefix" }),
  });

  check("4. Invalid token prefix rejected", rejectPrefix.status === 400);

  const rejectDuration = await request(listPath(organizationA), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: validServiceBody({ baseDurationMinutes: 0 }),
  });

  check("5. Invalid duration rejected", rejectDuration.status === 400);

  const rejectCapacity = await request(listPath(organizationA), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: validServiceBody({ maxQueueCapacity: 1.5 }),
  });

  check("6. Invalid capacity rejected", rejectCapacity.status === 400);

  const rejectSettings = await request(listPath(organizationA), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: validServiceBody({ extraSettings: { arbitrary: true } }),
  });

  check("7. Arbitrary extraSettings rejected", rejectSettings.status === 400);

  // 8. List services and verify organization scoping.
  const listResponse = await request(listPath(organizationA), {
    cookie: ownerSession.cookie,
  });

  const listData = await listResponse.json();

  check(
    "8. Owner lists services in their organization",
    listResponse.status === 200 &&
      listData.data.services.length === 2 &&
      listData.data.services.some((item) => item.id === service.id) &&
      listData.data.services.some(
        (item) => item.slug === "general-consultation-2",
      ),
  );

  // 9. Read an individual service.
  const getResponse = await request(itemPath(organizationA, service.id), {
    cookie: ownerSession.cookie,
  });

  const getData = await getResponse.json();

  check(
    "9. Owner reads service",
    getResponse.status === 200 && getData.data.service.id === service.id,
  );

  // 10–11. Update fields without changing the slug.
  const updateResponse = await request(itemPath(organizationA, service.id), {
    method: "PATCH",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: {
      name: "General Consultation Updated",
      baseDurationMinutes: 20,
    },
  });

  const updateData = await updateResponse.json();

  check(
    "10. Owner updates supported service fields",
    updateResponse.status === 200 &&
      updateData.data.service.name === "General Consultation Updated" &&
      updateData.data.service.baseDurationMinutes === 20,
  );

  check(
    "11. Rename does not change service slug",
    updateData.data.service.slug === "general-consultation",
  );

  const rejectStatusInPatch = await request(
    itemPath(organizationA, service.id),
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { isActive: true },
    },
  );

  check(
    "12. isActive cannot be changed through service profile",
    rejectStatusInPatch.status === 400,
  );

  // 13–14. Verify cross-organization service isolation.
  const secondCreated = await request(listPath(organizationB), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: validServiceBody({ name: "Other Organization Service" }),
  });

  const secondData = await secondCreated.json();
  const otherServiceId = secondData.data?.service?.id;

  check(
    "13. Owner creates a service in another owned organization",
    secondCreated.status === 201 && Boolean(otherServiceId),
  );

  const crossOrganizationResponse = await request(
    itemPath(organizationA, otherServiceId),
    { cookie: ownerSession.cookie },
  );

  check(
    "14. Cross-organization service ID returns 404",
    crossOrganizationResponse.status === 404,
  );

  // 15–17. Verify role and ID validation.
  const staffList = await request(listPath(organizationA), {
    cookie: staffSession.cookie,
  });

  check("15. Staff cannot manage services", staffList.status === 403);

  const outsiderList = await request(listPath(organizationA), {
    cookie: outsiderSession.cookie,
  });

  check("16. Non-member cannot list services", outsiderList.status === 403);

  const invalidId = await request(`${listPath(organizationA)}/not-a-uuid`, {
    cookie: ownerSession.cookie,
  });

  check("17. Malformed service ID rejected", invalidId.status === 400);

  // 18. Activation must fail before hours and counters are configured.
  const activate = await request(
    `${itemPath(organizationA, service.id)}/status`,
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { isActive: true },
    },
  );

  const activateData = await activate.json();

  check(
    "18. Activation requires seven hours and an active counter",
    activate.status === 409 &&
      activateData.error?.code === "SERVICE_ACTIVATION_REQUIREMENTS_NOT_MET" &&
      activateData.error?.details?.requirements?.includes(
        "SEVEN_OPERATING_DAYS_REQUIRED",
      ) &&
      activateData.error?.details?.requirements?.includes(
        "ACTIVE_COUNTER_REQUIRED",
      ),
  );

  // 19–20. Deactivation preserves the service record.
  const deactivate = await request(
    `${itemPath(organizationA, service.id)}/status`,
    {
      method: "PATCH",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { isActive: false },
    },
  );

  const deactivateData = await deactivate.json();

  check(
    "19. Deactivation succeeds without deleting service",
    deactivate.status === 200 &&
      deactivateData.data.service.id === service.id &&
      deactivateData.data.service.isActive === false,
  );

  const persisted = await pool.query(
    `SELECT id, is_active, slug
     FROM services
     WHERE id = $1 AND organization_id = $2`,
    [service.id, organizationA],
  );

  check(
    "20. Service row and slug remain after deactivation",
    persisted.rowCount === 1 &&
      persisted.rows[0].is_active === false &&
      persisted.rows[0].slug === "general-consultation",
  );

  console.log("\nALL PHASE 4 SERVICE MANAGEMENT TESTS PASSED\n");
}

async function cleanup() {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  if (organizations.length > 0) {
    // These fixtures create no counters, hours, sessions or queue entries.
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
  console.error("\nPHASE 4 SERVICE MANAGEMENT TEST FAILED:", error);
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error("Phase 4 service test cleanup failed:", error);
    process.exitCode = 1;
  }
}
