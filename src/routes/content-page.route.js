import express from "express";
import {
  getAllContentPages,
  getContentPageByType,
  createContentPage,
  updateContentPage,
  deleteContentPage,
} from "../controllers/content-page.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public
router.get("/", getAllContentPages);
router.get("/:type", getContentPageByType);

// Admin Protected
router.post("/", authenticate, createContentPage);
router.patch("/:type", authenticate, updateContentPage);
router.delete("/:type", authenticate, deleteContentPage);

export default router;
