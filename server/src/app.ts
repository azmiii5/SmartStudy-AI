import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env, isOpenRouterConfigured, isSupabaseConfigured } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import aiRoutes from './routes/aiRoutes.js';
import dailyChallengeRoutes from './routes/dailyChallengeRoutes.js';
import flashcardRoutes from './routes/flashcardRoutes.js';
import learningPathRoutes from './routes/learningPathRoutes.js';
import profileRoutes from './routes/profileRoutes.js';
import progressRoutes from './routes/progressRoutes.js';
import quizRoutes from './routes/quizRoutes.js';
import studyRoutes from './routes/studyRoutes.js';
import summaryRoutes from './routes/summaryRoutes.js';
import tutorRoutes from './routes/tutorRoutes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.clientOrigin.split(',').map((o) => o.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Terlalu banyak permintaan. Silakan coba lagi sebentar lagi.' },
  });

  app.use('/api', generalLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'SmartStudy AI API',
      supabaseConfigured: isSupabaseConfigured(),
      openRouterConfigured: isOpenRouterConfigured(),
      activeModel: env.openRouterModel,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/profile', profileRoutes);
  app.use('/api/progress', progressRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/conversations', tutorRoutes);
  app.use('/api/summaries', summaryRoutes);
  app.use('/api/quizzes', quizRoutes);
  app.use('/api/study', studyRoutes);
  app.use('/api/flashcards', flashcardRoutes);
  app.use('/api/learning-paths', learningPathRoutes);
  app.use('/api/daily-challenge', dailyChallengeRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
  });

  app.use(errorHandler);

  return app;
}
