import { acceptStaffInvitation } from "../services/staff-invitation-acceptance.service.js";

import { validateStaffInvitationAcceptanceInput } from "../utils/staff-invitation-acceptance-validation.js";

const ERROR_RESPONSES = {
  INVITATION_INVALID: {
    status: 400,
    message: "This invitation is invalid or no longer available.",
  },
  INVITATION_EXPIRED: {
    status: 410,
    message: "This invitation has expired.",
  },
  INVITATION_REVOKED: {
    status: 410,
    message: "This invitation has been revoked.",
  },
  INVITATION_ALREADY_ACCEPTED: {
    status: 409,
    message: "This invitation has already been accepted.",
  },
  INVITATION_EMAIL_MISMATCH: {
    status: 403,
    message: "Sign in with the email address that received this invitation.",
  },
  ORGANIZATION_NOT_FOUND: {
    status: 404,
    message: "The organization associated with this invitation was not found.",
  },
  ORGANIZATION_NOT_APPROVED: {
    status: 403,
    message: "This organization is not approved to add staff members.",
  },
  USER_ALREADY_ORGANIZATION_MEMBER: {
    status: 409,
    message: "You already have an active membership in this organization.",
  },
  OWNER_MEMBERSHIP_EXISTS: {
    status: 409,
    message:
      "An existing owner membership cannot be changed through a staff invitation.",
  },
};

/**
 * POST /api/v1/staff/invitations/accept
 */
export async function acceptStaffInvitationController(req, res, next) {
  const validation = validateStaffInvitationAcceptanceInput(req.body);

  if (!validation.isValid) {
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid invitation acceptance details.",
        details: validation.errors,
      },
    });
  }

  try {
    const result = await acceptStaffInvitation(
      req.user.id,
      req.user.email,
      validation.data.token,
    );

    return res.status(200).json({
      success: true,
      message: "Staff invitation accepted successfully.",
      data: result,
    });
  } catch (error) {
    const response = ERROR_RESPONSES[error.code];

    if (response) {
      return res.status(response.status).json({
        success: false,
        error: {
          code: error.code,
          message: response.message,
        },
      });
    }

    return next(error);
  }
}
