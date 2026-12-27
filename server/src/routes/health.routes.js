import express from "express";
import pool from "../config/database.js";

const router = express.Router();

// Check backend and PostgreSQL connectivity.
router.get("/", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.status(200).json({
      success: true,
      message: "QueueLess API and database are running.",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Database health check failed:", error.message);

    res.status(503).json({
      success: false,
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "Database connection is currently unavailable.",
      },
    });
  }
});

export default router;
