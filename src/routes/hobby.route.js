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
import { authenticateUser, authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public catalogue
router.get("/", getAllHobbies);
router.get("/:id", getHobbyById);

// Content team
router.post("/", authenticateAdmin(ROLES.CONTENT), createHobby);
router.patch("/:id", authenticateAdmin(ROLES.CONTENT), updateHobby);
router.delete("/:id", authenticateAdmin(ROLES.CONTENT), deleteHobby);

// The signed-in user's own hobbies
router.get("/me/list", authenticateUser, getUserHobbies);
router.post("/me/add", authenticateUser, addUserHobby);
router.post("/me/remove", authenticateUser, removeUserHobby);

export default router;
