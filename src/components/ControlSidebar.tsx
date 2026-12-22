import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  Clock,
  Link2,
  ListMusic,
  Loader2,
  Music,
  Palette,
  Play,
  Plus,
  Repeat,
  Search,
  Shuffle,
  Trash2,
  Wand2,
} from 'lucide-react';
import { MOOD_SEARCH_PRESETS } from '../data/demoMedia';
import type {
  AudioPolicy,
  FontPreset,
  MediaItem,
  StudioSettings,
  TemplateId,
  TransitionSpeed,
  TransitionType,
  YouTubeTrack,
} from '../types';
import { extractYouTubeVideoId, formatSeconds } from '../utils/mediaLoader';

type SidebarTab = 'template' | 'timing' | 'music';

interface ControlSidebarProps {
  settings: StudioSettings;
  currentItem: MediaItem | null;
  activeItems: MediaItem[];
  playlist: YouTubeTrack[];
  currentTrackIndex: number;
  isPlaying: boolean;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
  onUpdateOverlays: (patch: Partial<StudioSettings['overlays']>) => void;
  onSetSlideCustomDuration: (id: string, sec: number | undefined) => void;
  onSyncToMusic: () => void;
  onPlayTrackNow: (track: YouTubeTrack) => void;
  onAddTrackToPlaylist: (track: YouTubeTrack) => void;
  onSelectPlaylistIndex: (idx: number) => void;
  onRemovePlaylistIndex: (idx: number) => void;
}

const TEMPLATE_OPTIONS: Array<{
  id: TemplateId;
  name: string;
  desc: string;
}> = [
  { id: 'cinematic', name: 'Cinematic Full-Bleed', desc: '화면 가득 · Ken Burns 모션' },
  { id: 'polaroid', name: 'Polaroid Film', desc: '따뜻한 종이 프레임 · 날짜 캡션' },
  { id: 'gallery', name: 'Minimal Gallery', desc: '미술관 여백 · 정갈한 전시 느낌' },
  { id: 'ambient', name: 'Ambient Blur Card', desc: '블러 배경 · 세로 사진/영상 최적화' },
  { id: 'magazine', name: 'Editorial Magazine', desc: '잡지 화보형 분할 타이포그래피' },
];

const PHOTO_PRESETS = [2, 3, 5, 8, 10, 15];
const VIDEO_MAX_PRESETS = [5, 10, 15, 30];

const FONT_OPTIONS: Array<{
  id: FontPreset;
  name: string;
  desc: string;
  previewClass: string;
}> = [
  { id: 'default', name: '기본 에디토리얼', desc: 'Playfair · Noto Sans', previewClass: 'font-display' },
  { id: 'gowun', name: '고운바탕', desc: '눈누 · 서정적 명조', previewClass: 'font-noonnu-gowun' },
  { id: 'omyu', name: '오뮤 다예쁨체', desc: '눈누 · 감성 손글씨', previewClass: 'font-noonnu-omyu' },
  { id: 'paperlogy', name: '페이퍼로지', desc: '눈누 · 모던 산세리프', previewClass: 'font-noonnu-paperlogy' },
  { id: 'cafe24', name: '카페24 고운밤', desc: '눈누 · 밤편지 필기체', previewClass: 'font-noonnu-cafe24' },
  { id: 'maruburi', name: '마루 부리', desc: '눈누 · 따뜻한 부리체', previewClass: 'font-noonnu-maruburi' },
  { id: 'gmarket', name: 'G마켓 산스', desc: '눈누 · 선명한 지오메트릭', previewClass: 'font-noonnu-gmarket' },
];

export function ControlSidebar({
  settings,
  currentItem,
  activeItems,
  playlist,
  currentTrackIndex,
  onUpdateSettings,
  onUpdateOverlays,
  onSetSlideCustomDuration,
  onSyncToMusic,
  onPlayTrackNow,
  onAddTrackToPlaylist,
  onSelectPlaylistIndex,
  onRemovePlaylistIndex,
}: ControlSidebarProps) {
  const [activeTab, setActiveTab] = useState<SidebarTab>('template');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<YouTubeTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [addingUrl, setAddingUrl] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  const currentTrack = playlist[currentTrackIndex] || null;
  const totalPlaylistDurationSec = playlist.reduce((acc, t) => acc + (t.durationSec || 0), 0);

  const estimatedSlideshowSec = activeItems.reduce((acc, item) => {
    if (item.kind === 'video') {
      const vidLen = item.videoDurationSec || settings.videoMaxSec;
      return acc + (settings.videoPlayMode === 'limit' ? Math.min(vidLen, settings.videoMaxSec) : vidLen);
    }
    return acc + (item.customDurationSec ?? settings.photoDurationSec);
  }, 0);

  const runYouTubeSearch = async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(trimmed)}`);
      const data = (await res.json()) as { items?: YouTubeTrack[]; error?: string };
      if (!res.ok) {
        setSearchError(data.error || '검색 결과를 불러오지 못했습니다.');
        setSearchResults([]);
      } else {
        setSearchResults(data.items || []);
        if (!data.items || data.items.length === 0) {
          setSearchError('일치하는 YouTube 음악 영상을 찾지 못했습니다.');
        }
      }
    } catch {
      setSearchError('네트워크 오류가 발생했습니다. YouTube URL 직접 입력을 이용해 보세요.');
    } finally {
      setSearching(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    runYouTubeSearch(searchQuery);
  };

  const handleAddUrl = async (e: FormEvent) => {
    e.preventDefault();
    setUrlError(null);
    const videoId = extractYouTubeVideoId(urlInput);
    if (!videoId) {
      setUrlError('올바른 YouTube 영상 링크 또는 11자리 ID를 입력해 주세요.');
      return;
    }

    setAddingUrl(true);
    try {
      const res = await fetch(`/api/youtube/oembed?videoId=${encodeURIComponent(videoId)}`);
      const track = (await res.json()) as YouTubeTrack;
      onPlayTrackNow(track);
      setUrlInput('');
    } catch {
      onPlayTrackNow({
        videoId,
        title: `YouTube BGM (${videoId})`,
        channel: 'YouTube',
        durationText: '',
        durationSec: 0,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      });
      setUrlInput('');
    } finally {
      setAddingUrl(false);
    }
  };

  return (
    <aside className="w-full lg:w-[372px] shrink-0 rounded-xl bg-[#131316] border border-[#27272A] flex flex-col overflow-hidden">
      {/* Segmented Tabs */}
      <div className="p-2 border-b border-[#27272A] bg-[#0F0F12]">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0A0A0B]">
          {(
            [
              { id: 'template', label: '템플릿', icon: Palette },
              { id: 'timing', label: '재생시간', icon: Clock },
              { id: 'music', label: '음악', icon: Music },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#27272A] text-[#F4F4F5]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#E5B85C]' : ''}`} />
                <span>{tab.label}</span>
                {tab.id === 'music' && playlist.length > 0 && (
                  <span className="font-mono-num text-[11px] text-[#E5B85C]">
                    {playlist.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6 studio-scroll">
        {/* TAB 1: TEMPLATES */}
        {activeTab === 'template' && (
          <>
            <div>
              <h3 className="text-xs font-semibold text-[#A1A1AA] mb-3">감성 템플릿</h3>
              <div className="space-y-2">
                {TEMPLATE_OPTIONS.map((tpl) => {
                  const selected = settings.template === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onUpdateSettings({ template: tpl.id })}
                      className={`w-full text-left p-3 rounded-lg border transition-all flex items-center gap-3.5 ${
                        selected
                          ? 'bg-[#1B1B1F] border-[#E5B85C]'
                          : 'bg-[#0F0F12] border-[#27272A] hover:border-[#3F3F46]'
                      }`}
                    >
                      {/* Miniature schematic preview of each template */}
                      <div className="w-12 h-9 rounded overflow-hidden shrink-0 border border-white/10 bg-[#08080A] flex items-center justify-center relative">
                        {tpl.id === 'cinematic' && (
                          <div className="w-full h-full bg-gradient-to-tr from-[#27272A] via-[#3F3F46] to-[#52525B] flex items-end p-1">
                            <div className="w-6 h-1 bg-white/80 rounded-full" />
                          </div>
                        )}
                        {tpl.id === 'polaroid' && (
                          <div className="w-7 h-7 bg-[#F5F2EB] p-0.5 pb-1.5 shadow rotate-[-3deg]">
                            <div className="w-full h-full bg-[#3F3F46]" />
                          </div>
                        )}
                        {tpl.id === 'gallery' && (
                          <div className="w-full h-full bg-[#F5F5F2] flex items-center justify-center p-1.5">
                            <div className="w-full h-full bg-[#27272A]" />
                          </div>
                        )}
                        {tpl.id === 'ambient' && (
                          <div className="w-full h-full bg-gradient-to-br from-[#3F3F46] to-[#18181B] flex items-center justify-center">
                            <div className="w-5 h-7 rounded-sm bg-[#E5B85C]/70 border border-white/40" />
                          </div>
                        )}
                        {tpl.id === 'magazine' && (
                          <div className="w-full h-full grid grid-cols-12">
                            <div className="col-span-5 bg-[#18181B] p-1 flex flex-col justify-center gap-0.5">
                              <div className="w-3 h-0.5 bg-[#E5B85C]" />
                              <div className="w-4 h-1 bg-white/70" />
                            </div>
                            <div className="col-span-7 bg-[#52525B]" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium truncate ${
                            selected ? 'text-[#F4F4F5]' : 'text-[#E4E4E7]'
                          }`}
                        >
                          {tpl.name}
                        </p>
                        <p className="text-xs text-[#A1A1AA] truncate mt-0.5">{tpl.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {settings.template === 'gallery' && (
                <div className="mt-3 flex items-center justify-between pt-3 border-t border-[#27272A]">
                  <span className="text-xs text-[#A1A1AA]">갤러리 벽면 톤</span>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0A0A0B] border border-[#27272A]">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ galleryTone: 'light' })}
                      className={`px-3 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        settings.galleryTone === 'light'
                          ? 'bg-[#F5F5F2] text-[#0A0A0B] font-medium'
                          : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      화이트 월
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ galleryTone: 'dark' })}
                      className={`px-3 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        settings.galleryTone === 'dark'
                          ? 'bg-[#27272A] text-[#F4F4F5] font-medium'
                          : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      다크 갤러리
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Noonnu Web Font Selector */}
            <div className="pt-4 border-t border-[#27272A]">
              <h3 className="text-xs font-semibold text-[#A1A1AA] mb-3">글꼴 스타일 (눈누 웹폰트)</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {FONT_OPTIONS.map((font) => {
                  const selected = settings.fontPreset === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() => onUpdateSettings({ fontPreset: font.id })}
                      className={`text-left py-2.5 px-3 rounded-lg border transition-colors ${
                        selected
                          ? 'bg-[#1B1B1F] border-[#E5B85C] text-[#F4F4F5]'
                          : 'bg-[#0F0F12] border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#3F3F46]'
                      }`}
                    >
                      <p className={`${font.previewClass} text-sm font-medium text-[#F4F4F5] truncate`}>
                        {font.name}
                      </p>
                      <p className="text-[11px] text-[#A1A1AA] truncate mt-0.5">{font.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Transition Effect */}
            <div className="pt-4 border-t border-[#27272A]">
              <h3 className="text-xs font-semibold text-[#A1A1AA] mb-3">전환 효과</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'crossfade', label: '부드러운 페이드' },
                    { id: 'slide', label: '슬라이드' },
                    { id: 'zoom', label: '줌 인' },
                    { id: 'blur', label: '블러 디졸브' },
                  ] as Array<{ id: TransitionType; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdateSettings({ transition: item.id })}
                    className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      settings.transition === item.id
                        ? 'bg-[#1B1B1F] border-[#E5B85C] text-[#F4F4F5]'
                        : 'bg-[#0F0F12] border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Overlay Toggles */}
            <div className="pt-4 border-t border-[#27272A]">
              <h3 className="text-xs font-semibold text-[#A1A1AA] mb-3">화면 표시 정보</h3>
              <div className="space-y-2.5">
                {(
                  [
                    { key: 'showTitle', label: '제목 / 파일명 표시' },
                    { key: 'showDate', label: '촬영·수정 날짜 표시' },
                    { key: 'showMusic', label: '현재 재생 중인 음악 표시' },
                    { key: 'showClock', label: '현재 시각 시계 표시' },
                  ] as const
                ).map((opt) => {
                  const enabled = settings.overlays[opt.key];
                  return (
                    <label
                      key={opt.key}
                      className="flex items-center justify-between gap-3 cursor-pointer py-0.5"
                    >
                      <span className="text-xs text-[#E4E4E7]">{opt.label}</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        onClick={() => onUpdateOverlays({ [opt.key]: !enabled })}
                        className={`w-9 h-5 rounded-full transition-colors relative shrink-0 ${
                          enabled ? 'bg-[#E5B85C]' : 'bg-[#27272A]'
                        }`}
                      >
                        <span
                          className={`block w-3.5 h-3.5 rounded-full bg-[#0A0A0B] transition-transform absolute top-[3px] ${
                            enabled ? 'translate-x-[19px]' : 'translate-x-[3px]'
                          }`}
                        />
                      </button>
                    </label>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* TAB 2: TIMING CONTROLS */}
        {activeTab === 'timing' && (
          <>
            {/* Summary metric */}
            <div className="p-3.5 rounded-lg bg-[#0F0F12] border border-[#27272A] flex items-center justify-between">
              <div>
                <p className="text-xs text-[#A1A1AA]">예상 총 슬라이드쇼 시간</p>
                <p className="text-lg font-semibold font-mono-num text-[#F4F4F5] mt-0.5">
                  {formatSeconds(estimatedSlideshowSec)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#A1A1AA]">선택된 음악 길이</p>
                <p className="text-sm font-mono-num text-[#E5B85C] mt-0.5">
                  {totalPlaylistDurationSec > 0
                    ? formatSeconds(totalPlaylistDurationSec)
                    : currentTrack?.durationSec
                    ? formatSeconds(currentTrack.durationSec)
                    : '미설정'}
                </p>
              </div>
            </div>

            {/* Photo default duration */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="photo-duration" className="text-xs font-semibold text-[#A1A1AA]">
                  사진 기본 재생시간
                </label>
                <span className="text-sm font-semibold font-mono-num text-[#E5B85C]">
                  {settings.photoDurationSec}초
                </span>
              </div>

              <input
                id="photo-duration"
                type="range"
                min={1}
                max={60}
                step={1}
                value={settings.photoDurationSec}
                onChange={(e) => onUpdateSettings({ photoDurationSec: Number(e.target.value) })}
                className="w-full studio-slider"
              />

              <div className="mt-2.5 grid grid-cols-6 gap-1">
                {PHOTO_PRESETS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onUpdateSettings({ photoDurationSec: sec })}
                    className={`py-1.5 rounded-md text-xs font-mono-num transition-colors ${
                      settings.photoDurationSec === sec
                        ? 'bg-[#E5B85C] text-[#0A0A0B] font-semibold'
                        : 'bg-[#0F0F12] border border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            {/* Current slide individual override */}
            {currentItem && currentItem.kind === 'image' && (
              <div className="pt-4 border-t border-[#27272A]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[#A1A1AA]">
                    현재 사진 개별 시간
                  </span>
                  <span className="text-xs font-mono-num text-[#F4F4F5]">
                    {currentItem.customDurationSec
                      ? `${currentItem.customDurationSec}초 (개별)`
                      : `기본 (${settings.photoDurationSec}초)`}
                  </span>
                </div>
                <p className="text-[11px] text-[#71717A] truncate mb-2.5">{currentItem.title}</p>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={1}
                    max={60}
                    step={1}
                    value={currentItem.customDurationSec ?? settings.photoDurationSec}
                    onChange={(e) =>
                      onSetSlideCustomDuration(currentItem.id, Number(e.target.value))
                    }
                    className="flex-1 studio-slider"
                  />
                  {currentItem.customDurationSec !== undefined && (
                    <button
                      type="button"
                      onClick={() => onSetSlideCustomDuration(currentItem.id, undefined)}
                      className="px-2 py-1 rounded text-[11px] bg-[#1B1B1F] text-[#A1A1AA] hover:text-[#F4F4F5] whitespace-nowrap shrink-0"
                    >
                      초기화
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Video playback policy */}
            <div className="pt-4 border-t border-[#27272A]">
              <h3 className="text-xs font-semibold text-[#A1A1AA] mb-2.5">영상 파일 재생 정책</h3>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ videoPlayMode: 'full' })}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    settings.videoPlayMode === 'full'
                      ? 'bg-[#1B1B1F] border-[#E5B85C] text-[#F4F4F5]'
                      : 'bg-[#0F0F12] border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}
                >
                  전체 길이 재생
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ videoPlayMode: 'limit' })}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    settings.videoPlayMode === 'limit'
                      ? 'bg-[#1B1B1F] border-[#E5B85C] text-[#F4F4F5]'
                      : 'bg-[#0F0F12] border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}
                >
                  최대 시간 제한
                </button>
              </div>

              {settings.videoPlayMode === 'limit' && (
                <div className="mt-2.5">
                  <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] mb-1.5">
                    <span>긴 영상 하이라이트 제한</span>
                    <span className="font-mono-num text-[#E5B85C]">최대 {settings.videoMaxSec}초</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {VIDEO_MAX_PRESETS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onUpdateSettings({ videoMaxSec: sec })}
                        className={`py-1.5 rounded-md text-xs font-mono-num transition-colors ${
                          settings.videoMaxSec === sec
                            ? 'bg-[#E5B85C] text-[#0A0A0B] font-semibold'
                            : 'bg-[#0F0F12] border border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]'
                        }`}
                      >
                        {sec}초
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Transition speed */}
            <div className="pt-4 border-t border-[#27272A]">
              <h3 className="text-xs font-semibold text-[#A1A1AA] mb-2.5">전환 애니메이션 속도</h3>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'fast', label: '빠름 (0.4s)' },
                    { id: 'normal', label: '보통 (0.8s)' },
                    { id: 'slow', label: '느림 (1.5s)' },
                  ] as Array<{ id: TransitionSpeed; label: string }>
                ).map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => onUpdateSettings({ transitionSpeed: sp.id })}
                    className={`py-2 px-2 rounded-lg text-xs border transition-colors whitespace-nowrap shrink-0 ${
                      settings.transitionSpeed === sp.id
                        ? 'bg-[#1B1B1F] border-[#E5B85C] text-[#F4F4F5] font-medium'
                        : 'bg-[#0F0F12] border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sync to Music */}
            <div className="pt-4 border-t border-[#27272A] space-y-3">
              <button
                type="button"
                onClick={onSyncToMusic}
                disabled={totalPlaylistDurationSec <= 0 || activeItems.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#1B1B1F] hover:bg-[#232329] border border-[#27272A] text-xs font-medium text-[#F4F4F5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <Wand2 className="w-3.5 h-3.5 text-[#E5B85C]" />
                음악 길이에 사진 시간 자동 맞춤
              </button>
              <p className="text-[11px] text-[#71717A] leading-relaxed">
                YouTube 음악을 추가한 뒤 누르면 재생목록 총 길이에 맞춰 모든 사진의 재생시간을 균등 분배합니다.
              </p>

              <label className="flex items-center justify-between pt-2 cursor-pointer">
                <span className="text-xs text-[#E4E4E7]">슬라이드쇼 끝나면 처음부터 반복</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.loopSlideshow}
                  onClick={() => onUpdateSettings({ loopSlideshow: !settings.loopSlideshow })}
                  className={`w-9 h-5 rounded-full transition-colors relative shrink-0 ${
                    settings.loopSlideshow ? 'bg-[#E5B85C]' : 'bg-[#27272A]'
                  }`}
                >
                  <span
                    className={`block w-3.5 h-3.5 rounded-full bg-[#0A0A0B] transition-transform absolute top-[3px] ${
                      settings.loopSlideshow ? 'translate-x-[19px]' : 'translate-x-[3px]'
                    }`}
                  />
                </button>
              </label>
            </div>
          </>
        )}

        {/* TAB 3: YOUTUBE BGM SEARCH & AUDIO MIXING */}
        {activeTab === 'music' && (
          <>
            {/* YouTube Search Form */}
            <div>
              <h3 className="text-xs font-semibold text-[#A1A1AA] mb-2.5">YouTube 배경음악 검색</h3>
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="재즈 피아노, 지브리 OST..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#0A0A0B] border border-[#27272A] focus:border-[#E5B85C] focus:outline-none text-xs text-[#F4F4F5] placeholder:text-[#71717A]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching || !searchQuery.trim()}
                  className="px-3.5 py-2 rounded-lg bg-[#E5B85C] text-[#0A0A0B] text-xs font-semibold hover:bg-[#ecc574] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                >
                  {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : '검색'}
                </button>
              </form>

              {/* Quick mood search buttons */}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {MOOD_SEARCH_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setSearchQuery(preset.query);
                      runYouTubeSearch(preset.query);
                    }}
                    className="px-2.5 py-1 rounded-md bg-[#0F0F12] border border-[#27272A] hover:border-[#3F3F46] text-[11px] text-[#D4D4D8] hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Direct YouTube URL Paste */}
            <form onSubmit={handleAddUrl} className="pt-3 border-t border-[#27272A]">
              <label htmlFor="yt-url-input" className="block text-[11px] text-[#A1A1AA] mb-1.5">
                또는 YouTube 링크 직접 붙여넣기
              </label>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Link2 className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="yt-url-input"
                    type="text"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://youtu.be/..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#0A0A0B] border border-[#27272A] focus:border-[#E5B85C] focus:outline-none text-xs text-[#F4F4F5] placeholder:text-[#71717A]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={addingUrl || !urlInput.trim()}
                  className="px-3 py-1.5 rounded-lg bg-[#1B1B1F] hover:bg-[#232329] border border-[#27272A] text-xs text-[#E4E4E7] disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  {addingUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : '추가'}
                </button>
              </div>
              {urlError && <p className="mt-1.5 text-[11px] text-rose-400">{urlError}</p>}
            </form>

            {/* Search Results */}
            {(searching || searchError || searchResults.length > 0) && (
              <div className="pt-3 border-t border-[#27272A]">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold text-[#A1A1AA]">검색 결과</h4>
                  {searchResults.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSearchResults([])}
                      className="text-[11px] text-[#71717A] hover:text-[#F4F4F5]"
                    >
                      닫기
                    </button>
                  )}
                </div>

                {searching && (
                  <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#A1A1AA]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#E5B85C]" />
                    <span>YouTube에서 음악을 찾는 중...</span>
                  </div>
                )}

                {searchError && !searching && (
                  <p className="text-xs text-[#E5B85C] bg-[#1B1B1F] p-3 rounded-lg leading-relaxed">
                    {searchError}
                  </p>
                )}

                {!searching && searchResults.length > 0 && (
                  <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1 studio-scroll">
                    {searchResults.map((track) => (
                      <div
                        key={track.videoId}
                        className="flex items-center gap-2.5 p-2 rounded-lg bg-[#0F0F12] border border-[#27272A] hover:border-[#3F3F46] transition-colors"
                      >
                        <div className="relative w-14 h-10 rounded overflow-hidden bg-[#18181B] shrink-0">
                          <img
                            src={track.thumbnail}
                            alt={track.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          {track.durationText && (
                            <span className="absolute bottom-0.5 right-0.5 text-[9px] font-mono-num bg-black/80 text-white px-1 rounded">
                              {track.durationText}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[#F4F4F5] line-clamp-1">
                            {track.title}
                          </p>
                          <p className="text-[11px] text-[#A1A1AA] truncate">{track.channel}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onPlayTrackNow(track)}
                            title="바로 재생"
                            className="p-1.5 rounded-md bg-[#E5B85C] text-[#0A0A0B] hover:bg-[#ecc574] transition-colors"
                          >
                            <Play className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddTrackToPlaylist(track)}
                            title="재생목록에 추가"
                            className="p-1.5 rounded-md bg-[#1B1B1F] text-[#E4E4E7] hover:bg-[#27272A] transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Active BGM Playlist Queue */}
            <div className="pt-4 border-t border-[#27272A]">
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#A1A1AA]">
                  <ListMusic className="w-3.5 h-3.5 text-[#E5B85C]" />
                  <span>BGM 재생목록 ({playlist.length})</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ shuffleMusic: !settings.shuffleMusic })}
                    title="음악 셔플"
                    className={`p-1.5 rounded-md transition-colors ${
                      settings.shuffleMusic
                        ? 'bg-[#27272A] text-[#E5B85C]'
                        : 'text-[#71717A] hover:text-[#F4F4F5]'
                    }`}
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ loopMusic: !settings.loopMusic })}
                    title="재생목록 반복"
                    className={`p-1.5 rounded-md transition-colors ${
                      settings.loopMusic
                        ? 'bg-[#27272A] text-[#E5B85C]'
                        : 'text-[#71717A] hover:text-[#F4F4F5]'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {playlist.length === 0 ? (
                <p className="text-xs text-[#71717A] bg-[#0F0F12] border border-[#27272A] rounded-lg p-3.5 leading-relaxed">
                  위에서 분위기나 곡명을 검색해 배경음악을 추가해 보세요.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-[180px] overflow-y-auto pr-1 studio-scroll">
                  {playlist.map((track, idx) => {
                    const active = idx === currentTrackIndex;
                    return (
                      <div
                        key={`${track.videoId}-${idx}`}
                        className={`flex items-center gap-2.5 p-2 rounded-lg border transition-colors ${
                          active
                            ? 'bg-[#1B1B1F] border-[#E5B85C]/70'
                            : 'bg-[#0F0F12] border-[#27272A] hover:border-[#3F3F46]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectPlaylistIndex(idx)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                        >
                          <span
                            className={`text-[11px] font-mono-num w-4 shrink-0 ${
                              active ? 'text-[#E5B85C] font-semibold' : 'text-[#71717A]'
                            }`}
                          >
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-[#F4F4F5] truncate">
                              {track.title}
                            </p>
                            <p className="text-[11px] text-[#A1A1AA] truncate">
                              {track.channel}
                              {track.durationSec > 0 ? ` · ${formatSeconds(track.durationSec)}` : ''}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemovePlaylistIndex(idx)}
                          aria-label="곡 삭제"
                          className="p-1 text-[#71717A] hover:text-rose-400 transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Video Audio Policy & Volume Mixing */}
            <div className="pt-4 border-t border-[#27272A] space-y-3.5">
              <div>
                <h4 className="text-xs font-semibold text-[#A1A1AA] mb-2">영상 재생 시 오디오 정책</h4>
                <div className="space-y-1.5">
                  {(
                    [
                      { id: 'bgm_only', label: 'BGM 유지 (영상 음소거)' },
                      { id: 'video_priority', label: '영상 소리 우선 (BGM 자동 줄임)' },
                      { id: 'mix', label: '둘 다 재생 (개별 볼륨 믹싱)' },
                    ] as Array<{ id: AudioPolicy; label: string }>
                  ).map((pol) => (
                    <button
                      key={pol.id}
                      type="button"
                      onClick={() => onUpdateSettings({ audioPolicy: pol.id })}
                      className={`w-full text-left py-2 px-3 rounded-lg text-xs border transition-colors ${
                        settings.audioPolicy === pol.id
                          ? 'bg-[#1B1B1F] border-[#E5B85C] text-[#F4F4F5] font-medium'
                          : 'bg-[#0F0F12] border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {pol.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Volume Sliders */}
              <div className="space-y-2.5">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-[#A1A1AA]">YouTube BGM 볼륨</span>
                    <span className="font-mono-num text-[#E4E4E7]">{settings.bgmVolume}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={settings.bgmVolume}
                    onChange={(e) => onUpdateSettings({ bgmVolume: Number(e.target.value) })}
                    className="w-full studio-slider"
                  />
                </div>

                {settings.audioPolicy !== 'bgm_only' && (
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-[#A1A1AA]">로컬 영상 볼륨</span>
                      <span className="font-mono-num text-[#E4E4E7]">{settings.videoVolume}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={settings.videoVolume}
                      onChange={(e) => onUpdateSettings({ videoVolume: Number(e.target.value) })}
                      className="w-full studio-slider"
                    />
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
