import { useState } from 'react';
import { History, Trophy, Users } from 'lucide-react';
import { useRoomViewer } from '../hooks/useRoomViewer';
import { CourtsPanel } from '../components/courts/CourtsPanel';
import { QueuePanel } from '../components/queue/QueuePanel';
import { PlayersPanel } from '../components/players/PlayersPanel';
import { HistoryPanel } from '../components/history/HistoryPanel';
import { formatTime } from '../utils/formatters';

type ViewerTab = 'courts' | 'players' | 'history';

interface ViewerPageProps {
  roomId: string;
  onNavigate?: (path: string) => void;
}

export function ViewerPage({ roomId, onNavigate }: ViewerPageProps) {
  const { state, updatedAt, status, errorMsg } = useRoomViewer(roomId);
  const [activeTab, setActiveTab] = useState<ViewerTab>('courts');

  const goHome = () => {
    if (onNavigate) {
      onNavigate('/');
    } else {
      window.location.href = '/';
    }
  };

  if (status === 'error') {
    return (
      <div className="min-h-[100dvh] bg-[#F5F5F0] flex items-center justify-center px-5">
        <div className="max-w-sm w-full rounded-xl border border-[#E2DFD7] bg-[#FAFAF8] p-6 text-center space-y-3">
          <p className="text-xs font-mono uppercase tracking-wider text-[#C2410C] font-semibold">
            {roomId}
          </p>
          <h1 className="text-lg font-bold text-[#1C1917]">
            ไม่สามารถเปิดห้องนี้ได้
          </h1>
          <p className="text-sm text-[#57534E]">{errorMsg}</p>
          <button
            type="button"
            onClick={goHome}
            className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#1C1917] px-5 text-sm font-medium text-[#F5F5F0] hover:bg-[#C2410C] transition cursor-pointer"
          >
            กลับหน้าแรก
          </button>
        </div>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="min-h-[100dvh] bg-[#F5F5F0] flex items-center justify-center text-xs text-[#78716C]">
        กำลังเชื่อมต่อห้อง {roomId}...
      </div>
    );
  }

  const activeCourtsCount = state.courts.filter((c) => c.currentMatch).length;
  const navItems = [
    { key: 'courts' as const, label: 'สนาม & คิว', shortLabel: 'สนาม', Icon: Trophy },
    {
      key: 'players' as const,
      label: `สมาชิก (${state.players.length})`,
      shortLabel: `สมาชิก (${state.players.length})`,
      Icon: Users,
    },
    {
      key: 'history' as const,
      label: `ประวัติ (${state.history.length})`,
      shortLabel: `ประวัติ (${state.history.length})`,
      Icon: History,
    },
  ];

  const handleSelectTab = (tab: ViewerTab) => {
    setActiveTab(tab);
    window.scrollTo(0, 0);
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5F5F0] text-[#1C1917] pb-28 md:pb-12">
      <header className="sticky top-0 z-20 bg-[#F5F5F0]/95 backdrop-blur-sm border-b border-[#E2DFD7]">
        <div className="max-w-4xl mx-auto px-3.5 sm:px-6 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-base text-[#1C1917] truncate">
                {state.sessionName}
              </span>
              <span className="shrink-0 rounded bg-[#E7E5DF] px-1.5 py-0.5 text-[11px] font-mono font-semibold text-[#57534E]">
                {roomId}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#78716C] tabular-nums mt-0.5">
              <span
                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                  status === 'live' ? 'bg-[#C2410C] animate-pulse' : 'bg-[#78716C]'
                }`}
              />
              <span>
                {activeCourtsCount}/{state.courts.length} คอร์ท
              </span>
              <span>·</span>
              <span>คิว {state.queue.length}</span>
              {updatedAt && (
                <>
                  <span>·</span>
                  <span>{formatTime(updatedAt)}</span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={goHome}
            className="shrink-0 rounded-lg border border-[#E2DFD7] bg-[#FAFAF8] px-3 py-1.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
          >
            หน้าแรก
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-3.5 sm:px-6 pt-3.5 space-y-5">
        <nav className="hidden md:flex items-center gap-6 border-b border-[#E2DFD7]">
          {navItems.map(({ key, label }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectTab(key)}
                className={`py-2.5 text-sm border-b-2 -mb-px transition cursor-pointer ${
                  active
                    ? 'border-[#C2410C] text-[#1C1917] font-semibold'
                    : 'border-transparent text-[#78716C] hover:text-[#1C1917]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        {activeTab === 'courts' && (
          <div className="space-y-5">
            <CourtsPanel
              courts={state.courts}
              players={state.players}
              fixedPairs={state.fixedPairs}
              readOnly
            />
            <QueuePanel
              queue={state.queue}
              courts={state.courts}
              players={state.players}
              fixedPairs={state.fixedPairs}
              readOnly
            />
          </div>
        )}
        {activeTab === 'players' && (
          <PlayersPanel
            players={state.players}
            courts={state.courts}
            fixedPairs={state.fixedPairs}
            readOnly
          />
        )}
        {activeTab === 'history' && (
          <HistoryPanel history={state.history} players={state.players} />
        )}
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-[#FAFAF8]/95 backdrop-blur-sm border-t border-[#E2DFD7] pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-3">
          {navItems.map(({ key, shortLabel, Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectTab(key)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition cursor-pointer ${
                  active ? 'text-[#C2410C]' : 'text-[#78716C]'
                }`}
              >
                {active && (
                  <span className="absolute top-0 inset-x-6 h-[2px] bg-[#C2410C]" />
                )}
                <Icon className="w-4.5 h-4.5" strokeWidth={active ? 2.2 : 1.7} />
                <span>{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
