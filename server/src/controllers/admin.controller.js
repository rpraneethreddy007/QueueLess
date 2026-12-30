/**
 * Admin controller.
 *
 * Handles platform-admin organization application requests.
 */

import {
  getPendingOrganizationApplications,
  decideOrganizationApplication as updateOrganizationDecision,
} from "../services/admin.service.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * GET /api/v1/admin/organization-applications
 *
 * Lists pending organization applications.
 */
export async function listOrganizationApplications(req, res, next) {
  try {
    const pageValue = req.query.page ?? "1";
    const limitValue = req.query.limit ?? "10";

    const isPositiveInteger = (value) =>
      typeof value === "string" &&
      /^\d+$/.test(value) &&
      Number.isSafeInteger(Number(value)) &&
      Number(value) > 0;

    if (!isPositiveInteger(pageValue) || !isPositiveInteger(limitValue)) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Page and limit must be positive integers.",
        },
      });
    }

    const page = Number(pageValue);
    const limit = Number(limitValue);

    if (limit > 50) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Limit cannot exceed 50.",
        },
      });
    }

    if (!Number.isSafeInteger((page - 1) * limit)) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "The requested page is too large.",
        },
      });
    }

    const result = await getPendingOrganizationApplications({
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/v1/admin/organizations/:id/decision
 *
 * Approves or rejects a pending organization application.
 */
export async function decideOrganizationApplication(req, res, next) {
  try {
    const { id } = req.params;

    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_ORGANIZATION_ID",
          message: "A valid organization ID is required.",
        },
      });
    }

    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Request body must be a valid object.",
        },
      });
    }

    const { decision, rejectionReason } = body;

    if (!["APPROVE", "REJECT"].includes(decision)) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_DECISION",
          message: "Decision must be APPROVE or REJECT.",
        },
      });
    }

    if (
      rejectionReason !== undefined &&
      rejectionReason !== null &&
      typeof rejectionReason !== "string"
    ) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_REJECTION_REASON",
          message: "Rejection reason must be text.",
        },
      });
    }

    const cleanReason =
      typeof rejectionReason === "string" ? rejectionReason.trim() : null;

    if (cleanReason && cleanReason.length > 1000) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_REJECTION_REASON",
          message: "Rejection reason cannot exceed 1000 characters.",
        },
      });
    }

    const organization = await updateOrganizationDecision({
      organizationId: id,
      decision,
      rejectionReason: cleanReason,
    });

    const action = decision === "APPROVE" ? "approved" : "rejected";

    return res.status(200).json({
      success: true,
      message: `Organization application ${action} successfully.`,
      data: {
        organization,
      },
    });
  } catch (error) {
    if (error.code === "ORGANIZATION_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        error: {
          code: "ORGANIZATION_NOT_FOUND",
          message: "Organization application not found.",
        },
      });
    }

    if (error.code === "APPLICATION_ALREADY_DECIDED") {
      return res.status(409).json({
        success: false,
        error: {
          code: "APPLICATION_ALREADY_DECIDED",
          message: "This application is no longer pending.",
        },
      });
    }

    return next(error);
  }
}
