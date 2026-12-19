import type { Response } from 'express';
import { appConfig } from '../../config/config.ts';
import {
  MIN_HOST_TOKEN_LENGTH,
  ROOM_ERRORS,
  ROOM_ID_PATTERN,
} from '../../constants/roomConstants.ts';
import { generateHostToken, generateRoomId } from '../../utils/tokenGenerator.ts';

export interface RoomRecord {
  roomId: string;
  hostToken: string;
  state: unknown;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
  listeners: Set<Response>;
}

export class RoomLimitError extends Error {
  constructor(maxRooms: number) {
    super(ROOM_ERRORS.MAX_ROOMS_REACHED(maxRooms));
    this.name = 'RoomLimitError';
  }
}

const rooms = new Map<string, RoomRecord>();
const serverStartedAt = Date.now();
const ipCreateTimestamps = new Map<string, number[]>();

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

  const roomSummaries: SystemRoomSummary[] = [];
  let totalViewers = 0;

  for (const room of rooms.values()) {
    const s = (room.state ?? {}) as Record<string, unknown>;
    const players = Array.isArray(s.players) ? s.players : [];
    const courts = Array.isArray(s.courts) ? s.courts : [];
    const queue = Array.isArray(s.queue) ? s.queue : [];
    const history = Array.isArray(s.history) ? s.history : [];
    const activeCourtsCount = courts.filter(
      (c) => c && typeof c === 'object' && Boolean((c as Record<string, unknown>).currentMatch)
    ).length;

    const viewersCount = room.listeners.size;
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
    activeRooms: rooms.size,
    maxActiveRooms: appConfig.maxActiveRooms,
    totalViewers,
    maxViewersPerRoom: appConfig.maxViewersPerRoom,
    ttlHours: appConfig.roomTtlHours,
    memoryMB: {
      rss: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      heapUsed: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
    },
    rooms: roomSummaries.sort((a, b) => b.updatedAt - a.updatedAt),
  };
}

/**
 * Strips private skill level data before sending room state to non-host viewers.
 * Ensures skill levels are never leaked even via DevTools / Network / SSE.
 */
export function sanitizeStateForViewer(rawState: unknown): unknown {
  if (!rawState || typeof rawState !== 'object') return rawState;
  const state = rawState as Record<string, unknown>;

  const stripMatch = (match: unknown) => {
    if (!match || typeof match !== 'object') return match;
    const { skillDiff: _removed, ...rest } = match as Record<string, unknown>;
    return rest;
  };

  const sanitizedPlayers = Array.isArray(state.players)
    ? state.players.map((p) => {
        if (!p || typeof p !== 'object') return p;
        const { skill: _removed, ...rest } = p as Record<string, unknown>;
        return rest;
      })
    : state.players;

  const sanitizedCourts = Array.isArray(state.courts)
    ? state.courts.map((c) => {
        if (!c || typeof c !== 'object') return c;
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

  return {
    ...state,
    players: sanitizedPlayers,
    courts: sanitizedCourts,
    queue: sanitizedQueue,
    fixedPairs: [],
  };
}

export function getActiveRoomCount(): number {
  cleanupExpiredRooms();
  return rooms.size;
}

export function getValidRoom(roomId: string): RoomRecord | null {
  const room = rooms.get(roomId.toUpperCase());
  if (!room) return null;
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
  const room = rooms.get(key);
  if (!room) return false;

  for (const res of room.listeners) {
    try {
      res.write(`event: ${reason}\ndata: ${JSON.stringify({ roomId: room.roomId, reason })}\n\n`);
      res.end();
    } catch {
      // ignore broken pipe
    }
  }
  room.listeners.clear();
  rooms.delete(key);
  return true;
}

export function broadcastRoom(room: RoomRecord): void {
  const payload = JSON.stringify({
    roomId: room.roomId,
    state: sanitizeStateForViewer(room.state),
    updatedAt: room.updatedAt,
    expiresAt: room.expiresAt,
  });
  for (const res of room.listeners) {
    try {
      res.write(`event: state\ndata: ${payload}\n\n`);
    } catch {
      room.listeners.delete(res);
    }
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
    if (typeof requestedToken === 'string' && existing.hostToken === requestedToken) {
      existing.state = state;
      existing.updatedAt = Date.now();
      existing.expiresAt = existing.updatedAt + appConfig.roomTtlMs;
      broadcastRoom(existing);
      return { room: existing, created: false };
    }
    roomId = generateRoomId();
  }

  if (rooms.size >= appConfig.maxActiveRooms) {
    throw new RoomLimitError(appConfig.maxActiveRooms);
  }

  while (rooms.has(roomId)) {
    roomId = generateRoomId();
  }

  const now = Date.now();
  const hostToken =
    typeof requestedToken === 'string' &&
    requestedToken.length >= MIN_HOST_TOKEN_LENGTH
      ? requestedToken
      : generateHostToken();

  const record: RoomRecord = {
    roomId,
    hostToken,
    state,
    createdAt: now,
    updatedAt: now,
    expiresAt: now + appConfig.roomTtlMs,
    listeners: new Set(),
  };

  rooms.set(roomId, record);
  return { room: record, created: true };
}

export function updateRoomState(
  room: RoomRecord,
  state: unknown
): { updatedAt: number; expiresAt: number; viewersCount: number } {
  room.state = state;
  room.updatedAt = Date.now();
  room.expiresAt = room.updatedAt + appConfig.roomTtlMs;
  broadcastRoom(room);

  return {
    updatedAt: room.updatedAt,
    expiresAt: room.expiresAt,
    viewersCount: room.listeners.size,
  };
}

export function cleanupExpiredRooms(): void {
  const now = Date.now();
  for (const [id, room] of rooms.entries()) {
    if (now > room.expiresAt) {
      closeRoom(id, 'expired');
    }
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
