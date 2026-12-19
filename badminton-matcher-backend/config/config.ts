import fs from 'node:fs';
import path from 'node:path';

// Load local .env if present (Node 24 built-in, safe fallback)
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const roomTtlHours = Number(process.env.ROOM_TTL_HOURS ?? 12);
const maxActiveRooms = Number(process.env.MAX_ACTIVE_ROOMS ?? 10);
const maxViewersPerRoom = Number(process.env.MAX_VIEWERS_PER_ROOM ?? 50);
const rateLimitMaxCreates = Number(process.env.RATE_LIMIT_MAX_CREATES ?? 5);
const rateLimitWindowMinutes = Number(process.env.RATE_LIMIT_WINDOW_MINUTES ?? 60);
const cleanupIntervalMinutes = Number(process.env.CLEANUP_INTERVAL_MINUTES ?? 10);

export const appConfig = {
  env: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3001),
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  bodyLimit: process.env.BODY_LIMIT ?? '100kb',
  roomTtlHours,
  roomTtlMs: roomTtlHours * 60 * 60 * 1000,
  maxActiveRooms,
  maxViewersPerRoom,
  rateLimitMaxCreates,
  rateLimitWindowMs: rateLimitWindowMinutes * 60 * 1000,
  cleanupIntervalMs: cleanupIntervalMinutes * 60 * 1000,
  sseHeartbeatMs: Number(process.env.SSE_HEARTBEAT_MS ?? 25000),
} as const;
