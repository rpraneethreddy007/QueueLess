/**
 * Owner controller.
 *
 * Handles organization application requests from authenticated users.
 */

import { validateOrganizationApplication } from "../utils/organization-validation.js";
import { createOrganizationApplication } from "../services/organization.service.js";

/**
 * POST /api/v1/owner/organizations
 *
 * Creates a pending organization application and assigns
 * the authenticated user as its owner.
 */
export async function applyForOrganization(req, res, next) {
  try {
    // Validate and normalize the submitted organization details.
    const validation = validateOrganizationApplication(req.body);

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

    // Create the organization and owner membership transactionally.
    const organization = await createOrganizationApplication({
      userId: req.user.id,
      organization: validation.data,
    });

    return res.status(201).json({
      success: true,
      message: "Organization application submitted successfully.",
      data: {
        organization,
      },
    });
  } catch (error) {
    // A user cannot submit another application while one is pending.
    if (error.code === "DUPLICATE_PENDING_APPLICATION") {
      return res.status(409).json({
        success: false,
        error: {
          code: "DUPLICATE_PENDING_APPLICATION",
          message: "You already have a pending organization application.",
        },
      });
    }

    // Handle a rare generated slug collision.
    if (error.code === "ORGANIZATION_SLUG_CONFLICT") {
      return res.status(409).json({
        success: false,
        error: {
          code: "ORGANIZATION_SLUG_CONFLICT",
          message: "Unable to create the organization URL. Please try again.",
        },
      });
    }

    return next(error);
  }
}
