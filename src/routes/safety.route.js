import express from "express";
import {
  blockUser,
  unblockUser,
  getBlockedUsers,
  reportUser,
  getReportReasons,
} from "../controllers/safety.controller.js";
import { authenticateUser } from "../middlewares/auth.middlewares.js";

const router = express.Router();

router.get("/blocked", authenticateUser, getBlockedUsers);
router.post("/block", authenticateUser, blockUser);
router.delete("/block/:userId", authenticateUser, unblockUser);
router.get("/report-reasons", authenticateUser, getReportReasons);
router.post("/report", authenticateUser, reportUser);

export default router;
