/**
 * Organization routes.
 *
 * Maps public organization endpoints to their controllers.
 */

import { Router } from "express";

import {
  listPublicOrganizations,
  getPublicOrganizationDetails,
  listPublicOrganizationServices,
} from "../controllers/organization.controller.js";

const router = Router();

// Public organization discovery.
router.get("/", listPublicOrganizations);

// Public active services.
// Keep this route before the organization detail route.
router.get("/:slug/services", listPublicOrganizationServices);

// Public organization details.
router.get("/:slug", getPublicOrganizationDetails);

export default router;
