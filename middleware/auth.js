import jwt from "jsonwebtoken";

/**
 * JWT authentication middleware.
 * Reads the "Authorization: Bearer <token>" header, verifies it,
 * and attaches the decoded payload to req.auth.
 */
const auth = (req, res, next) => {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized — no token provided." });
  }

  const token = header.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.auth = { userId: decoded.userId };
    next();
  } catch (err) {
    console.error("JWT verification failed:", err.message);
    return res.status(401).json({ error: "Unauthorized — invalid or expired token." });
  }
};

export default auth;
