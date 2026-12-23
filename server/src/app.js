import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import env from './config/env.js';
import { sendImage } from './utils/gridfs.js';
import { forgetOnWrite } from './utils/cache.js';
import { isObjectId, notFound } from './utils/http.js';
import { notFoundHandler, errorHandler } from './middleware/error.js';
import { aiMode } from './services/ai/index.js';

import authRoutes from './modules/auth.js';
import userRoutes from './modules/users.js';
import projectRoutes from './modules/projects.js';
import browseRoutes from './modules/browse.js';
import collabRoutes from './modules/collab.js';
import marketRoutes from './modules/market.js';
import feedRoutes from './modules/feed.js';
import chatRoutes from './modules/chat.js';
import notificationRoutes, { reportsRouter } from './modules/notifications.js';
import workspaceRoutes from './modules/workspace.js';
import adminRoutes from './modules/admin.js';

const app = express();

app.set('trust proxy', 1); // Render sits behind a proxy, needed for rate limits and secure cookies
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // images are loaded by the client domain
app.use(cors({ origin: env.clientUrl, credentials: true }));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
if (!env.isProd) app.use(morgan('dev'));

// a general limit for the whole API, login has its own stricter one
app.use(
  '/api',
  rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Slow down a little, too many requests.' } })
);

app.get('/api/health', (req, res) => res.json({ ok: true, ai: aiMode(), time: new Date() }));

// public images (avatars, covers, post images). Project files are NOT served here.
app.get('/api/images/:id', async (req, res) => {
  if (!isObjectId(req.params.id)) throw notFound('Image');
  await sendImage(req.params.id, res);
});

app.use('/api', forgetOnWrite);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/browse', browseRoutes);
app.use('/api/collab', collabRoutes);
app.use('/api/market', marketRoutes);
app.use('/api/feed', feedRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reports', reportsRouter);
app.use('/api/workspace', workspaceRoutes);
app.use('/api/admin', adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
