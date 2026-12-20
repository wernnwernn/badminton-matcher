import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function loadLocalEnv(): void {
  if (typeof process.loadEnvFile !== 'function') return;

  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const upOne = path.resolve(__dirname, '..');
  const backendRoot =
    path.basename(upOne) === 'dist' ? path.resolve(upOne, '..') : upOne;

  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.join(backendRoot, '.env'),
  ];

  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      try {
        process.loadEnvFile(envPath);
      } catch {
        // ignore unreadable .env and fall back to process.env / defaults
      }
      return;
    }
  }
}

loadLocalEnv();

function parsePositiveNumber(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parsePort(raw: string | undefined, fallback: number): number | string {
  if (raw === undefined || raw.trim() === '') return fallback;
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    const parsed = Number(trimmed);
    return parsed > 0 && parsed <= 65535 ? parsed : fallback;
  }
  // Support Passenger Unix socket / named pipe paths
  return trimmed;
}

function parseCorsOrigin(raw: string | undefined): string | string[] {
  const trimmed = raw?.trim();
  if (!trimmed || trimmed === '*') return '*';
  const parts = trimmed
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (parts.length === 0) return '*';
  return parts.length === 1 ? parts[0] : parts;
}

const roomTtlHours = parsePositiveNumber(process.env.ROOM_TTL_HOURS, 12);
const maxActiveRooms = parsePositiveNumber(process.env.MAX_ACTIVE_ROOMS, 10);
const maxViewersPerRoom = parsePositiveNumber(process.env.MAX_VIEWERS_PER_ROOM, 50);
const rateLimitMaxCreates = parsePositiveNumber(process.env.RATE_LIMIT_MAX_CREATES, 5);
const rateLimitWindowMinutes = parsePositiveNumber(
  process.env.RATE_LIMIT_WINDOW_MINUTES,
  60
);
const cleanupIntervalMinutes = parsePositiveNumber(
  process.env.CLEANUP_INTERVAL_MINUTES,
  10
);

export const appConfig = {
  env: process.env.NODE_ENV ?? 'development',
  port: parsePort(process.env.PORT, 3001),
  corsOrigin: parseCorsOrigin(process.env.CORS_ORIGIN),
  bodyLimit: process.env.BODY_LIMIT?.trim() || '100kb',
  roomTtlHours,
  roomTtlMs: roomTtlHours * 60 * 60 * 1000,
  maxActiveRooms,
  maxViewersPerRoom,
  rateLimitMaxCreates,
  rateLimitWindowMs: rateLimitWindowMinutes * 60 * 1000,
  cleanupIntervalMs: cleanupIntervalMinutes * 60 * 1000,
  sseHeartbeatMs: parsePositiveNumber(process.env.SSE_HEARTBEAT_MS, 25000),
  roomDbPath: process.env.ROOM_DB_PATH?.trim() || undefined,
} as const;
