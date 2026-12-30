/**
 * Organization controller.
 *
 * Handles public organization discovery requests.
 */

import {
  getPublicOrganizations,
  getPublicOrganizationBySlug,
  getPublicOrganizationServicesBySlug,
} from "../services/organization.service.js";

/**
 * GET /api/v1/organizations
 *
 * Returns approved organizations with optional search,
 * category filtering, and pagination.
 */
export async function listPublicOrganizations(req, res, next) {
  try {
    const { search, category } = req.query;

    // Reject repeated query parameters and non-string values.
    if (
      (search !== undefined && typeof search !== "string") ||
      (category !== undefined && typeof category !== "string")
    ) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Search and category must be single text values.",
        },
      });
    }

    const cleanSearch = search?.trim() || undefined;
    const cleanCategory = category?.trim() || undefined;

    // Keep query lengths within reasonable limits.
    if (
      (cleanSearch && cleanSearch.length > 100) ||
      (cleanCategory && cleanCategory.length > 80)
    ) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Search or category exceeds the allowed length.",
        },
      });
    }

    // Default pagination values.
    const pageValue = req.query.page ?? "1";
    const limitValue = req.query.limit ?? "12";

    // Validate positive integer values.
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

    // Prevent unsafe or excessively large SQL offsets.
    if (!Number.isSafeInteger((page - 1) * limit)) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "The requested page is too large.",
        },
      });
    }

    const result = await getPublicOrganizations({
      search: cleanSearch,
      category: cleanCategory,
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
 * GET /api/v1/organizations/:slug
 *
 * Returns public details of one approved organization.
 */
export async function getPublicOrganizationDetails(req, res, next) {
  try {
    const slug = req.params.slug.trim();

    const organization = await getPublicOrganizationBySlug(slug);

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
      data: organization,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/organizations/:slug/services
 *
 * Returns active services belonging to one approved organization.
 */
export async function listPublicOrganizationServices(req, res, next) {
  try {
    const slug = req.params.slug.trim();

    const services = await getPublicOrganizationServicesBySlug(slug);

    if (services === null) {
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
      data: {
        services,
      },
    });
  } catch (error) {
    return next(error);
  }
}
