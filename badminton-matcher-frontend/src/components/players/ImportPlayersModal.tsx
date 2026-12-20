import { useEffect, useState } from 'react';
import { ArrowLeft, Plus, Trash2, X } from 'lucide-react';
import { SKILL_LABELS } from '../../constants/badmintonConstants';
import { Player, SkillLevel } from '../../types/badminton';
import { parseLineSignupText } from '../../utils/lineParser';
import { lockBodyScroll } from '../../utils/browser';

interface ReviewItem {
  id: string;
  name: string;
  skill: SkillLevel;
  selected: boolean;
  note?: string;
}

interface ImportPlayersModalProps {
  existingPlayers: Player[];
  onClose: () => void;
  onConfirmImport: (items: { name: string; skill: SkillLevel }[]) => void;
}

export function ImportPlayersModal({
  existingPlayers,
  onClose,
  onConfirmImport,
}: ImportPlayersModalProps) {
  const [step, setStep] = useState<'paste' | 'review'>('paste');
  const [rawText, setRawText] = useState('');
  const [items, setItems] = useState<ReviewItem[]>([]);

  useEffect(() => {
    const unlock = lockBodyScroll();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unlock();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const existingNames = new Set(
    existingPlayers.map((p) => p.name.trim().toLowerCase())
  );

  const handleParse = () => {
    const parsed = parseLineSignupText(rawText);
    const seenInBatch = new Set<string>();

    const reviewItems: ReviewItem[] = parsed.map((p) => {
      const normalized = p.name.trim().toLowerCase();
      const isDuplicate =
        existingNames.has(normalized) || seenInBatch.has(normalized);
      seenInBatch.add(normalized);
      return {
        id: p.id,
        name: p.name,
        skill: 3,
        selected: !isDuplicate,
        note: p.note,
      };
    });

    setItems(reviewItems);
    setStep('review');
  };

  const handleAddEmptyRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `manual_${Date.now()}`,
        name: '',
        skill: 3,
        selected: true,
      },
    ]);
  };

  const selectedValidItems = items.filter(
    (it) => it.selected && it.name.trim().length > 0
  );

  const handleConfirm = () => {
    if (selectedValidItems.length === 0) return;
    onConfirmImport(
      selectedValidItems.map((it) => ({
        name: it.name.trim(),
        skill: it.skill,
      }))
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1917]/35 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92dvh] flex flex-col bg-[#F5F5F0] border-t sm:border border-[#1C1917] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#D6D3D1] px-6 py-4">
          <div className="flex items-center gap-2.5">
            {step === 'review' && (
              <button
                type="button"
                onClick={() => setStep('paste')}
                aria-label="ย้อนกลับ"
                className="h-9 w-9 -ml-2 inline-flex items-center justify-center text-[#1C1917] hover:text-[#C2410C] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#78716C]">
                {step === 'paste' ? 'Step 01 / Paste' : 'Step 02 / Review'}
              </p>
              <h3 className="font-editorial text-xl font-semibold text-[#1C1917]">
                {step === 'paste'
                  ? 'นำเข้ารายชื่อจาก LINE'
                  : `ตรวจสอบรายชื่อ (${selectedValidItems.length} คน)`}
              </h3>
            </div>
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

        {step === 'paste' ? (
          <>
            <div className="px-6 py-5 flex-1 overflow-y-auto overscroll-contain space-y-3">
              <p className="text-xs text-[#57534E] leading-relaxed">
                วางข้อความลงชื่อจาก LINE ได้ทั้งข้อความ ระบบจะคัดชื่อคนออกมาให้ตรวจสอบและตั้งระดับมือก่อนเพิ่มจริง
              </p>
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={11}
                placeholder={`วางข้อความลงชื่อที่นี่...\n1. ชื่อA\n2. ชื่อB\n3. ชื่อC`}
                className="w-full bg-transparent border border-[#1C1917] p-3.5 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#C2410C] focus:outline-none"
              />
            </div>

            <div className="border-t border-[#D6D3D1] px-6 py-4 flex gap-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] px-5 border border-[#1C1917] text-sm font-medium text-[#1C1917] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!rawText.trim()}
                onClick={handleParse}
                className="flex-1 min-h-[48px] bg-[#C2410C] text-[#F5F5F0] text-sm font-medium hover:bg-[#9A3412] disabled:opacity-30 transition cursor-pointer"
              >
                คัดกรองรายชื่อ
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="px-6 py-4 flex-1 overflow-y-auto overscroll-contain">
              {items.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#78716C]">
                  ไม่พบรายชื่อจากข้อความที่วาง กด &ldquo;เพิ่มแถวเอง&rdquo; หรือย้อนกลับไปแก้ไขข้อความได้
                </div>
              ) : (
                <ol className="divide-y divide-[#D6D3D1] border-b border-[#D6D3D1]">
                  {items.map((item) => {
                    const isDupExisting = existingNames.has(
                      item.name.trim().toLowerCase()
                    );
                    return (
                      <li
                        key={item.id}
                        className={`py-3 space-y-1.5 ${
                          !item.selected ? 'opacity-45' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={(e) =>
                              setItems((prev) =>
                                prev.map((x) =>
                                  x.id === item.id
                                    ? { ...x, selected: e.target.checked }
                                    : x
                                )
                              )
                            }
                            className="h-4 w-4 accent-[#C2410C] shrink-0 cursor-pointer"
                          />
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) =>
                              setItems((prev) =>
                                prev.map((x) =>
                                  x.id === item.id
                                    ? { ...x, name: e.target.value }
                                    : x
                                )
                              )
                            }
                            placeholder="ชื่อสมาชิก"
                            className="flex-1 min-w-0 bg-transparent border-b border-[#D6D3D1] py-1 text-sm font-medium text-[#1C1917] focus:border-[#C2410C] focus:outline-none"
                          />
                          <select
                            value={item.skill}
                            onChange={(e) =>
                              setItems((prev) =>
                                prev.map((x) =>
                                  x.id === item.id
                                    ? {
                                        ...x,
                                        skill: Number(e.target.value) as SkillLevel,
                                      }
                                    : x
                                )
                              )
                            }
                            className="clean-select h-8 rounded-md border border-[#D6D3D1] bg-[#FAFAF8] text-xs font-medium text-[#57534E] focus:border-[#C2410C] focus:outline-none cursor-pointer"
                          >
                            {([1, 2, 3, 4, 5] as SkillLevel[]).map((lv) => (
                              <option key={lv} value={lv}>
                                {SKILL_LABELS[lv]}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setItems((prev) =>
                                prev.filter((x) => x.id !== item.id)
                              )
                            }
                            aria-label="ลบแถว"
                            className="h-8 w-8 inline-flex items-center justify-center text-[#78716C] hover:text-[#C2410C] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {(item.note || isDupExisting) && (
                          <div className="pl-7 flex flex-wrap items-center gap-2 text-[11px]">
                            {isDupExisting && (
                              <span className="font-semibold text-[#C2410C]">
                                มีชื่อนี้ในห้องแล้ว
                              </span>
                            )}
                            {item.note && (
                              <span className="text-[#78716C] truncate">
                                ต้นฉบับ: {item.note}
                              </span>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}

              <button
                type="button"
                onClick={handleAddEmptyRow}
                className="w-full min-h-[44px] mt-4 border border-dashed border-[#A8A29E] inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#57534E] hover:border-[#1C1917] hover:text-[#1C1917] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มแถวเอง
              </button>
            </div>

            <div className="border-t border-[#D6D3D1] px-6 py-4 flex gap-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => setStep('paste')}
                className="min-h-[48px] px-5 border border-[#1C1917] text-sm font-medium text-[#1C1917] cursor-pointer"
              >
                ย้อนกลับ
              </button>
              <button
                type="button"
                disabled={selectedValidItems.length === 0}
                onClick={handleConfirm}
                className="flex-1 min-h-[48px] bg-[#C2410C] text-[#F5F5F0] text-sm font-medium hover:bg-[#9A3412] disabled:opacity-30 transition cursor-pointer"
              >
                ยืนยันเพิ่มสมาชิก ({selectedValidItems.length} คน)
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
