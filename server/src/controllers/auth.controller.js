/**
 * Authentication controller.
 *
 * Handles HTTP requests for authentication.
 * Validation is performed before calling the service layer.
 */

import { validateRegistrationInput } from "../utils/auth-validation.js";
import { registerUser } from "../services/auth.service.js";

import env from "../config/env.js";

/**
 * POST /api/v1/auth/register
 *
 * Registers a customer and initiates email verification.
 */
export async function register(req, res, next) {
  try {
    // Do not allow production registration until an actual
    // email delivery provider is configured.
    // Resend integration is planned for a later project phase.
    if (env.NODE_ENV === "production") {
      return res.status(503).json({
        success: false,
        error: {
          code: "REGISTRATION_UNAVAILABLE",
          message: "Registration is temporarily unavailable.",
        },
      });
    }

    // Validate and normalize the incoming request body.
    const validation = validateRegistrationInput(req.body);

    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid registration details.",
          details: validation.errors,
        },
      });
    }

    // Create the user and verification token.
    const result = await registerUser(validation.data);

    // Return the same public response for new and existing emails.
    // This prevents attackers from discovering registered email addresses.
    if (result.created) {
      // Generate a frontend confirmation link.
      // Opening this link will only display the confirmation page.
      // The actual verification happens through an explicit POST request.
      const verificationUrl = new URL("/verify-email", env.CLIENT_ORIGIN);

      verificationUrl.searchParams.set("token", result.verificationToken);

      // Development-only URL logging.
      // The raw token must never be returned in the API response.
      console.info("\n[QueueLess] Development email verification URL:");
      console.info(verificationUrl.toString());
      console.info("");
    }

    return res.status(202).json({
      success: true,
      message:
        "If registration can be completed, verification instructions will be provided.",
    });
  } catch (error) {
    // Pass unexpected errors to the centralized error handler.
    next(error);
  }
}
