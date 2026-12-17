import express from "express";
import {
  getAllReviews,
  getMyReviews,
  createReview,
  updateReview,
  deleteReview,
} from "../controllers/app-review.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public
router.get("/", getAllReviews);

// User protected routes
router.get("/me", authenticate, getMyReviews);
router.post("/", authenticate, createReview);
router.patch("/:id", authenticate, updateReview);
router.delete("/:id", authenticate, deleteReview);

export default router;
