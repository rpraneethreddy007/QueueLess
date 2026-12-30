/**
 * Owner routes.
 *
 * Defines endpoints available to authenticated organization owners.
 */

import { Router } from "express";

import { requireAuth } from "../middleware/auth.middleware.js";
import { applyForOrganization } from "../controllers/owner.controller.js";

const router = Router();

// Organization applications require an authenticated,
// verified, and active user.
router.post("/organizations", requireAuth, applyForOrganization);

export default router;
