/**
 * Staff invitation controller.
 *
 * Validates HTTP input and maps invitation service errors to API responses.
 */

import {
  createStaffInvitation as createStaffInvitationService,
  listStaffInvitations,
  resendStaffInvitation as resendStaffInvitationService,
  revokeStaffInvitation as revokeStaffInvitationService,
} from "../services/staff-invitation.service.js";

import { validateStaffInvitationCreate } from "../utils/staff-invitation-validation.js";

function sendInvitationError(error, res, next) {
  const responses = {
    ORGANIZATION_NOT_FOUND: {
      status: 404,
      message: "Organization not found.",
    },
    ORGANIZATION_NOT_APPROVED: {
      status: 403,
      message:
        "Staff invitations are available only for approved organizations.",
    },
    ORGANIZATION_ACCESS_DENIED: {
      status: 403,
      message: "Active owner membership is required.",
    },
    USER_ALREADY_ORGANIZATION_MEMBER: {
      status: 409,
      message: "This user is already an active member of the organization.",
    },
    INVITATION_ALREADY_EXISTS: {
      status: 409,
      message: "A pending invitation already exists for this email address.",
    },
    INVITATION_NOT_FOUND: {
      status: 404,
      message: "Staff invitation not found.",
    },
    INVALID_INVITATION_ID: {
      status: 400,
      message: "Invalid invitation ID.",
    },
    INVITATION_ALREADY_ACCEPTED: {
      status: 409,
      message: "An accepted invitation cannot be modified.",
    },
    INVITATION_ALREADY_REVOKED: {
      status: 409,
      message: "This invitation has already been revoked.",
    },
    INVITATION_EXPIRED: {
      status: 409,
      message: "An expired invitation cannot be revoked.",
    },
    INVITATION_NOT_REVOCABLE: {
      status: 409,
      message: "The invitation can no longer be revoked.",
    },
    INVITATION_STILL_PENDING: {
      status: 409,
      message:
        "This invitation is still pending. Revoke it before creating a replacement.",
    },
    INVITATION_DELIVERY_NOT_CONFIGURED: {
      status: 503,
      message:
        "Staff invitation delivery is not configured in this environment.",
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

/**
 * GET /api/v1/owner/organizations/:organizationId/staff-invitations
 */
export async function getStaffInvitations(req, res, next) {
  try {
    const invitations = await listStaffInvitations(
      req.params.organizationId,
      req.user.id,
    );

    return res.status(200).json({
      success: true,
      data: { invitations },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/v1/owner/organizations/:organizationId/staff-invitations
 */
export async function createStaffInvitation(req, res, next) {
  const validation = validateStaffInvitationCreate(req.body);

  if (!validation.isValid) {
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Please provide a valid staff email address.",
        details: validation.errors,
      },
    });
  }

  try {
    const result = await createStaffInvitationService(
      req.params.organizationId,
      req.user.id,
      validation.data.email,
    );

    return res.status(201).json({
      success: true,
      message: "Staff invitation created successfully.",
      data: {
        invitation: result.invitation,
        developmentInviteUrl: result.developmentInviteUrl,
      },
    });
  } catch (error) {
    return sendInvitationError(error, res, next);
  }
}

/**
 * PATCH
 * /api/v1/owner/organizations/:organizationId/staff-invitations/:invitationId/revoke
 */
export async function revokeStaffInvitation(req, res, next) {
  try {
    const invitation = await revokeStaffInvitationService(
      req.params.organizationId,
      req.user.id,
      req.params.invitationId,
    );

    return res.status(200).json({
      success: true,
      message: "Staff invitation revoked successfully.",
      data: { invitation },
    });
  } catch (error) {
    return sendInvitationError(error, res, next);
  }
}

/**
 * POST
 * /api/v1/owner/organizations/:organizationId/staff-invitations/:invitationId/resend
 */
export async function resendStaffInvitation(req, res, next) {
  try {
    const result = await resendStaffInvitationService(
      req.params.organizationId,
      req.user.id,
      req.params.invitationId,
    );

    return res.status(200).json({
      success: true,
      message: "Staff invitation resent successfully.",
      data: {
        invitation: result.invitation,
        developmentInviteUrl: result.developmentInviteUrl,
      },
    });
  } catch (error) {
    return sendInvitationError(error, res, next);
  }
}
