import { useState } from 'react';
import { FileUp, Link2, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { Court, FixedPair, Player, SkillLevel } from '../../types/badminton';
import { getFixedPartnerMap, getMatchPlayerIds } from '../../utils/matcherEngine';
import { ImportPlayersModal } from './ImportPlayersModal';

interface PlayersPanelProps {
  players: Player[];
  courts: Court[];
  fixedPairs: FixedPair[];
  readOnly?: boolean;
  onAddPlayers?: (names: string[], skill: SkillLevel) => void;
  onImportPlayers?: (items: { name: string; skill: SkillLevel }[]) => void;
  onUpdateSkill?: (playerId: string, skill: SkillLevel) => void;
  onToggleActive?: (playerId: string) => void;
  onRemovePlayer?: (playerId: string) => void;
}

export function PlayersPanel({
  players,
  courts,
  fixedPairs,
  readOnly = false,
  onAddPlayers,
  onImportPlayers,
  onUpdateSkill,
  onToggleActive,
  onRemovePlayer,
}: PlayersPanelProps) {
  const [nameInput, setNameInput] = useState('');
  const [skillInput, setSkillInput] = useState<SkillLevel>(3);
  const [showImport, setShowImport] = useState(false);

  const partnerMap = getFixedPartnerMap(fixedPairs);
  const playerMap = new Map(players.map((p) => [p.id, p]));

  const playingCourtMap = new Map<string, string>();
  for (const court of courts) {
    if (court.currentMatch) {
      for (const id of getMatchPlayerIds(court.currentMatch)) {
        playingCourtMap.set(id, court.name);
      }
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const names = nameInput
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (names.length === 0) return;
    onAddPlayers?.(names, skillInput);
    setNameInput('');
  };

  const activeCount = players.filter((p) => p.active).length;

  return (
    <section className="space-y-3">
      {/* Compact Header + Import Button */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#57534E] tabular-nums">
          สมาชิก {players.length} คน · พร้อมเล่น {activeCount}
        </span>

        {!readOnly && onImportPlayers && (
          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="h-8 px-2.5 rounded-lg border border-[#D6D3D1] bg-[#FAFAF8] text-xs font-semibold text-[#1C1917] inline-flex items-center gap-1 hover:border-[#C2410C] hover:text-[#C2410C] transition cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" />
            Import LINE
          </button>
        )}
      </div>

      {/* Single-Row Add Player Bar */}
      {!readOnly && onAddPlayers && (
        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="ชื่อสมาชิก (คั่นด้วย , ได้)"
            className="flex-1 min-w-0 h-10 rounded-lg border border-[#D6D3D1] bg-[#FAFAF8] px-3 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#C2410C] focus:outline-none"
          />
          <select
            value={skillInput}
            onChange={(e) => setSkillInput(Number(e.target.value) as SkillLevel)}
            aria-label="ระดับมือ"
            className="clean-select h-10 shrink-0 rounded-lg border border-[#D6D3D1] bg-[#FAFAF8] text-xs font-mono font-semibold text-[#1C1917] focus:border-[#C2410C] focus:outline-none cursor-pointer"
          >
            <option value={1}>Lv.1</option>
            <option value={2}>Lv.2</option>
            <option value={3}>Lv.3</option>
            <option value={4}>Lv.4</option>
            <option value={5}>Lv.5</option>
          </select>
          <button
            type="submit"
            aria-label="เพิ่มสมาชิก"
            className="h-10 shrink-0 rounded-lg bg-[#C2410C] px-3 text-xs font-semibold text-[#F5F5F0] inline-flex items-center gap-1 hover:bg-[#9A3412] transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">เพิ่ม</span>
          </button>
        </form>
      )}

      {/* Single-Row Compact Player List */}
      {players.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D6D3D1] py-8 text-center text-xs text-[#78716C]">
          ยังไม่มีสมาชิก พิมพ์ชื่อด้านบนหรือกด &ldquo;Import LINE&rdquo;
        </div>
      ) : (
        <div className="rounded-xl border border-[#E2DFD7] bg-[#FAFAF8] divide-y divide-[#E7E5DF]">
          {players.map((p, idx) => {
            const inCourt = playingCourtMap.get(p.id);
            const partnerId = partnerMap.get(p.id);
            const partnerName = partnerId ? playerMap.get(partnerId)?.name : null;

            return (
              <div
                key={p.id}
                className={`px-3 py-2 flex items-center justify-between gap-2 ${
                  !p.active ? 'opacity-45' : ''
                }`}
              >
                {/* Left: Index + Name + Inline Meta */}
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="w-5 shrink-0 font-mono text-[11px] text-[#A8A29E] tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-[#1C1917] truncate">
                        {p.name}
                      </span>
                      {!readOnly && partnerName && (
                        <span className="shrink-0 inline-flex items-center gap-0.5 text-[10px] font-medium text-[#C2410C]">
                          <Link2 className="w-2.5 h-2.5" />
                          {partnerName}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#78716C] tabular-nums truncate">
                      {inCourt ? (
                        <span className="text-[#C2410C] font-semibold">
                          {inCourt}
                        </span>
                      ) : p.active ? (
                        <span>ว่าง</span>
                      ) : (
                        <span>พัก</span>
                      )}
                      <span> · {p.gamesPlayed} เกม</span>
                      <span className="hidden sm:inline">
                        {' '}
                        · ตี {p.consecutiveGames} / รอ {p.consecutiveWaits}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right: Compact Skill + Pause + Delete on SAME Line */}
                {!readOnly && (
                  <div className="flex items-center gap-1 shrink-0">
                    {onUpdateSkill && (
                      <select
                        value={p.skill}
                        onChange={(e) =>
                          onUpdateSkill(p.id, Number(e.target.value) as SkillLevel)
                        }
                        aria-label={`ระดับมือ ${p.name}`}
                        className="clean-select h-8 rounded-md border border-[#E2DFD7] bg-[#F5F5F0] text-xs font-mono font-semibold text-[#57534E] focus:border-[#C2410C] focus:outline-none cursor-pointer"
                      >
                        <option value={1}>Lv.1</option>
                        <option value={2}>Lv.2</option>
                        <option value={3}>Lv.3</option>
                        <option value={4}>Lv.4</option>
                        <option value={5}>Lv.5</option>
                      </select>
                    )}
                    {onToggleActive && (
                      <button
                        type="button"
                        onClick={() => onToggleActive(p.id)}
                        disabled={Boolean(inCourt)}
                        title={p.active ? 'พักชั่วคราว' : 'กลับมาเล่น'}
                        className="h-8 w-8 inline-flex items-center justify-center rounded text-[#57534E] hover:bg-[#E7E5DF] disabled:opacity-25 cursor-pointer"
                      >
                        {p.active ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5 text-[#C2410C]" />
                        )}
                      </button>
                    )}
                    {onRemovePlayer && (
                      <button
                        type="button"
                        onClick={() => onRemovePlayer(p.id)}
                        disabled={Boolean(inCourt)}
                        aria-label="ลบสมาชิก"
                        className="h-8 w-8 inline-flex items-center justify-center rounded text-[#A8A29E] hover:text-[#C2410C] disabled:opacity-25 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showImport && onImportPlayers && (
        <ImportPlayersModal
          existingPlayers={players}
          onClose={() => setShowImport(false)}
          onConfirmImport={onImportPlayers}
        />
      )}
    </section>
  );
}
