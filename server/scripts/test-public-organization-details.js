/**
 * Public organization details and services integration tests.
 *
 * Tests the real Express application and PostgreSQL database.
 * Creates temporary records and removes them afterward.
 */

import { randomUUID } from "node:crypto";

import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";

let server;
let baseUrl;

const organizationIds = [];
const serviceIds = [];

const fixtureKey = randomUUID().slice(0, 8);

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

async function request(path) {
  const response = await fetch(`${baseUrl}${path}`);
  const data = await response.json();

  return { response, data };
}

async function createOrganization(suffix, status) {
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
      `Phase3 Details ${fixtureKey} ${suffix}`,
      `phase3-details-${fixtureKey}-${suffix.toLowerCase()}`,
      "Phase3 Details Test",
      "Temporary organization for integration testing.",
      "Temporary test address",
      "Asia/Kolkata",
      status,
    ],
  );

  const organizationId = result.rows[0].id;

  organizationIds.push(organizationId);

  return {
    id: organizationId,
    slug: `phase3-details-${fixtureKey}-${suffix.toLowerCase()}`,
  };
}

async function createService(
  organizationId,
  suffix,
  isActive,
  publicDisplayEnabled,
) {
  const result = await pool.query(
    `INSERT INTO services (
       organization_id,
       name,
       slug,
       description,
       token_prefix,
       base_duration_minutes,
       max_queue_capacity,
       is_active,
       public_display_enabled,
       estimate_enabled,
       customer_instructions
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id`,
    [
      organizationId,
      `Test Service ${suffix}`,
      `test-service-${suffix.toLowerCase()}`,
      "Temporary service for integration testing.",
      "TEST",
      15,
      30,
      isActive,
      publicDisplayEnabled,
      true,
      "Bring the required documents.",
    ],
  );

  serviceIds.push(result.rows[0].id);

  return result.rows[0].id;
}

async function createFixtures() {
  const approved = await createOrganization("Approved", "APPROVED");
  const approvedEmpty = await createOrganization("Empty", "APPROVED");
  const pending = await createOrganization("Pending", "PENDING_APPROVAL");
  const rejected = await createOrganization("Rejected", "REJECTED");
  const suspended = await createOrganization("Suspended", "SUSPENDED");

  // Two active services, including one with public display disabled.
  await createService(approved.id, "Active Public", true, true);
  await createService(approved.id, "Active Hidden Display", true, false);

  // This service must not appear because it is inactive.
  await createService(approved.id, "Inactive", false, true);

  return {
    approved,
    approvedEmpty,
    pending,
    rejected,
    suspended,
  };
}

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("These tests cannot run in production.");
  }

  console.log("\n=== PUBLIC ORGANIZATION DETAILS TESTS ===\n");

  const fixtures = await createFixtures();

  await startServer();

  // Test 1: Approved organization details are publicly accessible.
  const details = await request(
    `/api/v1/organizations/${fixtures.approved.slug}`,
  );

  assertTest(
    "1. Approved organization details are publicly accessible",
    details.response.status === 200 &&
      details.data.success === true &&
      details.data.data?.slug === fixtures.approved.slug,
  );

  // Test 2: Organization details contain only public fields.
  const expectedOrganizationKeys = [
    "name",
    "slug",
    "category",
    "description",
    "addressText",
  ].sort();

  const actualOrganizationKeys = Object.keys(details.data.data ?? {}).sort();

  assertTest(
    "2. Organization details contain only public fields",
    JSON.stringify(actualOrganizationKeys) ===
      JSON.stringify(expectedOrganizationKeys),
  );

  // Test 3: Unknown organization returns 404.
  const unknown = await request(
    "/api/v1/organizations/organization-that-does-not-exist",
  );

  assertTest(
    "3. Unknown organization returns 404",
    unknown.response.status === 404 &&
      unknown.data.error?.code === "ORGANIZATION_NOT_FOUND",
  );

  // Test 4: Pending organization is not publicly visible.
  const pending = await request(
    `/api/v1/organizations/${fixtures.pending.slug}`,
  );

  assertTest(
    "4. Pending organization returns 404",
    pending.response.status === 404 &&
      pending.data.error?.code === "ORGANIZATION_NOT_FOUND",
  );

  // Test 5: Rejected organization is not publicly visible.
  const rejected = await request(
    `/api/v1/organizations/${fixtures.rejected.slug}`,
  );

  assertTest(
    "5. Rejected organization returns 404",
    rejected.response.status === 404 &&
      rejected.data.error?.code === "ORGANIZATION_NOT_FOUND",
  );

  // Test 6: Suspended organization is not publicly visible.
  const suspended = await request(
    `/api/v1/organizations/${fixtures.suspended.slug}`,
  );

  assertTest(
    "6. Suspended organization returns 404",
    suspended.response.status === 404 &&
      suspended.data.error?.code === "ORGANIZATION_NOT_FOUND",
  );

  // Test 7: Only active services are returned.
  const servicesResult = await request(
    `/api/v1/organizations/${fixtures.approved.slug}/services`,
  );

  const services = servicesResult.data.data?.services ?? [];

  assertTest(
    "7. Only active services are returned",
    servicesResult.response.status === 200 &&
      servicesResult.data.success === true &&
      services.length === 2 &&
      services.every((service) => service.name.startsWith("Test Service")),
  );

  // Test 8: Active services remain listed when public queue display is disabled.
  assertTest(
    "8. Active services are listed independently of public display setting",
    services.some(
      (service) =>
        service.name === "Test Service Active Hidden Display" &&
        service.publicDisplayEnabled === false,
    ),
  );

  // Test 9: Service response contains only approved public fields.
  const expectedServiceKeys = [
    "id",
    "name",
    "slug",
    "description",
    "baseDurationMinutes",
    "allowCustomerCancel",
    "publicDisplayEnabled",
    "estimateEnabled",
    "customerInstructions",
  ].sort();

  const actualServiceKeys = Object.keys(services[0] ?? {}).sort();

  assertTest(
    "9. Service response contains only approved public fields",
    JSON.stringify(actualServiceKeys) === JSON.stringify(expectedServiceKeys),
  );

  // Test 10: Approved organization with no active services returns an empty list.
  const emptyServices = await request(
    `/api/v1/organizations/${fixtures.approvedEmpty.slug}/services`,
  );

  assertTest(
    "10. Approved organization with no active services returns an empty list",
    emptyServices.response.status === 200 &&
      emptyServices.data.success === true &&
      Array.isArray(emptyServices.data.data?.services) &&
      emptyServices.data.data.services.length === 0,
  );

  // Test 11: Pending organization services are not publicly accessible.
  const pendingServices = await request(
    `/api/v1/organizations/${fixtures.pending.slug}/services`,
  );

  assertTest(
    "11. Pending organization services return 404",
    pendingServices.response.status === 404 &&
      pendingServices.data.error?.code === "ORGANIZATION_NOT_FOUND",
  );

  // Test 12: Rejected organization services are not publicly accessible.
  const rejectedServices = await request(
    `/api/v1/organizations/${fixtures.rejected.slug}/services`,
  );

  assertTest(
    "12. Rejected organization services return 404",
    rejectedServices.response.status === 404 &&
      rejectedServices.data.error?.code === "ORGANIZATION_NOT_FOUND",
  );

  // Test 13: Suspended organization services are not publicly accessible.
  const suspendedServices = await request(
    `/api/v1/organizations/${fixtures.suspended.slug}/services`,
  );

  assertTest(
    "13. Suspended organization services return 404",
    suspendedServices.response.status === 404 &&
      suspendedServices.data.error?.code === "ORGANIZATION_NOT_FOUND",
  );

  // Test 14: SQL-like slug input cannot bypass approval filtering.
  const injectionAttempt = await request(
    "/api/v1/organizations/%27%20OR%201%3D1%20--",
  );

  assertTest(
    "14. SQL-like slug input cannot bypass approval filtering",
    injectionAttempt.response.status === 404 &&
      injectionAttempt.data.error?.code === "ORGANIZATION_NOT_FOUND",
  );

  console.log("\nALL PUBLIC ORGANIZATION DETAILS TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nPUBLIC ORGANIZATION DETAILS TEST FAILED:", error);
  process.exitCode = 1;
} finally {
  const cleanupErrors = [];

  if (server?.listening) {
    try {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      });
    } catch (error) {
      cleanupErrors.push(error);
    }
  }

  // Delete temporary services before their parent organizations.
  if (serviceIds.length > 0) {
    try {
      await pool.query(
        `DELETE FROM services
         WHERE id = ANY($1::uuid[])`,
        [serviceIds],
      );
    } catch (error) {
      cleanupErrors.push(error);
    }
  }

  if (organizationIds.length > 0) {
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

  try {
    await pool.end();
  } catch (error) {
    cleanupErrors.push(error);
  }

  if (cleanupErrors.length > 0) {
    console.error("\nTEST CLEANUP ERRORS:", cleanupErrors);
    process.exitCode = 1;
  }
}
