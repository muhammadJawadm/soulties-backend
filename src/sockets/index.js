import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import prisma from "../prisma/client.js";
import env from "../config/env.js";

let io = null;

/**
 * Real-time layer (Socket.IO). Clients connect with:
 *   io(url, { auth: { token: "<user access token>" } })
 * and receive: "message:new", "match:connected".
 * Sending still goes through POST /chat so validation, encryption and gating live in one place.
 */
export const initSockets = (httpServer) => {
  io = new Server(httpServer, {
    cors: { origin: true },
    path: "/socket.io",
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, "");
      if (!token) return next(new Error("unauthorized"));
      const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
      if (!decoded.userId) return next(new Error("unauthorized"));
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, status: true, tokenVersion: true },
      });
      if (!user || user.status !== "ACTIVE" || (decoded.tv ?? 0) !== user.tokenVersion) return next(new Error("unauthorized"));
      socket.data.userId = user.id;
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(`user:${socket.data.userId}`);
  });
  return io;
};

/** No-op when sockets are not running (tests, scripts). */
export const emitToUser = (userId, event, payload) => {
  if (io) io.to(`user:${userId}`).emit(event, payload);
};
