import { MatchHistoryEntry, Player } from '../../types/badminton';
import { formatTime } from '../../utils/formatters';

interface HistoryPanelProps {
  history: MatchHistoryEntry[];
  players: Player[];
}

export function HistoryPanel({ history, players }: HistoryPanelProps) {
  const playerMap = new Map(players.map((p) => [p.id, p]));

  return (
    <section className="space-y-2.5">
      <div className="text-xs font-medium text-[#57534E]">
        ประวัติเกมที่จบแล้ว ({history.length} เกม)
      </div>

      {history.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D6D3D1] py-8 text-center text-xs text-[#78716C]">
          ยังไม่มีประวัติเกมที่จบ
        </div>
      ) : (
        <div className="rounded-xl border border-[#E2DFD7] bg-[#FAFAF8] divide-y divide-[#E7E5DF]">
          {[...history].reverse().map((h, i) => (
            <div
              key={h.id}
              className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="font-mono text-[11px] text-[#A8A29E] tabular-nums">
                  #{history.length - i}
                </span>
                <span className="rounded bg-[#E7E5DF] px-1.5 py-0.5 text-[11px] font-medium text-[#57534E]">
                  {h.courtName}
                </span>
                <span className="font-semibold text-[#1C1917]">
                  {h.teamA.map((id) => playerMap.get(id)?.name ?? '?').join(' + ')}
                </span>
                <span className="text-[11px] text-[#A8A29E]">vs</span>
                <span className="font-semibold text-[#1C1917]">
                  {h.teamB.map((id) => playerMap.get(id)?.name ?? '?').join(' + ')}
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#78716C] tabular-nums">
                {formatTime(h.finishedAt)}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
