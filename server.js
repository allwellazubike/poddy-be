import 'dotenv/config'; 
import express from 'express';
import cors from 'cors';
import { clerkMiddleware, requireAuth } from '@clerk/express';
import podcastRoutes from './routes/podcasts.js';

const app = express();

app.use(cors());
app.use(express.json());

app.use(clerkMiddleware());

const mockAuth = (req, res, next) => {
  req.auth = { userId: 'postman-test-user-123' };
  next();
};

app.use('/api/podcasts', mockAuth, podcastRoutes);
// app.use('/api/podcasts', requireAuth(), podcastRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Poddy backend is live on http://localhost:${PORT}`);
});