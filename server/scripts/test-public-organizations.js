/**
 * Public organization discovery integration tests.
 *
 * Tests the real Express application and PostgreSQL database.
 * Creates temporary test organizations and removes them afterward.
 */

import { randomUUID } from "node:crypto";

import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";

let server;
let baseUrl;

const fixtureIds = [];
const fixtureKey = randomUUID().slice(0, 8);
const testCategory = `Phase3 Test ${fixtureKey}`;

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

/**
 * Create isolated test organizations.
 *
 * These records are temporary and are removed in finally.
 */
async function createFixtures() {
  const fixtures = [
    { suffix: "A", status: "APPROVED" },
    { suffix: "B", status: "APPROVED" },
    { suffix: "C", status: "PENDING_APPROVAL" },
    { suffix: "D", status: "REJECTED" },
    { suffix: "E", status: "SUSPENDED" },
  ];

  for (const fixture of fixtures) {
    const slug = `phase3-test-${fixtureKey}-${fixture.suffix.toLowerCase()}`;
    const name = `QueueLess Phase3 ${fixtureKey} ${fixture.suffix}`;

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
        name,
        slug,
        testCategory,
        "Temporary organization used by automated integration tests.",
        "Test address",
        "Asia/Kolkata",
        fixture.status,
      ],
    );

    fixtureIds.push(result.rows[0].id);
  }
}

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("These tests cannot run in production.");
  }

  console.log("\n=== PUBLIC ORGANIZATION DISCOVERY TESTS ===\n");

  await createFixtures();
  await startServer();

  // Test 1: Public access must not require authentication.
  const publicResult = await request("/api/v1/organizations");

  assertTest(
    "1. Organization discovery is publicly accessible",
    publicResult.response.status === 200 &&
      publicResult.data.success === true &&
      Array.isArray(publicResult.data.data?.organizations),
  );

  // Test 2: Only approved organizations are returned.
  const filteredResult = await request(
    `/api/v1/organizations?category=${encodeURIComponent(testCategory)}`,
  );

  const organizations = filteredResult.data.data?.organizations ?? [];
  const returnedIds = organizations.map((organization) => organization.id);
  const approvedIds = fixtureIds.slice(0, 2);

  assertTest(
    "2. Only approved organizations are publicly visible",
    filteredResult.response.status === 200 &&
      organizations.length === 2 &&
      approvedIds.every((id) => returnedIds.includes(id)),
  );

  // Test 3: Search matches organization names.
  const searchResult = await request(
    `/api/v1/organizations?search=${encodeURIComponent(`${fixtureKey} A`)}`,
  );

  assertTest(
    "3. Search returns the matching organization",
    searchResult.response.status === 200 &&
      searchResult.data.data?.organizations?.length === 1 &&
      searchResult.data.data.organizations[0].id === fixtureIds[0],
  );

  // Test 4: Category filtering is case-insensitive.
  const categoryResult = await request(
    `/api/v1/organizations?category=${encodeURIComponent(
      testCategory.toLowerCase(),
    )}`,
  );

  assertTest(
    "4. Category filter is case-insensitive",
    categoryResult.response.status === 200 &&
      categoryResult.data.data?.organizations?.length === 2,
  );

  // Test 4b: Category filtering supports partial matching.
  const partialCategoryResult = await request(
    `/api/v1/organizations?category=${encodeURIComponent(
      testCategory.slice(0, 10),
    )}`,
  );

  assertTest(
    "4b. Category filter supports partial matching",
    partialCategoryResult.response.status === 200 &&
      partialCategoryResult.data.data?.organizations?.length === 2,
  );

  // Test 5: Pagination returns stable, separate pages.
  const pageOne = await request(
    `/api/v1/organizations?category=${encodeURIComponent(
      testCategory,
    )}&page=1&limit=1`,
  );

  const pageTwo = await request(
    `/api/v1/organizations?category=${encodeURIComponent(
      testCategory,
    )}&page=2&limit=1`,
  );

  const firstPageOrganizations = pageOne.data.data?.organizations ?? [];
  const secondPageOrganizations = pageTwo.data.data?.organizations ?? [];
  const pagination = pageOne.data.data?.pagination;

  assertTest(
    "5. Pagination returns separate, correctly ordered pages",
    pageOne.response.status === 200 &&
      pageTwo.response.status === 200 &&
      firstPageOrganizations.length === 1 &&
      secondPageOrganizations.length === 1 &&
      firstPageOrganizations[0].id === fixtureIds[0] &&
      secondPageOrganizations[0].id === fixtureIds[1] &&
      pagination?.page === 1 &&
      pagination?.limit === 1 &&
      pagination?.total === 2 &&
      pagination?.totalPages === 2,
  );

  // Test 6: Invalid page numbers must be rejected.
  const invalidPage = await request("/api/v1/organizations?page=0");

  assertTest(
    "6. Invalid page number is rejected",
    invalidPage.response.status === 400 &&
      invalidPage.data.error?.code === "VALIDATION_ERROR",
  );

  // Test 7: Page size above the maximum must be rejected.
  const invalidLimit = await request("/api/v1/organizations?limit=51");

  assertTest(
    "7. Excessive page size is rejected",
    invalidLimit.response.status === 400 &&
      invalidLimit.data.error?.code === "VALIDATION_ERROR",
  );

  // Test 8: Public response must contain only approved fields.
  const publicOrganization = organizations[0];
  const actualKeys = Object.keys(publicOrganization).sort();

  const expectedKeys = [
    "id",
    "name",
    "slug",
    "category",
    "description",
    "addressText",
  ].sort();

  assertTest(
    "8. Public response contains only approved fields",
    JSON.stringify(actualKeys) === JSON.stringify(expectedKeys),
  );

  // Test 9: SQL-like input must be treated as ordinary search text.
  const injectionAttempt = await request(
    `/api/v1/organizations?search=${encodeURIComponent(
      "' OR 1=1 --",
    )}&category=${encodeURIComponent(testCategory)}`,
  );

  const injectionOrganizations =
    injectionAttempt.data.data?.organizations ?? [];

  assertTest(
    "9. SQL-like search input is treated as ordinary text",
    injectionAttempt.response.status === 200 &&
      injectionOrganizations.length === 0 &&
      injectionAttempt.data.data?.pagination?.total === 0,
  );

  // Test 10: A search with no matches returns an empty result.
  const emptyResult = await request(
    `/api/v1/organizations?category=${encodeURIComponent(
      testCategory,
    )}&search=${encodeURIComponent("no-matching-organization")}`,
  );

  assertTest(
    "10. Empty search results are handled correctly",
    emptyResult.response.status === 200 &&
      emptyResult.data.success === true &&
      emptyResult.data.data?.organizations?.length === 0 &&
      emptyResult.data.data?.pagination?.total === 0,
  );

  // Test 11: Repeated query parameters must be rejected.
  const repeatedSearch = await request(
    "/api/v1/organizations?search=first&search=second",
  );

  assertTest(
    "11. Repeated search parameters are rejected",
    repeatedSearch.response.status === 400 &&
      repeatedSearch.data.error?.code === "VALIDATION_ERROR",
  );

  // Test 12: Search values longer than the allowed limit are rejected.
  const longSearch = await request(
    `/api/v1/organizations?search=${"a".repeat(101)}`,
  );

  assertTest(
    "12. Overlong search input is rejected",
    longSearch.response.status === 400 &&
      longSearch.data.error?.code === "VALIDATION_ERROR",
  );

  // Test 13: Category values longer than the allowed limit are rejected.
  const longCategory = await request(
    `/api/v1/organizations?category=${"a".repeat(81)}`,
  );

  assertTest(
    "13. Overlong category input is rejected",
    longCategory.response.status === 400 &&
      longCategory.data.error?.code === "VALIDATION_ERROR",
  );

  // Test 14: Requesting a page beyond the last page returns no records.
  const pageBeyondLast = await request(
    `/api/v1/organizations?category=${encodeURIComponent(
      testCategory,
    )}&page=3&limit=1`,
  );

  assertTest(
    "14. Pagination beyond the last page returns an empty list",
    pageBeyondLast.response.status === 200 &&
      pageBeyondLast.data.data?.organizations?.length === 0 &&
      pageBeyondLast.data.data?.pagination?.page === 3 &&
      pageBeyondLast.data.data?.pagination?.total === 2 &&
      pageBeyondLast.data.data?.pagination?.totalPages === 2,
  );

  console.log("\nALL PUBLIC ORGANIZATION TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nPUBLIC ORGANIZATION TEST FAILED:", error);
  process.exitCode = 1;
} finally {
  const cleanupErrors = [];

  // Close the temporary HTTP server.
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

  // Remove only the temporary records created by this test.
  if (fixtureIds.length > 0) {
    try {
      await pool.query(
        `DELETE FROM organizations
         WHERE id = ANY($1::uuid[])`,
        [fixtureIds],
      );
    } catch (error) {
      cleanupErrors.push(error);
    }
  }

  // Close the PostgreSQL connection pool even if earlier cleanup failed.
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
