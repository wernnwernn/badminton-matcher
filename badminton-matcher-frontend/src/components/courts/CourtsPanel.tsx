import { useState } from 'react';
import { Link2, Play, Plus, Square, Trash2, UserCheck, XCircle } from 'lucide-react';
import { Court, FixedPair, MatchMode, Player } from '../../types/badminton';
import { getFixedPartnerMap } from '../../utils/matcherEngine';
import { ManualMatchModal } from './ManualMatchModal';

interface CourtsPanelProps {
  courts: Court[];
  players: Player[];
  fixedPairs: FixedPair[];
  readOnly?: boolean;
  onAddCourt?: (name: string, mode: MatchMode) => void;
  onRemoveCourt?: (courtId: string) => void;
  onChangeCourtMode?: (courtId: string, mode: MatchMode) => void;
  onAssignNext?: (courtId: string) => void;
  onAssignManual?: (courtId: string, teamA: string[], teamB: string[]) => void;
  onFinishGame?: (courtId: string) => void;
  onCancelMatch?: (courtId: string) => void;
}

export function CourtsPanel({
  courts,
  players,
  fixedPairs,
  readOnly = false,
  onAddCourt,
  onRemoveCourt,
  onChangeCourtMode,
  onAssignNext,
  onAssignManual,
  onFinishGame,
  onCancelMatch,
}: CourtsPanelProps) {
  const [newCourtName, setNewCourtName] = useState('');
  const [newCourtMode, setNewCourtMode] = useState<MatchMode>('doubles');
  const [showAddForm, setShowAddForm] = useState(false);
  const [manualCourtId, setManualCourtId] = useState<string | null>(null);

  const manualCourt = manualCourtId
    ? courts.find((c) => c.id === manualCourtId && !c.currentMatch) ?? null
    : null;

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const partnerMap = getFixedPartnerMap(fixedPairs);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCourtName.trim() || `คอร์ท ${courts.length + 1}`;
    onAddCourt?.(name, newCourtMode);
    setNewCourtName('');
    setNewCourtMode('doubles');
    setShowAddForm(false);
  };

  const renderTeam = (teamIds: string[], label: string) => {
    const totalSkill = teamIds.reduce(
      (sum, id) => sum + (playerMap.get(id)?.skill ?? 0),
      0
    );
    const isFixed =
      teamIds.length === 2 && partnerMap.get(teamIds[0]) === teamIds[1];

    return (
      <div className="min-w-0 space-y-1">
        <div className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wider text-[#78716C]">
          <span className="inline-flex items-center gap-1">
            {label}
            {!readOnly && isFixed && <Link2 className="w-3 h-3 text-[#C2410C]" />}
          </span>
          {!readOnly && <span className="tabular-nums">รวม {totalSkill}</span>}
        </div>
        <div className="space-y-0.5">
          {teamIds.map((id) => {
            const p = playerMap.get(id);
            return (
              <div key={id} className="flex items-baseline justify-between gap-1.5">
                <span className="text-[15px] font-semibold text-[#1C1917] truncate">
                  {p?.name ?? '?'}
                </span>
                {!readOnly && p && (
                  <span className="shrink-0 text-[11px] font-mono text-[#78716C] tabular-nums">
                    {p.skill}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <section className="space-y-3">
      {/* Compact Header + Collapsible Add Court Bar on mobile to save vertical space */}
      {!readOnly && onAddCourt && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              คอร์ท ({courts.length})
            </h2>
            {courts.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="h-8 px-2.5 rounded-lg border border-[#D6D3D1] bg-[#FAFAF8] text-xs font-semibold text-[#1C1917] inline-flex items-center gap-1 hover:border-[#C2410C] hover:text-[#C2410C] transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {showAddForm ? 'ซ่อนฟอร์ม' : 'เพิ่มคอร์ท'}
              </button>
            )}
          </div>

          {(courts.length === 0 || showAddForm) && (
            <form onSubmit={handleAdd} className="flex items-center gap-2">
              <input
                type="text"
                value={newCourtName}
                onChange={(e) => setNewCourtName(e.target.value)}
                placeholder={`ชื่อคอร์ท (เช่น คอร์ท ${courts.length + 1})`}
                className="flex-1 min-w-0 h-10 rounded-lg border border-[#D6D3D1] bg-[#FAFAF8] px-3 text-base sm:text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#C2410C] focus:outline-none"
              />
              <select
                value={newCourtMode}
                onChange={(e) => setNewCourtMode(e.target.value as MatchMode)}
                className="clean-select h-10 shrink-0 rounded-lg border border-[#D6D3D1] bg-[#FAFAF8] text-base sm:text-xs font-medium text-[#1C1917] focus:border-[#C2410C] focus:outline-none cursor-pointer"
              >
                <option value="doubles">คู่ (4)</option>
                <option value="singles">เดี่ยว (2)</option>
              </select>
              <button
                type="submit"
                className="h-10 shrink-0 rounded-lg bg-[#1C1917] px-3.5 text-xs font-semibold text-[#F5F5F0] inline-flex items-center gap-1 hover:bg-[#C2410C] transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่ม
              </button>
            </form>
          )}
        </div>
      )}

      {courts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D6D3D1] py-8 text-center text-xs text-[#78716C]">
          ยังไม่มีคอร์ท เพิ่มคอร์ทด้านบนเพื่อเริ่มจัดคู่
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {courts.map((court) => {
            const match = court.currentMatch;
            return (
              <div
                key={court.id}
                className={`rounded-xl border bg-[#FAFAF8] p-3 space-y-2.5 ${
                  match ? 'border-[#C2410C]/45' : 'border-[#E2DFD7]'
                }`}
              >
                {/* Compact Court Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        match ? 'bg-[#C2410C]' : 'bg-[#D6D3D1]'
                      }`}
                    />
                    <h3 className="font-bold text-sm text-[#1C1917] truncate">
                      {court.name}
                    </h3>
                    {!readOnly && !match && onChangeCourtMode ? (
                      <select
                        value={court.mode}
                        onChange={(e) =>
                          onChangeCourtMode(court.id, e.target.value as MatchMode)
                        }
                        className="clean-select h-8 sm:h-7 rounded-md border border-[#E2DFD7] bg-[#F5F5F0] text-[11px] font-medium text-[#57534E] focus:border-[#C2410C] focus:outline-none cursor-pointer"
                      >
                        <option value="doubles">คู่ (4)</option>
                        <option value="singles">เดี่ยว (2)</option>
                      </select>
                    ) : (
                      <span className="text-[11px] text-[#78716C]">
                        {court.mode === 'doubles' ? 'คู่' : 'เดี่ยว'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!readOnly && match && (
                      <span className="text-[11px] text-[#78716C] tabular-nums">
                        {match.skillDiff === 0
                          ? 'สมดุล'
                          : `ต่าง ${match.skillDiff}`}
                      </span>
                    )}
                    {!readOnly && !match && onRemoveCourt && (
                      <button
                        type="button"
                        onClick={() => onRemoveCourt(court.id)}
                        aria-label="ลบคอร์ท"
                        className="p-1 text-[#A8A29E] hover:text-[#C2410C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Match Body: Always Side-by-Side 2 Columns */}
                {match ? (
                  <>
                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E7E5DF]">
                      {renderTeam(match.teamA, 'ฝั่ง A')}
                      <div className="border-l border-[#E7E5DF] pl-3">
                        {renderTeam(match.teamB, 'ฝั่ง B')}
                      </div>
                    </div>

                    {!readOnly && (onFinishGame || onCancelMatch) && (
                      <div className="grid grid-cols-5 gap-2">
                        {onCancelMatch && (
                          <button
                            type="button"
                            onClick={() => onCancelMatch(court.id)}
                            className="col-span-2 h-10 rounded-lg border border-[#D6D3D1] bg-[#F5F5F0] text-xs font-semibold text-[#57534E] inline-flex items-center justify-center gap-1 hover:border-[#C2410C] hover:text-[#C2410C] transition cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            ยกเลิกแมตช์
                          </button>
                        )}
                        {onFinishGame && (
                          <button
                            type="button"
                            onClick={() => onFinishGame(court.id)}
                            className={`${
                              onCancelMatch ? 'col-span-3' : 'col-span-5'
                            } h-10 rounded-lg border border-[#1C1917] bg-[#1C1917] text-xs font-semibold text-[#F5F5F0] inline-flex items-center justify-center gap-1.5 hover:bg-[#C2410C] hover:border-[#C2410C] transition cursor-pointer`}
                          >
                            <Square className="w-3 h-3" />
                            จบเกม
                          </button>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="pt-2 border-t border-[#E7E5DF]">
                    {!readOnly ? (
                      <div className="grid grid-cols-2 gap-2">
                        {onAssignNext && (
                          <button
                            type="button"
                            onClick={() => onAssignNext(court.id)}
                            className="h-10 rounded-lg bg-[#C2410C] text-xs font-semibold text-[#F5F5F0] inline-flex items-center justify-center gap-1 hover:bg-[#9A3412] transition cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            ดึงคิวลง
                          </button>
                        )}
                        {onAssignManual && (
                          <button
                            type="button"
                            onClick={() => setManualCourtId(court.id)}
                            className="h-10 rounded-lg border border-[#D6D3D1] bg-[#F5F5F0] text-xs font-semibold text-[#1C1917] inline-flex items-center justify-center gap-1 hover:border-[#1C1917] transition cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            จัดลงเอง
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="text-center text-xs text-[#78716C] py-1">
                        ว่าง
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {manualCourt && onAssignManual && (
        <ManualMatchModal
          court={manualCourt}
          courts={courts}
          players={players}
          onClose={() => setManualCourtId(null)}
          onConfirm={onAssignManual}
        />
      )}
    </section>
  );
}
