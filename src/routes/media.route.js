import express from "express";
import multer from "multer";
import {
  createMediaHandler,
  deleteMediaHandler,
  getAllMediaHandler,
  getMediaByIdHandler,
} from "../controllers/media.controller.js";

import { authenticate, authenticateUser } from "../middlewares/auth.middlewares.js";
import { mediaUpload } from "../utils/cloudinary.util.js";

const router = express.Router();

// Route-level multer error handler
// Catches MulterError (e.g. file too large) and fileFilter rejections
// before they bubble up to the global error handler as 500s.
const handleUpload = (req, res, next) => {
  mediaUpload.single("file")(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      // e.g. LIMIT_FILE_SIZE
      return res.status(400).json({ error: err.message });
    }

    // fileFilter rejection or other upload error
    const status = err.status || 400;
    return res.status(status).json({ error: err.message });
  });
};

// Uploads belong to the signed-in user; admins can see/remove any upload
router.post("/", authenticateUser, handleUpload, createMediaHandler);
router.get("/", authenticate, getAllMediaHandler);
router.get("/:id", authenticate, getMediaByIdHandler);
router.delete("/:id", authenticate, deleteMediaHandler);

export default router;
