/**
 * Integration tests for centralized API error handling.
 *
 * Tests malformed JSON, oversized request bodies,
 * unknown routes and unexpected server errors.
 */

import app from "../src/app.js";
import pool from "../src/config/database.js";
import { errorHandler } from "../src/middleware/error.middleware.js";

// Verify that a test condition is satisfied.
function assertTest(name, condition) {
  if (!condition) {
    throw new Error(`FAILED: ${name}`);
  }

  console.log(`${name}: PASSED`);
}

// Test unexpected errors directly without adding
// artificial test routes to the actual application.
function testInternalServerError() {
  let statusCode = 200;
  let responseBody = null;

  const req = {
    method: "GET",
    originalUrl: "/test-error",
  };

  const res = {
    headersSent: false,

    status(code) {
      statusCode = code;
      return this;
    },

    json(body) {
      responseBody = body;
      return this;
    },
  };

  // Suppress expected server-side error logging during this test.
  const originalConsoleError = console.error;
  console.error = () => {};

  try {
    errorHandler(
      new Error("Sensitive database connection details"),
      req,
      res,
      () => {},
    );
  } finally {
    console.error = originalConsoleError;
  }

  assertTest("Unexpected server error returns HTTP 500", statusCode === 500);

  assertTest(
    "Internal error details are not exposed",
    responseBody?.error?.code === "INTERNAL_SERVER_ERROR" &&
      !JSON.stringify(responseBody).includes(
        "Sensitive database connection details",
      ),
  );
}

async function runTests() {
  const server = app.listen(0);

  try {
    // Wait until the server is ready.
    await new Promise((resolve) => {
      server.once("listening", resolve);
    });

    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;

    console.log("\n=== CENTRALIZED ERROR HANDLING TESTS ===\n");

    // Test 1: Malformed JSON must return HTTP 400.
    const invalidJsonResponse = await fetch(
      `${baseUrl}/api/v1/auth/resend-verification`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: "{invalid json",
      },
    );

    const invalidJsonBody = await invalidJsonResponse.json();

    assertTest(
      "Malformed JSON returns HTTP 400",
      invalidJsonResponse.status === 400 &&
        invalidJsonBody.error?.code === "INVALID_JSON",
    );

    // Test 2: Request exceeding 10 KB must return HTTP 413.
    const largePayload = JSON.stringify({
      payload: "x".repeat(11 * 1024),
    });

    const oversizedResponse = await fetch(
      `${baseUrl}/api/v1/auth/resend-verification`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: largePayload,
      },
    );

    const oversizedBody = await oversizedResponse.json();

    assertTest(
      "Oversized request returns HTTP 413",
      oversizedResponse.status === 413 &&
        oversizedBody.error?.code === "PAYLOAD_TOO_LARGE",
    );

    // Test 3: Unknown routes must return HTTP 404.
    const notFoundResponse = await fetch(
      `${baseUrl}/api/v1/unknown-test-route`,
    );

    const notFoundBody = await notFoundResponse.json();

    assertTest(
      "Unknown route returns HTTP 404",
      notFoundResponse.status === 404 &&
        notFoundBody.error?.code === "ROUTE_NOT_FOUND",
    );

    // Test 4: Unexpected errors must return a safe HTTP 500.
    testInternalServerError();

    console.log("\nALL ERROR HANDLING TESTS PASSED");
  } finally {
    // Close the HTTP server.
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    });

    // Close the PostgreSQL pool opened by the application imports.
    await pool.end();

    console.log("Test cleanup: COMPLETED");
  }
}

try {
  await runTests();
} catch (error) {
  console.error("\nERROR HANDLING TEST FAILED:", error.message);
  process.exitCode = 1;
}
