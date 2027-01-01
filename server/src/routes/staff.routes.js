/**
 * Staff routes.
 *
 * Staff invitation acceptance requires an authenticated, verified account.
 * CSRF protection is applied globally by app.js.
 */

import { Router } from "express";

import { requireAuth } from "../middleware/auth.middleware.js";

import { invitationAcceptanceLimiter } from "../middleware/rate-limit.middleware.js";

import { acceptStaffInvitationController } from "../controllers/staff-invitation-acceptance.controller.js";

const router = Router();

router.post(
  "/invitations/accept",
  invitationAcceptanceLimiter,
  requireAuth,
  acceptStaffInvitationController,
);

export default router;
