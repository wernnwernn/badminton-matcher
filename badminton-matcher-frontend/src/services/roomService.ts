import { apiUrl } from '../config/env';
import { RoomMeta, RoomSnapshot, SessionState } from '../types/badminton';
import { createInitialSession } from '../utils/matcherEngine';
import { removeHostRoom, saveHostRoom } from './storageService';

export class RoomGoneError extends Error {
  constructor(message = 'ห้องนี้หมดอายุหรือถูกปิดแล้ว') {
    super(message);
    this.name = 'RoomGoneError';
  }
}

export async function createNewRoom(sessionName: string): Promise<RoomMeta> {
  const initialState: SessionState = {
    ...createInitialSession(),
    sessionName: sessionName.trim() || 'ก๊วนแบดวันนี้',
  };

  const res = await fetch(apiUrl('/api/rooms'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state: initialState }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      err.error || 'ไม่สามารถเปิดห้องได้ (ตรวจสอบว่า Backend ทำงานอยู่)'
    );
  }

  const data = (await res.json()) as RoomMeta;
  saveHostRoom({
    roomId: data.roomId,
    hostToken: data.hostToken,
    sessionName: initialState.sessionName,
    expiresAt: data.expiresAt,
  });
  return data;
}

export async function syncRoomState(
  roomId: string,
  hostToken: string,
  state: SessionState
): Promise<{ updatedAt: number; expiresAt: number; viewersCount?: number }> {
  const res = await fetch(apiUrl(`/api/rooms/${encodeURIComponent(roomId)}`), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'x-host-token': hostToken,
    },
    body: JSON.stringify({ state }),
  });

  if (res.status === 404 || res.status === 403) {
    removeHostRoom(roomId);
    throw new RoomGoneError();
  }

  if (!res.ok) {
    throw new Error('Sync failed');
  }

  const data = (await res.json()) as {
    updatedAt: number;
    expiresAt: number;
    viewersCount?: number;
  };
  saveHostRoom({
    roomId,
    hostToken,
    sessionName: state.sessionName,
    expiresAt: data.expiresAt,
  });
  return data;
}

export async function closeRoom(roomId: string, hostToken: string): Promise<void> {
  try {
    const res = await fetch(apiUrl(`/api/rooms/${encodeURIComponent(roomId)}`), {
      method: 'DELETE',
      headers: {
        'x-host-token': hostToken,
      },
    });

    if (res.ok || res.status === 404 || res.status === 403) {
      removeHostRoom(roomId);
      return;
    }

    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'ไม่สามารถปิดห้องได้');
  } catch (err) {
    if (err instanceof TypeError) {
      removeHostRoom(roomId);
      return;
    }
    throw err;
  }
}

export async function fetchRoomSnapshot(
  roomId: string,
  hostToken?: string | null
): Promise<RoomSnapshot> {
  const headers: Record<string, string> = {};
  if (hostToken) {
    headers['x-host-token'] = hostToken;
  }
  const res = await fetch(apiUrl(`/api/rooms/${encodeURIComponent(roomId)}`), {
    headers,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const message = err.error || 'ไม่พบห้องนี้ ห้องถูกปิดแล้ว หรือหมดอายุแล้ว';
    if (res.status === 404) {
      removeHostRoom(roomId);
      throw new RoomGoneError(message);
    }
    throw new Error(message);
  }
  return (await res.json()) as RoomSnapshot;
}

export function subscribeToRoom(
  roomId: string,
  callbacks: {
    onState: (snapshot: RoomSnapshot) => void;
    onExpired: () => void;
    onClosed: () => void;
    onError: () => void;
  },
  hostToken?: string | null
): () => void {
  const tokenQuery = hostToken ? `?token=${encodeURIComponent(hostToken)}` : '';
  const es = new EventSource(
    apiUrl(`/api/rooms/${encodeURIComponent(roomId)}/stream${tokenQuery}`)
  );

  es.addEventListener('state', (event) => {
    try {
      const snapshot = JSON.parse((event as MessageEvent).data) as RoomSnapshot;
      callbacks.onState(snapshot);
    } catch {
      // ignore malformed
    }
  });

  es.addEventListener('expired', () => {
    callbacks.onExpired();
    es.close();
  });

  es.addEventListener('closed', () => {
    callbacks.onClosed();
    es.close();
  });

  es.onerror = () => {
    callbacks.onError();
  };

  return () => {
    es.close();
  };
}
