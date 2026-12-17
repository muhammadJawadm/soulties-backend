import express from "express";
import {
  createComplaint,
  getAllComplaints,
  getUserComplaints,
  getComplaintById,
  updateComplaint,
  changeComplaintStatus,
  deleteComplaint,
} from "../controllers/complaint.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public routes (if you want complaints creation to be protected, keep authenticate)
router.post("/", authenticate, createComplaint);

// Protected user routes
router.get("/me", authenticate, getUserComplaints);
router.get("/:id", authenticate, getComplaintById);
router.patch("/:id", authenticate, updateComplaint);
router.delete("/:id", authenticate, deleteComplaint);

// Admin-only routes (authenticate + admin check inside controller)
router.get("/", authenticate, getAllComplaints);
router.patch("/:id/status", authenticate, changeComplaintStatus);

export default router;
