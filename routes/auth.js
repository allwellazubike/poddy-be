import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import sql from "../config/neon.js";
import auth from "../middleware/auth.js";

const router = Router();


function signToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "30d" });
}
// POST /api/auth/register
router.post("/register", async (req, res) => {
  const { email, password } = req.body;

  // validation
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  if (password.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters." });
  }

  try {
    // check if user already exists
    const existing = await sql`
      SELECT id FROM users WHERE email = ${email.toLowerCase().trim()}
    `;

    if (existing.length > 0) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    // hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // insert new user
    const result = await sql`
      INSERT INTO users (email, password_hash)
      VALUES (${email.toLowerCase().trim()}, ${hashedPassword})
      RETURNING id, email
    `;

    const user = result[0];
    const token = signToken(user.id);

    res.status(201).json({
      token,
      user: { id: user.id, email: user.email },
    });
  } catch (error) {
    console.error("Register error:", error);
    res.status(500).json({ error: "Internal server error." });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  try {
    // look up user by email
    const result = await sql`
      SELECT id, email, password_hash FROM users
      WHERE email = ${email.toLowerCase().trim()}
    `;

    if (result.length === 0) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const user = result[0];

    // compare password
    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const token = signToken(user.id);

    res.json({
      token,
      user: { id: user.id, email: user.email },
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ error: "Internal server error." });
  }
});

// GET /api/auth/me
router.get("/me", auth, async (req, res) => {
  try {
    const userResult = await sql`
      SELECT id, email, created_at FROM users WHERE id = ${req.auth.userId}
    `;

    if (userResult.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    const user = userResult[0];

    const statsResult = await sql`
      SELECT COUNT(*) as count FROM podcasts WHERE user_id = ${req.auth.userId}
    `;

    res.json({
      user: {
        id: user.id,
        email: user.email,
        created_at: user.created_at,
      },
      stats: {
        totalPodcasts: parseInt(statsResult[0].count, 10),
      },
    });
  } catch (error) {
    console.error("Get /me error:", error);
    res.status(500).json({ error: "Internal server error." });
  }
});

export default router;
