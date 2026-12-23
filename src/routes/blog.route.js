import express from "express";
import {
  getAllBlogs,
  getBlogBySlug,
  createBlog,
  updateBlog,
  deleteBlog,
  deleteAllBlogs,
  getAllBlogsAdmin,
} from "../controllers/blog.controller.js";
import { authenticateAdmin, ROLES } from "../middlewares/auth.middlewares.js";

const router = express.Router();

// Public: published posts only
router.get("/", getAllBlogs);

// Content team (must stay above "/:slug")
router.get("/admin/list", authenticateAdmin(ROLES.CONTENT), getAllBlogsAdmin);
router.post("/", authenticateAdmin(ROLES.CONTENT), createBlog);
router.patch("/:id", authenticateAdmin(ROLES.CONTENT), updateBlog);
router.delete("/:id", authenticateAdmin(ROLES.CONTENT), deleteBlog);
router.delete("/", authenticateAdmin(ROLES.SUPER), deleteAllBlogs);

router.get("/:slug", getBlogBySlug);

export default router;
