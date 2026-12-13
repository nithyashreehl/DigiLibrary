import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { query } from './config/db';
import { isS3Configured } from './services/storageProvider';
import authRoutes from './routes/auth.routes';
import booksRoutes from './routes/books.routes';
import loansRoutes from './routes/loans.routes';
import reservationsRoutes from './routes/reservations.routes';
import usersRoutes from './routes/users.routes';
import notificationsRoutes from './routes/notifications.routes';
import ebooksRoutes from './routes/ebooks.routes';
import adminRoutes from './routes/admin.routes';

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || env.corsOrigin.includes('*') || env.corsOrigin.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));

app.get('/api/health', async (_req, res) => {
  try {
    await query('SELECT 1');
    res.json({
      status: 'ok',
      service: 'DigiLibrary API',
      databaseMode: env.useInMemoryPg ? 'in-memory-postgres' : 'neon-postgresql',
      databaseConnected: true,
      storageProvider: isS3Configured() ? 's3' : 'local',
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: 'error',
      service: 'DigiLibrary API',
      databaseConnected: false,
      timestamp: new Date().toISOString(),
    });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/books', booksRoutes);
app.use('/api/loans', loansRoutes);
app.use('/api/reservations', reservationsRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/ebooks', ebooksRoutes);
app.use('/api/admin', adminRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[DigiLibrary API Error]', err.message);
  if (err.message.includes('Only PDF files')) {
    res.status(400).json({ error: err.message });
    return;
  }
  if (err.message.includes('not allowed by CORS')) {
    res.status(403).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: 'Internal server error.' });
});

export default app;
