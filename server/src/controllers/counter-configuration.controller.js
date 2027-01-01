/**
 * HTTP controllers for service counter management.
 */

import {
  createServiceCounter,
  listServiceCounters,
  updateServiceCounter,
  updateServiceCounterStatus,
} from "../services/counter-configuration.service.js";

import {
  validateCounterCreate,
  validateCounterStatusUpdate,
  validateCounterUpdate,
} from "../utils/counter-configuration-validation.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateRouteIds(req, res, includeCounterId = false) {
  if (!UUID_REGEX.test(req.params.serviceId || "")) {
    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_SERVICE_ID",
        message: "A valid service ID is required.",
      },
    });

    return false;
  }

  if (includeCounterId && !UUID_REGEX.test(req.params.counterId || "")) {
    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_COUNTER_ID",
        message: "A valid counter ID is required.",
      },
    });

    return false;
  }

  return true;
}

function sendCounterError(error, res, next) {
  const responses = {
    ORGANIZATION_NOT_FOUND: {
      status: 404,
      message: "Organization not found.",
    },
    ORGANIZATION_NOT_APPROVED: {
      status: 403,
      message: "Organization management is available only after approval.",
    },
    ORGANIZATION_ACCESS_DENIED: {
      status: 403,
      message: "Active owner membership is required.",
    },
    SERVICE_NOT_FOUND: {
      status: 404,
      message: "Service not found.",
    },
    COUNTER_NOT_FOUND: {
      status: 404,
      message: "Counter not found.",
    },
    STAFF_NOT_ELIGIBLE: {
      status: 422,
      message:
        "The selected user must be an active STAFF member of this organization.",
    },
    COUNTER_HAS_ACTIVE_TICKET: {
      status: 409,
      message: error.message,
    },
  };

  // The existing PostgreSQL trigger also validates staff assignments.
  // This catches a membership change that races the API-level check.
  if (error.code === "23514" || error.code === "23503") {
    return res.status(422).json({
      success: false,
      error: {
        code: "STAFF_NOT_ELIGIBLE",
        message:
          "The selected user is no longer an eligible active STAFF member of this organization.",
      },
    });
  }

  const response = responses[error.code];

  if (!response) {
    return next(error);
  }

  return res.status(response.status).json({
    success: false,
    error: {
      code: error.code,
      message: response.message,
    },
  });
}

/**
 * GET /api/v1/owner/organizations/:organizationId/services/:serviceId/counters
 */
export async function getServiceCounters(req, res, next) {
  if (!validateRouteIds(req, res)) return undefined;

  try {
    const result = await listServiceCounters(
      req.params.organizationId,
      req.params.serviceId,
      req.user.id,
    );

    if (!result) {
      return res.status(404).json({
        success: false,
        error: {
          code: "SERVICE_NOT_FOUND",
          message: "Service not found.",
        },
      });
    }

    return res.status(200).json({
      success: true,
      data: { ...result },
    });
  } catch (error) {
    return sendCounterError(error, res, next);
  }
}

/**
 * POST /api/v1/owner/organizations/:organizationId/services/:serviceId/counters
 */
export async function createCounter(req, res, next) {
  if (!validateRouteIds(req, res)) return undefined;

  const validation = validateCounterCreate(req.body);

  if (!validation.isValid) {
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Please provide valid counter details.",
        details: validation.errors,
      },
    });
  }

  try {
    const counter = await createServiceCounter(
      req.params.organizationId,
      req.params.serviceId,
      req.user.id,
      validation.data,
    );

    return res.status(201).json({
      success: true,
      message: "Counter created successfully.",
      data: { counter },
    });
  } catch (error) {
    return sendCounterError(error, res, next);
  }
}

/**
 * PATCH /api/v1/owner/organizations/:organizationId/services/:serviceId/counters/:counterId
 */
export async function updateCounter(req, res, next) {
  if (!validateRouteIds(req, res, true)) return undefined;

  const validation = validateCounterUpdate(req.body);

  if (!validation.isValid) {
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Please provide valid counter update details.",
        details: validation.errors,
      },
    });
  }

  try {
    const counter = await updateServiceCounter(
      req.params.organizationId,
      req.params.serviceId,
      req.params.counterId,
      req.user.id,
      validation.data,
    );

    return res.status(200).json({
      success: true,
      message: "Counter updated successfully.",
      data: { counter },
    });
  } catch (error) {
    return sendCounterError(error, res, next);
  }
}

/**
 * PATCH /api/v1/owner/organizations/:organizationId/services/:serviceId/counters/:counterId/status
 */
export async function updateCounterStatus(req, res, next) {
  if (!validateRouteIds(req, res, true)) return undefined;

  const validation = validateCounterStatusUpdate(req.body);

  if (!validation.isValid) {
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Please provide a valid counter status.",
        details: validation.errors,
      },
    });
  }

  try {
    const counter = await updateServiceCounterStatus(
      req.params.organizationId,
      req.params.serviceId,
      req.params.counterId,
      req.user.id,
      validation.data.isActive,
    );

    return res.status(200).json({
      success: true,
      message: "Counter status updated successfully.",
      data: { counter },
    });
  } catch (error) {
    return sendCounterError(error, res, next);
  }
}
