import express from "express";
import cors from "cors";
import helmet from "helmet";

import env from "./config/env.js";
import sessionMiddleware from "./config/session.js";

import authRoutes from "./routes/auth.routes.js";
import healthRoutes from "./routes/health.routes.js";
import organizationRoutes from "./routes/organization.routes.js";
import ownerRoutes from "./routes/owner.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import staffRoutes from "./routes/staff.routes.js";

import { csrfProtection } from "./middleware/csrf.middleware.js";

import {
  errorHandler,
  notFoundHandler,
} from "./middleware/error.middleware.js";

const app = express();

// Add basic security headers.
app.use(helmet());

// Allow requests from the configured frontend.
app.use(
  cors({
    origin: env.CLIENT_ORIGIN,
    credentials: true,
  }),
);

// Parse incoming JSON request bodies.
// Requests larger than 10 KB are rejected.
app.use(express.json({ limit: "10kb" }));

// Initialize PostgreSQL-backed sessions.
app.use(sessionMiddleware);

// Validate CSRF tokens on state-changing requests.
// This must run after session middleware and before API routes.
app.use(csrfProtection);

// API health endpoint.
app.use("/api/v1/health", healthRoutes);

// Authentication API routes.
app.use("/api/v1/auth", authRoutes);

// Public organization discovery API.
app.use("/api/v1/organizations", organizationRoutes);

// Authenticated organization owner routes.
app.use("/api/v1/owner", ownerRoutes);


app.use("/api/v1/admin", adminRoutes);

// Authenticated staff invitation acceptance routes.
app.use("/api/v1/staff", staffRoutes);

// Handle requests that do not match any registered route.
// This must come after all application routes.
app.use(notFoundHandler);

// Centralized error handler.
// This must be the final middleware in the application.
app.use(errorHandler);

export default app;
