import { useCallback, useEffect, useRef, useState } from 'react';
import {
  assignManualMatchToCourt,
  assignNextMatchToCourt,
  finishCourtGame,
  getUniqueCourtName,
  recalculateQueue,
} from '../utils/matcherEngine';
import { MatchMode, SessionState, SkillLevel } from '../types/badminton';
import {
  RoomGoneError,
  closeRoom,
  syncRoomState,
} from '../services/roomService';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface UseBadmintonSessionParams {
  roomId: string;
  hostToken: string;
  initialState: SessionState;
  initialExpiresAt: number;
  onRoomClosed: () => void;
}

export function useBadmintonSession({
  roomId,
  hostToken,
  initialState,
  initialExpiresAt,
  onRoomClosed,
}: UseBadmintonSessionParams) {
  const [state, setState] = useState<SessionState>(initialState);
  const [expiresAt, setExpiresAt] = useState<number>(initialExpiresAt);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');
  const [toast, setToast] = useState<string | null>(null);

  const isFirstRender = useRef(true);
  const toastTimer = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Sync every state mutation directly to the room on Backend
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    let cancelled = false;
    setSyncStatus('syncing');
    syncRoomState(roomId, hostToken, state)
      .then((res) => {
        if (!cancelled) {
          setSyncStatus('synced');
          setExpiresAt(res.expiresAt);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof RoomGoneError) {
          onRoomClosed();
        } else {
          setSyncStatus('error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [state, roomId, hostToken, onRoomClosed]);

  const setSessionName = (sessionName: string) => {
    setState((prev) => ({ ...prev, sessionName }));
  };

  const copyShareLink = async () => {
    const shareUrl = `${window.location.origin}/room/${roomId}`;
    await navigator.clipboard.writeText(shareUrl).catch(() => {});
    showToast(`คัดลอกลิงก์ห้อง ${roomId} แล้ว! ส่งให้ลูกก๊วนเปิดดูได้เลย`);
  };

  const closeCurrentRoom = async () => {
    try {
      await closeRoom(roomId, hostToken);
      onRoomClosed();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ปิดห้องไม่สำเร็จ');
    }
  };

  const addCourt = (name: string, mode: MatchMode) => {
    setState((prev) => {
      const uniqueName = getUniqueCourtName(name, prev.courts);
      const next: SessionState = {
        ...prev,
        courts: [
          ...prev.courts,
          { id: `c_${Date.now()}`, name: uniqueName, mode, currentMatch: null },
        ],
      };
      return { ...next, queue: recalculateQueue(next) };
    });
  };

  const removeCourt = (courtId: string) => {
    setState((prev) => {
      const next: SessionState = {
        ...prev,
        courts: prev.courts.filter((c) => c.id !== courtId),
      };
      return { ...next, queue: recalculateQueue(next) };
    });
  };

  const changeCourtMode = (courtId: string, mode: MatchMode) => {
    setState((prev) => {
      const next: SessionState = {
        ...prev,
        courts: prev.courts.map((c) => (c.id === courtId ? { ...c, mode } : c)),
      };
      return { ...next, queue: recalculateQueue(next) };
    });
    showToast('เปลี่ยนรูปแบบคอร์ทและคำนวณคิวใหม่แล้ว');
  };

  const assignNext = (courtId: string) => {
    setState((prev) => {
      const next = assignNextMatchToCourt(prev, courtId);
      if (next === prev) {
        showToast('ยังไม่มีผู้เล่นที่ว่างพอสำหรับคอร์ทนี้');
      }
      return next;
    });
  };

  const assignManual = (courtId: string, teamA: string[], teamB: string[]) => {
    setState((prev) => {
      const next = assignManualMatchToCourt(prev, courtId, teamA, teamB);
      if (next === prev) {
        showToast('ไม่สามารถจัดลงสนามได้ (ตรวจสอบว่าทุกคนว่างอยู่)');
      } else {
        showToast('จัดลงสนามเรียบร้อยแล้ว');
      }
      return next;
    });
  };

  const finishGame = (courtId: string) => {
    setState((prev) => finishCourtGame(prev, courtId, false));
    showToast('จบเกมและพักคอร์ทเรียบร้อย');
  };

  const recalculate = () => {
    setState((prev) => ({ ...prev, queue: recalculateQueue(prev) }));
    showToast('คำนวณคิวถัดไปใหม่เรียบร้อย');
  };

  const addPlayers = (names: string[], skill: SkillLevel) => {
    setState((prev) => {
      const added = names.map((name, idx) => ({
        id: `p_${Date.now()}_${idx}`,
        name,
        skill,
        active: true,
        gamesPlayed: 0,
        consecutiveGames: 0,
        consecutiveWaits: 0,
        lastPlayedAt: 0,
      }));
      const next: SessionState = {
        ...prev,
        players: [...prev.players, ...added],
      };
      return { ...next, queue: recalculateQueue(next) };
    });
    showToast(`เพิ่มสมาชิก ${names.length} คน และคำนวณคิวใหม่แล้ว`);
  };

  const importPlayers = (items: { name: string; skill: SkillLevel }[]) => {
    if (items.length === 0) return;
    setState((prev) => {
      const added = items.map((it, idx) => ({
        id: `p_${Date.now()}_${idx}`,
        name: it.name,
        skill: it.skill,
        active: true,
        gamesPlayed: 0,
        consecutiveGames: 0,
        consecutiveWaits: 0,
        lastPlayedAt: 0,
      }));
      const next: SessionState = {
        ...prev,
        players: [...prev.players, ...added],
      };
      return { ...next, queue: recalculateQueue(next) };
    });
    showToast(`นำเข้าสมาชิก ${items.length} คน และคำนวณคิวใหม่แล้ว`);
  };
  const updatePlayerSkill = (playerId: string, skill: SkillLevel) => {
    setState((prev) => {
      const next: SessionState = {
        ...prev,
        players: prev.players.map((p) =>
          p.id === playerId ? { ...p, skill } : p
        ),
      };
      return { ...next, queue: recalculateQueue(next) };
    });
  };

  const togglePlayerActive = (playerId: string) => {
    setState((prev) => {
      const next: SessionState = {
        ...prev,
        players: prev.players.map((p) =>
          p.id === playerId ? { ...p, active: !p.active } : p
        ),
      };
      return { ...next, queue: recalculateQueue(next) };
    });
  };

  const removePlayer = (playerId: string) => {
    setState((prev) => {
      const next: SessionState = {
        ...prev,
        players: prev.players.filter((p) => p.id !== playerId),
        fixedPairs: prev.fixedPairs.filter(
          (fp) => fp.playerAId !== playerId && fp.playerBId !== playerId
        ),
      };
      return { ...next, queue: recalculateQueue(next) };
    });
  };

  const addFixedPair = (playerAId: string, playerBId: string) => {
    setState((prev) => {
      const next: SessionState = {
        ...prev,
        fixedPairs: [
          ...prev.fixedPairs,
          { id: `fp_${Date.now()}`, playerAId, playerBId },
        ],
      };
      return { ...next, queue: recalculateQueue(next) };
    });
    showToast('เพิ่ม Fix คู่และคำนวณคิวใหม่ทันทีแล้ว');
  };

  const removeFixedPair = (pairId: string) => {
    setState((prev) => {
      const next: SessionState = {
        ...prev,
        fixedPairs: prev.fixedPairs.filter((fp) => fp.id !== pairId),
      };
      return { ...next, queue: recalculateQueue(next) };
    });
    showToast('ยกเลิก Fix คู่และคำนวณคิวใหม่ทันทีแล้ว');
  };

  const resetSession = () => {
    setState((prev) => {
      const reset: SessionState = {
        ...prev,
        players: prev.players.map((p) => ({
          ...p,
          gamesPlayed: 0,
          consecutiveGames: 0,
          consecutiveWaits: 0,
          lastPlayedAt: 0,
        })),
        courts: prev.courts.map((c) => ({ ...c, currentMatch: null })),
        history: [],
        roundCounter: 0,
      };
      return { ...reset, queue: recalculateQueue(reset) };
    });
    showToast('รีเซ็ตสถิติและคิวเรียบร้อย');
  };

  return {
    state,
    expiresAt,
    syncStatus,
    toast,
    showToast,
    actions: {
      setSessionName,
      copyShareLink,
      closeCurrentRoom,
      addCourt,
      removeCourt,
      changeCourtMode,
      assignNext,
      assignManual,
      finishGame,
      recalculate,
      addPlayers,
      importPlayers,
      updatePlayerSkill,
      togglePlayerActive,
      removePlayer,
      addFixedPair,
      removeFixedPair,
      resetSession,
    },
  };
}
