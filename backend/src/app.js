import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { store } from './services/incidentStore.js';
import apiRoutes from './routes/api.js';

const app = express();

const allowedOrigins = env.corsOrigin
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin / server-to-server / curl requests (no Origin header)
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      // Allow Vercel production and preview URLs
      if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));

// Lazy one-time initialization for both local Node and Vercel Serverless Functions.
// Resets on failure so the next request can retry if a transient DB error occurred.
let initPromise = null;
function ensureInitialized() {
  if (!initPromise) {
    initPromise = store.init().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

app.use('/api', async (req, res, next) => {
  // Respond instantaneously to Microsoft Graph webhook validation handshakes
  if (req.path === '/outlook/webhook' && req.query?.validationToken) {
    res.setHeader('Content-Type', 'text/plain');
    return res.status(200).send(String(req.query.validationToken));
  }
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    next(err);
  }
});

app.use('/api', apiRoutes);

app.use((err, _req, res, _next) => {
  console.error('[API Error]', err);
  res.status(err?.status || 500).json({
    error: err?.message || 'Request failed.',
  });
});

export { ensureInitialized };
export default app;
