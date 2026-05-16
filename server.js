
import cors from "cors";
import "dotenv/config";
import express from "express";
import authRoutes from "./routes/auth.js";
import podcastRoutes from "./routes/podcasts.js";
import auth from "./middleware/auth.js";
import sql from "./config/neon.js";

const app = express();

// Temporary migration
sql`ALTER TABLE podcasts ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'General'`.catch(console.error);

app.use(cors());
app.use(express.json());

// Public auth routes (register / login)
app.use("/api/auth", authRoutes);

// Protected podcast routes — JWT required
app.use("/api/podcasts", auth, podcastRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Poddy backend is live on http://localhost:${PORT}`);
});
