import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { YouTubeTrack } from '../types';
import { formatSeconds } from '../utils/mediaLoader';

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getDuration: () => number;
  getCurrentTime: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      height: string | number;
      width: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const existingPrev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (existingPrev) existingPrev();
      if (window.YT) resolve(window.YT);
    };

    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

interface YouTubeMiniPlayerProps {
  track: YouTubeTrack | null;
  isPlaying: boolean;
  effectiveVolume: number;
  isMuted: boolean;
  isDucked: boolean;
  hasMultipleTracks: boolean;
  loopSingleTrack: boolean;
  isTheater: boolean;
  controlsVisible: boolean;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onToggleMute: () => void;
  onTrackEnded: () => void;
  onDurationDetected: (videoId: string, durationSec: number) => void;
}

export function YouTubeMiniPlayer({
  track,
  isPlaying,
  effectiveVolume,
  isMuted,
  isDucked,
  hasMultipleTracks,
  loopSingleTrack,
  isTheater,
  controlsVisible,
  onTogglePlay,
  onNextTrack,
  onPrevTrack,
  onToggleMute,
  onTrackEnded,
  onDurationDetected,
}: YouTubeMiniPlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const loadedVideoIdRef = useRef<string | null>(null);

  const [expanded, setExpanded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [embedError, setEmbedError] = useState<string | null>(null);

  // Keep latest callbacks in refs to avoid recreating the YT player
  const onTrackEndedRef = useRef(onTrackEnded);
  onTrackEndedRef.current = onTrackEnded;
  const onDurationDetectedRef = useRef(onDurationDetected);
  onDurationDetectedRef.current = onDurationDetected;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const volumeRef = useRef(effectiveVolume);
  volumeRef.current = effectiveVolume;
  const mutedRef = useRef(isMuted);
  mutedRef.current = isMuted;
  const trackRef = useRef(track);
  trackRef.current = track;
  const loopSingleRef = useRef(loopSingleTrack);
  loopSingleRef.current = loopSingleTrack;

  // Initialize YT player once when first track is available
  useEffect(() => {
    if (!track || !hostRef.current) return;
    if (playerRef.current) return;

    let cancelled = false;

    loadYouTubeIframeApi().then((YT) => {
      if (cancelled || !hostRef.current || playerRef.current) return;

      const mountEl = document.createElement('div');
      hostRef.current.innerHTML = '';
      hostRef.current.appendChild(mountEl);

      loadedVideoIdRef.current = track.videoId;
      playerRef.current = new YT.Player(mountEl, {
        height: '135',
        width: '240',
        videoId: track.videoId,
        playerVars: {
          autoplay: isPlayingRef.current ? 1 : 0,
          controls: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (event) => {
            readyRef.current = true;
            setEmbedError(null);
            event.target.setVolume(volumeRef.current);
            if (mutedRef.current) {
              event.target.mute();
            } else {
              event.target.unMute();
            }
            const d = event.target.getDuration();
            if (d > 0 && trackRef.current) {
              setDuration(d);
              onDurationDetectedRef.current(trackRef.current.videoId, Math.round(d));
            }
            if (isPlayingRef.current) {
              event.target.playVideo();
            }
          },
          onStateChange: (event) => {
            if (event.data === YT.PlayerState.PLAYING) {
              setEmbedError(null);
              const d = event.target.getDuration();
              if (d > 0 && trackRef.current) {
                setDuration(d);
                onDurationDetectedRef.current(trackRef.current.videoId, Math.round(d));
              }
            } else if (event.data === YT.PlayerState.ENDED) {
              if (loopSingleRef.current) {
                event.target.seekTo(0, true);
                event.target.playVideo();
              } else {
                onTrackEndedRef.current();
              }
            }
          },
          onError: () => {
            setEmbedError('이 영상은 외부 재생이 제한되어 다음 곡으로 이동합니다.');
            window.setTimeout(() => {
              if (hasMultipleTracks) {
                onTrackEndedRef.current();
              }
            }, 1800);
          },
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [track, hasMultipleTracks]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
        readyRef.current = false;
      }
    };
  }, []);

  // Switch track when track.videoId changes
  useEffect(() => {
    if (!track || !playerRef.current || !readyRef.current) return;
    if (loadedVideoIdRef.current !== track.videoId) {
      loadedVideoIdRef.current = track.videoId;
      setCurrentTime(0);
      setDuration(track.durationSec || 0);
      setEmbedError(null);
      if (isPlaying) {
        playerRef.current.loadVideoById(track.videoId);
      } else {
        playerRef.current.cueVideoById(track.videoId);
      }
    }
  }, [track, isPlaying]);

  // Sync play/pause
  useEffect(() => {
    if (!playerRef.current || !readyRef.current || !track) return;
    try {
      if (isPlaying) {
        playerRef.current.playVideo();
      } else {
        playerRef.current.pauseVideo();
      }
    } catch {
      // ignore transient API states
    }
  }, [isPlaying, track]);

  // Sync volume & mute
  useEffect(() => {
    if (!playerRef.current || !readyRef.current) return;
    try {
      playerRef.current.setVolume(Math.max(0, Math.min(100, Math.round(effectiveVolume))));
      if (isMuted) {
        playerRef.current.mute();
      } else {
        playerRef.current.unMute();
      }
    } catch {
      // ignore
    }
  }, [effectiveVolume, isMuted]);

  // Poll playback time
  useEffect(() => {
    if (!track || !isPlaying) return;
    const timer = window.setInterval(() => {
      if (playerRef.current && readyRef.current) {
        try {
          const ct = playerRef.current.getCurrentTime();
          const d = playerRef.current.getDuration();
          if (!Number.isNaN(ct)) setCurrentTime(ct);
          if (d > 0) setDuration(d);
        } catch {
          // ignore
        }
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [track, isPlaying]);

  if (!track) return null;

  const displayDuration = duration > 0 ? duration : track.durationSec;

  return (
    <div
      className={`fixed z-40 transition-opacity duration-300 ${
        isTheater
          ? `bottom-24 right-6 ${controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`
          : 'bottom-4 right-4'
      }`}
    >
      <div className="w-[272px] rounded-xl bg-[#131316]/95 border border-[#27272A] shadow-2xl backdrop-blur-md overflow-hidden">
        {/* Compact visible YouTube iframe container — kept mounted for continuous playback */}
        <div
          className={`transition-all duration-300 bg-black overflow-hidden ${
            expanded ? 'h-[152px] opacity-100' : 'h-0 opacity-0 pointer-events-none'
          }`}
        >
          <div ref={hostRef} className="w-full h-[152px] flex items-center justify-center [&>iframe]:w-full [&>iframe]:h-full" />
        </div>

        {/* Compact bar */}
        <div className="p-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#1B1B1F] shrink-0 relative flex items-center justify-center">
              <img
                src={track.thumbnail}
                alt={track.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
              <Music className="w-4 h-4 text-[#A1A1AA] absolute pointer-events-none -z-10" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#F4F4F5] truncate">{track.title}</p>
              <div className="flex items-center gap-1.5 text-[11px] text-[#A1A1AA] truncate">
                <span className="truncate">{track.channel}</span>
                {isDucked && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#E5B85C] shrink-0">자동 줄임</span>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? '미니 플레이어 접기' : '유튜브 영상 열기'}
              title={expanded ? '영상 접기' : 'YouTube 플레이어 보기'}
              className="p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1B1B1F] transition-colors shrink-0"
            >
              {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
          </div>

          {embedError && (
            <p className="mt-2 text-[11px] text-[#E5B85C] leading-snug">{embedError}</p>
          )}

          {/* Controls row */}
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onPrevTrack}
                disabled={!hasMultipleTracks}
                aria-label="이전 곡"
                className="p-1.5 rounded-md text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1B1B1F] disabled:opacity-35 transition-colors"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? '일시정지' : '재생'}
                className="p-1.5 rounded-md bg-[#E5B85C] text-[#0A0A0B] hover:bg-[#ecc574] transition-colors"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={onNextTrack}
                disabled={!hasMultipleTracks}
                aria-label="다음 곡"
                className="p-1.5 rounded-md text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1B1B1F] disabled:opacity-35 transition-colors"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#A1A1AA] font-mono-num">
              <span>{formatSeconds(currentTime)}</span>
              <span>/</span>
              <span>{displayDuration > 0 ? formatSeconds(displayDuration) : '--:--'}</span>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted ? '음소거 해제' : '음소거'}
                className="p-1 rounded text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5 text-[#E5B85C]" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
