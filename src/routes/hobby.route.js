import express from "express";
import {
  getAllHobbies,
  getHobbyById,
  createHobby,
  updateHobby,
  deleteHobby,
  getUserHobbies,
  addUserHobby,
  removeUserHobby,
} from "../controllers/hobby.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public
router.get("/", getAllHobbies);
router.get("/:id", getHobbyById);

// Protected (Admin-only for now, just authenticate middleware)
router.post("/", createHobby);
router.patch("/:id", authenticate, updateHobby);
router.delete("/:id", authenticate, deleteHobby);

// User Hobby Management
router.get("/me/list", authenticate, getUserHobbies);
router.post("/me/add", authenticate, addUserHobby);
router.post("/me/remove", authenticate, removeUserHobby);

export default router;
