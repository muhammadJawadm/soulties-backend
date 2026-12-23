import express from "express";
import {
  getAllContentPages,
  getContentPageByType,
  createContentPage,
  updateContentPage,
  deleteContentPage,
} from "../controllers/content-page.controller.js";
import { authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public
router.get("/", getAllContentPages);
router.get("/:type", getContentPageByType);

// Content team
router.post("/", authenticateAdmin(ROLES.CONTENT), createContentPage);
router.patch("/:type", authenticateAdmin(ROLES.CONTENT), updateContentPage);
router.delete("/:type", authenticateAdmin(ROLES.CONTENT), deleteContentPage);

export default router;
