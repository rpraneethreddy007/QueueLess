/**
 * Owner organization and service configuration controller.
 */

import {
  createOrganizationService,
  getOrganizationConfiguration,
  getOrganizationService,
  listOrganizationServices,
  updateOrganizationConfiguration,
  updateOrganizationService,
  updateOrganizationServiceStatus,
} from "../services/owner-configuration.service.js";

import { validateOrganizationConfigurationUpdate } from "../utils/organization-configuration-validation.js";

import {
  validateServiceCreate,
  validateServiceStatusUpdate,
  validateServiceUpdate,
} from "../utils/service-configuration-validation.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sendConfigurationError(error, res, next) {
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
    SERVICE_SLUG_CONFLICT: {
      status: 409,
      message:
        "A service with a conflicting slug already exists. Please try again.",
    },
    SERVICE_ACTIVATION_REQUIREMENTS_NOT_MET: {
      status: 409,
      message: error.message,
    },
  };

  const response = responses[error.code];
  if (!response) return next(error);

  return res.status(response.status).json({
    success: false,
    error: {
      code: error.code,
      message: response.message,
      ...(error.details ? { details: error.details } : {}),
    },
  });
}

function validateServiceId(req, res) {
  if (UUID_REGEX.test(req.params.serviceId || "")) return true;

  res.status(400).json({
    success: false,
    error: {
      code: "INVALID_SERVICE_ID",
      message: "A valid service ID is required.",
    },
  });

  return false;
}

/**
 * GET /api/v1/owner/organizations/:organizationId
 */
export async function getOrganizationOverview(req, res, next) {
  try {
    const organization = await getOrganizationConfiguration(
      req.params.organizationId,
      req.user.id,
    );

    if (!organization) {
      return res.status(404).json({
        success: false,
        error: {
          code: "ORGANIZATION_NOT_FOUND",
          message: "Organization not found.",
        },
      });
    }

    return res.status(200).json({
      success: true,
      data: { organization },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/v1/owner/organizations/:organizationId
 */
export async function updateOrganizationProfile(req, res, next) {
  try {
    const validation = validateOrganizationConfigurationUpdate(req.body);

    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please correct the organization details.",
          details: validation.errors,
        },
      });
    }

    const organization = await updateOrganizationConfiguration(
      req.params.organizationId,
      req.user.id,
      validation.data,
    );

    return res.status(200).json({
      success: true,
      message: "Organization profile updated successfully.",
      data: { organization },
    });
  } catch (error) {
    return sendConfigurationError(error, res, next);
  }
}

/**
 * GET /api/v1/owner/organizations/:organizationId/services
 */
export async function getOrganizationServices(req, res, next) {
  try {
    const services = await listOrganizationServices(
      req.params.organizationId,
      req.user.id,
    );

    return res.status(200).json({
      success: true,
      data: { services },
    });
  } catch (error) {
    return sendConfigurationError(error, res, next);
  }
}

/**
 * POST /api/v1/owner/organizations/:organizationId/services
 */
export async function createService(req, res, next) {
  try {
    const validation = validateServiceCreate(req.body);

    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please correct the service details.",
          details: validation.errors,
        },
      });
    }

    const service = await createOrganizationService(
      req.params.organizationId,
      req.user.id,
      validation.data,
    );

    return res.status(201).json({
      success: true,
      message:
        "Service created successfully. Configure its operating hours and counters before activation.",
      data: { service },
    });
  } catch (error) {
    return sendConfigurationError(error, res, next);
  }
}

/**
 * GET /api/v1/owner/organizations/:organizationId/services/:serviceId
 */
export async function getService(req, res, next) {
  if (!validateServiceId(req, res)) return undefined;

  try {
    const service = await getOrganizationService(
      req.params.organizationId,
      req.params.serviceId,
      req.user.id,
    );

    if (!service) {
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
      data: { service },
    });
  } catch (error) {
    return sendConfigurationError(error, res, next);
  }
}

/**
 * PATCH /api/v1/owner/organizations/:organizationId/services/:serviceId
 */
export async function updateService(req, res, next) {
  if (!validateServiceId(req, res)) return undefined;

  try {
    const validation = validateServiceUpdate(req.body);

    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please correct the service details.",
          details: validation.errors,
        },
      });
    }

    const service = await updateOrganizationService(
      req.params.organizationId,
      req.params.serviceId,
      req.user.id,
      validation.data,
    );

    return res.status(200).json({
      success: true,
      message: "Service updated successfully.",
      data: { service },
    });
  } catch (error) {
    return sendConfigurationError(error, res, next);
  }
}

/**
 * PATCH /api/v1/owner/organizations/:organizationId/services/:serviceId/status
 */
export async function updateServiceStatus(req, res, next) {
  if (!validateServiceId(req, res)) return undefined;

  try {
    const validation = validateServiceStatusUpdate(req.body);

    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "A valid service status is required.",
          details: validation.errors,
        },
      });
    }

    const service = await updateOrganizationServiceStatus(
      req.params.organizationId,
      req.params.serviceId,
      req.user.id,
      validation.data.isActive,
    );

    return res.status(200).json({
      success: true,
      message: validation.data.isActive
        ? "Service activated successfully."
        : "Service deactivated successfully.",
      data: { service },
    });
  } catch (error) {
    return sendConfigurationError(error, res, next);
  }
}
