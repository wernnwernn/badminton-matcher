import { useEffect, useRef, useState } from 'react';
import { SessionState } from '../types/badminton';
import {
  RoomGoneError,
  fetchRoomSnapshot,
  subscribeToRoom,
} from '../services/roomService';

export type ViewerStatus = 'loading' | 'live' | 'reconnecting' | 'error';

const VIEWER_POLL_INTERVAL_MS = 5000;

export function useRoomViewer(roomId: string) {
  const [state, setState] = useState<SessionState | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [status, setStatus] = useState<ViewerStatus>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const lastUpdatedAtRef = useRef<number>(0);

  useEffect(() => {
    let active = true;
    lastUpdatedAtRef.current = 0;
    setState(null);
    setUpdatedAt(null);
    setExpiresAt(null);
    setStatus('loading');
    setErrorMsg('');

    let pollTimer: number | null = null;
    let unsubscribe = () => {};

    const stopLive = () => {
      active = false;
      unsubscribe();
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const failTerminal = (msg: string) => {
      if (!active) return;
      setErrorMsg(msg);
      setStatus('error');
      stopLive();
    };

    const applySnapshot = (snap: {
      state: SessionState;
      updatedAt: number;
      expiresAt: number;
    }) => {
      if (!active) return;
      if (snap.updatedAt >= lastUpdatedAtRef.current) {
        lastUpdatedAtRef.current = snap.updatedAt;
        setState(snap.state);
        setUpdatedAt(snap.updatedAt);
        setExpiresAt(snap.expiresAt);
      }
      setStatus('live');
    };

    fetchRoomSnapshot(roomId)
      .then(applySnapshot)
      .catch((err) => {
        failTerminal(err instanceof Error ? err.message : 'ไม่พบห้องนี้');
      });

    unsubscribe = subscribeToRoom(roomId, {
      onState: applySnapshot,
      onExpired: () => failTerminal('ห้องนี้หมดอายุแล้ว (ครบ 12 ชม.)'),
      onClosed: () => failTerminal('เจ้าของห้องปิดห้องนี้แล้ว'),
      onError: () => {
        if (!active) return;
        setStatus((prev) => (prev === 'error' ? 'error' : 'reconnecting'));
      },
    });

    const pollOnce = () => {
      if (!active || document.visibilityState !== 'visible') return;
      fetchRoomSnapshot(roomId)
        .then(applySnapshot)
        .catch((err) => {
          if (!active) return;
          if (err instanceof RoomGoneError) {
            failTerminal(err.message);
          }
          // ignore transient polling errors
        });
    };

    // Polling fallback for shared hosting environments where SSE may disconnect
    pollTimer = window.setInterval(pollOnce, VIEWER_POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        pollOnce();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopLive();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [roomId]);

  return { state, updatedAt, expiresAt, status, errorMsg };
}
