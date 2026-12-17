import multer from "multer";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import cloudinary from "../libs/cloudinary.js";

// -----------------------------
// Allowed MIME Types
// -----------------------------
const allowedDocumentMimeTypes = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

// -----------------------------
// File Filter
// -----------------------------
const fileFilter = (_req, file, cb) => {
  const { mimetype } = file;

  const isImage = mimetype.startsWith("image/");
  const isAudio = mimetype.startsWith("audio/");
  const isDocument = allowedDocumentMimeTypes.includes(mimetype);

  if (isImage || isAudio || isDocument) {
    console.log("Incoming MIME:", mimetype);
    return cb(null, true);
  }

  const err = new Error("Only images, PDF, DOC files, and audio formats are allowed");
  err.status = 400;
  cb(err, false);
};

// -----------------------------
// Cloudinary Storage Config
// -----------------------------
const imageFormats = ["png", "jpg", "jpeg", "webp", "gif", "bmp", "heic", "heif", "avif", "tiff", "svg"];
const audioFormats = ["mp3", "mp4", "wav", "ogg", "webm", "aac", "m4a", "mpeg"];

const storage = new CloudinaryStorage({
  cloudinary,
  params: (_req, file) => {
    if (file.mimetype.startsWith("image/")) {
      return {
        folder: "Soulties/Images",
        resource_type: "image",
        allowed_formats: imageFormats,
      };
    }

    if (file.mimetype === "application/pdf") {
      return {
        folder: "Soulties/PDFs",
        resource_type: "auto",
      };
    }

    if (
      file.mimetype === "application/msword" ||
      file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      return {
        folder: "Soulties/Documents",
        resource_type: "auto",
      };
    }

    if (file.mimetype.startsWith("audio/")) {
      return {
        folder: "Soulties/Audio",
        resource_type: "video", // Cloudinary uses "video" resource type for audio files
        allowed_formats: audioFormats,
      };
    }

    // Fallback
    return {
      folder: "Soulties/Media",
      resource_type: "auto",
    };
  },
});


// -----------------------------
// Multer Upload Middleware
// -----------------------------
export const mediaUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 20 * 1024 * 1024,
  },
});
