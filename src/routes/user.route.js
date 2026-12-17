import express from "express";
import {
  changePassword,
  deleteAccount,
  getAllUsers,
  getAuthProfile,
  getUserById,
  updateProfile,
} from "../controllers/user.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Protected
router.get("/", authenticate, getAllUsers);
router.get("/me", authenticate, getAuthProfile);
router.patch("/me", authenticate, updateProfile);
router.post("/me/change-password", authenticate, changePassword);
router.delete("/me", authenticate, deleteAccount);
router.get("/:id", authenticate, getUserById);

export default router;
