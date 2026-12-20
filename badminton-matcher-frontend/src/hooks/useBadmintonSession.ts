import { useCallback, useEffect, useRef, useState } from 'react';
import {
  assignManualMatchToCourt,
  assignNextMatchToCourt,
  cancelCourtMatch,
  finishCourtGame,
  getBusyPlayerIds,
  getUniqueCourtName,
  recalculateQueue,
} from '../utils/matcherEngine';
import { MatchMode, SessionState, SkillLevel } from '../types/badminton';
import {
  RoomGoneError,
  closeRoom,
  fetchRoomSnapshot,
  subscribeToRoom,
  syncRoomState,
} from '../services/roomService';
import { copyTextToClipboard } from '../utils/browser';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

const HOST_POLL_INTERVAL_MS = 4000;

function makeId(prefix: string, suffix = ''): string {
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}_${Date.now()}_${rand}${suffix ? `_${suffix}` : ''}`;
}

interface UseBadmintonSessionParams {
  roomId: string;
  hostToken: string;
  initialState: SessionState;
  initialUpdatedAt: number;
  initialExpiresAt: number;
  onRoomClosed: () => void;
}

export function useBadmintonSession({
  roomId,
  hostToken,
  initialState,
  initialUpdatedAt,
  initialExpiresAt,
  onRoomClosed,
}: UseBadmintonSessionParams) {
  const [state, setState] = useState<SessionState>(initialState);
  const [expiresAt, setExpiresAt] = useState<number>(initialExpiresAt);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');
  const [toast, setToast] = useState<string | null>(null);
  const [localVersion, setLocalVersion] = useState(0);

  const stateRef = useRef<SessionState>(initialState);
  const localVersionRef = useRef(0);
  const attemptedVersionRef = useRef(0);
  const syncInFlightRef = useRef(false);
  const lastServerUpdatedAtRef = useRef<number>(initialUpdatedAt);
  const onRoomClosedRef = useRef(onRoomClosed);
  const mountedRef = useRef(true);
  const toastTimer = useRef<number | null>(null);

  onRoomClosedRef.current = onRoomClosed;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (toastTimer.current) {
        window.clearTimeout(toastTimer.current);
      }
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const applyLocalMutation = useCallback(
    (updater: (prev: SessionState) => SessionState): boolean => {
      const prev = stateRef.current;
      const next = updater(prev);
      if (next === prev) return false;
      stateRef.current = next;
      localVersionRef.current += 1;
      setState(next);
      setLocalVersion(localVersionRef.current);
      return true;
    },
    []
  );

  // Serialized sync of local state mutations to Backend (prevents out-of-order PUT overwrites)
  useEffect(() => {
    if (localVersion === 0) return;
    if (syncInFlightRef.current) return;
    if (attemptedVersionRef.current >= localVersionRef.current) return;

    const flushSync = async () => {
      syncInFlightRef.current = true;
      setSyncStatus('syncing');

      try {
        while (
          mountedRef.current &&
          attemptedVersionRef.current < localVersionRef.current
        ) {
          const targetVersion = localVersionRef.current;
          const payload = stateRef.current;
          attemptedVersionRef.current = targetVersion;

          const res = await syncRoomState(roomId, hostToken, payload);
          if (!mountedRef.current) return;

          lastServerUpdatedAtRef.current = Math.max(
            lastServerUpdatedAtRef.current,
            res.updatedAt
          );
          setExpiresAt(res.expiresAt);
        }

        if (mountedRef.current) {
          setSyncStatus('synced');
        }
      } catch (err) {
        if (!mountedRef.current) return;
        if (err instanceof RoomGoneError) {
          onRoomClosedRef.current();
        } else {
          setSyncStatus('error');
        }
      } finally {
        syncInFlightRef.current = false;
      }
    };

    void flushSync();
  }, [localVersion, roomId, hostToken]);

  // Real-time multi-editor (Edit View) sync via SSE + polling + foreground recovery
  useEffect(() => {
    let active = true;

    const applyRemoteSnapshot = (snap: {
      isHost?: boolean;
      state: SessionState;
      updatedAt: number;
      expiresAt: number;
    }) => {
      if (!active) return;
      if (snap.isHost === false) {
        onRoomClosedRef.current();
        return;
      }
      if (
        syncInFlightRef.current ||
        attemptedVersionRef.current < localVersionRef.current
      ) {
        return;
      }
      if (snap.updatedAt > lastServerUpdatedAtRef.current) {
        lastServerUpdatedAtRef.current = snap.updatedAt;
        stateRef.current = snap.state;
        setState(snap.state);
        setExpiresAt(snap.expiresAt);
        setSyncStatus('synced');
      }
    };

    const pollOnce = () => {
      if (
        !active ||
        syncInFlightRef.current ||
        attemptedVersionRef.current < localVersionRef.current ||
        document.visibilityState !== 'visible'
      ) {
        return;
      }
      fetchRoomSnapshot(roomId, hostToken)
        .then((snap) => {
          if (!active) return;
          if (!snap.isHost) {
            onRoomClosedRef.current();
            return;
          }
          applyRemoteSnapshot(snap);
        })
        .catch((err) => {
          if (!active) return;
          if (err instanceof RoomGoneError) {
            onRoomClosedRef.current();
          }
          // ignore transient network errors
        });
    };

    const unsubscribe = subscribeToRoom(
      roomId,
      {
        onState: applyRemoteSnapshot,
        onExpired: () => {
          if (active) onRoomClosedRef.current();
        },
        onClosed: () => {
          if (active) onRoomClosedRef.current();
        },
        onError: () => {
          // polling fallback handles transient SSE drops
        },
      },
      hostToken
    );

    const pollTimer = window.setInterval(pollOnce, HOST_POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        pollOnce();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [roomId, hostToken]);

  const setSessionName = (sessionName: string) => {
    applyLocalMutation((prev) => ({ ...prev, sessionName }));
  };

  const copyShareLink = async () => {
    const shareUrl = `${window.location.origin}/room/${roomId}`;
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      showToast(`คัดลอกลิงก์ดูคิว (View Only) ห้อง ${roomId} แล้ว!`);
    } else {
      showToast('คัดลอกลิงก์ไม่สำเร็จ กรุณาคัดลอก URL จากแถบด้านบน');
    }
  };

  const copyEditShareLink = async () => {
    const editUrl = `${window.location.origin}/room/${roomId}?edit=${encodeURIComponent(
      hostToken
    )}`;
    const ok = await copyTextToClipboard(editUrl);
    if (ok) {
      showToast('คัดลอกลิงก์จัดการห้อง (Edit View) แล้ว! ส่งให้หัวหน้าก๊วนร่วมได้เลย');
    } else {
      showToast('คัดลอกลิงก์จัดการห้องไม่สำเร็จ กรุณาลองอีกครั้ง');
    }
  };

  const closeCurrentRoom = async () => {
    try {
      await closeRoom(roomId, hostToken);
      onRoomClosedRef.current();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ปิดห้องไม่สำเร็จ');
    }
  };

  const addCourt = (name: string, mode: MatchMode) => {
    applyLocalMutation((prev) => {
      const uniqueName = getUniqueCourtName(name, prev.courts);
      const next: SessionState = {
        ...prev,
        courts: [
          ...prev.courts,
          { id: makeId('c'), name: uniqueName, mode, currentMatch: null },
        ],
      };
      return { ...next, queue: recalculateQueue(next) };
    });
  };

  const removeCourt = (courtId: string) => {
    const changed = applyLocalMutation((prev) => {
      const court = prev.courts.find((c) => c.id === courtId);
      if (!court || court.currentMatch) return prev;
      const next: SessionState = {
        ...prev,
        courts: prev.courts.filter((c) => c.id !== courtId),
      };
      return { ...next, queue: recalculateQueue(next) };
    });
    if (!changed) {
      showToast('ไม่สามารถลบคอร์ทที่กำลังมีเกมเล่นอยู่ได้');
    }
  };

  const changeCourtMode = (courtId: string, mode: MatchMode) => {
    const changed = applyLocalMutation((prev) => {
      const court = prev.courts.find((c) => c.id === courtId);
      if (!court || court.currentMatch || court.mode === mode) return prev;
      const next: SessionState = {
        ...prev,
        courts: prev.courts.map((c) => (c.id === courtId ? { ...c, mode } : c)),
      };
      return { ...next, queue: recalculateQueue(next) };
    });
    if (changed) {
      showToast('เปลี่ยนรูปแบบคอร์ทและคำนวณคิวใหม่แล้ว');
    }
  };

  const assignNext = (courtId: string) => {
    const changed = applyLocalMutation((prev) =>
      assignNextMatchToCourt(prev, courtId)
    );
    if (!changed) {
      showToast('ยังไม่มีผู้เล่นที่ว่างพอสำหรับคอร์ทนี้');
    }
  };

  const assignManual = (courtId: string, teamA: string[], teamB: string[]) => {
    const changed = applyLocalMutation((prev) =>
      assignManualMatchToCourt(prev, courtId, teamA, teamB)
    );
    if (!changed) {
      showToast('ไม่สามารถจัดลงสนามได้ (ตรวจสอบว่าทุกคนว่างอยู่)');
    } else {
      showToast('จัดลงสนามเรียบร้อยแล้ว');
    }
  };

  const finishGame = (courtId: string) => {
    const changed = applyLocalMutation((prev) => finishCourtGame(prev, courtId));
    if (changed) {
      showToast('จบเกมเรียบร้อย');
    }
  };

  const cancelMatch = (courtId: string) => {
    const changed = applyLocalMutation((prev) => cancelCourtMatch(prev, courtId));
    if (changed) {
      showToast('ยกเลิกแมตช์เรียบร้อย (ไม่นับสถิติ)');
    }
  };

  const recalculate = () => {
    applyLocalMutation((prev) => ({ ...prev, queue: recalculateQueue(prev) }));
    showToast('คำนวณคิวถัดไปใหม่เรียบร้อย');
  };

  const addPlayers = (names: string[], skill: SkillLevel) => {
    if (names.length === 0) return;
    applyLocalMutation((prev) => {
      const added = names.map((name, idx) => ({
        id: makeId('p', String(idx)),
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
    applyLocalMutation((prev) => {
      const added = items.map((it, idx) => ({
        id: makeId('p', String(idx)),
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
    applyLocalMutation((prev) => {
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
    const changed = applyLocalMutation((prev) => {
      const busyIds = getBusyPlayerIds(prev.courts);
      if (busyIds.has(playerId)) return prev;
      const next: SessionState = {
        ...prev,
        players: prev.players.map((p) =>
          p.id === playerId ? { ...p, active: !p.active } : p
        ),
      };
      return { ...next, queue: recalculateQueue(next) };
    });
    if (!changed) {
      showToast('ไม่สามารถพักสมาชิกที่กำลังเล่นอยู่ในสนามได้');
    }
  };

  const removePlayer = (playerId: string) => {
    const changed = applyLocalMutation((prev) => {
      const busyIds = getBusyPlayerIds(prev.courts);
      if (busyIds.has(playerId)) return prev;
      const next: SessionState = {
        ...prev,
        players: prev.players.filter((p) => p.id !== playerId),
        fixedPairs: prev.fixedPairs.filter(
          (fp) => fp.playerAId !== playerId && fp.playerBId !== playerId
        ),
      };
      return { ...next, queue: recalculateQueue(next) };
    });
    if (!changed) {
      showToast('ไม่สามารถลบสมาชิกที่กำลังเล่นอยู่ในสนามได้');
    }
  };

  const addFixedPair = (playerAId: string, playerBId: string) => {
    const changed = applyLocalMutation((prev) => {
      if (playerAId === playerBId) return prev;
      const hasA = prev.players.some((p) => p.id === playerAId);
      const hasB = prev.players.some((p) => p.id === playerBId);
      if (!hasA || !hasB) return prev;
      const alreadyFixed = prev.fixedPairs.some(
        (fp) =>
          fp.playerAId === playerAId ||
          fp.playerBId === playerAId ||
          fp.playerAId === playerBId ||
          fp.playerBId === playerBId
      );
      if (alreadyFixed) return prev;

      const next: SessionState = {
        ...prev,
        fixedPairs: [
          ...prev.fixedPairs,
          { id: makeId('fp'), playerAId, playerBId },
        ],
      };
      return { ...next, queue: recalculateQueue(next) };
    });
    if (changed) {
      showToast('เพิ่ม Fix คู่และคำนวณคิวใหม่ทันทีแล้ว');
    } else {
      showToast('ไม่สามารถ Fix คู่นี้ได้ (อาจมีคู่ Fix อยู่แล้ว)');
    }
  };

  const removeFixedPair = (pairId: string) => {
    const changed = applyLocalMutation((prev) => {
      if (!prev.fixedPairs.some((fp) => fp.id === pairId)) return prev;
      const next: SessionState = {
        ...prev,
        fixedPairs: prev.fixedPairs.filter((fp) => fp.id !== pairId),
      };
      return { ...next, queue: recalculateQueue(next) };
    });
    if (changed) {
      showToast('ยกเลิก Fix คู่และคำนวณคิวใหม่ทันทีแล้ว');
    }
  };

  const resetSession = () => {
    applyLocalMutation((prev) => {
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
      copyEditShareLink,
      closeCurrentRoom,
      addCourt,
      removeCourt,
      changeCourtMode,
      assignNext,
      assignManual,
      finishGame,
      cancelMatch,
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
