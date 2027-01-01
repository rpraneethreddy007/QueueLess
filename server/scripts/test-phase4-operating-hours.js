/**
 * Phase 4 Slice 3 operating-hours integration tests.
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
  const email = `phase4-hours-${label}-${suffix}@example.com`;
  const hash = await bcrypt.hash(password, 12);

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
    [`Phase 4 Hours ${label}`, email, hash],
  );

  const user = {
    id: result.rows[0].id,
    email,
  };

  users.push(user);
  return user;
}

async function createOrganization(label) {
  const slug = `phase4-hours-${suffix}-${label}`;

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
    [`Phase 4 Hours ${label}`, slug],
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
    description: "Operating hours test service",
    tokenPrefix: "TST",
    baseDurationMinutes: 15,
    maxQueueCapacity: 30,
    allowCustomerCancel: true,
    publicDisplayEnabled: true,
    estimateEnabled: true,
    customerInstructions: null,
  };
}

function validOperatingHours() {
  return [
    {
      dayOfWeek: 0,
      isClosed: true,
      opensAt: null,
      closesAt: null,
    },
    {
      dayOfWeek: 1,
      isClosed: false,
      opensAt: "09:00",
      closesAt: "17:00",
    },
    {
      dayOfWeek: 2,
      isClosed: false,
      opensAt: "09:30",
      closesAt: "17:30",
    },
    {
      dayOfWeek: 3,
      isClosed: false,
      opensAt: "09:00",
      closesAt: "17:00",
    },
    {
      dayOfWeek: 4,
      isClosed: false,
      opensAt: "09:00",
      closesAt: "17:00",
    },
    {
      dayOfWeek: 5,
      isClosed: false,
      opensAt: "09:00",
      closesAt: "16:00",
    },
    {
      dayOfWeek: 6,
      isClosed: true,
      opensAt: null,
      closesAt: null,
    },
  ];
}

async function run() {
  if (env.NODE_ENV === "production") {
    throw new Error("Cannot run operating-hours tests in production.");
  }

  console.log("\n=== PHASE 4 OPERATING HOURS TESTS ===\n");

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

  const serviceCollectionPath = (organizationId) =>
    `/api/v1/owner/organizations/${organizationId}/services`;

  const hoursPath = (organizationId, serviceId) =>
    `${serviceCollectionPath(organizationId)}/${serviceId}/operating-hours`;

  // Create the first service through the actual service API.
  const createResponse = await request(serviceCollectionPath(organizationA), {
    method: "POST",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: serviceBody("Operating Hours Main Service"),
  });

  const createData = await createResponse.json();
  const serviceId = createData.data?.service?.id;

  check(
    "1. Owner creates service for hours configuration",
    createResponse.status === 201 && Boolean(serviceId),
  );

  if (!serviceId) {
    throw new Error("Test service ID was not returned.");
  }

  // Unconfigured service should return an empty list.
  const initialGet = await request(hoursPath(organizationA, serviceId), {
    cookie: ownerSession.cookie,
  });

  const initialData = await initialGet.json();

  check(
    "2. Unconfigured service returns empty operating hours",
    initialGet.status === 200 &&
      Array.isArray(initialData.data?.operatingHours?.days) &&
      initialData.data.operatingHours.days.length === 0,
  );

  const days = validOperatingHours();

  const saveResponse = await request(hoursPath(organizationA, serviceId), {
    method: "PUT",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: { days },
  });

  const saveData = await saveResponse.json();

  check(
    "3. Owner saves all seven operating days",
    saveResponse.status === 200 &&
      saveData.data?.operatingHours?.days?.length === 7,
  );

  check(
    "4. Returned days are sorted Sunday through Saturday",
    saveData.data?.operatingHours?.days?.every(
      (day, index) => day.dayOfWeek === index,
    ) === true,
  );

  check(
    "5. Closed days return null opening and closing times",
    saveData.data?.operatingHours?.days?.[0]?.isClosed === true &&
      saveData.data.operatingHours.days[0].opensAt === null &&
      saveData.data.operatingHours.days[0].closesAt === null &&
      saveData.data.operatingHours.days[6].isClosed === true,
  );

  // Read back from the database through the GET endpoint.
  const readBackResponse = await request(hoursPath(organizationA, serviceId), {
    cookie: ownerSession.cookie,
  });

  const readBackData = await readBackResponse.json();

  check(
    "6. GET returns the saved operating hours",
    readBackResponse.status === 200 &&
      readBackData.data.operatingHours.days.length === 7 &&
      readBackData.data.operatingHours.days[1].opensAt === "09:00" &&
      readBackData.data.operatingHours.days[1].closesAt === "17:00",
  );

  // Replacing all seven days should update existing rows, not duplicate them.
  const updatedDays = validOperatingHours();
  updatedDays[1] = {
    dayOfWeek: 1,
    isClosed: false,
    opensAt: "10:00",
    closesAt: "18:00",
  };

  const updateResponse = await request(hoursPath(organizationA, serviceId), {
    method: "PUT",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: { days: updatedDays },
  });

  const updateData = await updateResponse.json();

  check(
    "7. Owner can update existing operating hours",
    updateResponse.status === 200 &&
      updateData.data.operatingHours.days[1].opensAt === "10:00",
  );

  const countResult = await pool.query(
    `SELECT COUNT(*)::INTEGER AS count
     FROM service_operating_hours
     WHERE service_id = $1`,
    [serviceId],
  );

  check(
    "8. Updating hours does not create duplicate weekday rows",
    countResult.rows[0].count === 7,
  );

  // Invalid: fewer than seven days.
  const shortPayload = await request(hoursPath(organizationA, serviceId), {
    method: "PUT",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: { days: validOperatingHours().slice(0, 6) },
  });

  check(
    "9. Payload with fewer than seven days is rejected",
    shortPayload.status === 400,
  );

  // Invalid: duplicate weekday.
  const duplicateDays = validOperatingHours();
  duplicateDays[6].dayOfWeek = 5;

  const duplicateResponse = await request(hoursPath(organizationA, serviceId), {
    method: "PUT",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: { days: duplicateDays },
  });

  check(
    "10. Duplicate weekdays are rejected",
    duplicateResponse.status === 400,
  );

  // Invalid: malformed time.
  const malformedTimes = validOperatingHours();
  malformedTimes[1].opensAt = "9 AM";

  const malformedResponse = await request(hoursPath(organizationA, serviceId), {
    method: "PUT",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: { days: malformedTimes },
  });

  check("11. Invalid HH:MM time is rejected", malformedResponse.status === 400);

  // Invalid: overnight interval.
  const overnightTimes = validOperatingHours();
  overnightTimes[1].opensAt = "22:00";
  overnightTimes[1].closesAt = "06:00";

  const overnightResponse = await request(hoursPath(organizationA, serviceId), {
    method: "PUT",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: { days: overnightTimes },
  });

  check(
    "12. Overnight operating hours are rejected",
    overnightResponse.status === 400,
  );

  // Invalid: closed day with non-null time.
  const invalidClosedDay = validOperatingHours();
  invalidClosedDay[0].opensAt = "09:00";

  const closedResponse = await request(hoursPath(organizationA, serviceId), {
    method: "PUT",
    cookie: ownerSession.cookie,
    csrf: ownerSession.csrf,
    body: { days: invalidClosedDay },
  });

  check(
    "13. Closed day with a time is rejected",
    closedResponse.status === 400,
  );

  // Invalid: unknown field.
  const unknownFieldDays = validOperatingHours();
  unknownFieldDays[1].extraSetting = true;

  const unknownFieldResponse = await request(
    hoursPath(organizationA, serviceId),
    {
      method: "PUT",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: { days: unknownFieldDays },
    },
  );

  check(
    "14. Unsupported day fields are rejected",
    unknownFieldResponse.status === 400,
  );

  // Invalid payload must not partially change previously saved data.
  const afterInvalidResponse = await request(
    hoursPath(organizationA, serviceId),
    { cookie: ownerSession.cookie },
  );

  const afterInvalidData = await afterInvalidResponse.json();

  check(
    "15. Invalid update leaves previously saved hours unchanged",
    afterInvalidResponse.status === 200 &&
      afterInvalidData.data.operatingHours.days[1].opensAt === "10:00" &&
      afterInvalidData.data.operatingHours.days.length === 7,
  );

  // Authorization checks.
  const staffResponse = await request(hoursPath(organizationA, serviceId), {
    cookie: staffSession.cookie,
  });

  check(
    "16. Staff cannot manage operating hours",
    staffResponse.status === 403,
  );

  const outsiderResponse = await request(hoursPath(organizationA, serviceId), {
    cookie: outsiderSession.cookie,
  });

  check(
    "17. Non-member cannot read operating hours",
    outsiderResponse.status === 403,
  );

  // Create a service in another organization owned by the same user.
  const otherServiceResponse = await request(
    serviceCollectionPath(organizationB),
    {
      method: "POST",
      cookie: ownerSession.cookie,
      csrf: ownerSession.csrf,
      body: serviceBody("Other Organization Hours Service"),
    },
  );

  const otherServiceData = await otherServiceResponse.json();
  const otherServiceId = otherServiceData.data?.service?.id;

  check(
    "18. Owner creates service in second organization",
    otherServiceResponse.status === 201 && Boolean(otherServiceId),
  );

  const crossOrganizationResponse = await request(
    hoursPath(organizationA, otherServiceId),
    { cookie: ownerSession.cookie },
  );

  check(
    "19. Cross-organization service ID returns 404",
    crossOrganizationResponse.status === 404,
  );

  const malformedIdResponse = await request(
    hoursPath(organizationA, "not-a-uuid"),
    { cookie: ownerSession.cookie },
  );

  check(
    "20. Malformed service ID is rejected",
    malformedIdResponse.status === 400,
  );

  console.log("\nALL PHASE 4 OPERATING HOURS TESTS PASSED\n");
}

async function cleanup() {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  if (organizations.length > 0) {
    // Explicitly delete hours because their FK uses ON DELETE RESTRICT.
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
  console.error("\nPHASE 4 OPERATING HOURS TEST FAILED:", error);
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error("Operating-hours test cleanup failed:", error);
    process.exitCode = 1;
  }
}
