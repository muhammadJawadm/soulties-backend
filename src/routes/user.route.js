import express from "express";
import {
  addUserImage,
  changePassword,
  deleteAccount,
  deleteUserImage,
  getAllUsers,
  getAuthProfile,
  getMyVerification,
  getUserById,
  registerDevice,
  requestVerification,
  unregisterDevice,
  updateProfile,
} from "../controllers/user.controller.js";
import { authenticate, authenticateUser, authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Back-office: list users
router.get("/", authenticateAdmin(ROLES.STAFF), getAllUsers);

// Signed-in user (these must stay above "/:id")
router.get("/me", authenticateUser, getAuthProfile);
router.patch("/me", authenticateUser, updateProfile);
router.post("/me/change-password", authenticateUser, changePassword);
router.delete("/me", authenticateUser, deleteAccount);

router.post("/me/images", authenticateUser, addUserImage);
router.delete("/me/images/:imageId", authenticateUser, deleteUserImage);

router.post("/me/devices", authenticateUser, registerDevice);
router.delete("/me/devices", authenticateUser, unregisterDevice);

router.post("/me/verification", authenticateUser, requestVerification);
router.get("/me/verification", authenticateUser, getMyVerification);

// Users see a privacy-filtered profile; admin staff see the back-office view
router.get("/:id", authenticate, (req, res, next) => {
  if (req.admin && !ROLES.STAFF.includes(req.admin.role)) return res.status(403).json({ success: false, message: "Forbidden" });
  next();
}, getUserById);

export default router;
