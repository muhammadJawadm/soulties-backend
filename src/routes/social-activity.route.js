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
import { authenticateUser, authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

router.get("/", getAllSocialActivities);
router.get("/:id", getSocialActivityById);

router.post("/", authenticateAdmin(ROLES.CONTENT), createSocialActivity);
router.put("/:id", authenticateAdmin(ROLES.CONTENT), updateSocialActivity);
router.delete("/:id", authenticateAdmin(ROLES.CONTENT), deleteSocialActivity);
router.delete("/", authenticateAdmin(ROLES.SUPER), deleteAllSocialActivities);

router.get("/me/list", authenticateUser, getUserSocialActivities);
router.post("/me/add", authenticateUser, addUserSocialActivity);
router.post("/me/remove", authenticateUser, removeUserSocialActivity);

export default router;
