/**
 * Rate-limit integration tests.
 *
 * Starts the real Express app on a temporary port and verifies
 * that authentication endpoints enforce their configured limits.
 *
 * No users or database records are created by these tests.
 */

import app from "../src/app.js";
import pool from "../src/config/database.js";

// Start the application on an available local port.
const server = app.listen(0, "127.0.0.1");

function waitForServer() {
  return new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
}

// Close the temporary HTTP server.
function closeServer() {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

// Stop the test immediately when an assertion fails.
function assertTest(name, condition) {
  if (!condition) {
    throw new Error(`FAILED: ${name}`);
  }

  console.log(`${name}: PASSED`);
}

// Send an HTTP request to the temporary application.
async function sendRequest(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);

  let body = null;

  try {
    body = await response.json();
  } catch {
    // Non-JSON responses are checked through their status codes.
  }

  return {
    status: response.status,
    body,
  };
}

let baseUrl;

async function runTests() {
  await waitForServer();

  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;

  console.log("\n========== QUEUELESS RATE-LIMIT TESTS ==========\n");

  // Obtain a session cookie and its corresponding CSRF token.
  const csrfResponse = await fetch(`${baseUrl}/api/v1/auth/csrf-token`);

  const cookieHeaders =
    csrfResponse.headers.getSetCookie?.() ??
    [csrfResponse.headers.get("set-cookie")].filter(Boolean);

  const sessionCookie = cookieHeaders
    .map((cookie) => cookie.split(";")[0])
    .find((cookie) => cookie.startsWith("queueless.sid="));

  const csrfBody = await csrfResponse.json();
  const csrfToken = csrfBody?.data?.csrfToken;

  assertTest(
    "CSRF token and session cookie obtained",
    csrfResponse.status === 200 &&
      typeof csrfToken === "string" &&
      Boolean(sessionCookie),
  );

  // Common headers for state-changing authentication requests.
  const postHeaders = {
    "Content-Type": "application/json",
    "X-CSRF-Token": csrfToken,
    Cookie: sessionCookie,
  };

  // Verify that the old GET endpoint no longer performs verification.
  const oldVerificationResponse = await sendRequest(
    "/api/v1/auth/verify-email?token=invalid",
  );

  assertTest(
    "GET verification endpoint no longer available",
    oldVerificationResponse.status === 404,
  );

  // Test login: 5 requests allowed, 6th rejected.
  for (let i = 1; i <= 5; i += 1) {
    const response = await sendRequest("/api/v1/auth/login", {
      method: "POST",
      headers: postHeaders,
      body: JSON.stringify({}),
    });

    assertTest(
      `Login request ${i} reaches controller`,
      response.status === 400,
    );
  }

  const loginLimitResponse = await sendRequest("/api/v1/auth/login", {
    method: "POST",
    headers: postHeaders,
    body: JSON.stringify({}),
  });

  assertTest(
    "Login request 6 rejected with HTTP 429",
    loginLimitResponse.status === 429 &&
      loginLimitResponse.body?.error?.code === "RATE_LIMIT_EXCEEDED",
  );

  // Test registration: 5 requests allowed, 6th rejected.
  for (let i = 1; i <= 5; i += 1) {
    const response = await sendRequest("/api/v1/auth/register", {
      method: "POST",
      headers: postHeaders,
      body: JSON.stringify({}),
    });

    assertTest(
      `Registration request ${i} reaches controller`,
      response.status === 400,
    );
  }

  const registrationLimitResponse = await sendRequest("/api/v1/auth/register", {
    method: "POST",
    headers: postHeaders,
    body: JSON.stringify({}),
  });

  assertTest(
    "Registration request 6 rejected with HTTP 429",
    registrationLimitResponse.status === 429 &&
      registrationLimitResponse.body?.error?.code === "RATE_LIMIT_EXCEEDED",
  );

  // Test verification POST: 10 requests allowed, 11th rejected.
  // Invalid tokens return 400 without changing database records.
  for (let i = 1; i <= 10; i += 1) {
    const response = await sendRequest("/api/v1/auth/verify-email", {
      method: "POST",
      headers: postHeaders,
      body: JSON.stringify({ token: "invalid" }),
    });

    assertTest(
      `Verification request ${i} reaches controller`,
      response.status === 400,
    );
  }

  const verificationLimitResponse = await sendRequest(
    "/api/v1/auth/verify-email",
    {
      method: "POST",
      headers: postHeaders,
      body: JSON.stringify({ token: "invalid" }),
    },
  );

  assertTest(
    "Verification request 11 rejected with HTTP 429",
    verificationLimitResponse.status === 429 &&
      verificationLimitResponse.body?.error?.code === "RATE_LIMIT_EXCEEDED",
  );

  console.log("\nALL RATE-LIMIT TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nRATE-LIMIT TEST FAILED:", error.message);
  process.exitCode = 1;
} finally {
  // Close the HTTP server and database pool used by the application.
  if (server.listening) {
    server.closeAllConnections();
    await closeServer();
  }

  await pool.end();
}
