import { useState } from 'react';
import { Link2, Unlink } from 'lucide-react';
import { FixedPair, Player } from '../../types/badminton';
import { getFixedPartnerMap } from '../../utils/matcherEngine';

interface FixedPairsPanelProps {
  players: Player[];
  fixedPairs: FixedPair[];
  readOnly?: boolean;
  onAddFixedPair?: (playerAId: string, playerBId: string) => void;
  onRemoveFixedPair?: (pairId: string) => void;
}

export function FixedPairsPanel({
  players,
  fixedPairs,
  readOnly = false,
  onAddFixedPair,
  onRemoveFixedPair,
}: FixedPairsPanelProps) {
  const [playerAId, setPlayerAId] = useState('');
  const [playerBId, setPlayerBId] = useState('');

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const partnerMap = getFixedPartnerMap(fixedPairs);

  const availableForFix = players.filter((p) => !partnerMap.has(p.id));
  const validPlayerAId = availableForFix.some((p) => p.id === playerAId)
    ? playerAId
    : '';
  const validPlayerBId = availableForFix.some((p) => p.id === playerBId)
    ? playerBId
    : '';

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validPlayerAId || !validPlayerBId || validPlayerAId === validPlayerBId) {
      return;
    }
    onAddFixedPair?.(validPlayerAId, validPlayerBId);
    setPlayerAId('');
    setPlayerBId('');
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[#57534E]">
          Fix คู่ ({fixedPairs.length} คู่) — ลงทีมเดียวกันเสมอและคำนวณคิวใหม่ทันที
        </span>
      </div>

      {!readOnly && onAddFixedPair && (
        <form onSubmit={handleAdd} className="flex items-center gap-1.5">
          <select
            value={validPlayerAId}
            onChange={(e) => setPlayerAId(e.target.value)}
            className="clean-select flex-1 min-w-0 h-10 rounded-lg border border-[#D6D3D1] bg-[#FAFAF8] text-xs font-medium text-[#1C1917] focus:border-[#C2410C] focus:outline-none cursor-pointer"
          >
            <option value="">คนที่ 1</option>
            {availableForFix.map((p) => (
              <option key={p.id} value={p.id} disabled={p.id === validPlayerBId}>
                {p.name} (Lv.{p.skill})
              </option>
            ))}
          </select>

          <select
            value={validPlayerBId}
            onChange={(e) => setPlayerBId(e.target.value)}
            className="clean-select flex-1 min-w-0 h-10 rounded-lg border border-[#D6D3D1] bg-[#FAFAF8] text-xs font-medium text-[#1C1917] focus:border-[#C2410C] focus:outline-none cursor-pointer"
          >
            <option value="">คนที่ 2</option>
            {availableForFix.map((p) => (
              <option key={p.id} value={p.id} disabled={p.id === validPlayerAId}>
                {p.name} (Lv.{p.skill})
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={
              !validPlayerAId ||
              !validPlayerBId ||
              validPlayerAId === validPlayerBId
            }
            className="h-10 shrink-0 rounded-lg bg-[#C2410C] px-3 text-xs font-semibold text-[#F5F5F0] inline-flex items-center gap-1 hover:bg-[#9A3412] disabled:opacity-30 transition cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            Fix
          </button>
        </form>
      )}

      {fixedPairs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D6D3D1] py-8 text-center text-xs text-[#78716C]">
          ยังไม่มีการ Fix คู่ — ทุกคนจะหมุนเวียนอัตโนมัติ
        </div>
      ) : (
        <div className="rounded-xl border border-[#E2DFD7] bg-[#FAFAF8] divide-y divide-[#E7E5DF]">
          {fixedPairs.map((fp, idx) => {
            const pA = playerMap.get(fp.playerAId);
            const pB = playerMap.get(fp.playerBId);
            return (
              <div
                key={fp.id}
                className="px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1917] min-w-0">
                  <span className="font-mono text-[11px] text-[#A8A29E] tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="truncate">{pA?.name ?? '?'}</span>
                  <Link2 className="w-3.5 h-3.5 text-[#C2410C] shrink-0" />
                  <span className="truncate">{pB?.name ?? '?'}</span>
                  {!readOnly && (
                    <span className="text-[11px] font-mono font-normal text-[#78716C] shrink-0">
                      (รวม {(pA?.skill ?? 0) + (pB?.skill ?? 0)})
                    </span>
                  )}
                </div>

                {!readOnly && onRemoveFixedPair && (
                  <button
                    type="button"
                    onClick={() => onRemoveFixedPair(fp.id)}
                    className="h-8 px-2 inline-flex items-center gap-1 rounded text-xs font-medium text-[#78716C] hover:text-[#C2410C] cursor-pointer"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    ยกเลิก
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
