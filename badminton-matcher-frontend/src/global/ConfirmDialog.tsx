import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';

export interface ConfirmDialogConfig {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
}

interface ConfirmDialogProps {
  config: ConfirmDialogConfig | null;
  onClose: () => void;
}

export function ConfirmDialog({ config, onClose }: ConfirmDialogProps) {
  useEffect(() => {
    if (!config) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [config, onClose]);

  if (!config) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1C1917]/40 p-4"
      onClick={onClose}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        className="w-full max-w-sm rounded-xl border border-[#1C1917] bg-[#F5F5F0] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 space-y-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 h-9 w-9 shrink-0 rounded-lg border border-[#C2410C]/30 bg-[#C2410C]/10 flex items-center justify-center text-[#C2410C]">
              <AlertTriangle className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#C2410C] font-semibold">
                Warning
              </p>
              <h3 className="text-base font-bold text-[#1C1917] leading-snug">
                {config.title}
              </h3>
              <p className="text-xs text-[#57534E] leading-relaxed">
                {config.description}
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-[#E2DFD7] bg-[#FAFAF8] px-5 py-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-[#D6D3D1] bg-[#F5F5F0] text-xs font-semibold text-[#1C1917] hover:border-[#1C1917] transition cursor-pointer"
          >
            {config.cancelLabel ?? 'ยกเลิก'}
          </button>
          <button
            type="button"
            onClick={() => {
              const fn = config.onConfirm;
              onClose();
              fn();
            }}
            className="h-9 px-4 rounded-lg bg-[#C2410C] text-xs font-semibold text-[#F5F5F0] hover:bg-[#9A3412] transition cursor-pointer"
          >
            {config.confirmLabel ?? 'ยืนยัน'}
          </button>
        </div>
      </div>
    </div>
  );
}
