export const authorizeAdmin = (roles = ["ADMIN"]) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ message: "Forbidden: Admin access required" });
    }
    next();
  };
};
