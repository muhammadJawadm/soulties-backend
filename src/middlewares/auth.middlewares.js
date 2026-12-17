import jwt from "jsonwebtoken";
import prisma from "../prisma/client.js";

export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers["authorization"];
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "No token provided" });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Check payload
    if (decoded.userId) {
      // 🔹 Normal User
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
      });
      if (!user) return res.status(401).json({ message: "Invalid user" });

      req.user = user;
      req.userId = user.id;
    } else if (decoded.adminId) {
      const admin = await prisma.admin.findUnique({
        where: { id: decoded.adminId },
      });
      if (!admin) return res.status(401).json({ message: "Invalid admin" });

      req.admin = admin;
      req.adminId = admin.id;
    } else {
      return res.status(401).json({ message: "Invalid token payload" });
    }
    console.log("Authenticated successfully");
    next();
  } catch (err) {
    if (
      err.name === "JsonWebTokenError" ||
      err.name === "TokenExpiredError" ||
      err.name === "NotBeforeError" ||
      err.name === "TokenInvalidError"
    ) {
      console.warn(`Auth warning: ${err.message}`);
    } else {
      console.error("Auth error:", err);
    }
    return res
      .status(401)
      .json({ message: "Unauthorized", error: err.message });
  }
};
