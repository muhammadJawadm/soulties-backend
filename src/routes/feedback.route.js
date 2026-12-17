import express from "express";
import {
  createFeedback,
  getAllFeedback,
  getFeedbackById,
  deleteFeedback,
} from "../controllers/feedback.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// User can submit feedback
router.post("/", authenticate, createFeedback);

// Admin endpoints (restrict with role check if needed)
router.get("/", authenticate, getAllFeedback);
router.get("/:id", authenticate, getFeedbackById);
router.delete("/:id", authenticate, deleteFeedback);

export default router;
