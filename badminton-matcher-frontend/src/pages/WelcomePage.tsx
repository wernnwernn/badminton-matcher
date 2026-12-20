import { useState } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { createNewRoom } from '../services/roomService';
import { listStoredHostRooms } from '../services/storageService';
import { formatExpiry } from '../utils/formatters';

interface WelcomePageProps {
  onNavigate: (path: string) => void;
}

export function WelcomePage({ onNavigate }: WelcomePageProps) {
  const [sessionName, setSessionName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  const myActiveRooms = listStoredHostRooms();

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const meta = await createNewRoom(sessionName);
      onNavigate(`/room/${meta.roomId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เปิดห้องไม่สำเร็จ');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    const raw = joinCode.trim();
    if (!raw) return;

    // Support pasting full room URL (including ?edit=...) or raw room code
    const urlMatch = raw.match(/\/room\/([A-Za-z0-9]+)(?:\?([^\s#]+))?/i);
    if (urlMatch) {
      const code = urlMatch[1].toUpperCase();
      const query = urlMatch[2] ? `?${urlMatch[2]}` : '';
      onNavigate(`/room/${code}${query}`);
      return;
    }

    const cleaned = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (!cleaned) {
      setJoinError('กรุณากรอกรหัสห้องเป็นตัวอักษรภาษาอังกฤษหรือตัวเลข');
      return;
    }
    onNavigate(`/room/${cleaned}`);
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5F5F0] text-[#1C1917] px-6 py-12 sm:py-20">
      <div className="max-w-2xl mx-auto">
        {/* Editorial Masthead */}
        <header className="pb-10 border-b border-[#D6D3D1]">
          <p className="text-[11px] uppercase tracking-[0.25em] text-[#78716C] mb-4">
            Badminton Court Queue · Edition 01
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl font-semibold tracking-tight leading-[1.1] text-[#1C1917]">
            Badminton
            <br />
            Matcher.
          </h1>
          <p className="text-sm sm:text-base text-[#57534E] mt-5 max-w-md leading-relaxed">
            ระบบจัดคิวก๊วนแบดมินตันที่ยุติธรรม เพื่อความสนุกสูงสุดของทุกคนในก๊วน 
            ไม่ต้องรอคิวเอง ไม่ต้องกังวลเรื่องการนับคะแนน
          </p>
        </header>

        {/* Primary Action: Open New Room */}
        <section className="py-10 border-b border-[#D6D3D1]">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
            <div className="sm:col-span-4">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#C2410C] font-semibold">
                01 / Host
              </p>
              <h2 className="font-editorial text-2xl font-semibold mt-1">
                เปิดห้องใหม่
              </h2>
              <p className="text-xs text-[#78716C] mt-2 leading-relaxed">
                ห้องมีอายุ 12 ชม. และปิดห้องได้ทันทีเมื่อเล่นจบ
              </p>
            </div>

            <form onSubmit={handleCreateRoom} className="sm:col-span-8 space-y-5">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.18em] text-[#78716C] mb-2">
                  ชื่อก๊วน (ไม่บังคับ)
                </label>
                <input
                  type="text"
                  value={sessionName}
                  onChange={(e) => setSessionName(e.target.value)}
                  placeholder="เช่น ก๊วนแบดวันอาทิตย์"
                  className="w-full min-h-[48px] bg-transparent border-b border-[#1C1917] py-2 text-base text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#C2410C] focus:outline-none"
                />
              </div>

              {error && (
                <p className="text-xs font-medium text-[#C2410C] border-l-2 border-[#C2410C] pl-3 py-1">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={creating}
                className="w-full sm:w-auto min-h-[50px] px-8 bg-[#C2410C] text-[#F5F5F0] text-sm font-medium tracking-wide inline-flex items-center justify-center gap-2 hover:bg-[#9A3412] disabled:opacity-50 transition cursor-pointer"
              >
                {creating ? 'กำลังเปิดห้อง...' : 'เปิดห้องใหม่'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </section>

        {/* Active Rooms Owned by This Browser */}
        {myActiveRooms.length > 0 && (
          <section className="py-10 border-b border-[#D6D3D1]">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
              <div className="sm:col-span-4">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#78716C]">
                  Active
                </p>
                <h2 className="font-editorial text-2xl font-semibold mt-1">
                  ห้องที่เปิดอยู่
                </h2>
              </div>

              <div className="sm:col-span-8 divide-y divide-[#D6D3D1] border-t border-b border-[#D6D3D1]">
                {myActiveRooms.map((r) => (
                  <button
                    key={r.roomId}
                    type="button"
                    onClick={() => onNavigate(`/room/${r.roomId}`)}
                    className="w-full min-h-[60px] py-4 flex items-center justify-between gap-4 text-left group cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-editorial text-lg font-semibold text-[#1C1917] group-hover:text-[#C2410C] transition truncate">
                          {r.sessionName}
                        </span>
                        <span className="text-xs font-mono tracking-wider text-[#78716C]">
                          {r.roomId}
                        </span>
                      </div>
                      <p className="text-xs text-[#78716C] mt-0.5 tabular-nums">
                        หมดอายุ {formatExpiry(r.expiresAt)}
                      </p>
                    </div>
                    <ArrowUpRight className="w-5 h-5 text-[#1C1917] group-hover:text-[#C2410C] shrink-0 transition" />
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Secondary Action: Join Room by Code */}
        <section className="py-10">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
            <div className="sm:col-span-4">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#78716C]">
                02 / Viewer
              </p>
              <h2 className="font-editorial text-2xl font-semibold mt-1">
                เข้าดูห้อง
              </h2>
              <p className="text-xs text-[#78716C] mt-2 leading-relaxed">
                สำหรับสมาชิกก๊วน กรอกรหัสห้อง 6 หลักเพื่อดูคิวสด
              </p>
            </div>

            <div className="sm:col-span-8 space-y-2">
              <form
                onSubmit={handleJoinRoom}
                className="flex flex-col sm:flex-row items-stretch sm:items-end gap-4"
              >
                <div className="flex-1">
                  <label className="block text-[11px] uppercase tracking-[0.18em] text-[#78716C] mb-2">
                    รหัสห้อง
                  </label>
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => {
                      setJoinCode(e.target.value);
                      if (joinError) setJoinError(null);
                    }}
                    placeholder="A7K9M2"
                    className="w-full min-h-[48px] bg-transparent border-b border-[#1C1917] py-2 text-base font-mono uppercase tracking-[0.2em] text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#C2410C] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!joinCode.trim()}
                  className="min-h-[48px] px-6 border border-[#1C1917] text-sm font-medium text-[#1C1917] hover:bg-[#1C1917] hover:text-[#F5F5F0] disabled:opacity-30 transition cursor-pointer"
                >
                  เข้าดูห้อง
                </button>
              </form>
              {joinError && (
                <p className="text-xs font-medium text-[#C2410C] border-l-2 border-[#C2410C] pl-3 py-1">
                  {joinError}
                </p>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
