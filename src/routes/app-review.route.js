import express from "express";
import {
  getAllReviews,
  getMyReviews,
  createReview,
  updateReview,
  deleteReview,
} from "../controllers/app-review.controller.js";
import { authenticateUser } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public (names only — no emails)
router.get("/", getAllReviews);

// Signed-in users
router.get("/me", authenticateUser, getMyReviews);
router.post("/", authenticateUser, createReview);
router.patch("/:id", authenticateUser, updateReview);
router.delete("/:id", authenticateUser, deleteReview);

export default router;
