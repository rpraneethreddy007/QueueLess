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

/**
 * Register a new customer account.
 *
 * The backend returns a generic 202 response. Verification instructions
 * are delivered through the development console until email delivery
 * is integrated in Phase 8.
 */
export async function registerUser(fullName, email, password) {
  return apiRequest("/auth/register", {
    method: "POST",
    body: JSON.stringify({
      fullName,
      email,
      password,
    }),
  });
}

/**
 * Verify an email address using the token from the verification URL.
 */
export async function verifyUserEmail(token) {
  return apiRequest("/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

/**
 * Request another email verification link.
 *
 * The backend intentionally returns a generic response to avoid
 * revealing whether an email address belongs to an account.
 */
export async function resendUserVerification(email) {
  return apiRequest("/auth/resend-verification", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

/**
 * Accept a staff invitation for the currently authenticated user.
 *
 * The backend checks the invitation token, authenticated email,
 * organization approval and membership eligibility.
 */
export async function acceptStaffInvitation(token) {
  const response = await apiRequest("/staff/invitations/accept", {
    method: "POST",
    body: JSON.stringify({ token }),
  });

  return response.data;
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
  return apiRequest(`/organizations/${encodeURIComponent(slug)}/services`, {
    method: "GET",
    signal,
  });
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
export async function getPendingOrganizationApplications(page = 1, limit = 10) {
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

/**
 * Retrieve the authenticated user's organization overview.
 *
 * Accessible to active OWNER and STAFF memberships.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {AbortSignal} signal - Cancels an outdated request.
 * @returns {Promise<Object>} Organization overview.
 */
export async function getOrganizationOverview(organizationId, signal) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}`,
    {
      method: "GET",
      signal,
    },
  );

  return response.data.organization;
}


/**
 * Update the editable profile fields of an organization.
 *
 * The backend validates the six supported fields and independently
 * verifies active OWNER membership and organization approval.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {Object} updates - Partial organization profile update.
 * @returns {Promise<Object>} Updated organization.
 */
export async function updateOrganizationProfile(organizationId, updates) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(updates),
    },
  );

  return response.data.organization;
}

/**
 * Retrieve services belonging to an organization.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {AbortSignal} signal - Cancels an outdated request.
 * @returns {Promise<Array>} Organization services.
 */
export async function getOrganizationServices(organizationId, signal) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/services`,
    {
      method: "GET",
      signal,
    },
  );

  return response.data.services;
}

/**
 * Create an inactive service for an organization.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {Object} service - Validated service configuration.
 * @returns {Promise<Object>} Created service.
 */
export async function createOrganizationService(organizationId, service) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/services`,
    {
      method: "POST",
      body: JSON.stringify(service),
    },
  );

  return response.data.service;
}

/**
 * Update an existing service.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {string} serviceId - Service UUID.
 * @param {Object} service - Service fields to update.
 * @returns {Promise<Object>} Updated service.
 */
export async function updateOrganizationService(
  organizationId,
  serviceId,
  service,
) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/services/${encodeURIComponent(serviceId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(service),
    },
  );

  return response.data.service;
}

/**
 * Activate or deactivate a service.
 *
 * Activation requires all seven operating-hours records and at least
 * one active counter. Deactivation preserves the service and its history.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {string} serviceId - Service UUID.
 * @param {boolean} isActive - Desired service status.
 * @returns {Promise<Object>} Updated service.
 */
export async function updateOrganizationServiceStatus(
  organizationId,
  serviceId,
  isActive,
) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/services/${encodeURIComponent(serviceId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    },
  );

  return response.data.service;
}



/**
 * Retrieve counters and eligible staff for one organization service.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {string} serviceId - Service UUID.
 * @param {AbortSignal} signal - Cancels an outdated request.
 * @returns {Promise<Object>} Counter configuration and available staff.
 */
export async function getOrganizationServiceCounters(
  organizationId,
  serviceId,
  signal,
) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/services/${encodeURIComponent(serviceId)}/counters`,
    {
      method: "GET",
      signal,
    },
  );

  return response.data;
}

/**
 * Create a counter for one organization service.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {string} serviceId - Service UUID.
 * @param {Object} counter - Counter name and optional staff assignment.
 * @returns {Promise<Object>} Created counter.
 */
export async function createOrganizationServiceCounter(
  organizationId,
  serviceId,
  counter,
) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/services/${encodeURIComponent(serviceId)}/counters`,
    {
      method: "POST",
      body: JSON.stringify(counter),
    },
  );

  return response.data.counter;
}

/**
 * Update a counter's name and/or staff assignment.
 *
 * Send assignedStaffUserId: null to unassign the current staff member.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {string} serviceId - Service UUID.
 * @param {string} counterId - Counter UUID.
 * @param {Object} counter - Supported counter fields.
 * @returns {Promise<Object>} Updated counter.
 */
export async function updateOrganizationServiceCounter(
  organizationId,
  serviceId,
  counterId,
  counter,
) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/services/${encodeURIComponent(serviceId)}/counters/${encodeURIComponent(counterId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(counter),
    },
  );

  return response.data.counter;
}

/**
 * Activate or deactivate a service counter.
 *
 * Deactivation is rejected by the backend if the counter has
 * a CALLED or SERVING ticket.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {string} serviceId - Service UUID.
 * @param {string} counterId - Counter UUID.
 * @param {boolean} isActive - Desired status.
 * @returns {Promise<Object>} Updated counter.
 */
export async function updateOrganizationServiceCounterStatus(
  organizationId,
  serviceId,
  counterId,
  isActive,
) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/services/${encodeURIComponent(serviceId)}/counters/${encodeURIComponent(counterId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    },
  );

  return response.data.counter;
}



/**
 * Retrieve operating hours for one organization service.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {string} serviceId - Service UUID.
 * @param {AbortSignal} signal - Cancels an outdated request.
 * @returns {Promise<Object>} Operating-hours configuration.
 */
export async function getOrganizationServiceOperatingHours(
  organizationId,
  serviceId,
  signal,
) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/services/${encodeURIComponent(serviceId)}/operating-hours`,
    {
      method: "GET",
      signal,
    },
  );

  return response.data.operatingHours;
}

/**
 * Replace all seven operating days for one organization service.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {string} serviceId - Service UUID.
 * @param {{ days: Array<Object> }} operatingHours - Seven-day schedule.
 * @returns {Promise<Object>} Saved operating-hours configuration.
 */
export async function updateOrganizationServiceOperatingHours(
  organizationId,
  serviceId,
  operatingHours,
) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/services/${encodeURIComponent(serviceId)}/operating-hours`,
    {
      method: "PUT",
      body: JSON.stringify(operatingHours),
    },
  );

  return response.data.operatingHours;
}



/**
 * Retrieve staff invitations for an approved organization.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {AbortSignal} signal - Cancels an outdated request.
 * @returns {Promise<Array>} Staff invitations.
 */
export async function getOrganizationStaffInvitations(
  organizationId,
  signal,
) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/staff-invitations`,
    {
      method: "GET",
      signal,
    },
  );

  return response.data.invitations;
}

/**
 * Create a staff invitation.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {string} email - Invitee email address.
 * @returns {Promise<Object>} Invitation and optional development URL.
 */
export async function createOrganizationStaffInvitation(
  organizationId,
  email,
) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/staff-invitations`,
    {
      method: "POST",
      body: JSON.stringify({ email }),
    },
  );

  return response.data;
}

/**
 * Revoke a pending staff invitation.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {string} invitationId - Invitation UUID.
 * @returns {Promise<Object>} Updated invitation.
 */
export async function revokeOrganizationStaffInvitation(
  organizationId,
  invitationId,
) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/staff-invitations/${encodeURIComponent(invitationId)}/revoke`,
    {
      method: "PATCH",
    },
  );

  return response.data.invitation;
}

/**
 * Resend an expired or revoked invitation.
 *
 * @param {string} organizationId - Organization UUID.
 * @param {string} invitationId - Invitation UUID.
 * @returns {Promise<Object>} Replacement invitation and optional development URL.
 */
export async function resendOrganizationStaffInvitation(
  organizationId,
  invitationId,
) {
  const response = await apiRequest(
    `/owner/organizations/${encodeURIComponent(organizationId)}/staff-invitations/${encodeURIComponent(invitationId)}/resend`,
    {
      method: "POST",
    },
  );

  return response.data;
}
