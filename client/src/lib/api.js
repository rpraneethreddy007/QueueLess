const API_BASE_URL = "http://localhost:5000/api/v1";

let csrfToken = null;

// Custom error class for consistent API error handling.
export class ApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Store the latest CSRF token in memory.
export function setCsrfToken(token) {
  csrfToken = token;
}

// Clear the token after logout.
export function clearCsrfToken() {
  csrfToken = null;
}

// Common function for communicating with the backend.
async function apiRequest(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  const method = (options.method || "GET").toUpperCase();

  // All state-changing requests require a CSRF token.
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    if (!csrfToken) {
      throw new ApiError(
        "CSRF token is unavailable. Please refresh and try again.",
        403,
        "CSRF_TOKEN_MISSING",
      );
    }

    headers["X-CSRF-Token"] = csrfToken;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    method,
    headers,
    credentials: "include",
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      payload?.error?.message || "Something went wrong.",
      response.status,
      payload?.error?.code || "API_ERROR",
      payload?.error?.details,
    );
  }

  return payload;
}

// Establish an anonymous session and obtain its CSRF token.
export async function initializeCsrf() {
  const response = await apiRequest("/auth/csrf-token");

  const token = response?.data?.csrfToken;

  if (!token) {
    throw new Error("Backend did not return a CSRF token.");
  }

  setCsrfToken(token);

  return token;
}

// Authenticate an existing account.
export async function loginUser(email, password) {
  const response = await apiRequest("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });

  // Login regenerates the session, so replace the old CSRF token.
  if (response?.data?.csrfToken) {
    setCsrfToken(response.data.csrfToken);
  }

  return response.data.user;
}

// Retrieve the currently authenticated user.
export async function getCurrentUser() {
  const response = await apiRequest("/auth/me");

  return {
    user: response.data.user,
    memberships: response.data.memberships,
    isPlatformAdmin: response.data.isPlatformAdmin,
  };
}

// Destroy the current authenticated session.
export async function logoutUser() {
  try {
    return await apiRequest("/auth/logout", {
      method: "POST",
    });
  } finally {
    clearCsrfToken();
  }
}



/**
 * Retrieve approved organizations for public discovery.
 *
 * @param {Object} filters - Search, category, and pagination filters.
 * @param {AbortSignal} signal - Cancels an outdated request.
 */
export async function getPublicOrganizations({
  search = "",
  category = "",
  page = 1,
  limit = 12,
  signal,
} = {}) {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  if (search.trim()) {
    query.set("search", search.trim());
  }

  if (category.trim()) {
    query.set("category", category.trim());
  }

  return apiRequest(`/organizations?${query.toString()}`, {
    method: "GET",
    signal,
  });
}


/**
 * Retrieve public details of one approved organization.
 *
 * @param {string} slug - Organization's public URL slug.
 * @param {AbortSignal} signal - Cancels an outdated request.
 */
export async function getPublicOrganizationBySlug(slug, signal) {
  return apiRequest(`/organizations/${encodeURIComponent(slug)}`, {
    method: "GET",
    signal,
  });
}

/**
 * Retrieve active services of one approved organization.
 *
 * @param {string} slug - Organization's public URL slug.
 * @param {AbortSignal} signal - Cancels an outdated request.
 */
export async function getPublicOrganizationServices(slug, signal) {
  return apiRequest(
    `/organizations/${encodeURIComponent(slug)}/services`,
    {
      method: "GET",
      signal,
    },
  );
}



/**
 * Submit an application to register a new organization.
 *
 * The backend creates the organization in PENDING_APPROVAL state
 * and assigns the authenticated user as its OWNER.
 *
 * @param {Object} organization - Organization application details.
 */
export async function applyForOrganization(organization) {
  return apiRequest("/owner/organizations", {
    method: "POST",
    body: JSON.stringify(organization),
  });
}




/**
 * Retrieve pending organization applications for platform administrators.
 *
 * @param {number} page - Requested page number.
 * @param {number} limit - Number of applications per page.
 */
export async function getPendingOrganizationApplications(
  page = 1,
  limit = 10,
) {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  const response = await apiRequest(
    `/admin/organization-applications?${query.toString()}`,
  );

  return response.data;
}

/**
 * Approve or reject a pending organization application.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {"APPROVE" | "REJECT"} decision - Admin decision.
 * @param {string | null} rejectionReason - Optional rejection reason.
 */
export async function decideOrganizationApplication(
  organizationId,
  decision,
  rejectionReason = null,
) {
  return apiRequest(
    `/admin/organizations/${encodeURIComponent(organizationId)}/decision`,
    {
      method: "PATCH",
      body: JSON.stringify({
        decision,
        rejectionReason,
      }),
    },
  );
}
