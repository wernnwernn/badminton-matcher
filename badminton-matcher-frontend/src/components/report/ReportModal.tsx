import { useEffect, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { SessionState } from '../../types/badminton';
import { formatFullReport } from '../../utils/formatters';
import { copyTextToClipboard } from '../../utils/browser';

interface ReportModalProps {
  state: SessionState;
  onClose: () => void;
  onCopied: () => void;
}

export function ReportModal({ state, onClose, onCopied }: ReportModalProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);
  const reportText = formatFullReport(state);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (copiedTimerRef.current) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, [onClose]);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(reportText);
    if (!ok) {
      setCopyError(true);
      return;
    }
    setCopyError(false);
    setCopied(true);
    onCopied();
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1917]/35 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[90dvh] flex flex-col bg-[#F5F5F0] border-t sm:border border-[#1C1917] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#D6D3D1] px-6 py-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#78716C]">
              Session Report · No Skill Levels
            </p>
            <h3 className="font-editorial text-xl font-semibold text-[#1C1917]">
              รายงานสรุปก๊วน
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className="h-10 w-10 inline-flex items-center justify-center text-[#1C1917] hover:text-[#C2410C] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 flex-1 overflow-y-auto overscroll-contain space-y-3">
          {copyError && (
            <p className="text-xs font-medium text-[#C2410C] border-l-2 border-[#C2410C] pl-3 py-1">
              คัดลอกอัตโนมัติไม่สำเร็จ กรุณากดค้างเพื่อเลือกข้อความด้านล่างแล้วคัดลอกเอง
            </p>
          )}
          <pre className="whitespace-pre-wrap break-words border-l-2 border-[#D6D3D1] pl-4 text-xs sm:text-sm font-sans text-[#1C1917] leading-relaxed select-text">
            {reportText}
          </pre>
        </div>

        <div className="border-t border-[#D6D3D1] px-6 py-4 flex gap-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 border border-[#1C1917] text-sm font-medium text-[#1C1917] cursor-pointer"
          >
            ปิด
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 bg-[#C2410C] text-[#F5F5F0] text-sm font-medium hover:bg-[#9A3412] transition cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'คัดลอกแล้ว' : 'คัดลอก Report ทั้งหมด'}
          </button>
        </div>
      </div>
    </div>
  );
}
