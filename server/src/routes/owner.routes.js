/**
 * Owner routes.
 *
 * Defines organization application, organization profile, service,
 * operating-hours, counter configuration and staff invitation endpoints.
 */

import { Router } from "express";

import { requireAuth } from "../middleware/auth.middleware.js";

import {
  requireApprovedOrganization,
  requireOrganizationRole,
} from "../middleware/organization.middleware.js";

import { applyForOrganization } from "../controllers/owner.controller.js";

import {
  createService,
  getOrganizationOverview,
  getOrganizationServices,
  getService,
  updateOrganizationProfile,
  updateService,
  updateServiceStatus,
} from "../controllers/owner-configuration.controller.js";

import {
  getOperatingHours,
  updateOperatingHours,
} from "../controllers/operating-hours.controller.js";

import {
  createCounter,
  getServiceCounters,
  updateCounter,
  updateCounterStatus,
} from "../controllers/counter-configuration.controller.js";

import {
  createStaffInvitation,
  getStaffInvitations,
  resendStaffInvitation,
  revokeStaffInvitation,
} from "../controllers/staff-invitation.controller.js";

const router = Router();

// Organization application.
router.post("/organizations", requireAuth, applyForOrganization);

// Organization overview.
router.get(
  "/organizations/:organizationId",
  requireAuth,
  requireOrganizationRole("OWNER", "STAFF"),
  getOrganizationOverview,
);

// Organization profile update.
router.patch(
  "/organizations/:organizationId",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  updateOrganizationProfile,
);

// Service collection.
router.get(
  "/organizations/:organizationId/services",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  getOrganizationServices,
);

router.post(
  "/organizations/:organizationId/services",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  createService,
);

// Individual service operations.
router.get(
  "/organizations/:organizationId/services/:serviceId",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  getService,
);

router.patch(
  "/organizations/:organizationId/services/:serviceId",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  updateService,
);

router.patch(
  "/organizations/:organizationId/services/:serviceId/status",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  updateServiceStatus,
);

// Operating hours.
router.get(
  "/organizations/:organizationId/services/:serviceId/operating-hours",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  getOperatingHours,
);

router.put(
  "/organizations/:organizationId/services/:serviceId/operating-hours",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  updateOperatingHours,
);

// Counter collection.
router.get(
  "/organizations/:organizationId/services/:serviceId/counters",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  getServiceCounters,
);

router.post(
  "/organizations/:organizationId/services/:serviceId/counters",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  createCounter,
);

// Individual counter operations.
router.patch(
  "/organizations/:organizationId/services/:serviceId/counters/:counterId",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  updateCounter,
);

router.patch(
  "/organizations/:organizationId/services/:serviceId/counters/:counterId/status",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  updateCounterStatus,
);

// Staff invitation collection.
router.get(
  "/organizations/:organizationId/staff-invitations",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  getStaffInvitations,
);

router.post(
  "/organizations/:organizationId/staff-invitations",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  createStaffInvitation,
);

// Revoke a pending staff invitation.
router.patch(
  "/organizations/:organizationId/staff-invitations/:invitationId/revoke",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  revokeStaffInvitation,
);

// Resend an expired or revoked staff invitation.
router.post(
  "/organizations/:organizationId/staff-invitations/:invitationId/resend",
  requireAuth,
  requireOrganizationRole("OWNER"),
  requireApprovedOrganization,
  resendStaffInvitation,
);

export default router;
