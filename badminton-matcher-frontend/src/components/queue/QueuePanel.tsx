import { Link2, RefreshCw } from 'lucide-react';
import { Court, FixedPair, Match, Player } from '../../types/badminton';
import { getFixedPartnerMap, getMatchPlayerIds } from '../../utils/matcherEngine';

interface QueuePanelProps {
  queue: Match[];
  courts: Court[];
  players: Player[];
  fixedPairs: FixedPair[];
  readOnly?: boolean;
  onRecalculate?: () => void;
}

export function QueuePanel({
  queue,
  courts,
  players,
  fixedPairs,
  readOnly = false,
  onRecalculate,
}: QueuePanelProps) {
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const partnerMap = getFixedPartnerMap(fixedPairs);

  const busyCourtMap = new Map<string, string>();
  for (const court of courts) {
    if (court.currentMatch) {
      for (const id of getMatchPlayerIds(court.currentMatch)) {
        busyCourtMap.set(id, court.name);
      }
    }
  }

  const renderTeamInline = (teamIds: string[]) => {
    const isFixed =
      teamIds.length === 2 && partnerMap.get(teamIds[0]) === teamIds[1];
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        {teamIds.map((id, i) => {
          const p = playerMap.get(id);
          const busyIn = busyCourtMap.get(id);
          return (
            <span key={id} className="inline-flex items-center gap-1">
              {i > 0 &&
                (!readOnly && isFixed ? (
                  <Link2 className="w-3 h-3 text-[#C2410C] shrink-0" />
                ) : (
                  <span className="text-[#A8A29E]">+</span>
                ))}
              <span
                className={`font-semibold ${
                  busyIn ? 'text-[#A8A29E]' : 'text-[#1C1917]'
                }`}
              >
                {p?.name ?? '?'}
              </span>
            </span>
          );
        })}
      </span>
    );
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
          คิวถัดไป ({queue.length})
        </h2>

        {!readOnly && onRecalculate && (
          <button
            type="button"
            onClick={onRecalculate}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#57534E] hover:text-[#C2410C] transition cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            คำนวณใหม่
          </button>
        )}
      </div>

      {queue.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D6D3D1] py-6 text-center text-xs text-[#78716C]">
          ยังไม่มีคิวรอ
        </div>
      ) : (
        <div className="rounded-xl border border-[#E2DFD7] bg-[#FAFAF8] divide-y divide-[#E7E5DF]">
          {queue.map((match, idx) => {
            const busyDetails = getMatchPlayerIds(match)
              .filter((id) => busyCourtMap.has(id))
              .map(
                (id) => `${playerMap.get(id)?.name ?? '?'} (${busyCourtMap.get(id)})`
              );
            const isReady = busyDetails.length === 0;

            return (
              <div
                key={match.id}
                className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
              >
                <div className="flex items-baseline gap-2.5 min-w-0">
                  <span className="shrink-0 font-mono text-xs font-bold text-[#78716C] tabular-nums">
                    #{idx + 1}
                  </span>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
                    {renderTeamInline(match.teamA)}
                    <span className="text-[11px] font-medium text-[#A8A29E]">
                      vs
                    </span>
                    {renderTeamInline(match.teamB)}
                  </div>
                </div>

                <div className="pl-6 sm:pl-0 flex items-center gap-2 shrink-0 text-[11px]">
                  {isReady ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#C2410C]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#C2410C]" />
                      พร้อมลง
                    </span>
                  ) : (
                    <span className="text-[#78716C] truncate max-w-[220px]">
                      รอ {busyDetails.join(', ')}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
