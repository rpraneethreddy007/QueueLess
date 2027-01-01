import { rateLimit } from "express-rate-limit";

// Common configuration for authentication rate limiters.
function createAuthRateLimiter({ windowMs, limit, identifier }) {
  return rateLimit({
    // Duration of the rate-limit window.
    windowMs,

    // Maximum requests allowed from one IP during the window.
    limit,

    // Include modern rate-limit response headers.
    standardHeaders: "draft-8",
    legacyHeaders: false,

    // Identify the purpose of this rate limit.
    identifier,

    // Return a consistent JSON response when the limit is exceeded.
    handler(req, res) {
      return res.status(429).json({
        success: false,
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: "Too many requests. Please try again later.",
        },
      });
    },
  });
}

// Maximum 5 login attempts per 15 minutes per IP.
export const loginLimiter = createAuthRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  identifier: "login",
});

// Maximum 5 registration attempts per hour per IP.
export const registrationLimiter = createAuthRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  identifier: "registration",
});

// Maximum 10 verification attempts per 15 minutes per IP.
export const verificationLimiter = createAuthRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  identifier: "email-verification",
});

// Maximum 3 resend requests per hour per IP.
export const resendVerificationLimiter = createAuthRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  identifier: "resend-verification",
});

// Maximum 10 staff invitation acceptance attempts per 15 minutes per IP.
export const invitationAcceptanceLimiter = createAuthRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  identifier: "staff-invitation-acceptance",
});