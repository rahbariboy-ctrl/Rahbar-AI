import express from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { getEnvConfig, getSystemCapabilities } from './server/config/env.ts';
import agentsRouter from './server/routes/agents.ts';
import authRouter from './server/routes/auth.ts';
import chatRouter from './server/routes/chat.ts';
import tasksRouter from './server/routes/tasks.ts';
import workspaceRouter from './server/routes/workspace.ts';
import { rateLimit } from './server/services/auth.ts';
import { initDatabase } from './server/services/database.ts';
import { attachLiveWebSocketServer } from './server/services/liveBridge.ts';
import { startSchedulerWorker } from './server/services/scheduler.ts';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const { port } = getEnvConfig();
  await initDatabase();

  app.use(express.json({ limit: '16mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    next();
  });
  app.use('/api', rateLimit(240, 60_000));

  // Public health & capabilities endpoint (never exposes secrets)
  const healthHandler = (_req: express.Request, res: express.Response) => {
    res.json({
      status: 'ok',
      service: 'rahbar-ai-os',
      timestamp: new Date().toISOString(),
      capabilities: getSystemCapabilities(),
    });
  };
  app.get('/api/health', healthHandler);
  app.get('/api/v1/health', healthHandler);

  // Primary REST API routes (also mounted under /api/v1 for future native Android client)
  const mountApi = (prefix: string) => {
    app.use(`${prefix}/auth`, authRouter);
    app.use(`${prefix}/chat`, chatRouter);
    app.use(`${prefix}/agents`, agentsRouter);
    app.use(`${prefix}/tasks`, tasksRouter);
    app.use(`${prefix}/workspace`, workspaceRouter);
  };

  mountApi('/api');
  mountApi('/api/v1');

  // Start background automation scheduler
  startSchedulerWorker();

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  attachLiveWebSocketServer(server);

  server.listen(port, '0.0.0.0', () => {
    console.log(`RAHBAR AI Operating System listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RAHBAR AI server:', err);
  process.exit(1);
});
