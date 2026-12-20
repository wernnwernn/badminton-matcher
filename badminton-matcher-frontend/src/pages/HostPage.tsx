import { useEffect, useState } from 'react';
import { History, Link2, Settings, Trophy, Users } from 'lucide-react';
import { useBadmintonSession } from '../hooks/useBadmintonSession';
import { Match, SessionState } from '../types/badminton';
import { peekNextMatchForCourt } from '../utils/matcherEngine';
import { CourtsPanel } from '../components/courts/CourtsPanel';
import { QueuePanel } from '../components/queue/QueuePanel';
import { PlayersPanel } from '../components/players/PlayersPanel';
import { FixedPairsPanel } from '../components/fixedPairs/FixedPairsPanel';
import { HistoryPanel } from '../components/history/HistoryPanel';
import { ReportModal } from '../components/report/ReportModal';
import { SettingsMenu } from '../global/SettingsMenu';
import { ConfirmDialog, ConfirmDialogConfig } from '../global/ConfirmDialog';
import { Toast } from '../global/Toast';
import { lockBodyScroll } from '../utils/browser';

type TabKey = 'courts' | 'players' | 'fixed' | 'history';

interface HostPageProps {
  roomId: string;
  hostToken: string;
  initialState: SessionState;
  initialUpdatedAt: number;
  initialExpiresAt: number;
  onRoomClosed: () => void;
}

export function HostPage({
  roomId,
  hostToken,
  initialState,
  initialUpdatedAt,
  initialExpiresAt,
  onRoomClosed,
}: HostPageProps) {
  const { state, expiresAt, syncStatus, toast, showToast, actions } =
    useBadmintonSession({
      roomId,
      hostToken,
      initialState,
      initialUpdatedAt,
      initialExpiresAt,
      onRoomClosed,
    });
  const [activeTab, setActiveTab] = useState<TabKey>('courts');
  const [showSettings, setShowSettings] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<ConfirmDialogConfig | null>(
    null
  );

  // Reset scroll to top when switching tabs on mobile
  const handleSelectTab = (tab: TabKey) => {
    setActiveTab(tab);
    window.scrollTo(0, 0);
  };

  // Lock background scroll while any overlay/dialog is open (prevents iOS Safari scroll bleed)
  useEffect(() => {
    const hasOverlay = showSettings || showReport || Boolean(confirmConfig);
    if (!hasOverlay) return;
    return lockBodyScroll();
  }, [showSettings, showReport, confirmConfig]);

  const formatMatchLabel = (match: Match) => {
    const playerMap = new Map(state.players.map((p) => [p.id, p.name]));
    const teamA = match.teamA.map((id) => playerMap.get(id) ?? '?').join(' + ');
    const teamB = match.teamB.map((id) => playerMap.get(id) ?? '?').join(' + ');
    return `${teamA} vs ${teamB}`;
  };

  const requestFinishGame = (courtId: string) => {
    const court = state.courts.find((c) => c.id === courtId);
    if (!court || !court.currentMatch) return;
    const matchText = formatMatchLabel(court.currentMatch);
    setConfirmConfig({
      title: `ยืนยันจบเกม "${court.name}" ?`,
      description: `บันทึกสถิติเกม (${matchText}) และเคลียร์คอร์ทให้ว่าง โดยคงคิวถัดไปเดิมไว้`,
      confirmLabel: 'ยืนยันจบเกม',
      onConfirm: () => actions.finishGame(courtId),
    });
  };

  const requestCancelMatch = (courtId: string) => {
    const court = state.courts.find((c) => c.id === courtId);
    if (!court || !court.currentMatch) return;
    const matchText = formatMatchLabel(court.currentMatch);
    setConfirmConfig({
      title: `ยกเลิกแมตช์ "${court.name}" ?`,
      description: `ยกเลิกเกม (${matchText}) โดยไม่นับจำนวนเกมและไม่บันทึกลงประวัติ`,
      confirmLabel: 'ยืนยันยกเลิกแมตช์',
      onConfirm: () => actions.cancelMatch(courtId),
    });
  };

  const requestAssignNext = (courtId: string) => {
    const court = state.courts.find((c) => c.id === courtId);
    if (!court || court.currentMatch) return;
    const preview = peekNextMatchForCourt(state, courtId);
    const description = preview
      ? `ดึงคิว #${preview.queueIndex + 1}: ${formatMatchLabel(preview.match)} ลงสนาม`
      : 'ระบบจะจัดคู่ใหม่จากผู้เล่นที่ว่างอยู่ลงคอร์ทนี้';
    setConfirmConfig({
      title: `ยืนยันดึงคิวลง "${court.name}" ?`,
      description,
      confirmLabel: 'ยืนยันดึงคิวลง',
      onConfirm: () => actions.assignNext(courtId),
    });
  };

  const requestRemoveCourt = (courtId: string) => {
    const court = state.courts.find((c) => c.id === courtId);
    setConfirmConfig({
      title: `ลบ "${court?.name ?? 'คอร์ทนี้'}" ?`,
      description: 'คอร์ทจะถูกลบออกจากห้องและระบบจะคำนวณคิวถัดไปใหม่',
      confirmLabel: 'ลบคอร์ท',
      onConfirm: () => actions.removeCourt(courtId),
    });
  };

  const requestRemovePlayer = (playerId: string) => {
    const player = state.players.find((p) => p.id === playerId);
    setConfirmConfig({
      title: `ลบสมาชิก "${player?.name ?? 'คนนี้'}" ?`,
      description: 'รายชื่อ สถิติ และคู่ Fix ที่เกี่ยวข้องจะถูกลบออกและคำนวณคิวใหม่',
      confirmLabel: 'ลบสมาชิก',
      onConfirm: () => actions.removePlayer(playerId),
    });
  };

  const requestResetSession = () => {
    setConfirmConfig({
      title: 'รีเซ็ตสถิติห้องนี้?',
      description:
        'จำนวนเกมที่เล่น สนามที่กำลังตีอยู่ และประวัติทั้งหมดจะถูกล้าง (เก็บรายชื่อสมาชิกไว้)',
      confirmLabel: 'รีเซ็ตสถิติ',
      onConfirm: actions.resetSession,
    });
  };

  const requestCloseRoom = () => {
    setConfirmConfig({
      title: `ปิดห้อง ${roomId} ทันที?`,
      description:
        'ข้อมูลทั้งหมดในห้องจะถูกลบถาวร และสมาชิกก๊วนที่เปิดลิงก์อยู่จะดูต่อไม่ได้',
      confirmLabel: 'ปิดห้อง',
      onConfirm: actions.closeCurrentRoom,
    });
  };

  const activeCourtsCount = state.courts.filter((c) => c.currentMatch).length;
  const activePlayersCount = state.players.filter((p) => p.active).length;

  const navItems = [
    { key: 'courts' as const, label: 'สนาม & คิว', shortLabel: 'สนาม', Icon: Trophy },
    {
      key: 'players' as const,
      label: `สมาชิก (${state.players.length})`,
      shortLabel: `สมาชิก (${state.players.length})`,
      Icon: Users,
    },
    {
      key: 'fixed' as const,
      label: `Fix คู่ (${state.fixedPairs.length})`,
      shortLabel: `Fix (${state.fixedPairs.length})`,
      Icon: Link2,
    },
    {
      key: 'history' as const,
      label: `ประวัติ (${state.history.length})`,
      shortLabel: `ประวัติ (${state.history.length})`,
      Icon: History,
    },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#F5F5F0] text-[#1C1917] pb-28 md:pb-12">
      {/* Compact Sticky Header with Inline Mini Stats */}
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
                  syncStatus === 'error'
                    ? 'bg-rose-600'
                    : syncStatus === 'syncing'
                    ? 'bg-amber-500'
                    : 'bg-[#C2410C]'
                }`}
              />
              <span>
                {activeCourtsCount}/{state.courts.length} คอร์ท
              </span>
              <span>·</span>
              <span>พร้อม {activePlayersCount} คน</span>
              <span>·</span>
              <span>คิว {state.queue.length}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            aria-label="ตั้งค่าห้อง"
            className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-lg border border-[#E2DFD7] bg-[#FAFAF8] text-[#1C1917] hover:border-[#C2410C] hover:text-[#C2410C] transition cursor-pointer"
          >
            <Settings className="w-4.5 h-4.5" />
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-3.5 sm:px-6 pt-3.5 space-y-5">
        {/* Desktop Tabs */}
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
              onAddCourt={actions.addCourt}
              onRemoveCourt={requestRemoveCourt}
              onChangeCourtMode={actions.changeCourtMode}
              onAssignNext={requestAssignNext}
              onAssignManual={actions.assignManual}
              onFinishGame={requestFinishGame}
              onCancelMatch={requestCancelMatch}
            />
            <QueuePanel
              queue={state.queue}
              courts={state.courts}
              players={state.players}
              fixedPairs={state.fixedPairs}
              onRecalculate={actions.recalculate}
            />
          </div>
        )}

        {activeTab === 'players' && (
          <PlayersPanel
            players={state.players}
            courts={state.courts}
            fixedPairs={state.fixedPairs}
            onAddPlayers={actions.addPlayers}
            onImportPlayers={actions.importPlayers}
            onUpdateSkill={actions.updatePlayerSkill}
            onToggleActive={actions.togglePlayerActive}
            onRemovePlayer={requestRemovePlayer}
          />
        )}

        {activeTab === 'fixed' && (
          <FixedPairsPanel
            players={state.players}
            fixedPairs={state.fixedPairs}
            onAddFixedPair={actions.addFixedPair}
            onRemoveFixedPair={actions.removeFixedPair}
          />
        )}

        {activeTab === 'history' && (
          <HistoryPanel history={state.history} players={state.players} />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-[#FAFAF8]/95 backdrop-blur-sm border-t border-[#E2DFD7] pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-4">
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
                  <span className="absolute top-0 inset-x-5 h-[2px] bg-[#C2410C]" />
                )}
                <Icon className="w-4.5 h-4.5" strokeWidth={active ? 2.2 : 1.7} />
                <span className="truncate max-w-full px-1">{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {showSettings && (
        <SettingsMenu
          roomId={roomId}
          sessionName={state.sessionName}
          expiresAt={expiresAt}
          onChangeSessionName={actions.setSessionName}
          onShareLink={actions.copyShareLink}
          onShareEditLink={actions.copyEditShareLink}
          onOpenReport={() => setShowReport(true)}
          onResetSession={requestResetSession}
          onCloseRoom={requestCloseRoom}
          onCloseMenu={() => setShowSettings(false)}
        />
      )}

      {showReport && (
        <ReportModal
          state={state}
          onClose={() => setShowReport(false)}
          onCopied={() => showToast('คัดลอก Report เรียบร้อยแล้ว')}
        />
      )}

      <ConfirmDialog
        config={confirmConfig}
        onClose={() => setConfirmConfig(null)}
      />

      <Toast message={toast} />
    </div>
  );
}
