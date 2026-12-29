/**
 * Cookie security and CORS integration tests.
 *
 * Tests the real Express application over HTTP.
 * Uses the configured frontend origin from env.js.
 *
 * Run only in local development.
 */

import app from "../src/app.js";
import env from "../src/config/env.js";

const SESSION_COOKIE_NAME = "queueless.sid";

let server;
let baseUrl;
let sessionCookie;
let csrfToken;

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

async function stopServer() {
  if (!server) return;

  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });

    server.closeAllConnections();
  });

  server = null;
}

async function runTests() {
  if (env.NODE_ENV === "production") {
    throw new Error("Cookie/CORS tests cannot run in production.");
  }

  console.log("\n=== COOKIE AND CORS INTEGRATION TESTS ===\n");

  await startServer();

  // TEST 1: Trusted frontend origin is allowed.
  const trustedPreflight = await fetch(`${baseUrl}/api/v1/auth/csrf-token`, {
    method: "OPTIONS",
    headers: {
      Origin: env.CLIENT_ORIGIN,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,x-csrf-token",
    },
  });

  assertTest(
    "1. Configured frontend origin allowed",
    trustedPreflight.headers.get("access-control-allow-origin") ===
      env.CLIENT_ORIGIN,
  );

  // TEST 2: Credentialed CORS is enabled.
  assertTest(
    "2. CORS credentials enabled",
    trustedPreflight.headers.get("access-control-allow-credentials") === "true",
  );

  // TEST 3: An unrelated origin is not allowed.
  const untrustedPreflight = await fetch(`${baseUrl}/api/v1/auth/csrf-token`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://untrusted.example",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,x-csrf-token",
    },
  });

  assertTest(
    "3. Untrusted origin is not granted CORS access",
    untrustedPreflight.headers.get("access-control-allow-origin") !==
      "https://untrusted.example",
  );

  // TEST 4: Generate a real session cookie.
  const tokenResponse = await fetch(`${baseUrl}/api/v1/auth/csrf-token`, {
    headers: {
      Origin: env.CLIENT_ORIGIN,
    },
  });

  const tokenData = await tokenResponse.json();

  assertTest(
    "4. CSRF endpoint responds successfully",
    tokenResponse.status === 200 &&
      typeof tokenData.data?.csrfToken === "string",
  );

  csrfToken = tokenData.data.csrfToken;

  const cookies = tokenResponse.headers.getSetCookie();

  const fullCookie = cookies.find((cookie) =>
    cookie.startsWith(`${SESSION_COOKIE_NAME}=`),
  );

  assertTest("5. Session cookie issued", Boolean(fullCookie));

  if (!fullCookie) {
    throw new Error("Cannot continue without session cookie.");
  }

  sessionCookie = fullCookie.split(";")[0];

  // TEST 6: Cookie security attributes.
  const lowerCookie = fullCookie.toLowerCase();

  assertTest("6. HttpOnly enabled", lowerCookie.includes("httponly"));

  assertTest(
    "7. SameSite=Lax configured",
    lowerCookie.includes("samesite=lax"),
  );

  assertTest("8. Cookie path is root", lowerCookie.includes("path=/"));

  assertTest(
    "9. Secure disabled in development",
    !lowerCookie.split(";").some((attribute) => attribute.trim() === "secure"),
  );

  // TEST 10: Cookie max-age matches configured session lifetime.
  // TEST 10: Cookie expiry matches configured session lifetime.
  const expiresMatch = fullCookie.match(/expires=([^;]+)/i);

  const actualExpiry = expiresMatch ? new Date(expiresMatch[1]).getTime() : NaN;

  const expectedExpiry = Date.now() + env.SESSION_MAX_AGE_MS;

  // Allow a small difference for request processing and HTTP date precision.
  const expiryDifference = Math.abs(actualExpiry - expectedExpiry);

  assertTest(
    "10. Cookie expiry matches configuration",
    Number.isFinite(actualExpiry) && expiryDifference < 10000,
  );

  // Clean up the temporary anonymous session.
  const logoutResponse = await fetch(`${baseUrl}/api/v1/auth/logout`, {
    method: "POST",
    headers: {
      Cookie: sessionCookie,
      "X-CSRF-Token": csrfToken,
    },
  });

  assertTest("11. Temporary session cleaned up", logoutResponse.status === 200);

  console.log("\nALL COOKIE AND CORS TESTS PASSED");
}

try {
  await runTests();
} catch (error) {
  console.error("\nCookie/CORS test failed:", error.message);
  process.exitCode = 1;
} finally {
  try {
    if (server && sessionCookie && csrfToken) {
      await fetch(`${baseUrl}/api/v1/auth/logout`, {
        method: "POST",
        headers: {
          Cookie: sessionCookie,
          "X-CSRF-Token": csrfToken,
        },
      });
    }
  } catch {
    // Preserve the original test failure.
  }

  await stopServer();
}
