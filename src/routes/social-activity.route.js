import express from "express";
import {
  getAllSocialActivities,
  getSocialActivityById,
  createSocialActivity,
  updateSocialActivity,
  deleteSocialActivity,
  deleteAllSocialActivities,
  getUserSocialActivities,
  addUserSocialActivity,
  removeUserSocialActivity,
} from "../controllers/social-activity.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public
router.get("/", getAllSocialActivities);
router.get("/:id", getSocialActivityById);

// Protected
router.post("/", createSocialActivity);
router.put("/:id", authenticate, updateSocialActivity);
router.delete("/:id", authenticate, deleteSocialActivity);
router.delete("/", authenticate, deleteAllSocialActivities);

// User Social Activity Management
router.get("/me/list", authenticate, getUserSocialActivities);
router.post("/me/add", authenticate, addUserSocialActivity);
router.post("/me/remove", authenticate, removeUserSocialActivity);

export default router;
