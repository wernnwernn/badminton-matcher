import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, { type Request, type Response } from 'express';
import { appConfig } from './config/config.ts';
import roomController from './controller/room/roomController.ts';
import { startRoomCleanupScheduler } from './services/room/roomService.ts';

const app = express();

app.set('trust proxy', 1);
app.use(cors({ origin: appConfig.corsOrigin }));
app.use(express.json({ limit: appConfig.bodyLimit }));

// Mount feature controllers under /api
app.use('/api', roomController);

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

startRoomCleanupScheduler();

app.listen(appConfig.port, () => {
  console.log(
    `Badminton Matcher backend running at http://localhost:${appConfig.port} (${appConfig.roomTtlHours}h in-memory TTL)`
  );
  if (frontendDist) {
    console.log(`Serving frontend bundle from ${frontendDist}`);
  }
});
