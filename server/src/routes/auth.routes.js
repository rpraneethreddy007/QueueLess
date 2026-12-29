/**
 * Authentication routes.
 *
 * Maps authentication endpoints to their controllers.
 * Rate limiters run before their corresponding controllers.
 */

import { Router } from "express";

import { register } from "../controllers/auth.controller.js";
import { login } from "../controllers/login.controller.js";

import {
  verifyEmailController,
  resendVerificationController,
} from "../controllers/verification.controller.js";

import { getCurrentUser, logout } from "../controllers/session.controller.js";

import { getCsrfToken } from "../controllers/csrf.controller.js";

import { requireAuth } from "../middleware/auth.middleware.js";

import {
  loginLimiter,
  registrationLimiter,
  verificationLimiter,
  resendVerificationLimiter,
} from "../middleware/rate-limit.middleware.js";

const router = Router();

// Generate a CSRF token for the current session.
router.get("/csrf-token", getCsrfToken);

// Customer registration.
router.post("/register", registrationLimiter, register);

// Customer login.
router.post("/login", loginLimiter, login);

// Explicit email verification.
// GET requests must not consume or verify tokens.
router.post("/verify-email", verificationLimiter, verifyEmailController);

// Resend verification instructions.
// Public access is necessary because unverified users cannot log in.
router.post(
  "/resend-verification",
  resendVerificationLimiter,
  resendVerificationController,
);

// Get the currently authenticated user.
router.get("/me", requireAuth, getCurrentUser);

// Destroy the current session.
router.post("/logout", logout);

export default router;
