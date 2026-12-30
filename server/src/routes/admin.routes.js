/**
 * Platform-admin routes.
 *
 * Every route requires authentication and platform-admin authorization.
 */

import { Router } from "express";

import { requireAuth } from "../middleware/auth.middleware.js";
import { requirePlatformAdmin } from "../middleware/platform-admin.middleware.js";

import {
  listOrganizationApplications,
  decideOrganizationApplication,
} from "../controllers/admin.controller.js";

const router = Router();

// All routes below require an authenticated platform administrator.
router.use(requireAuth, requirePlatformAdmin);

// List pending organization applications.
router.get("/organization-applications", listOrganizationApplications);

// Approve or reject a pending organization application.
router.patch("/organizations/:id/decision", decideOrganizationApplication);

export default router;
