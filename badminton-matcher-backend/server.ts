import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import { appConfig } from './config/config.ts';
import roomController from './controller/room/roomController.ts';
import {
  closeAllListenersAndDb,
  startRoomCleanupScheduler,
} from './services/room/roomService.ts';

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(cors({ origin: appConfig.corsOrigin }));
app.use(express.json({ limit: appConfig.bodyLimit }));

// Mount feature controllers under /api
app.use('/api', roomController);

// Return 404 JSON for unknown /api routes instead of falling through to SPA HTML
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// Serve built frontend in production if present (works for both `node server.ts` and `node dist/server.js`)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const candidateDistPaths = [
  process.env.FRONTEND_DIST_PATH,
  path.resolve(__dirname, '../badminton-matcher-frontend/dist'),
  path.resolve(__dirname, '../../badminton-matcher-frontend/dist'),
].filter((p): p is string => Boolean(p));

const frontendDist = candidateDistPaths.find((p) =>
  fs.existsSync(path.join(p, 'index.html'))
);

if (frontendDist) {
  app.use(express.static(frontendDist));
  app.get('/{*splat}', (_req: Request, res: Response) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// JSON error handler for malformed JSON, payload-too-large, and unexpected errors
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) return;
  const httpErr = err as { status?: number; statusCode?: number; type?: string };
  const status =
    typeof httpErr?.status === 'number'
      ? httpErr.status
      : typeof httpErr?.statusCode === 'number'
        ? httpErr.statusCode
        : 500;

  if (httpErr?.type === 'entity.too.large' || status === 413) {
    res.status(413).json({ error: 'Request payload too large' });
    return;
  }
  if (httpErr?.type === 'entity.parse.failed' || status === 400) {
    res.status(400).json({ error: 'Invalid JSON payload' });
    return;
  }

  console.error('Unhandled server error:', err);
  res.status(status >= 400 && status < 600 ? status : 500).json({
    error: 'Internal server error',
  });
});

const cleanupTimer = startRoomCleanupScheduler();

const server = app.listen(appConfig.port, () => {
  console.log(
    `Badminton Matcher backend running on ${appConfig.port} (${appConfig.roomTtlHours}h TTL, SQLite)`
  );
  if (frontendDist) {
    console.log(`Serving frontend bundle from ${frontendDist}`);
  }
});

let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, shutting down gracefully...`);
  clearInterval(cleanupTimer);
  closeAllListenersAndDb();
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
