import express from "express";
import cors from "cors";
import helmet from "helmet";

import healthRoutes from "./routes/health.routes.js";

const app = express();

// Basic security headers.
app.use(helmet());

// Allow requests from the frontend during local development.
app.use(
  cors({
    origin: "http://localhost:5173",
  }),
);

// Parse incoming JSON request bodies.
app.use(express.json({ limit: "10kb" }));

// API health endpoint.
app.use("/api/v1/health", healthRoutes);

export default app;
