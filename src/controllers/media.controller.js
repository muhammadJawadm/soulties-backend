import prisma from "../prisma/client.js";
import cloudinary from "../libs/cloudinary.js";
import { parsePagination, pageMeta } from "../utils/pagination.util.js";
import { auditLog } from "../utils/audit.util.js";

const resourceTypeFor = (mime = "") => {
  if (mime.startsWith("image/") || mime === "application/pdf") return "image";
  if (mime.startsWith("audio/") || mime.startsWith("video/")) return "video";
  return "raw";
};

const canAccess = (req, media) =>
  Boolean(req.admin) || (req.userId && media.userId === req.userId);

export const createMediaHandler = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: "No file uploaded", message: "No file uploaded" });
    const { mimetype, path, filename } = req.file;
    const newMedia = await prisma.media.create({
      data: { fileType: mimetype, fileUrl: path, publicId: filename || req.file.public_id, userId: req.userId },
    });
    return res.status(200).json({ success: true, message: "Media uploaded successfully", media: newMedia });
  } catch (error) {
    console.error("Upload Error:", error.message);
    return res.status(500).json({ success: false, error: "Failed to upload media", message: "Failed to upload media" });
  }
};

/** Admin staff: every upload. Users: only their own (?mine=true is implied for user tokens). */
export const getAllMediaHandler = async (req, res) => {
  try {
    const pg = parsePagination(req.query);
    const where = req.admin ? {} : { userId: req.userId };
    const [items, total] = await Promise.all([
      prisma.media.findMany({ where, orderBy: { uploadedAt: "desc" }, skip: pg.skip, take: pg.take }),
      prisma.media.count({ where }),
    ]);
    return res.status(200).json({ success: true, data: items, meta: pageMeta(pg, total) });
  } catch (error) {
    console.error("Fetch Error:", error.message);
    return res.status(500).json({ success: false, error: "Failed to fetch media", message: "Failed to fetch media" });
  }
};

export const getMediaByIdHandler = async (req, res) => {
  try {
    const media = await prisma.media.findUnique({ where: { id: req.params.id } });
    if (!media || !canAccess(req, media)) return res.status(404).json({ success: false, error: "Media not found", message: "Media not found" });
    return res.status(200).json(media);
  } catch (error) {
    console.error("Get Error:", error.message);
    return res.status(500).json({ success: false, error: "Failed to retrieve media", message: "Failed to retrieve media" });
  }
};

export const deleteMediaHandler = async (req, res) => {
  try {
    const media = await prisma.media.findUnique({ where: { id: req.params.id } });
    if (!media || !canAccess(req, media)) return res.status(404).json({ success: false, error: "Media not found", message: "Media not found" });

    if (media.publicId) {
      try {
        await cloudinary.uploader.destroy(media.publicId, { resource_type: resourceTypeFor(media.fileType) });
      } catch (e) {
        console.warn("[media] Cloudinary delete failed:", e.message);
      }
    }
    await prisma.media.delete({ where: { id: media.id } });
    if (req.admin) auditLog(req, "MEDIA_DELETED", media.id);
    return res.status(200).json({ success: true, message: "Media deleted successfully" });
  } catch (error) {
    console.error("Delete Error:", error.message);
    return res.status(500).json({ success: false, error: "Failed to delete media", message: "Failed to delete media" });
  }
};
