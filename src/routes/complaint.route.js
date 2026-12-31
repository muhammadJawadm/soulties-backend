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
import { authenticate, authenticateUser, authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Signed-in users
router.post("/", authenticateUser, createComplaint);
router.get("/me", authenticateUser, getUserComplaints);
router.patch("/:id", authenticateUser, updateComplaint);

// Owner (user) or support staff — ownership is checked in the controller
router.get("/:id", authenticate, getComplaintById);
router.delete("/:id", authenticate, deleteComplaint);

// Support team
router.get("/", authenticateAdmin(ROLES.SUPPORT), getAllComplaints);
router.patch("/:id/status", authenticateAdmin(ROLES.SUPPORT), changeComplaintStatus);

export default router;
