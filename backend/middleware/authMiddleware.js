import jwt from "jsonwebtoken";

const unauthorized = (res, message) => res.status(401).json({ message });

const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return unauthorized(res, "Please login first");
  }

  try {
    req.user = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET);
    next();
  } catch {
    return unauthorized(res, "Invalid or expired token. Please login again.");
  }
};

export default authMiddleware;