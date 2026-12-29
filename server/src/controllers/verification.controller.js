/**
 * Email verification controller.
 *
 * Handles explicit email verification and resend requests.
 */

import {
  verifyEmail,
  resendVerification,
} from "../services/verification.service.js";

import env from "../config/env.js";

// Public response must not reveal whether an email exists.
const RESEND_RESPONSE = {
  success: true,
  message:
    "If the account is eligible, verification instructions will be provided.",
};

// Basic email format validation for the resend request.
function isValidEmail(email) {
  if (typeof email !== "string") {
    return false;
  }

  const normalizedEmail = email.trim();

  return (
    normalizedEmail.length <= 255 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  );
}

/**
 * POST /api/v1/auth/verify-email
 *
 * Expects the verification token in req.body.
 * CSRF middleware validates the request before this controller runs.
 */
export async function verifyEmailController(req, res, next) {
  try {
    const result = await verifyEmail(req.body?.token);

    if (!result.verified) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_OR_EXPIRED_TOKEN",
          message: "The verification link is invalid or has expired.",
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: "Email address verified successfully.",
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/v1/auth/resend-verification
 *
 * Expects { email } in the request body.
 *
 * This endpoint is public because unverified users cannot log in.
 * CSRF and rate-limit middleware protect it.
 */
export async function resendVerificationController(req, res, next) {
  try {
    // Production email delivery will be integrated in Phase 8.
    if (env.NODE_ENV === "production") {
      return res.status(503).json({
        success: false,
        error: {
          code: "VERIFICATION_RESEND_UNAVAILABLE",
          message: "Verification resend is temporarily unavailable.",
        },
      });
    }

    const email = req.body?.email;

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "A valid email address is required.",
        },
      });
    }

    const result = await resendVerification(email);

    // Only log a token when a new one was actually created.
    // Never return the raw token in the API response.
    if (result.resent) {
      const verificationUrl = new URL("/verify-email", env.CLIENT_ORIGIN);

      verificationUrl.searchParams.set("token", result.verificationToken);

      console.info("\n[QueueLess] Development email verification URL:");
      console.info(verificationUrl.toString());
      console.info("");
    }

    // Same response for existing, unknown, verified,
    // deactivated and cooldown-protected accounts.
    return res.status(202).json(RESEND_RESPONSE);
  } catch (error) {
    next(error);
  }
}
