import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { FolderOpen, Maximize2 } from 'lucide-react';
import { ControlSidebar } from './components/ControlSidebar';
import { MediaFilmstrip } from './components/MediaFilmstrip';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TemplateStage } from './components/TemplateStage';
import { YouTubeMiniPlayer } from './components/YouTubeMiniPlayer';
import { DEMO_MEDIA_ITEMS } from './data/demoMedia';
import { DEFAULT_STUDIO_SETTINGS } from './types';
import type { MediaItem, SortMode, StudioSettings, TemplateId, YouTubeTrack } from './types';
import {
  extractFilesFromDataTransfer,
  filesToMediaItems,
  revokeMediaUrls,
} from './utils/mediaLoader';

const SETTINGS_STORAGE_KEY = 'frametone_settings_v1';
const PLAYLIST_STORAGE_KEY = 'frametone_playlist_v1';

function loadSavedSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_STUDIO_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StudioSettings>;
    return {
      ...DEFAULT_STUDIO_SETTINGS,
      ...parsed,
      overlays: {
        ...DEFAULT_STUDIO_SETTINGS.overlays,
        ...(parsed.overlays || {}),
      },
    };
  } catch {
    return DEFAULT_STUDIO_SETTINGS;
  }
}

function loadSavedPlaylist(): YouTubeTrack[] {
  try {
    const raw = localStorage.getItem(PLAYLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function sortMediaItems(items: MediaItem[], mode: SortMode): MediaItem[] {
  if (mode === 'custom') return items;
  const copy = [...items];
  if (mode === 'name') {
    copy.sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
  } else if (mode === 'date_desc') {
    copy.sort((a, b) => b.lastModified - a.lastModified);
  } else if (mode === 'date_asc') {
    copy.sort((a, b) => a.lastModified - b.lastModified);
  }
  return copy;
}

export default function App() {
  const [items, setItems] = useState<MediaItem[]>(DEMO_MEDIA_ITEMS);
  const [currentItemId, setCurrentItemId] = useState<string | null>(
    DEMO_MEDIA_ITEMS[0]?.id ?? null
  );
  const [sortMode, setSortMode] = useState<SortMode>('name');
  const [settings, setSettings] = useState<StudioSettings>(loadSavedSettings);
  const [playlist, setPlaylist] = useState<YouTubeTrack[]>(loadSavedPlaylist);
  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isTheater, setIsTheater] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const toastTimerRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Configure non-standard webkitdirectory attribute cleanly on folder input
  useEffect(() => {
    const el = folderInputRef.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      revokeMediaUrls(itemsRef.current);
    };
  }, []);

  // Persist settings & playlist
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota issues
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(PLAYLIST_STORAGE_KEY, JSON.stringify(playlist));
    } catch {
      // ignore
    }
  }, [playlist]);

  const activeItems = useMemo(() => items.filter((item) => !item.excluded), [items]);

  const currentActiveIndex = useMemo(() => {
    if (activeItems.length === 0) return -1;
    const found = activeItems.findIndex((i) => i.id === currentItemId);
    return found >= 0 ? found : 0;
  }, [activeItems, currentItemId]);

  const currentItem = currentActiveIndex >= 0 ? activeItems[currentActiveIndex] : null;

  // Keep currentItemId pointing to an active item when items change
  useEffect(() => {
    if (activeItems.length === 0) {
      if (currentItemId !== null) setCurrentItemId(null);
      setIsPlaying(false);
      return;
    }
    if (!currentItemId || !activeItems.some((i) => i.id === currentItemId)) {
      setCurrentItemId(activeItems[0].id);
      setProgress(0);
    }
  }, [activeItems, currentItemId]);

  const effectiveSlideDurationSec = useMemo(() => {
    if (!currentItem) return settings.photoDurationSec;
    if (currentItem.kind === 'video') {
      const vidLen = currentItem.videoDurationSec || settings.videoMaxSec;
      return settings.videoPlayMode === 'limit' ? Math.min(vidLen, settings.videoMaxSec) : vidLen;
    }
    return currentItem.customDurationSec ?? settings.photoDurationSec;
  }, [currentItem, settings.photoDurationSec, settings.videoMaxSec, settings.videoPlayMode]);

  const goNextSlide = useCallback(() => {
    if (activeItems.length === 0) return;
    setProgress(0);
    const nextIdx = currentActiveIndex + 1;
    if (nextIdx < activeItems.length) {
      setCurrentItemId(activeItems[nextIdx].id);
    } else if (settings.loopSlideshow) {
      setCurrentItemId(activeItems[0].id);
    } else {
      setIsPlaying(false);
    }
  }, [activeItems, currentActiveIndex, settings.loopSlideshow]);

  const goPrevSlide = useCallback(() => {
    if (activeItems.length === 0) return;
    setProgress(0);
    const prevIdx =
      currentActiveIndex - 1 >= 0 ? currentActiveIndex - 1 : activeItems.length - 1;
    setCurrentItemId(activeItems[prevIdx].id);
  }, [activeItems, currentActiveIndex]);

  // Image slide countdown timer
  useEffect(() => {
    if (!isPlaying || !currentItem || currentItem.kind !== 'image') return;

    const totalMs = Math.max(1000, effectiveSlideDurationSec * 1000);
    const startedAt = performance.now();
    setProgress(0);

    const interval = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const ratio = Math.min(1, elapsed / totalMs);
      setProgress(ratio);
      if (elapsed >= totalMs) {
        window.clearInterval(interval);
        goNextSlide();
      }
    }, 50);

    return () => window.clearInterval(interval);
  }, [isPlaying, currentItem?.id, currentItem?.kind, effectiveSlideDurationSec, goNextSlide]);

  // Theater mode & native Fullscreen synchronization
  const enterTheater = useCallback(() => {
    setIsTheater(true);
    setControlsVisible(true);
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {
        // Fallback: fixed full-viewport theater overlay still works cleanly
      });
    }
  }, []);

  const exitTheater = useCallback(() => {
    setIsTheater(false);
    setControlsVisible(true);
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const toggleTheater = useCallback(() => {
    if (isTheater) {
      exitTheater();
    } else {
      enterTheater();
    }
  }, [isTheater, enterTheater, exitTheater]);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && isTheater) {
        setIsTheater(false);
        setControlsVisible(true);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, [isTheater]);

  // Auto-hide controls after 3s idle in Theater mode
  useEffect(() => {
    if (!isTheater) {
      setControlsVisible(true);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      return;
    }

    const resetIdle = () => {
      setControlsVisible(true);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 3000);
    };

    resetIdle();
    window.addEventListener('mousemove', resetIdle);
    window.addEventListener('pointerdown', resetIdle);
    window.addEventListener('keydown', resetIdle);
    return () => {
      window.removeEventListener('mousemove', resetIdle);
      window.removeEventListener('pointerdown', resetIdle);
      window.removeEventListener('keydown', resetIdle);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [isTheater]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNextSlide();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrevSlide();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleTheater();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setIsMuted((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (shortcutsOpen) {
          setShortcutsOpen(false);
        } else if (isTheater) {
          exitTheater();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNextSlide, goPrevSlide, toggleTheater, exitTheater, isTheater, shortcutsOpen]);

  // Load files from folder picker, file picker, or drag-and-drop
  const ingestFiles = useCallback(
    (fileList: File[]) => {
      const newMedia = filesToMediaItems(fileList);
      if (newMedia.length === 0) {
        showToast('지원되는 사진 또는 영상 파일을 찾지 못했습니다.');
        return;
      }

      setItems((prev) => {
        const onlyDemo = prev.length > 0 && prev.every((item) => item.isDemo);
        const combined = onlyDemo ? newMedia : [...prev, ...newMedia];
        const sorted = sortMediaItems(combined, sortMode);
        if (onlyDemo || prev.length === 0) {
          setCurrentItemId(sorted[0]?.id ?? null);
          setProgress(0);
        }
        return sorted;
      });
      showToast(`${newMedia.length}개의 사진·영상을 불러왔습니다.`);
    },
    [sortMode, showToast]
  );

  const handleInputFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) ingestFiles(files);
    e.target.value = '';
  };

  const handleWindowDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (!e.dataTransfer) return;
    const files = await extractFilesFromDataTransfer(e.dataTransfer);
    if (files.length > 0) ingestFiles(files);
  };

  const handleLoadDemo = () => {
    revokeMediaUrls(items);
    setItems(DEMO_MEDIA_ITEMS);
    setCurrentItemId(DEMO_MEDIA_ITEMS[0]?.id ?? null);
    setProgress(0);
    showToast('샘플 데모 갤러리를 불러왔습니다.');
  };

  const handleClearAll = () => {
    revokeMediaUrls(items);
    setItems([]);
    setCurrentItemId(null);
    setIsPlaying(false);
    setProgress(0);
  };

  const handleChangeSort = (mode: SortMode) => {
    setSortMode(mode);
    setItems((prev) => sortMediaItems(prev, mode));
  };

  const handleShuffleItems = () => {
    setSortMode('custom');
    setItems((prev) => {
      const arr = [...prev];
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    });
    showToast('미디어 재생 순서를 무작위로 섞었습니다.');
  };

  const handleReorderItems = (fromIndex: number, toIndex: number) => {
    setSortMode('custom');
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleToggleExclude = (id: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, excluded: !item.excluded } : item))
    );
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) revokeMediaUrls([target]);
      return prev.filter((i) => i.id !== id);
    });
  };

  const handleSetSlideCustomDuration = (id: string, sec: number | undefined) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, customDurationSec: sec } : item))
    );
  };

  const handleVideoDurationLoaded = useCallback((id: string, durationSec: number) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, videoDurationSec: durationSec } : item))
    );
  }, []);

  // Music playlist handlers
  const currentTrack = playlist[currentTrackIndex] || null;

  const handlePlayTrackNow = (track: YouTubeTrack) => {
    setPlaylist((prev) => {
      const existingIdx = prev.findIndex((t) => t.videoId === track.videoId);
      if (existingIdx >= 0) {
        setCurrentTrackIndex(existingIdx);
        return prev;
      }
      const next = [...prev, track];
      setCurrentTrackIndex(next.length - 1);
      return next;
    });
    setIsPlaying(true);
    showToast(`재생 시작: ${track.title}`);
  };

  const handleAddTrackToPlaylist = (track: YouTubeTrack) => {
    setPlaylist((prev) => {
      if (prev.some((t) => t.videoId === track.videoId)) {
        showToast('이미 재생목록에 있는 곡입니다.');
        return prev;
      }
      showToast(`재생목록에 추가됨: ${track.title}`);
      return [...prev, track];
    });
  };

  const handleRemovePlaylistIndex = (idx: number) => {
    setPlaylist((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length === 0) {
        setCurrentTrackIndex(0);
      } else if (idx < currentTrackIndex) {
        setCurrentTrackIndex((c) => Math.max(0, c - 1));
      } else if (idx === currentTrackIndex && currentTrackIndex >= next.length) {
        setCurrentTrackIndex(0);
      }
      return next;
    });
  };

  const handleNextTrack = useCallback(() => {
    if (playlist.length <= 1) return;
    if (settings.shuffleMusic) {
      let next = Math.floor(Math.random() * playlist.length);
      if (next === currentTrackIndex) next = (next + 1) % playlist.length;
      setCurrentTrackIndex(next);
      return;
    }
    setCurrentTrackIndex((prev) => (prev + 1) % playlist.length);
  }, [playlist.length, settings.shuffleMusic, currentTrackIndex]);

  const handlePrevTrack = useCallback(() => {
    if (playlist.length <= 1) return;
    setCurrentTrackIndex((prev) => (prev - 1 + playlist.length) % playlist.length);
  }, [playlist.length]);

  const handleTrackEnded = useCallback(() => {
    if (playlist.length === 0) return;
    if (playlist.length === 1) {
      if (settings.loopMusic) {
        // Re-trigger same track cleanly by toggling index or letting YT restart
        setCurrentTrackIndex(0);
      }
      return;
    }
    if (settings.shuffleMusic) {
      handleNextTrack();
      return;
    }
    if (currentTrackIndex + 1 < playlist.length) {
      setCurrentTrackIndex(currentTrackIndex + 1);
    } else if (settings.loopMusic) {
      setCurrentTrackIndex(0);
    }
  }, [playlist.length, settings.loopMusic, settings.shuffleMusic, currentTrackIndex, handleNextTrack]);

  const handleDurationDetected = useCallback((videoId: string, durationSec: number) => {
    setPlaylist((prev) =>
      prev.map((t) =>
        t.videoId === videoId && (!t.durationSec || t.durationSec === 0)
          ? { ...t, durationSec }
          : t
      )
    );
  }, []);

  // Sync photo slide duration to total playlist music length
  const handleSyncToMusic = () => {
    const totalMusicSec = playlist.reduce((acc, t) => acc + (t.durationSec || 0), 0);
    if (totalMusicSec <= 0 || activeItems.length === 0) {
      showToast('길이 정보가 있는 YouTube 음악을 먼저 추가해 주세요.');
      return;
    }
    const videoTotalSec = activeItems
      .filter((i) => i.kind === 'video')
      .reduce((acc, item) => {
        const len = item.videoDurationSec || settings.videoMaxSec;
        return acc + (settings.videoPlayMode === 'limit' ? Math.min(len, settings.videoMaxSec) : len);
      }, 0);
    const photoCount = activeItems.filter((i) => i.kind === 'image').length;
    if (photoCount === 0) {
      showToast('시간을 맞출 사진 슬라이드가 없습니다.');
      return;
    }
    const remainingForPhotos = Math.max(photoCount, totalMusicSec - videoTotalSec);
    const perPhotoSec = Math.max(1, Math.min(60, Math.round(remainingForPhotos / photoCount)));
    setSettings((prev) => ({ ...prev, photoDurationSec: perPhotoSec }));
    setItems((prev) => prev.map((item) => ({ ...item, customDurationSec: undefined })));
    showToast(`음악 길이에 맞춰 사진당 ${perPhotoSec}초로 자동 조절했습니다.`);
  };

  // Compute YouTube effective volume (supports smooth audio ducking on video slides)
  const isDucked =
    isPlaying && currentItem?.kind === 'video' && settings.audioPolicy === 'video_priority';
  const effectiveBgmVolume = isDucked
    ? Math.max(8, Math.round(settings.bgmVolume * 0.15))
    : settings.bgmVolume;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer.types.includes('Files')) {
          setIsDraggingOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingOver(false);
      }}
      onDrop={handleWindowDrop}
      className="min-h-screen bg-[#0A0A0B] text-[#F4F4F5] flex flex-col"
    >
      {/* Hidden Folder & File Inputs */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        onChange={handleInputFiles}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*"
        onChange={handleInputFiles}
        className="hidden"
      />

      {/* TOP BAR (Strict 3-Zone Top Bar Contract) */}
      {!isTheater && (
        <header className="h-16 px-6 border-b border-[#27272A] bg-[#0A0A0B]/95 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between gap-8">
          {/* Zone 1: Single Wordmark */}
          <button
            type="button"
            onClick={() => setIsTheater(false)}
            className="font-display text-xl font-semibold tracking-tight text-[#F4F4F5] whitespace-nowrap shrink-0"
          >
            FrameTone
          </button>

          {/* Zone 2: Clean single-line text nav controls */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A1A1AA]">
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="hover:text-[#F4F4F5] transition-colors whitespace-nowrap shrink-0"
            >
              폴더 열기
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="hover:text-[#F4F4F5] transition-colors whitespace-nowrap shrink-0"
            >
              파일 추가
            </button>
            <button
              type="button"
              onClick={handleLoadDemo}
              className="hover:text-[#F4F4F5] transition-colors whitespace-nowrap shrink-0"
            >
              샘플 데모
            </button>
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="hover:text-[#F4F4F5] transition-colors whitespace-nowrap shrink-0"
            >
              단축키
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                enterTheater();
                if (!isPlaying && activeItems.length > 0) setIsPlaying(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E5B85C] text-[#0A0A0B] text-xs font-semibold hover:bg-[#ecc574] transition-colors whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              전체화면 감상
            </button>
          </div>
        </header>
      )}

      {/* MAIN STUDIO WORKSPACE */}
      <main
        className={
          isTheater
            ? `fixed inset-0 z-30 bg-[#050505] ${controlsVisible ? '' : 'cursor-none'}`
            : 'flex-1 w-full max-w-[1600px] mx-auto p-4 sm:p-6 flex flex-col lg:flex-row gap-5 min-h-[calc(100vh-4rem)]'
        }
      >
        {/* Left/Center Column: Stage + Filmstrip */}
        <div
          className={
            isTheater
              ? 'w-full h-full'
              : 'flex-1 min-w-0 flex flex-col gap-4'
          }
        >
          {/* Visual Slideshow Stage */}
          <div
            className={
              isTheater
                ? 'w-full h-full'
                : 'w-full aspect-[16/10] lg:aspect-auto lg:flex-1 lg:min-h-[480px]'
            }
          >
            <TemplateStage
              currentItem={currentItem}
              currentIndex={currentActiveIndex}
              totalActive={activeItems.length}
              isPlaying={isPlaying}
              progress={progress}
              effectiveSlideDurationSec={effectiveSlideDurationSec}
              settings={settings}
              currentTrack={currentTrack}
              isMuted={isMuted}
              isTheater={isTheater}
              controlsVisible={controlsVisible}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onNext={goNextSlide}
              onPrev={goPrevSlide}
              onToggleTheater={toggleTheater}
              onOpenFolder={() => folderInputRef.current?.click()}
              onLoadDemo={handleLoadDemo}
              onVideoEnded={goNextSlide}
              onVideoDurationLoaded={handleVideoDurationLoaded}
              onVideoProgress={setProgress}
              onSelectTemplate={(tpl: TemplateId) =>
                setSettings((prev) => ({ ...prev, template: tpl }))
              }
            />
          </div>

          {/* Media Filmstrip (hidden during Fullscreen Theater Mode) */}
          {!isTheater && (
            <MediaFilmstrip
              items={items}
              currentItemId={currentItem?.id ?? null}
              sortMode={sortMode}
              defaultPhotoSec={settings.photoDurationSec}
              onSelectItem={(id) => {
                setCurrentItemId(id);
                setProgress(0);
              }}
              onToggleExclude={handleToggleExclude}
              onRemoveItem={handleRemoveItem}
              onReorder={handleReorderItems}
              onChangeSort={handleChangeSort}
              onShuffle={handleShuffleItems}
              onOpenFolder={() => folderInputRef.current?.click()}
              onClearAll={handleClearAll}
            />
          )}
        </div>

        {/* Right Control Studio Sidebar (hidden during Fullscreen Theater Mode) */}
        {!isTheater && (
          <ControlSidebar
            settings={settings}
            currentItem={currentItem}
            activeItems={activeItems}
            playlist={playlist}
            currentTrackIndex={currentTrackIndex}
            isPlaying={isPlaying}
            onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
            onUpdateOverlays={(patch) =>
              setSettings((prev) => ({
                ...prev,
                overlays: { ...prev.overlays, ...patch },
              }))
            }
            onSetSlideCustomDuration={handleSetSlideCustomDuration}
            onSyncToMusic={handleSyncToMusic}
            onPlayTrackNow={handlePlayTrackNow}
            onAddTrackToPlaylist={handleAddTrackToPlaylist}
            onSelectPlaylistIndex={(idx) => {
              setCurrentTrackIndex(idx);
              setIsPlaying(true);
            }}
            onRemovePlaylistIndex={handleRemovePlaylistIndex}
          />
        )}
      </main>

      {/* Synchronized YouTube BGM Mini Player (stays mounted continuously across studio & theater modes) */}
      <YouTubeMiniPlayer
        track={currentTrack}
        isPlaying={isPlaying}
        effectiveVolume={effectiveBgmVolume}
        isMuted={isMuted}
        isDucked={isDucked}
        hasMultipleTracks={playlist.length > 1}
        loopSingleTrack={settings.loopMusic && playlist.length === 1}
        isTheater={isTheater}
        controlsVisible={controlsVisible}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onNextTrack={handleNextTrack}
        onPrevTrack={handlePrevTrack}
        onToggleMute={() => setIsMuted((m) => !m)}
        onTrackEnded={handleTrackEnded}
        onDurationDetected={handleDurationDetected}
      />

      {/* Full-Window Drag & Drop Overlay */}
      {isDraggingOver && (
        <div className="fixed inset-0 z-50 bg-[#0A0A0B]/85 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
          <div className="max-w-md w-full rounded-2xl border-2 border-dashed border-[#E5B85C] bg-[#131316] p-10 text-center">
            <FolderOpen className="w-10 h-10 text-[#E5B85C] mx-auto mb-4" />
            <p className="font-display text-xl font-semibold text-[#F4F4F5] mb-1">
              폴더나 파일을 여기에 놓으세요
            </p>
            <p className="text-xs text-[#A1A1AA]">
              사진과 영상이 브라우저 로컬에서 즉시 슬라이드쇼로 로드됩니다
            </p>
          </div>
        </div>
      )}

      {/* Subtle Toast Feedback */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#1B1B1F] border border-[#3F3F46] text-xs font-medium text-[#F4F4F5] shadow-xl">
          {toast}
        </div>
      )}

      {/* Keyboard Shortcuts Modal */}
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
