import express from 'express';
import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { authRouter } from './routes/auth.js';
import { postsRouter } from './routes/posts.js';
import { communitiesRouter } from './routes/communities.js';
import { discoverRouter } from './routes/discover.js';
import { usersRouter } from './routes/users.js';
import { connectionsRouter } from './routes/connections.js';
import { notificationsRouter } from './routes/notifications.js';
import { safetyRouter } from './routes/safety.js';
import { questionsRouter } from './routes/questions.js';
import { storiesRouter } from './routes/stories.js';
import { dropsRouter } from './routes/drops.js';
import { adminRouter } from './routes/admin.js';
import { uploadsRouter } from './routes/uploads.js';
import { reelsRouter } from './routes/reels.js';
import { roomsRouter } from './routes/rooms.js';
import { voiceRouter } from './routes/voice.js';
import { supportRouter } from './routes/support.js';
import { initSocketServer } from './lib/socket.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use('/uploads', express.static(path.resolve(process.env.UPLOAD_DIR || './uploads')));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api', apiLimiter);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'echo-api' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/posts', postsRouter);
  app.use('/api/communities', communitiesRouter);
  app.use('/api/discover', discoverRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/connections', connectionsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/safety', safetyRouter);
app.use('/api/questions', questionsRouter);
app.use('/api/stories', storiesRouter);
app.use('/api/drops', dropsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/uploads', uploadsRouter);
  app.use('/api/reels', reelsRouter);
  app.use('/api/rooms', roomsRouter);
  app.use('/api', voiceRouter);
  app.use('/api/support', supportRouter);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

const port = Number(process.env.API_PORT) || 4000;
if (process.env.NODE_ENV !== 'test') {
  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);
  server.listen(port, () => {
    console.log(`ECHO API + Socket.IO listening on http://localhost:${port}`);
  });
}
