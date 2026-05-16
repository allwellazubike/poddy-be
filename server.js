
import cors from "cors";
import "dotenv/config";
import express from "express";
import authRoutes from "./routes/auth.js";
import podcastRoutes from "./routes/podcasts.js";
import auth from "./middleware/auth.js";

const app = express();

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
