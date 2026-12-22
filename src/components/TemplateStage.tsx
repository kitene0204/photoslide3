import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  Film,
  FolderOpen,
  ImageOff,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { TRANSITION_SPEED_MS } from '../types';
import type { MediaItem, StudioSettings, TemplateId, YouTubeTrack } from '../types';

interface TemplateStageProps {
  currentItem: MediaItem | null;
  currentIndex: number;
  totalActive: number;
  isPlaying: boolean;
  progress: number;
  effectiveSlideDurationSec: number;
  settings: StudioSettings;
  currentTrack: YouTubeTrack | null;
  isMuted: boolean;
  isTheater: boolean;
  controlsVisible: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onToggleTheater: () => void;
  onOpenFolder: () => void;
  onLoadDemo: () => void;
  onVideoEnded: () => void;
  onVideoDurationLoaded: (id: string, durationSec: number) => void;
  onVideoProgress: (ratio: number) => void;
  onSelectTemplate: (template: TemplateId) => void;
}

const TEMPLATE_LABELS: Array<{ id: TemplateId; short: string }> = [
  { id: 'cinematic', short: '시네마틱' },
  { id: 'polaroid', short: '폴라로이드' },
  { id: 'gallery', short: '갤러리' },
  { id: 'ambient', short: '앰비언트' },
  { id: 'magazine', short: '매거진' },
];

export function TemplateStage({
  currentItem,
  currentIndex,
  totalActive,
  isPlaying,
  progress,
  effectiveSlideDurationSec,
  settings,
  currentTrack,
  isMuted,
  isTheater,
  controlsVisible,
  onTogglePlay,
  onNext,
  onPrev,
  onToggleTheater,
  onOpenFolder,
  onLoadDemo,
  onVideoEnded,
  onVideoDurationLoaded,
  onVideoProgress,
  onSelectTemplate,
}: TemplateStageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [imgError, setImgError] = useState(false);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })
  );

  // Reset image error whenever item changes
  useEffect(() => {
    setImgError(false);
  }, [currentItem?.id]);

  // Live clock overlay
  useEffect(() => {
    if (!settings.overlays.showClock) return;
    const updateClock = () => {
      setClockText(
        new Date().toLocaleTimeString('ko-KR', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      );
    };
    updateClock();
    const timer = window.setInterval(updateClock, 15000);
    return () => window.clearInterval(timer);
  }, [settings.overlays.showClock]);

  // Sync HTML5 video play/pause & audio volume
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || currentItem?.kind !== 'video') return;

    const shouldMuteVideo = isMuted || settings.audioPolicy === 'bgm_only';
    vid.muted = shouldMuteVideo;
    vid.volume = Math.max(0, Math.min(1, settings.videoVolume / 100));

    if (isPlaying) {
      vid.play().catch(() => {
        // Autoplay restriction fallback: mute and retry once
        vid.muted = true;
        vid.play().catch(() => {});
      });
    } else {
      vid.pause();
    }
  }, [
    currentItem?.id,
    currentItem?.kind,
    isPlaying,
    isMuted,
    settings.audioPolicy,
    settings.videoVolume,
  ]);

  const transitionMs = TRANSITION_SPEED_MS[settings.transitionSpeed];
  const enterClass =
    settings.transition === 'slide'
      ? 'animate-enter-slide'
      : settings.transition === 'zoom'
      ? 'animate-enter-zoom'
      : settings.transition === 'blur'
      ? 'animate-enter-blur'
      : 'animate-enter-crossfade';

  const stageStyle = {
    '--transition-duration': `${transitionMs}ms`,
    '--slide-duration': `${Math.max(2, effectiveSlideDurationSec)}s`,
  } as CSSProperties;

  const indexLabel = `${String(currentIndex + 1).padStart(2, '0')} / ${String(totalActive).padStart(2, '0')}`;

  const titleFontClass =
    settings.fontPreset === 'gowun'
      ? 'font-noonnu-gowun'
      : settings.fontPreset === 'omyu'
      ? 'font-noonnu-omyu'
      : settings.fontPreset === 'paperlogy'
      ? 'font-noonnu-paperlogy'
      : settings.fontPreset === 'cafe24'
      ? 'font-noonnu-cafe24'
      : settings.fontPreset === 'maruburi'
      ? 'font-noonnu-maruburi'
      : settings.fontPreset === 'gmarket'
      ? 'font-noonnu-gmarket'
      : 'font-display';

  const renderMediaElement = (extraClass: string, allowKenBurns: boolean) => {
    if (!currentItem) return null;

    if (currentItem.kind === 'video') {
      return (
        <video
          key={currentItem.id}
          ref={videoRef}
          src={currentItem.url}
          playsInline
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (d && Number.isFinite(d)) {
              onVideoDurationLoaded(currentItem.id, d);
            }
          }}
          onTimeUpdate={(e) => {
            const vid = e.currentTarget;
            const totalTarget =
              settings.videoPlayMode === 'limit'
                ? Math.min(vid.duration || settings.videoMaxSec, settings.videoMaxSec)
                : vid.duration || 1;
            if (totalTarget > 0) {
              onVideoProgress(Math.min(1, vid.currentTime / totalTarget));
            }
            if (settings.videoPlayMode === 'limit' && vid.currentTime >= settings.videoMaxSec) {
              vid.pause();
              onVideoEnded();
            }
          }}
          onEnded={onVideoEnded}
          className={extraClass}
        />
      );
    }

    if (imgError) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-[#18181B] text-[#A1A1AA] p-8">
          <ImageOff className="w-8 h-8 opacity-60" />
          <p className="text-sm font-medium text-[#E4E4E7]">{currentItem.title}</p>
          <p className="text-xs text-[#71717A]">이미지를 불러올 수 없습니다</p>
        </div>
      );
    }

    return (
      <img
        key={currentItem.id}
        src={currentItem.url}
        alt={currentItem.title}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${extraClass} ${allowKenBurns && isPlaying ? 'animate-ken-burns' : ''}`}
      />
    );
  };

  // Empty state if user cleared all items
  if (!currentItem) {
    return (
      <div className="relative w-full h-full min-h-[420px] rounded-xl bg-[#111114] border border-[#27272A] flex flex-col items-center justify-center p-10 text-center">
        <div className="w-14 h-14 rounded-2xl bg-[#1B1B1F] border border-[#27272A] flex items-center justify-center mb-5">
          <FolderOpen className="w-6 h-6 text-[#E5B85C]" />
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F4F4F5] text-balance mb-2">
          폴더 속 사진과 영상을 불러오세요
        </h2>
        <p className="text-sm text-[#A1A1AA] max-w-md leading-relaxed mb-7">
          로컬 폴더를 선택하거나 이 화면으로 드래그해 놓으면 서버 업로드 없이 바로 감성 슬라이드쇼를 감상할 수 있습니다.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenFolder}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#E5B85C] text-[#0A0A0B] text-sm font-semibold hover:bg-[#ecc574] transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-4 h-4" />
            폴더 선택하기
          </button>
          <button
            type="button"
            onClick={onLoadDemo}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B1B1F] border border-[#27272A] text-[#F4F4F5] text-sm font-medium hover:bg-[#232329] transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4 text-[#E5B85C]" />
            샘플 데모 보기
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      style={stageStyle}
      className={`relative w-full h-full overflow-hidden select-none ${
        isTheater ? 'bg-[#050505]' : 'rounded-xl border border-[#27272A] bg-[#050505]'
      }`}
    >
      {/* TEMPLATE 1: CINEMATIC FULL-BLEED */}
      {settings.template === 'cinematic' && (
        <div key={`tpl-cin-${currentItem.id}`} className={`w-full h-full relative ${enterClass}`}>
          {renderMediaElement('w-full h-full object-cover', true)}
          {/* Subtle measured vignette scrim for legibility */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/30" />

          {(settings.overlays.showTitle || settings.overlays.showDate) && (
            <div className="pointer-events-none absolute left-8 bottom-20 right-8 sm:left-12 sm:bottom-22">
              <div className="flex items-center gap-2.5 text-xs text-white/75 font-mono-num mb-2">
                <span>{indexLabel}</span>
                {settings.overlays.showDate && currentItem.dateLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{currentItem.dateLabel}</span>
                  </>
                )}
                {currentItem.kind === 'video' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Film className="w-3 h-3" /> VIDEO
                    </span>
                  </>
                )}
              </div>
              {settings.overlays.showTitle && (
                <h2 className={`${titleFontClass} text-2xl sm:text-4xl font-semibold text-white tracking-tight text-balance drop-shadow-sm max-w-2xl`}>
                  {currentItem.title}
                </h2>
              )}
            </div>
          )}
        </div>
      )}

      {/* TEMPLATE 2: POLAROID / FILM FRAME */}
      {settings.template === 'polaroid' && (
        <div className="w-full h-full relative flex items-center justify-center p-6 sm:p-12 pb-22 bg-[#141312]">
          {/* Subtle darkroom warm ambient glow */}
          <div
            className="pointer-events-none absolute inset-0 opacity-30 blur-3xl scale-110"
            style={{
              backgroundImage:
                currentItem.kind === 'image' ? `url("${currentItem.url}")` : undefined,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          />
          <div className="pointer-events-none absolute inset-0 bg-[#121110]/75" />

          <div
            key={`tpl-pol-${currentItem.id}`}
            className={`relative z-10 max-h-full max-w-[min(86%,680px)] bg-[#F5F2EB] text-[#1C1B19] p-3.5 sm:p-5 pb-7 sm:pb-9 shadow-[0_28px_70px_rgba(0,0,0,0.65)] rotate-[-0.7deg] transition-transform duration-500 ${enterClass}`}
          >
            <div className="relative overflow-hidden bg-[#18181B] aspect-[4/3] max-h-[56vh] w-full flex items-center justify-center">
              {renderMediaElement('w-full h-full object-contain bg-[#121214]', false)}
            </div>

            <div className="mt-4 sm:mt-5 flex items-end justify-between gap-4 px-1">
              <div className="min-w-0">
                {settings.overlays.showTitle && (
                  <p className={`${titleFontClass} ${settings.fontPreset === 'default' ? 'italic' : ''} text-lg sm:text-xl text-[#1C1B19] truncate`}>
                    {currentItem.title}
                  </p>
                )}
                {settings.overlays.showDate && (
                  <p className="text-xs text-[#6B665E] font-mono-num mt-0.5">
                    {currentItem.dateLabel}
                    {currentItem.folderPath ? ` · ${currentItem.folderPath}` : ''}
                  </p>
                )}
              </div>
              <span className="text-[11px] font-mono-num text-[#7D776E] shrink-0">
                NO. {String(currentIndex + 1).padStart(2, '0')}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TEMPLATE 3: MINIMAL GALLERY */}
      {settings.template === 'gallery' && (
        <div
          className={`w-full h-full relative flex flex-col items-center justify-center px-8 sm:px-16 pt-10 pb-24 transition-colors duration-300 ${
            settings.galleryTone === 'light'
              ? 'bg-[#F5F5F2] text-[#18181B]'
              : 'bg-[#0C0C0E] text-[#F4F4F5]'
          }`}
        >
          <div
            key={`tpl-gal-${currentItem.id}`}
            className={`w-full max-w-4xl flex flex-col items-center justify-center max-h-full ${enterClass}`}
          >
            <div
              className={`relative max-h-[62vh] w-full flex items-center justify-center p-3 sm:p-5 ${
                settings.galleryTone === 'light'
                  ? 'bg-white shadow-[0_18px_50px_rgba(15,15,20,0.08)] border border-black/5'
                  : 'bg-[#141417] shadow-[0_24px_60px_rgba(0,0,0,0.65)] border border-white/8'
              }`}
            >
              {renderMediaElement('max-h-[56vh] max-w-full w-auto h-auto object-contain', false)}
            </div>

            {(settings.overlays.showTitle || settings.overlays.showDate) && (
              <div className="mt-5 w-full flex items-baseline justify-between gap-6 border-t pt-3.5 border-current/12">
                <div className="min-w-0">
                  {settings.overlays.showTitle && (
                    <h2 className={`${titleFontClass} text-lg sm:text-xl font-medium truncate`}>
                      {currentItem.title}
                    </h2>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs opacity-65 font-mono-num shrink-0">
                  {settings.overlays.showDate && currentItem.dateLabel && (
                    <span>{currentItem.dateLabel}</span>
                  )}
                  <span aria-hidden="true">/</span>
                  <span>{indexLabel}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TEMPLATE 4: AMBIENT BLUR CARD (Optimized for portrait & mixed aspect ratios) */}
      {settings.template === 'ambient' && (
        <div className="w-full h-full relative flex items-center justify-center overflow-hidden bg-[#0A0A0C] p-6 sm:p-10 pb-24">
          {/* Soft atmospheric blurred backdrop */}
          {currentItem.kind === 'image' && !imgError ? (
            <img
              key={`bg-${currentItem.id}`}
              src={currentItem.url}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-115 blur-3xl opacity-45 saturate-125 transition-opacity duration-700"
            />
          ) : (
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#1C1917] via-[#0F1014] to-[#111827]" />
          )}
          <div className="pointer-events-none absolute inset-0 bg-black/45" />

          <div
            key={`tpl-amb-${currentItem.id}`}
            className={`relative z-10 flex flex-col items-center max-h-full max-w-full ${enterClass}`}
          >
            <div className="rounded-2xl overflow-hidden shadow-[0_30px_80px_rgba(0,0,0,0.75)] ring-1 ring-white/12 bg-black/60 max-h-[64vh] flex items-center justify-center">
              {renderMediaElement('max-h-[64vh] max-w-[84vw] w-auto h-auto object-contain', false)}
            </div>

            {(settings.overlays.showTitle || settings.overlays.showDate) && (
              <div className="mt-4 text-center max-w-xl px-4">
                {settings.overlays.showTitle && (
                  <h2 className={`${titleFontClass} text-base sm:text-lg font-semibold text-white tracking-tight truncate`}>
                    {currentItem.title}
                  </h2>
                )}
                {settings.overlays.showDate && (
                  <p className="text-xs text-white/70 font-mono-num mt-1">
                    {currentItem.dateLabel} · {indexLabel}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TEMPLATE 5: EDITORIAL MAGAZINE */}
      {settings.template === 'magazine' && (
        <div className="w-full h-full bg-[#101012] text-[#F4F4F5] grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Editorial typography left column */}
          <div className="lg:col-span-4 flex flex-col justify-between p-6 sm:p-9 pb-4 lg:pb-22 border-b lg:border-b-0 lg:border-r border-[#27272A]">
            <div className="flex items-center justify-between text-xs text-[#A1A1AA] font-mono-num">
              <span>ARCHIVE EDITION</span>
              <span>{indexLabel}</span>
            </div>

            <div key={`tpl-mag-txt-${currentItem.id}`} className={`my-4 lg:my-0 ${enterClass}`}>
              {settings.overlays.showDate && currentItem.dateLabel && (
                <p className="text-xs text-[#E5B85C] font-mono-num mb-3">{currentItem.dateLabel}</p>
              )}
              {settings.overlays.showTitle && (
                <h2 className={`${titleFontClass} text-2xl sm:text-4xl font-semibold leading-tight text-balance text-[#F4F4F5]`}>
                  {currentItem.title}
                </h2>
              )}
              <div className="mt-5 pt-4 border-t border-[#27272A] text-xs text-[#A1A1AA] flex flex-wrap items-center gap-2">
                <span>{currentItem.folderPath || 'Local Collection'}</span>
                <span aria-hidden="true">·</span>
                <span>{currentItem.kind === 'video' ? 'Motion Reel' : 'Still Frame'}</span>
              </div>
            </div>

            <div className="hidden lg:block text-[11px] text-[#71717A] font-mono-num">
              {currentItem.name}
            </div>
          </div>

          {/* Crisp full-bleed right visual spread */}
          <div
            key={`tpl-mag-img-${currentItem.id}`}
            className={`lg:col-span-8 relative overflow-hidden bg-[#08080A] min-h-[240px] ${enterClass}`}
          >
            {renderMediaElement('w-full h-full object-cover', true)}
          </div>
        </div>
      )}

      {/* TOP-RIGHT OVERLAY: LIVE CLOCK & NOW PLAYING */}
      {(settings.overlays.showClock || (settings.overlays.showMusic && currentTrack)) && (
        <div
          className={`pointer-events-none absolute top-5 right-6 z-20 flex items-center gap-3 text-xs px-3 py-1.5 rounded-lg backdrop-blur-md transition-opacity duration-300 ${
            settings.template === 'gallery' && settings.galleryTone === 'light'
              ? 'bg-white/75 text-[#18181B] border border-black/10'
              : 'bg-black/50 text-white/90 border border-white/10'
          }`}
        >
          {settings.overlays.showMusic && currentTrack && (
            <span className="inline-flex items-center gap-1.5 max-w-[200px] truncate">
              <Music className="w-3.5 h-3.5 text-[#E5B85C] shrink-0" />
              <span className="truncate">{currentTrack.title}</span>
            </span>
          )}
          {settings.overlays.showMusic && currentTrack && settings.overlays.showClock && (
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
          )}
          {settings.overlays.showClock && <span className="font-mono-num">{clockText}</span>}
        </div>
      )}

      {/* BOTTOM FLOATING PLAYBACK HUD */}
      <div
        className={`absolute inset-x-0 bottom-0 z-20 px-5 sm:px-7 pb-4 pt-10 bg-gradient-to-t from-black/80 via-black/35 to-transparent transition-opacity duration-300 ${
          isTheater && !controlsVisible ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {/* Slim progress bar */}
        <div className="w-full h-[2px] bg-white/20 rounded-full overflow-hidden mb-3">
          <div
            className="h-full bg-[#E5B85C] transition-[width] duration-150 ease-linear"
            style={{ width: `${Math.max(0, Math.min(100, progress * 100))}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          {/* Left: Transport controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              aria-label="이전 슬라이드"
              className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? '일시정지' : '슬라이드쇼 재생'}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#E5B85C] text-[#0A0A0B] text-xs font-semibold hover:bg-[#ecc574] transition-colors whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? '일시정지' : '감상 시작'}</span>
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="다음 슬라이드"
              className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <span className="ml-2 text-xs text-white/75 font-mono-num hidden sm:inline">
              {indexLabel} ·{' '}
              {currentItem.kind === 'video'
                ? settings.videoPlayMode === 'limit'
                  ? `영상 최대 ${settings.videoMaxSec}초`
                  : '영상 전체'
                : `${effectiveSlideDurationSec}초`}
            </span>
          </div>

          {/* Center (Theater only): Quick template switcher */}
          {isTheater && (
            <div className="hidden md:flex items-center gap-1 p-1 rounded-lg bg-black/55 border border-white/10 backdrop-blur-md">
              {TEMPLATE_LABELS.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onSelectTemplate(tpl.id)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    settings.template === tpl.id
                      ? 'bg-white text-[#0A0A0B] font-semibold'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {tpl.short}
                </button>
              ))}
            </div>
          )}

          {/* Right: Fullscreen toggle */}
          <button
            type="button"
            onClick={onToggleTheater}
            aria-label={isTheater ? '전체화면 나가기' : '전체화면 감상'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium backdrop-blur-sm transition-colors whitespace-nowrap shrink-0"
          >
            {isTheater ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isTheater ? '나가기' : '전체화면'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
