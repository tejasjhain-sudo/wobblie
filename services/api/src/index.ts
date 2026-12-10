import express from 'express';
import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { globalApiLimiter, authLoginLimiter, authSignupLimiter, authResetLimiter, authOtpLimiter } from './middleware/rateLimit.js';
import { authRouter } from './routes/auth.js';
import { accountRouter } from './routes/account.js';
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
  app.set('trust proxy', 1);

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

  app.use('/api', globalApiLimiter);
  app.post('/api/auth/login', authLoginLimiter);
  app.post('/api/auth/signup', authSignupLimiter);
  app.post('/api/auth/password-reset/request', authResetLimiter);
  app.post('/api/auth/password-reset/confirm', authResetLimiter);
  app.post('/api/auth/verify-email', authOtpLimiter);
  app.post('/api/auth/resend-verification', authOtpLimiter);
  app.post('/api/account/verification/request', authOtpLimiter);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'echo-api' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/account', accountRouter);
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
