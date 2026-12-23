import prisma from "../prisma/client.js";

/** Records an admin action. Never throws. */
export const auditLog = (req, action, details = null) => {
  const adminId = req.adminId || req.admin?.id;
  if (!adminId) return;
  prisma.adminAuditLog
    .create({
      data: {
        adminId,
        action,
        details: details ? String(details).slice(0, 1000) : null,
        ipAddress: req.ip || null,
      },
    })
    .catch((err) => console.warn("[audit] failed to write log", err.message));
};
