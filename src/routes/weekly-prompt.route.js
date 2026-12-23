import express from "express";
import { currentPrompt } from "../controllers/admin-config.controller.js";

const router = express.Router();
router.get("/current", currentPrompt);
export default router;
