import express from "express";
import {
  getAllInterests,
  getInterestById,
  createInterest,
  updateInterest,
  deleteInterest,
  getUserInterests,
  addUserInterest,
  removeUserInterest,
} from "../controllers/interest.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public
router.get("/", getAllInterests);
router.get("/:id", getInterestById);

// Admin (protected, later role check can be added)
router.post("/", createInterest);
router.patch("/:id", authenticate, updateInterest);
router.delete("/:id", authenticate, deleteInterest);

// User self-interest management
router.get("/me/list", authenticate, getUserInterests);
router.post("/me/add", authenticate, addUserInterest);
router.post("/me/remove", authenticate, removeUserInterest);

export default router;
