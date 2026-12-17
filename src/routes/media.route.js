import express from "express";
import multer from "multer";
import {
  createMediaHandler,
  deleteMediaHandler,
  getAllMediaHandler,
  getMediaByIdHandler,
} from "../controllers/media.controller.js";

import { authenticate } from "../middlewares/auth.middlewares.js";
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

router.post("/", authenticate, handleUpload, createMediaHandler);
router.get("/", getAllMediaHandler);
router.get("/:id", getMediaByIdHandler);
router.delete("/:id", deleteMediaHandler);

export default router;
