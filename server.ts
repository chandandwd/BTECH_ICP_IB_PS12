import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { createServer as createViteServer } from 'vite';
import { initSchema } from './server/config/db.ts';
import { env } from './server/config/env.ts';
import { errorHandler } from './server/middlewares/error.ts';
import { adminRouter } from './server/routes/admin.routes.ts';
import { authRouter } from './server/routes/auth.routes.ts';
import { brokerRouter } from './server/routes/broker.routes.ts';
import { engagementRouter } from './server/routes/engagement.routes.ts';
import { investmentsRouter } from './server/routes/investments.routes.ts';
import { propertiesRouter } from './server/routes/properties.routes.ts';
import { uploadRouter } from './server/routes/upload.routes.ts';
import { walletRouter } from './server/routes/wallet.routes.ts';
import { seedDatabase } from './server/scripts/seedData.ts';

async function startServer() {
  initSchema();
  const seedInfo = seedDatabase(false);
  if (seedInfo.seeded) {
    console.log('[PropSlice]', seedInfo.message);
  }

  const app = express();
  app.set('trust proxy', 1);

  // Security headers tuned to allow Vite preview and embedded map iframes safely
  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const allowed = [env.APP_URL, 'http://localhost:3000', 'http://localhost:5173'];
        if (allowed.includes(origin) || origin.endsWith('.run.app')) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));

  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/uploads', express.static(uploadsDir));

  app.get('/propslice-code.zip', (_req, res) => {
    const zipPath = path.resolve(process.cwd(), 'public', 'propslice-code.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Source archive not found' } });
      return;
    }
    res.download(zipPath, 'propslice-code.zip');
  });

  // API v1 Routes
  app.get('/api/v1/health', (_req, res) => {
    res.json({ success: true, data: { status: 'ok', timestamp: new Date().toISOString() } });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/upload', uploadRouter);
  app.use('/api/v1/properties', propertiesRouter);
  app.use('/api/v1', brokerRouter);
  app.use('/api/v1', investmentsRouter);
  app.use('/api/v1', walletRouter);
  app.use('/api/v1', adminRouter);
  app.use('/api/v1', engagementRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'API endpoint not found' },
    });
  });

  app.use(errorHandler);

  if (env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`[PropSlice] Full-stack server running on http://0.0.0.0:${env.PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
