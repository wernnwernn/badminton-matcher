import { useEffect, useState } from 'react';
import { SessionState } from '../types/badminton';
import { fetchRoomSnapshot, subscribeToRoom } from '../services/roomService';

export type ViewerStatus = 'loading' | 'live' | 'reconnecting' | 'error';

export function useRoomViewer(roomId: string) {
  const [state, setState] = useState<SessionState | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [status, setStatus] = useState<ViewerStatus>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    let active = true;

    fetchRoomSnapshot(roomId)
      .then((snap) => {
        if (!active) return;
        setState(snap.state);
        setUpdatedAt(snap.updatedAt);
        setExpiresAt(snap.expiresAt);
        setStatus('live');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'ไม่พบห้องนี้');
        setStatus('error');
      });

    const unsubscribe = subscribeToRoom(roomId, {
      onState: (snap) => {
        if (!active) return;
        setState(snap.state);
        setUpdatedAt(snap.updatedAt);
        setExpiresAt(snap.expiresAt);
        setStatus('live');
      },
      onExpired: () => {
        if (!active) return;
        setErrorMsg('ห้องนี้หมดอายุแล้ว (ครบ 12 ชม.)');
        setStatus('error');
      },
      onClosed: () => {
        if (!active) return;
        setErrorMsg('เจ้าของห้องปิดห้องนี้แล้ว');
        setStatus('error');
      },
      onError: () => {
        if (!active) return;
        setStatus((prev) => (prev === 'error' ? 'error' : 'reconnecting'));
      },
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [roomId]);

  return { state, updatedAt, expiresAt, status, errorMsg };
}
