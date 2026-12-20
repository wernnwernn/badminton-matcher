import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { apiUrl } from '../config/env';
import { formatExpiry, formatTime } from '../utils/formatters';

interface SystemRoomSummary {
  roomId: string;
  playersCount: number;
  courtsCount: number;
  activeCourtsCount: number;
  queueCount: number;
  gamesFinished: number;
  viewersCount: number;
  updatedAt: number;
  expiresAt: number;
}

interface SystemOverview {
  status: string;
  startedAt: number;
  uptimeSeconds: number;
  activeRooms: number;
  maxActiveRooms: number;
  totalViewers: number;
  maxViewersPerRoom: number;
  ttlHours: number;
  memoryMB: {
    rss: number;
    heapUsed: number;
  };
  rooms: SystemRoomSummary[];
}

function formatUptime(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) return `${h} ชม. ${m} นาที`;
  if (m > 0) return `${m} นาที ${s} วิ`;
  return `${s} วิ`;
}

interface SystemPageProps {
  onNavigate: (path: string) => void;
}

export function SystemPage({ onNavigate }: SystemPageProps) {
  const [data, setData] = useState<SystemOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const mountedRef = useRef(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/system'));
      if (!res.ok) throw new Error('ไม่สามารถโหลดสถานะระบบได้');
      const json = (await res.json()) as SystemOverview;
      if (!mountedRef.current) return;
      setData(json);
      setError(null);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : 'เชื่อมต่อ Backend ไม่ได้');
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        load();
      }
    }, 10000);
    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
    };
  }, [load]);

  return (
    <div className="min-h-[100dvh] bg-[#F5F5F0] text-[#1C1917] pb-12">
      <header className="sticky top-0 z-20 bg-[#F5F5F0]/95 backdrop-blur-sm border-b border-[#E2DFD7]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4.5 h-4.5 text-[#C2410C]" />
            <h1 className="font-bold text-base text-[#1C1917]">
              System Overview
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="h-9 px-3 rounded-lg border border-[#E2DFD7] bg-[#FAFAF8] text-xs font-semibold text-[#1C1917] inline-flex items-center gap-1.5 hover:border-[#C2410C] transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              รีเฟรช
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="h-9 px-3 rounded-lg bg-[#1C1917] text-xs font-semibold text-[#F5F5F0] hover:bg-[#C2410C] transition cursor-pointer"
            >
              หน้าแรก
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {error && (
          <div className="rounded-xl border border-[#C2410C]/40 bg-[#C2410C]/5 px-4 py-3 text-sm text-[#C2410C]">
            {error}
          </div>
        )}

        {data && (
          <>
            {/* Key Metrics Grid */}
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[#E2DFD7] bg-[#FAFAF8] p-3.5">
                <p className="text-[11px] text-[#78716C]">ห้องที่เปิดอยู่</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#C2410C]">
                  {data.activeRooms}
                  <span className="text-sm font-normal text-[#78716C]">
                    {' '}
                    / {data.maxActiveRooms}
                  </span>
                </p>
              </div>

              <div className="rounded-xl border border-[#E2DFD7] bg-[#FAFAF8] p-3.5">
                <p className="text-[11px] text-[#78716C]">Viewer ดูสด (SSE)</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#1C1917]">
                  {data.totalViewers}
                  <span className="text-xs font-normal text-[#78716C]"> คน</span>
                </p>
              </div>

              <div className="rounded-xl border border-[#E2DFD7] bg-[#FAFAF8] p-3.5">
                <p className="text-[11px] text-[#78716C]">Uptime</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-[#1C1917]">
                  {formatUptime(data.uptimeSeconds)}
                </p>
              </div>

              <div className="rounded-xl border border-[#E2DFD7] bg-[#FAFAF8] p-3.5">
                <p className="text-[11px] text-[#78716C]">RAM (RSS / Heap)</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-[#1C1917]">
                  {data.memoryMB.rss}
                  <span className="text-xs font-normal text-[#78716C]">
                    {' '}
                    / {data.memoryMB.heapUsed} MB
                  </span>
                </p>
              </div>
            </section>

            {/* Limits Info */}
            <div className="text-xs text-[#78716C] flex flex-wrap gap-x-4 gap-y-1">
              <span>อายุห้อง: {data.ttlHours} ชม.</span>
              <span>Viewer สูงสุด: {data.maxViewersPerRoom} คน/ห้อง</span>
              <span>อัปเดตอัตโนมัติทุก 10 วินาที</span>
            </div>

            {/* Active Rooms List */}
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                รายการห้องที่เปิดอยู่ ({data.rooms.length})
              </h2>

              {data.rooms.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D6D3D1] py-8 text-center text-xs text-[#78716C]">
                  ยังไม่มีห้องที่เปิดใช้งานในขณะนี้
                </div>
              ) : (
                <div className="rounded-xl border border-[#E2DFD7] bg-[#FAFAF8] divide-y divide-[#E7E5DF]">
                  {data.rooms.map((r) => (
                    <div
                      key={r.roomId}
                      className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="rounded bg-[#E7E5DF] px-2 py-0.5 text-xs font-mono font-bold text-[#1C1917]">
                          {r.roomId}
                        </span>
                        <span className="text-xs text-[#57534E] tabular-nums">
                          {r.playersCount} คน · {r.activeCourtsCount}/{r.courtsCount} คอร์ท · คิว {r.queueCount} · จบ {r.gamesFinished} เกม
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-xs tabular-nums text-[#78716C]">
                        <span className="font-semibold text-[#C2410C]">
                          {r.viewersCount} Viewer
                        </span>
                        <span>อัปเดต {formatTime(r.updatedAt)}</span>
                        <span className="hidden sm:inline">
                          หมดอายุ {formatExpiry(r.expiresAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
