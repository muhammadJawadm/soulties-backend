import express from "express";
import {
  getAllBlogs,
  getBlogBySlug,
  createBlog,
  deleteBlog,
  deleteAllBlogs,
} from "../controllers/blog.controller.js";
import { authenticate } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public
router.get("/", getAllBlogs);
router.get("/:slug", getBlogBySlug);

// Protected
router.post("/", authenticate, createBlog);
router.delete("/:id", authenticate, deleteBlog);
router.delete("/", authenticate, deleteAllBlogs);

export default router;
