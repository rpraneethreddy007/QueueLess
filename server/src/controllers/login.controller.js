/**
 * Login controller.
 *
 * Handles HTTP login requests and creates authenticated sessions.
 */

import { validateLoginInput } from "../utils/auth-validation.js";
import { authenticateUser } from "../services/login.service.js";
import { generateCsrfToken } from "../middleware/csrf.middleware.js";

/**
 * POST /api/v1/auth/login
 *
 * Authenticates a user and creates a new server-side session.
 */
export async function login(req, res, next) {
  try {
    // Validate the incoming login data.
    const validation = validateLoginInput(req.body);

    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid login details.",
          details: validation.errors,
        },
      });
    }

    // Check credentials and account eligibility.
    const result = await authenticateUser(validation.data);

    // Use the same response for incorrect credentials,
    // unverified accounts, and deactivated accounts.
    if (!result.authenticated) {
      return res.status(401).json({
        success: false,
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Email or password is incorrect.",
        },
      });
    }

    // Regenerate the session ID to prevent session fixation.
    await new Promise((resolve, reject) => {
      req.session.regenerate((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    });

    // Store only the authenticated user's ID in the session.
    req.session.userId = result.user.id;

    // Generate a fresh CSRF token for the new session.
    const csrfToken = generateCsrfToken(req);

    // Wait until the session is stored in PostgreSQL.
    await new Promise((resolve, reject) => {
      req.session.save((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    });

    // Return safe user information and the new CSRF token.
    return res.status(200).json({
      success: true,
      message: "Login successful.",
      data: {
        user: result.user,
        csrfToken,
      },
    });
  } catch (error) {
    // Forward unexpected errors to centralized error handling.
    next(error);
  }
}
