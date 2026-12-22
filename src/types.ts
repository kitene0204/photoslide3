export type MediaKind = 'image' | 'video';

export interface MediaItem {
  id: string;
  name: string;
  title: string;
  url: string;
  kind: MediaKind;
  lastModified: number;
  dateLabel: string;
  folderPath?: string;
  isDemo?: boolean;
  excluded?: boolean;
  /** Optional per-slide duration override in seconds (photos) */
  customDurationSec?: number;
  /** Cached video duration in seconds once loaded */
  videoDurationSec?: number;
}

export type TemplateId = 'cinematic' | 'polaroid' | 'gallery' | 'ambient' | 'magazine';

export type TransitionType = 'crossfade' | 'slide' | 'zoom' | 'blur';

export type TransitionSpeed = 'fast' | 'normal' | 'slow';

export type VideoPlayMode = 'full' | 'limit';

export type AudioPolicy = 'bgm_only' | 'video_priority' | 'mix';

export type GalleryTone = 'light' | 'dark';

export type FontPreset =
  | 'default'
  | 'gowun'
  | 'omyu'
  | 'paperlogy'
  | 'cafe24'
  | 'maruburi'
  | 'gmarket';

export type SortMode = 'name' | 'date_desc' | 'date_asc' | 'custom';

export interface YouTubeTrack {
  videoId: string;
  title: string;
  channel: string;
  durationText: string;
  durationSec: number;
  thumbnail: string;
}

export interface OverlaySettings {
  showTitle: boolean;
  showDate: boolean;
  showClock: boolean;
  showMusic: boolean;
}

export interface StudioSettings {
  template: TemplateId;
  galleryTone: GalleryTone;
  fontPreset: FontPreset;
  transition: TransitionType;
  transitionSpeed: TransitionSpeed;
  photoDurationSec: number;
  videoPlayMode: VideoPlayMode;
  videoMaxSec: number;
  audioPolicy: AudioPolicy;
  bgmVolume: number;
  videoVolume: number;
  loopSlideshow: boolean;
  loopMusic: boolean;
  shuffleMusic: boolean;
  overlays: OverlaySettings;
}

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  template: 'cinematic',
  galleryTone: 'light',
  fontPreset: 'default',
  transition: 'crossfade',
  transitionSpeed: 'normal',
  photoDurationSec: 5,
  videoPlayMode: 'full',
  videoMaxSec: 15,
  audioPolicy: 'bgm_only',
  bgmVolume: 75,
  videoVolume: 85,
  loopSlideshow: true,
  loopMusic: true,
  shuffleMusic: false,
  overlays: {
    showTitle: true,
    showDate: true,
    showClock: false,
    showMusic: true,
  },
};

export const TRANSITION_SPEED_MS: Record<TransitionSpeed, number> = {
  fast: 400,
  normal: 800,
  slow: 1500,
};
