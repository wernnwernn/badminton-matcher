import { useEffect, useState } from 'react';
import { fetchRoomSnapshot } from '../services/roomService';
import { getHostTokenForRoom } from '../services/storageService';
import { RoomSnapshot } from '../types/badminton';
import { HostPage } from './HostPage';
import { ViewerPage } from './ViewerPage';

interface RoomPageProps {
  roomId: string;
  onNavigate: (path: string) => void;
}

export function RoomPage({ roomId, onNavigate }: RoomPageProps) {
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [hostToken, setHostToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setSnapshot(null);
    setError(null);

    const storedToken = getHostTokenForRoom(roomId);
    setHostToken(storedToken);

    fetchRoomSnapshot(roomId, storedToken)
      .then((snap) => {
        if (!active) return;
        setSnapshot(snap);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'ไม่พบห้องนี้');
      });

    return () => {
      active = false;
    };
  }, [roomId]);

  if (error) {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center px-6">
        <div className="max-w-md w-full border-t border-b border-[#D6D3D1] py-10 space-y-4">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#C2410C] font-semibold">
            Room Unavailable · {roomId}
          </p>
          <h1 className="font-editorial text-3xl font-semibold text-[#1C1917]">
            ไม่สามารถเปิดห้องนี้ได้
          </h1>
          <p className="text-sm text-[#57534E] leading-relaxed">{error}</p>
          <div className="pt-2">
            <button
              onClick={() => onNavigate('/')}
              className="min-h-[48px] px-6 bg-[#1C1917] text-[#F5F5F0] text-sm font-medium hover:bg-[#C2410C] transition cursor-pointer"
            >
              กลับหน้าแรก
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center text-xs uppercase tracking-[0.2em] text-[#78716C]">
        Loading room {roomId}...
      </div>
    );
  }

  if (snapshot.isHost && hostToken) {
    return (
      <HostPage
        roomId={snapshot.roomId}
        hostToken={hostToken}
        initialState={snapshot.state}
        initialExpiresAt={snapshot.expiresAt}
        onRoomClosed={() => onNavigate('/')}
      />
    );
  }

  return <ViewerPage roomId={snapshot.roomId} />;
}
