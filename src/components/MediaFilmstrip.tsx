import { useState } from 'react';
import {
  Eye,
  EyeOff,
  Film,
  FolderPlus,
  GripVertical,
  Shuffle,
  Trash2,
} from 'lucide-react';
import type { MediaItem, SortMode } from '../types';

interface MediaFilmstripProps {
  items: MediaItem[];
  currentItemId: string | null;
  sortMode: SortMode;
  defaultPhotoSec: number;
  onSelectItem: (id: string) => void;
  onToggleExclude: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onChangeSort: (mode: SortMode) => void;
  onShuffle: () => void;
  onOpenFolder: () => void;
  onClearAll: () => void;
}

export function MediaFilmstrip({
  items,
  currentItemId,
  sortMode,
  defaultPhotoSec,
  onSelectItem,
  onToggleExclude,
  onRemoveItem,
  onReorder,
  onChangeSort,
  onShuffle,
  onOpenFolder,
  onClearAll,
}: MediaFilmstripProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const activeCount = items.filter((item) => !item.excluded).length;
  const videoCount = items.filter((item) => item.kind === 'video').length;
  const photoCount = items.length - videoCount;

  return (
    <section
      aria-label="미디어 큐"
      className="rounded-xl bg-[#131316] border border-[#27272A] p-4 flex flex-col gap-3"
    >
      {/* Strip header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-[#A1A1AA]">
          <h3 className="text-sm font-semibold text-[#F4F4F5] whitespace-nowrap shrink-0">
            미디어 큐
          </h3>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">
            재생 {activeCount}/{items.length}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">
            사진 {photoCount} / 영상 {videoCount}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#0A0A0B] border border-[#27272A]">
            {(
              [
                { id: 'name', label: '이름순' },
                { id: 'date_desc', label: '최신순' },
                { id: 'date_asc', label: '오래된순' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeSort(opt.id)}
                className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  sortMode === opt.id
                    ? 'bg-[#27272A] text-[#F4F4F5] font-medium'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onShuffle}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1B1B1F] hover:bg-[#232329] text-xs text-[#E4E4E7] transition-colors whitespace-nowrap shrink-0"
          >
            <Shuffle className="w-3.5 h-3.5 text-[#E5B85C]" />
            셔플
          </button>

          <button
            type="button"
            onClick={onOpenFolder}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1B1B1F] hover:bg-[#232329] text-xs text-[#E4E4E7] transition-colors whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            폴더 추가
          </button>

          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              title="목록 비우기"
              className="p-1.5 rounded-lg text-[#71717A] hover:text-[#F4F4F5] hover:bg-[#1B1B1F] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Horizontal filmstrip */}
      {items.length === 0 ? (
        <div className="py-5 text-center text-xs text-[#71717A]">
          폴더를 선택하거나 사진·영상 파일을 드래그해서 추가해 주세요.
        </div>
      ) : (
        <div className="flex items-center gap-2.5 overflow-x-auto pb-1.5 studio-scroll">
          {items.map((item, idx) => {
            const isCurrent = item.id === currentItemId;
            const isDragOver = overIndex === idx && dragIndex !== idx;
            const durationDisplay =
              item.kind === 'video'
                ? '영상'
                : `${item.customDurationSec ?? defaultPhotoSec}s`;

            return (
              <div
                key={item.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOverIndex(idx);
                }}
                onDragLeave={() => setOverIndex(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIndex !== null && dragIndex !== idx) {
                    onReorder(dragIndex, idx);
                  }
                  setDragIndex(null);
                  setOverIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setOverIndex(null);
                }}
                className={`group relative w-[124px] shrink-0 rounded-lg overflow-hidden border transition-all ${
                  isCurrent
                    ? 'border-[#E5B85C] ring-1 ring-[#E5B85C]/40'
                    : isDragOver
                    ? 'border-white/50 scale-[1.02]'
                    : 'border-[#27272A] hover:border-[#3F3F46]'
                } ${item.excluded ? 'opacity-40' : 'opacity-100'}`}
              >
                <button
                  type="button"
                  onClick={() => onSelectItem(item.id)}
                  className="block w-full text-left bg-[#0A0A0B]"
                >
                  <div className="relative h-[74px] w-full bg-[#18181B] overflow-hidden flex items-center justify-center">
                    {item.kind === 'video' ? (
                      <>
                        <video
                          src={item.url}
                          muted
                          preload="metadata"
                          className="w-full h-full object-cover pointer-events-none"
                        />
                        <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                          <Film className="w-4 h-4 text-white/90" />
                        </div>
                      </>
                    ) : (
                      <img
                        src={item.url}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                    <span className="absolute top-1 left-1.5 text-[10px] font-mono-num text-white/90 bg-black/60 px-1 rounded">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="absolute bottom-1 right-1.5 text-[10px] font-mono-num text-white/90 bg-black/60 px-1 rounded">
                      {durationDisplay}
                    </span>
                  </div>
                  <div className="px-2 py-1.5 bg-[#131316]">
                    <p className="text-[11px] text-[#E4E4E7] truncate">{item.title}</p>
                  </div>
                </button>

                {/* Hover quick actions */}
                <div className="absolute top-1 right-1 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <span
                    title="드래그해 순서 변경"
                    className="p-1 rounded bg-black/70 text-white/80 cursor-grab"
                  >
                    <GripVertical className="w-3 h-3" />
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleExclude(item.id);
                    }}
                    title={item.excluded ? '슬라이드쇼에 다시 포함' : '슬라이드쇼에서 숨기기'}
                    className="p-1 rounded bg-black/70 text-white/80 hover:text-[#E5B85C]"
                  >
                    {item.excluded ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveItem(item.id);
                    }}
                    title="제거"
                    className="p-1 rounded bg-black/70 text-white/80 hover:text-rose-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
