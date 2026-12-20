import { Router, type Request, type Response } from 'express';
import { appConfig } from '../../config/config.ts';
import { ROOM_ERRORS } from '../../constants/roomConstants.ts';
import {
  RoomLimitError,
  addRoomListener,
  checkCreateRateLimit,
  closeRoom,
  createOrRecoverRoom,
  getActiveRoomCount,
  getRoomListenerCount,
  getSystemOverview,
  getValidRoom,
  removeRoomListener,
  sanitizeStateForViewer,
  updateRoomState,
} from '../../services/room/roomService.ts';
import { isValidToken } from '../../utils/tokenGenerator.ts';

const router = Router();

router.get('/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    activeRooms: getActiveRoomCount(),
    maxActiveRooms: appConfig.maxActiveRooms,
    ttlHours: appConfig.roomTtlHours,
  });
});

// Public aggregate system metrics (no host tokens, no player names/skills)
router.get('/system', (_req: Request, res: Response) => {
  res.json(getSystemOverview());
});

// Create a room (rate-limited per IP)
router.post('/rooms', (req: Request, res: Response) => {
  const { state, roomId: requestedId, hostToken: requestedToken } = req.body ?? {};
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    res.status(400).json({ error: ROOM_ERRORS.MISSING_STATE });
    return;
  }

  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkCreateRateLimit(clientIp)) {
    res
      .status(429)
      .json({ error: ROOM_ERRORS.RATE_LIMITED(appConfig.rateLimitMaxCreates) });
    return;
  }

  try {
    const { room, created } = createOrRecoverRoom({
      state,
      requestedId,
      requestedToken,
    });

    res.status(created ? 201 : 200).json({
      roomId: room.roomId,
      hostToken: room.hostToken,
      updatedAt: room.updatedAt,
      expiresAt: room.expiresAt,
    });
  } catch (err) {
    if (err instanceof RoomLimitError) {
      res.status(429).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: 'ไม่สามารถสร้างห้องได้' });
  }
});

// Get room state: full state for Host (valid x-host-token), sanitized for Viewers
router.get('/rooms/:roomId', (req: Request, res: Response) => {
  const room = getValidRoom(String(req.params.roomId));
  if (!room) {
    res.status(404).json({ error: ROOM_ERRORS.NOT_FOUND });
    return;
  }

  const isHost = isValidToken(req.header('x-host-token'), room.hostToken);

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'x-host-token');
  res.json({
    roomId: room.roomId,
    isHost,
    state: isHost ? room.state : sanitizeStateForViewer(room.state),
    updatedAt: room.updatedAt,
    expiresAt: room.expiresAt,
  });
});

// Update room state (Host only)
router.put('/rooms/:roomId', (req: Request, res: Response) => {
  const room = getValidRoom(String(req.params.roomId));
  if (!room) {
    res.status(404).json({ error: ROOM_ERRORS.NOT_FOUND_CODE });
    return;
  }

  if (!isValidToken(req.header('x-host-token'), room.hostToken)) {
    res.status(403).json({ error: ROOM_ERRORS.FORBIDDEN });
    return;
  }

  const { state } = req.body ?? {};
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    res.status(400).json({ error: ROOM_ERRORS.MISSING_STATE });
    return;
  }

  const result = updateRoomState(room, state);
  res.json({
    roomId: room.roomId,
    ...result,
  });
});

// Close room early (Host only)
router.delete('/rooms/:roomId', (req: Request, res: Response) => {
  const room = getValidRoom(String(req.params.roomId));
  if (!room) {
    res.status(404).json({ error: ROOM_ERRORS.NOT_FOUND });
    return;
  }

  if (!isValidToken(req.header('x-host-token'), room.hostToken)) {
    res.status(403).json({ error: ROOM_ERRORS.FORBIDDEN });
    return;
  }

  closeRoom(room.roomId, 'closed');
  res.json({ ok: true, roomId: room.roomId });
});

// SSE live stream for viewers & co-hosts (capped per room for viewers)
router.get('/rooms/:roomId/stream', (req: Request, res: Response) => {
  const room = getValidRoom(String(req.params.roomId));
  if (!room) {
    res.status(404).json({ error: ROOM_ERRORS.NOT_FOUND });
    return;
  }

  const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;
  const isHost = isValidToken(queryToken || req.header('x-host-token'), room.hostToken);

  if (!isHost && getRoomListenerCount(room.roomId) >= appConfig.maxViewersPerRoom) {
    res
      .status(429)
      .json({ error: ROOM_ERRORS.MAX_VIEWERS_REACHED(appConfig.maxViewersPerRoom) });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let cleanedUp = false;
  let heartbeat: NodeJS.Timeout | null = null;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
    removeRoomListener(room.roomId, listener);
  };

  const listener = { res, isHost, cleanup };
  addRoomListener(room.roomId, listener);

  req.on('close', cleanup);
  res.on('close', cleanup);
  res.on('error', cleanup);

  const initialPayload = JSON.stringify({
    roomId: room.roomId,
    isHost,
    state: isHost ? room.state : sanitizeStateForViewer(room.state),
    updatedAt: room.updatedAt,
    expiresAt: room.expiresAt,
  });

  try {
    if (!res.writableEnded && !res.destroyed) {
      res.write(`event: state\ndata: ${initialPayload}\n\n`);
    } else {
      cleanup();
      return;
    }
  } catch {
    cleanup();
    return;
  }

  heartbeat = setInterval(() => {
    if (res.writableEnded || res.destroyed) {
      cleanup();
      return;
    }
    try {
      res.write(': heartbeat\n\n');
    } catch {
      cleanup();
    }
  }, appConfig.sseHeartbeatMs);
  heartbeat.unref();
});

export default router;
