/**
 * HTTP handlers for service operating hours.
 */

import {
  getServiceOperatingHours,
  replaceServiceOperatingHours,
} from "../services/operating-hours.service.js";

import { validateOperatingHours } from "../utils/operating-hours-validation.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function sendOperatingHoursError(error, res, next) {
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
    OPERATING_HOURS_SAVE_FAILED: {
      status: 500,
      message: "Operating hours could not be saved.",
    },
  };

  const response = responses[error.code];

  if (!response) return next(error);

  return res.status(response.status).json({
    success: false,
    error: {
      code: error.code,
      message: response.message,
    },
  });
}

/** GET /api/v1/owner/organizations/:organizationId/services/:serviceId/operating-hours */
export async function getOperatingHours(req, res, next) {
  if (!validateServiceId(req, res)) return undefined;

  try {
    const operatingHours = await getServiceOperatingHours(
      req.params.organizationId,
      req.params.serviceId,
      req.user.id,
    );

    if (!operatingHours) {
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
      data: { operatingHours },
    });
  } catch (error) {
    return sendOperatingHoursError(error, res, next);
  }
}

/** PUT /api/v1/owner/organizations/:organizationId/services/:serviceId/operating-hours */
export async function updateOperatingHours(req, res, next) {
  if (!validateServiceId(req, res)) return undefined;

  const validation = validateOperatingHours(req.body);

  if (!validation.isValid) {
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Please provide valid operating hours for all seven days.",
        details: validation.errors,
      },
    });
  }

  try {
    const operatingHours = await replaceServiceOperatingHours(
      req.params.organizationId,
      req.params.serviceId,
      req.user.id,
      validation.data.days,
    );

    return res.status(200).json({
      success: true,
      message: "Operating hours updated successfully.",
      data: { operatingHours },
    });
  } catch (error) {
    return sendOperatingHoursError(error, res, next);
  }
}
