import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { Response } from 'express';
import { appConfig } from '../../config/config.ts';
import {
  MIN_HOST_TOKEN_LENGTH,
  ROOM_ERRORS,
  ROOM_ID_PATTERN,
} from '../../constants/roomConstants.ts';
import {
  generateHostToken,
  generateRoomId,
  isValidToken,
} from '../../utils/tokenGenerator.ts';

const HOST_TOKEN_PATTERN = /^[A-Za-z0-9_-]{12,128}$/;

export interface RoomListener {
  res: Response;
  isHost: boolean;
  cleanup?: () => void;
}

export interface RoomRecord {
  roomId: string;
  hostToken: string;
  state: unknown;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
}

interface RoomRow {
  room_id: string;
  host_token: string;
  state_json: string;
  created_at: number;
  updated_at: number;
  expires_at: number;
}

export class RoomLimitError extends Error {
  constructor(maxRooms: number) {
    super(ROOM_ERRORS.MAX_ROOMS_REACHED(maxRooms));
    this.name = 'RoomLimitError';
  }
}

function resolveDefaultDbPath(): string {
  if (appConfig.roomDbPath) {
    return path.resolve(appConfig.roomDbPath);
  }
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const upTwo = path.resolve(__dirname, '../..');
  const backendRoot =
    path.basename(upTwo) === 'dist' ? path.resolve(upTwo, '..') : upTwo;
  return path.join(backendRoot, 'data', 'rooms.db');
}

const dbPath = resolveDefaultDbPath();
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec(`
  PRAGMA busy_timeout = 5000;
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  CREATE TABLE IF NOT EXISTS rooms (
    room_id TEXT PRIMARY KEY,
    host_token TEXT NOT NULL,
    state_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_rooms_expires_at ON rooms(expires_at);
`);

const stmtSelectRoom = db.prepare('SELECT * FROM rooms WHERE room_id = ?');
const stmtSelectAllRooms = db.prepare('SELECT * FROM rooms ORDER BY updated_at DESC');
const stmtCountRooms = db.prepare('SELECT COUNT(*) AS count FROM rooms');
const stmtUpsertRoom = db.prepare(`
  INSERT INTO rooms (room_id, host_token, state_json, created_at, updated_at, expires_at)
  VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT(room_id) DO UPDATE SET
    host_token = excluded.host_token,
    state_json = excluded.state_json,
    updated_at = excluded.updated_at,
    expires_at = excluded.expires_at
`);
const stmtUpdateState = db.prepare(`
  UPDATE rooms
  SET state_json = ?, updated_at = ?, expires_at = ?
  WHERE room_id = ?
`);
const stmtDeleteRoom = db.prepare('DELETE FROM rooms WHERE room_id = ?');
const stmtSelectExpiredIds = db.prepare('SELECT room_id FROM rooms WHERE expires_at < ?');

function rowToRoom(row: RoomRow): RoomRecord {
  let parsedState: unknown = {};
  try {
    parsedState = JSON.parse(row.state_json);
  } catch {
    parsedState = {};
  }
  return {
    roomId: row.room_id,
    hostToken: row.host_token,
    state: parsedState,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    expiresAt: Number(row.expires_at),
  };
}

const listenersByRoom = new Map<string, Set<RoomListener>>();
const serverStartedAt = Date.now();
const ipCreateTimestamps = new Map<string, number[]>();

export function getRoomListeners(roomId: string): Set<RoomListener> {
  const key = roomId.toUpperCase();
  let set = listenersByRoom.get(key);
  if (!set) {
    set = new Set();
    listenersByRoom.set(key, set);
  }
  return set;
}

export function addRoomListener(roomId: string, listener: RoomListener): void {
  getRoomListeners(roomId).add(listener);
}

export function removeRoomListener(roomId: string, listener: RoomListener): void {
  const key = roomId.toUpperCase();
  const set = listenersByRoom.get(key);
  if (!set) return;
  set.delete(listener);
  if (set.size === 0) {
    listenersByRoom.delete(key);
  }
}

export function getRoomListenerCount(roomId: string): number {
  return listenersByRoom.get(roomId.toUpperCase())?.size ?? 0;
}

export function checkCreateRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowStart = now - appConfig.rateLimitWindowMs;
  const recent = (ipCreateTimestamps.get(ip) ?? []).filter((ts) => ts > windowStart);

  if (recent.length >= appConfig.rateLimitMaxCreates) {
    ipCreateTimestamps.set(ip, recent);
    return false;
  }

  recent.push(now);
  ipCreateTimestamps.set(ip, recent);
  return true;
}

export interface SystemRoomSummary {
  roomId: string;
  playersCount: number;
  courtsCount: number;
  activeCourtsCount: number;
  queueCount: number;
  gamesFinished: number;
  viewersCount: number;
  updatedAt: number;
  expiresAt: number;
}

export function getSystemOverview() {
  cleanupExpiredRooms();

  const rows = stmtSelectAllRooms.all() as unknown as RoomRow[];
  const roomSummaries: SystemRoomSummary[] = [];
  let totalViewers = 0;

  for (const row of rows) {
    const room = rowToRoom(row);
    const s = (room.state ?? {}) as Record<string, unknown>;
    const players = Array.isArray(s.players) ? s.players : [];
    const courts = Array.isArray(s.courts) ? s.courts : [];
    const queue = Array.isArray(s.queue) ? s.queue : [];
    const history = Array.isArray(s.history) ? s.history : [];
    const activeCourtsCount = courts.filter(
      (c) => c && typeof c === 'object' && Boolean((c as Record<string, unknown>).currentMatch)
    ).length;

    const viewersCount = getRoomListenerCount(room.roomId);
    totalViewers += viewersCount;

    roomSummaries.push({
      roomId: room.roomId,
      playersCount: players.length,
      courtsCount: courts.length,
      activeCourtsCount,
      queueCount: queue.length,
      gamesFinished: history.length,
      viewersCount,
      updatedAt: room.updatedAt,
      expiresAt: room.expiresAt,
    });
  }

  const mem = process.memoryUsage();

  return {
    status: 'ok',
    startedAt: serverStartedAt,
    uptimeSeconds: Math.floor(process.uptime()),
    activeRooms: roomSummaries.length,
    maxActiveRooms: appConfig.maxActiveRooms,
    totalViewers,
    maxViewersPerRoom: appConfig.maxViewersPerRoom,
    ttlHours: appConfig.roomTtlHours,
    memoryMB: {
      rss: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      heapUsed: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
    },
    rooms: roomSummaries,
  };
}

/**
 * Strips private skill level data before sending room state to non-host viewers.
 * Ensures skill levels are never leaked even via DevTools / Network / SSE.
 */
export function sanitizeStateForViewer(rawState: unknown): unknown {
  if (!rawState || typeof rawState !== 'object' || Array.isArray(rawState)) {
    return rawState;
  }
  const state = rawState as Record<string, unknown>;

  const stripMatch = (match: unknown) => {
    if (!match || typeof match !== 'object' || Array.isArray(match)) return match;
    const { skillDiff: _removed, ...rest } = match as Record<string, unknown>;
    return rest;
  };

  const sanitizedPlayers = Array.isArray(state.players)
    ? state.players.map((p) => {
        if (!p || typeof p !== 'object' || Array.isArray(p)) return p;
        const { skill: _removed, ...rest } = p as Record<string, unknown>;
        return rest;
      })
    : state.players;

  const sanitizedCourts = Array.isArray(state.courts)
    ? state.courts.map((c) => {
        if (!c || typeof c !== 'object' || Array.isArray(c)) return c;
        const court = c as Record<string, unknown>;
        return {
          ...court,
          currentMatch: stripMatch(court.currentMatch),
        };
      })
    : state.courts;

  const sanitizedQueue = Array.isArray(state.queue)
    ? state.queue.map(stripMatch)
    : state.queue;

  const sanitizedHistory = Array.isArray(state.history)
    ? state.history.map(stripMatch)
    : state.history;

  return {
    ...state,
    players: sanitizedPlayers,
    courts: sanitizedCourts,
    queue: sanitizedQueue,
    history: sanitizedHistory,
    fixedPairs: [],
  };
}

function countRoomsRaw(): number {
  const row = stmtCountRooms.get() as { count?: number } | undefined;
  return Number(row?.count ?? 0);
}

export function getActiveRoomCount(): number {
  cleanupExpiredRooms();
  return countRoomsRaw();
}

export function getValidRoom(roomId: string): RoomRecord | null {
  const row = stmtSelectRoom.get(roomId.toUpperCase()) as unknown as RoomRow | undefined;
  if (!row) return null;
  const room = rowToRoom(row);
  if (Date.now() > room.expiresAt) {
    closeRoom(room.roomId, 'expired');
    return null;
  }
  return room;
}

export function closeRoom(
  roomId: string,
  reason: 'expired' | 'closed' = 'closed'
): boolean {
  const key = roomId.toUpperCase();
  const result = stmtDeleteRoom.run(key);
  const listeners = listenersByRoom.get(key);
  if (listeners) {
    const snapshot = Array.from(listeners);
    listeners.clear();
    listenersByRoom.delete(key);
    const payload = `event: ${reason}\ndata: ${JSON.stringify({ roomId: key, reason })}\n\n`;
    for (const listener of snapshot) {
      try {
        if (!listener.res.writableEnded && !listener.res.destroyed) {
          listener.res.write(payload);
          listener.res.end();
        }
      } catch {
        // ignore broken pipe
      } finally {
        listener.cleanup?.();
      }
    }
  }
  return Number(result.changes) > 0;
}

export function broadcastRoom(room: RoomRecord): void {
  const key = room.roomId.toUpperCase();
  const listeners = listenersByRoom.get(key);
  if (!listeners || listeners.size === 0) return;

  let viewerPayload: string | null = null;
  let hostPayload: string | null = null;
  const deadListeners: RoomListener[] = [];

  for (const listener of listeners) {
    if (listener.res.writableEnded || listener.res.destroyed) {
      deadListeners.push(listener);
      continue;
    }
    try {
      if (listener.isHost) {
        if (!hostPayload) {
          hostPayload = JSON.stringify({
            roomId: room.roomId,
            isHost: true,
            state: room.state,
            updatedAt: room.updatedAt,
            expiresAt: room.expiresAt,
          });
        }
        listener.res.write(`event: state\ndata: ${hostPayload}\n\n`);
      } else {
        if (!viewerPayload) {
          viewerPayload = JSON.stringify({
            roomId: room.roomId,
            isHost: false,
            state: sanitizeStateForViewer(room.state),
            updatedAt: room.updatedAt,
            expiresAt: room.expiresAt,
          });
        }
        listener.res.write(`event: state\ndata: ${viewerPayload}\n\n`);
      }
    } catch {
      deadListeners.push(listener);
    }
  }

  for (const dead of deadListeners) {
    removeRoomListener(key, dead);
    dead.cleanup?.();
  }
}

export function createOrRecoverRoom(params: {
  state: unknown;
  requestedId?: unknown;
  requestedToken?: unknown;
}): { room: RoomRecord; created: boolean } {
  const { state, requestedId, requestedToken } = params;

  cleanupExpiredRooms();

  let roomId =
    typeof requestedId === 'string' && ROOM_ID_PATTERN.test(requestedId)
      ? requestedId.toUpperCase()
      : generateRoomId();

  const existing = getValidRoom(roomId);
  if (existing) {
    if (
      typeof requestedToken === 'string' &&
      isValidToken(requestedToken, existing.hostToken)
    ) {
      const updatedAt = Date.now();
      const expiresAt = updatedAt + appConfig.roomTtlMs;
      stmtUpdateState.run(JSON.stringify(state), updatedAt, expiresAt, existing.roomId);
      const updated: RoomRecord = {
        ...existing,
        state,
        updatedAt,
        expiresAt,
      };
      broadcastRoom(updated);
      return { room: updated, created: false };
    }
    roomId = generateRoomId();
  }

  const activeCount = countRoomsRaw();
  if (activeCount >= appConfig.maxActiveRooms) {
    throw new RoomLimitError(appConfig.maxActiveRooms);
  }

  let attempts = 0;
  while (stmtSelectRoom.get(roomId)) {
    attempts += 1;
    if (attempts > 20) {
      throw new Error('Failed to allocate unique room ID');
    }
    roomId = generateRoomId();
  }

  const now = Date.now();
  const hostToken =
    typeof requestedToken === 'string' &&
    requestedToken.length >= MIN_HOST_TOKEN_LENGTH &&
    HOST_TOKEN_PATTERN.test(requestedToken)
      ? requestedToken
      : generateHostToken();

  const record: RoomRecord = {
    roomId,
    hostToken,
    state,
    createdAt: now,
    updatedAt: now,
    expiresAt: now + appConfig.roomTtlMs,
  };

  stmtUpsertRoom.run(
    record.roomId,
    record.hostToken,
    JSON.stringify(record.state),
    record.createdAt,
    record.updatedAt,
    record.expiresAt
  );

  return { room: record, created: true };
}

export function updateRoomState(
  room: RoomRecord,
  state: unknown
): { updatedAt: number; expiresAt: number; viewersCount: number } {
  const updatedAt = Date.now();
  const expiresAt = updatedAt + appConfig.roomTtlMs;
  stmtUpdateState.run(JSON.stringify(state), updatedAt, expiresAt, room.roomId);

  const updated: RoomRecord = {
    ...room,
    state,
    updatedAt,
    expiresAt,
  };
  broadcastRoom(updated);

  return {
    updatedAt,
    expiresAt,
    viewersCount: getRoomListenerCount(room.roomId),
  };
}

export function cleanupExpiredRooms(): void {
  const now = Date.now();
  const expiredRows = stmtSelectExpiredIds.all(now) as unknown as { room_id: string }[];
  for (const row of expiredRows) {
    closeRoom(row.room_id, 'expired');
  }

  const windowStart = now - appConfig.rateLimitWindowMs;
  for (const [ip, timestamps] of ipCreateTimestamps.entries()) {
    const recent = timestamps.filter((ts) => ts > windowStart);
    if (recent.length === 0) {
      ipCreateTimestamps.delete(ip);
    } else {
      ipCreateTimestamps.set(ip, recent);
    }
  }
}

export function startRoomCleanupScheduler(): NodeJS.Timeout {
  const timer = setInterval(cleanupExpiredRooms, appConfig.cleanupIntervalMs);
  timer.unref();
  return timer;
}

export function closeAllListenersAndDb(): void {
  for (const [, listeners] of listenersByRoom.entries()) {
    const snapshot = Array.from(listeners);
    listeners.clear();
    for (const listener of snapshot) {
      try {
        if (!listener.res.writableEnded && !listener.res.destroyed) {
          listener.res.end();
        }
      } catch {
        // ignore
      } finally {
        listener.cleanup?.();
      }
    }
  }
  listenersByRoom.clear();

  try {
    db.close();
  } catch {
    // ignore if already closed
  }
}
