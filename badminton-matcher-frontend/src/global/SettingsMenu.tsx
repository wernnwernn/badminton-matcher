import { useEffect } from 'react';
import { FileText, KeyRound, Power, RotateCcw, Share2, X } from 'lucide-react';
import { formatExpiry } from '../utils/formatters';

interface SettingsMenuProps {
  roomId: string;
  sessionName: string;
  expiresAt: number;
  onChangeSessionName: (name: string) => void;
  onShareLink: () => void;
  onShareEditLink: () => void;
  onOpenReport: () => void;
  onResetSession: () => void;
  onCloseRoom: () => void;
  onCloseMenu: () => void;
}

export function SettingsMenu({
  roomId,
  sessionName,
  expiresAt,
  onChangeSessionName,
  onShareLink,
  onShareEditLink,
  onOpenReport,
  onResetSession,
  onCloseRoom,
  onCloseMenu,
}: SettingsMenuProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMenu();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCloseMenu]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-start sm:justify-end bg-[#1C1917]/35"
      onClick={onCloseMenu}
    >
      <div
        className="w-full sm:w-96 sm:mt-16 sm:mr-6 bg-[#F5F5F0] border-t sm:border border-[#1C1917] max-h-[88dvh] overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#D6D3D1]">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#78716C]">
              Room Settings · {roomId}
            </p>
            <h3 className="font-editorial text-xl font-semibold text-[#1C1917] mt-0.5">
              ตั้งค่าห้อง
            </h3>
          </div>
          <button
            type="button"
            onClick={onCloseMenu}
            aria-label="ปิดเมนู"
            className="h-10 w-10 inline-flex items-center justify-center text-[#1C1917] hover:text-[#C2410C] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Session Name Edit */}
        <div className="px-6 py-5 border-b border-[#D6D3D1]">
          <label className="block text-[11px] uppercase tracking-[0.18em] text-[#78716C] mb-2">
            ชื่อก๊วน
          </label>
          <input
            type="text"
            value={sessionName}
            onChange={(e) => onChangeSessionName(e.target.value)}
            className="w-full bg-transparent border-b border-[#1C1917] py-2 text-base font-medium text-[#1C1917] focus:border-[#C2410C] focus:outline-none"
          />
          <p className="text-xs text-[#78716C] mt-2 tabular-nums">
            ห้องหมดอายุอัตโนมัติ: {formatExpiry(expiresAt)}
          </p>
        </div>

        {/* Action List */}
        <div className="divide-y divide-[#D6D3D1]">
          <button
            type="button"
            onClick={() => {
              onShareLink();
              onCloseMenu();
            }}
            className="w-full min-h-[56px] px-6 py-4 flex items-center justify-between text-left hover:text-[#C2410C] transition cursor-pointer"
          >
            <div>
              <div className="text-sm font-semibold text-[#1C1917]">
                แชร์ลิงก์ดูคิว (View Only)
              </div>
              <div className="text-xs text-[#78716C] mt-0.5">
                สำหรับลูกก๊วน — ดูคิวสดอย่างเดียว ไม่เห็นระดับมือ
              </div>
            </div>
            <Share2 className="w-4 h-4 shrink-0 text-[#57534E]" />
          </button>

          <button
            type="button"
            onClick={() => {
              onShareEditLink();
              onCloseMenu();
            }}
            className="w-full min-h-[56px] px-6 py-4 flex items-center justify-between text-left hover:text-[#C2410C] transition cursor-pointer"
          >
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-[#1C1917]">
                  แชร์ลิงก์จัดการห้อง (Edit View)
                </span>
                <span className="rounded bg-[#C2410C]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#C2410C]">
                  Co-Host
                </span>
              </div>
              <div className="text-xs text-[#78716C] mt-0.5">
                สำหรับหัวหน้าก๊วนร่วม — ช่วยจัดคอร์ทและแก้ไขห้องพร้อมกันได้
              </div>
            </div>
            <KeyRound className="w-4 h-4 shrink-0 text-[#C2410C]" />
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseMenu();
              onOpenReport();
            }}
            className="w-full min-h-[56px] px-6 py-4 flex items-center justify-between text-left hover:text-[#C2410C] transition cursor-pointer"
          >
            <div>
              <div className="text-sm font-semibold text-[#1C1917]">
                ส่งออก Report
              </div>
              <div className="text-xs text-[#78716C] mt-0.5">
                สรุปสมาชิก สนาม คิว และประวัติเกมทั้งหมด
              </div>
            </div>
            <FileText className="w-4 h-4 shrink-0 text-[#57534E]" />
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseMenu();
              onResetSession();
            }}
            className="w-full min-h-[56px] px-6 py-4 flex items-center justify-between text-left hover:text-[#C2410C] transition cursor-pointer"
          >
            <div>
              <div className="text-sm font-semibold text-[#1C1917]">
                รีเซ็ตสถิติห้อง
              </div>
              <div className="text-xs text-[#78716C] mt-0.5">
                ล้างจำนวนเกม สนาม และประวัติ (เก็บรายชื่อสมาชิกไว้)
              </div>
            </div>
            <RotateCcw className="w-4 h-4 shrink-0 text-[#57534E]" />
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseMenu();
              onCloseRoom();
            }}
            className="w-full min-h-[56px] px-6 py-4 flex items-center justify-between text-left text-[#C2410C] hover:opacity-80 transition cursor-pointer"
          >
            <div>
              <div className="text-sm font-semibold">ปิดห้องทันที</div>
              <div className="text-xs text-[#78716C] mt-0.5">
                ลบข้อมูลทั้งหมดและปิดลิงก์ลูกก๊วนก่อนครบ 12 ชม.
              </div>
            </div>
            <Power className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
