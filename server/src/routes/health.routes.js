import express from "express";

const router = express.Router();

// Check whether the backend server is running.
router.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "QueueLess API is running.",
    timestamp: new Date().toISOString(),
  });
});

export default router;
