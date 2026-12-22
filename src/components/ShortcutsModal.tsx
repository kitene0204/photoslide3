import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: 'Space', desc: '슬라이드쇼 및 YouTube BGM 동시 재생 / 일시정지' },
  { key: '← / →', desc: '이전 / 다음 사진·영상으로 이동' },
  { key: 'F', desc: '전체화면 감상 모드 켜기 / 끄기' },
  { key: 'M', desc: '전체 오디오 음소거 토글' },
  { key: 'ESC', desc: '전체화면 감상 모드 나가기 / 창 닫기' },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-[#131316] border border-[#27272A] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-[#27272A]">
          <h2 className="text-base font-semibold text-[#F4F4F5]">키보드 단축키</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1B1B1F]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-[#27272A]">
          {SHORTCUTS.map((item) => (
            <div key={item.key} className="py-3 flex items-center justify-between gap-4">
              <span className="text-xs text-[#D4D4D8]">{item.desc}</span>
              <kbd className="px-2 py-1 rounded bg-[#0A0A0B] border border-[#27272A] text-[11px] font-mono-num text-[#E5B85C] whitespace-nowrap shrink-0">
                {item.key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
