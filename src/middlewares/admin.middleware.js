/**
 * Role guard to use AFTER authenticateAdmin()/authenticate().
 * Kept for backwards compatibility; prefer authenticateAdmin(ROLES.X).
 */
export const authorizeAdmin = (roles = ["ADMIN"]) => {
  return (req, res, next) => {
    if (!req.admin || (roles.length && !roles.includes(req.admin.role))) {
      return res
        .status(403)
        .json({ success: false, message: "Forbidden: Admin access required" });
    }
    next();
  };
};
