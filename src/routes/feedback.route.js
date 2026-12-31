import express from "express";
import {
  createFeedback,
  getAllFeedback,
  getFeedbackById,
  deleteFeedback,
} from "../controllers/feedback.controller.js";
import { authenticateUser, authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

router.post("/", authenticateUser, createFeedback);

// Support team
router.get("/", authenticateAdmin(ROLES.SUPPORT), getAllFeedback);
router.get("/:id", authenticateAdmin(ROLES.SUPPORT), getFeedbackById);
router.delete("/:id", authenticateAdmin(ROLES.SUPPORT), deleteFeedback);

export default router;
