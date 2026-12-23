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
import { authenticateUser, authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

router.get("/", getAllInterests);
router.get("/:id", getInterestById);

router.post("/", authenticateAdmin(ROLES.CONTENT), createInterest);
router.patch("/:id", authenticateAdmin(ROLES.CONTENT), updateInterest);
router.delete("/:id", authenticateAdmin(ROLES.CONTENT), deleteInterest);

router.get("/me/list", authenticateUser, getUserInterests);
router.post("/me/add", authenticateUser, addUserInterest);
router.post("/me/remove", authenticateUser, removeUserInterest);

export default router;
