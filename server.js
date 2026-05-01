import "dotenv/config";
import express from "express";
import cors from "cors";
import { ClerkExpressRequireAuth } from "@clerk/express";
import podcastRoutes from "./routes/podcasts.js";

const app = express();
app.use(cors());
app.use(express.json());

app.use("/api/podcasts", ClerkExpressRequireAuth(), podcastRoutes);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Poddy backend is live on http://localhost:${PORT}`);
});
