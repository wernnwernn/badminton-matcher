import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { Court, Player } from '../../types/badminton';
import { getBusyPlayerIds } from '../../utils/matcherEngine';

interface ManualMatchModalProps {
  court: Court;
  courts: Court[];
  players: Player[];
  onClose: () => void;
  onConfirm: (courtId: string, teamA: string[], teamB: string[]) => void;
}

export function ManualMatchModal({
  court,
  courts,
  players,
  onClose,
  onConfirm,
}: ManualMatchModalProps) {
  const requiredPerTeam = court.mode === 'doubles' ? 2 : 1;
  const [teamA, setTeamA] = useState<string[]>([]);
  const [teamB, setTeamB] = useState<string[]>([]);

  const busyIds = useMemo(
    () => getBusyPlayerIds(courts, court.id),
    [courts, court.id]
  );

  const freePlayers = useMemo(
    () =>
      players
        .filter((p) => p.active && !busyIds.has(p.id))
        .sort((a, b) => a.gamesPlayed - b.gamesPlayed),
    [players, busyIds]
  );

  const playerMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  const handleTogglePlayer = (id: string) => {
    if (teamA.includes(id)) {
      setTeamA((prev) => prev.filter((x) => x !== id));
      return;
    }
    if (teamB.includes(id)) {
      setTeamB((prev) => prev.filter((x) => x !== id));
      return;
    }
    if (teamA.length < requiredPerTeam) {
      setTeamA((prev) => [...prev, id]);
    } else if (teamB.length < requiredPerTeam) {
      setTeamB((prev) => [...prev, id]);
    }
  };

  const skillA = teamA.reduce((s, id) => s + (playerMap.get(id)?.skill ?? 0), 0);
  const skillB = teamB.reduce((s, id) => s + (playerMap.get(id)?.skill ?? 0), 0);
  const canSubmit =
    teamA.length === requiredPerTeam && teamB.length === requiredPerTeam;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1917]/35 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] flex flex-col bg-[#F5F5F0] border-t sm:border border-[#1C1917] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#D6D3D1] px-6 py-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#78716C]">
              Manual Assignment · {court.name}
            </p>
            <h3 className="font-editorial text-xl font-semibold text-[#1C1917]">
              จัดลงสนามเอง
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className="h-10 w-10 inline-flex items-center justify-center text-[#1C1917] hover:text-[#C2410C] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-6 overflow-y-auto flex-1">
          {/* Teams Summary */}
          <div className="grid grid-cols-2 gap-6 pb-5 border-b border-[#D6D3D1]">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.16em]">
                <span className="font-semibold text-[#C2410C]">
                  Team A ({teamA.length}/{requiredPerTeam})
                </span>
                <span className="text-[#78716C] tabular-nums">รวม {skillA}</span>
              </div>
              {teamA.length === 0 ? (
                <p className="text-xs text-[#A8A29E] py-1">แตะชื่อด้านล่าง</p>
              ) : (
                <div className="space-y-1">
                  {teamA.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleTogglePlayer(id)}
                      className="w-full flex items-center justify-between text-left text-sm font-medium text-[#1C1917] border-b border-[#C2410C]/40 py-1 cursor-pointer"
                    >
                      <span>{playerMap.get(id)?.name}</span>
                      <span className="text-[#78716C]">×</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 border-l border-[#D6D3D1] pl-5">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.16em]">
                <span className="font-semibold text-[#1C1917]">
                  Team B ({teamB.length}/{requiredPerTeam})
                </span>
                <span className="text-[#78716C] tabular-nums">รวม {skillB}</span>
              </div>
              {teamB.length === 0 ? (
                <p className="text-xs text-[#A8A29E] py-1">แตะชื่อด้านล่าง</p>
              ) : (
                <div className="space-y-1">
                  {teamB.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleTogglePlayer(id)}
                      className="w-full flex items-center justify-between text-left text-sm font-medium text-[#1C1917] border-b border-[#1C1917]/40 py-1 cursor-pointer"
                    >
                      <span>{playerMap.get(id)?.name}</span>
                      <span className="text-[#78716C]">×</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Available Players Typographic List */}
          <div className="space-y-2">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#78716C]">
              สมาชิกที่ว่างอยู่ ({freePlayers.length} คน)
            </p>
            {freePlayers.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#78716C]">
                ไม่มีสมาชิกที่ว่างอยู่
              </p>
            ) : (
              <div className="divide-y divide-[#D6D3D1] border-t border-b border-[#D6D3D1]">
                {freePlayers.map((p) => {
                  const inA = teamA.includes(p.id);
                  const inB = teamB.includes(p.id);
                  const disabled =
                    !inA &&
                    !inB &&
                    teamA.length >= requiredPerTeam &&
                    teamB.length >= requiredPerTeam;

                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleTogglePlayer(p.id)}
                      className="w-full min-h-[50px] py-2.5 flex items-center justify-between gap-3 text-left transition disabled:opacity-30 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span
                          className={`text-sm font-medium ${
                            inA
                              ? 'text-[#C2410C] font-semibold'
                              : inB
                              ? 'text-[#1C1917] font-semibold underline underline-offset-4'
                              : 'text-[#1C1917]'
                          }`}
                        >
                          {p.name}
                        </span>
                        <span className="ml-2 text-xs font-mono text-[#78716C] tabular-nums">
                          Lv.{p.skill} · {p.gamesPlayed} เกม
                        </span>
                      </div>

                      <span className="shrink-0 text-xs uppercase tracking-[0.15em] font-semibold">
                        {inA ? (
                          <span className="text-[#C2410C]">Team A</span>
                        ) : inB ? (
                          <span className="text-[#1C1917]">Team B</span>
                        ) : (
                          <span className="text-[#A8A29E]">เลือก</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-[#D6D3D1] px-6 py-4 flex gap-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 border border-[#1C1917] text-sm font-medium text-[#1C1917] cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => {
              onConfirm(court.id, teamA, teamB);
              onClose();
            }}
            className="flex-1 min-h-[48px] bg-[#C2410C] text-[#F5F5F0] text-sm font-medium hover:bg-[#9A3412] disabled:opacity-30 transition cursor-pointer"
          >
            เริ่มเกม ({court.name})
          </button>
        </div>
      </div>
    </div>
  );
}
