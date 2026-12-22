import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

interface YouTubeSearchItem {
  videoId: string;
  title: string;
  channel: string;
  durationText: string;
  durationSec: number;
  thumbnail: string;
}

function parseDurationTextToSeconds(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  const parts = cleaned.split(':').map((p) => Number(p.replace(/[^0-9]/g, '')));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 1) {
    return parts[0];
  }
  return 0;
}

function parseIso8601Duration(iso: string): { text: string; sec: number } {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return { text: '', sec: 0 };
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  const sec = h * 3600 + m * 60 + s;
  const text =
    h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${m}:${String(s).padStart(2, '0')}`;
  return { text, sec };
}

function sanitizeThumbnail(videoId: string, rawUrl?: string): string {
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (
        parsed.protocol === 'https:' &&
        (parsed.hostname === 'i.ytimg.com' ||
          parsed.hostname === 'i9.ytimg.com' ||
          parsed.hostname === 'img.youtube.com')
      ) {
        return parsed.toString();
      }
    } catch {
      // Fallback below
    }
  }
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

async function searchWithDataApi(query: string, apiKey: string): Promise<YouTubeSearchItem[]> {
  const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
  searchUrl.searchParams.set('part', 'snippet');
  searchUrl.searchParams.set('type', 'video');
  searchUrl.searchParams.set('videoEmbeddable', 'true');
  searchUrl.searchParams.set('maxResults', '12');
  searchUrl.searchParams.set('q', query);
  searchUrl.searchParams.set('key', apiKey);

  const searchRes = await fetch(searchUrl.toString(), {
    signal: AbortSignal.timeout(8000),
  });
  if (!searchRes.ok) {
    throw new Error(`YouTube Data API error: ${searchRes.status}`);
  }
  const searchData = (await searchRes.json()) as {
    items?: Array<{
      id?: { videoId?: string };
      snippet?: {
        title?: string;
        channelTitle?: string;
        thumbnails?: { medium?: { url?: string }; high?: { url?: string } };
      };
    }>;
  };

  const rawItems = searchData.items || [];
  const validIds = rawItems
    .map((item) => item.id?.videoId || '')
    .filter((id) => VIDEO_ID_REGEX.test(id));

  const durationMap = new Map<string, { text: string; sec: number }>();
  if (validIds.length > 0) {
    const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
    detailsUrl.searchParams.set('part', 'contentDetails');
    detailsUrl.searchParams.set('id', validIds.join(','));
    detailsUrl.searchParams.set('key', apiKey);
    const detailsRes = await fetch(detailsUrl.toString(), {
      signal: AbortSignal.timeout(8000),
    });
    if (detailsRes.ok) {
      const detailsData = (await detailsRes.json()) as {
        items?: Array<{ id?: string; contentDetails?: { duration?: string } }>;
      };
      for (const item of detailsData.items || []) {
        if (item.id && item.contentDetails?.duration) {
          durationMap.set(item.id, parseIso8601Duration(item.contentDetails.duration));
        }
      }
    }
  }

  return rawItems
    .filter((item) => item.id?.videoId && VIDEO_ID_REGEX.test(item.id.videoId))
    .map((item) => {
      const videoId = item.id!.videoId!;
      const dur = durationMap.get(videoId) || { text: '', sec: 0 };
      const thumb =
        item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.high?.url;
      return {
        videoId,
        title: (item.snippet?.title || 'Untitled Track').trim(),
        channel: (item.snippet?.channelTitle || 'YouTube').trim(),
        durationText: dur.text,
        durationSec: dur.sec,
        thumbnail: sanitizeThumbnail(videoId, thumb),
      };
    });
}

function collectVideoRenderers(node: unknown, results: YouTubeSearchItem[], seen: Set<string>) {
  if (!node || typeof node !== 'object' || results.length >= 14) return;
  if (Array.isArray(node)) {
    for (const child of node) {
      collectVideoRenderers(child, results, seen);
      if (results.length >= 14) break;
    }
    return;
  }

  const record = node as Record<string, unknown>;
  if (record.videoRenderer && typeof record.videoRenderer === 'object') {
    const vr = record.videoRenderer as Record<string, unknown>;
    const videoId = typeof vr.videoId === 'string' ? vr.videoId : '';
    if (VIDEO_ID_REGEX.test(videoId) && !seen.has(videoId)) {
      const titleObj = vr.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
      const title =
        titleObj?.runs?.map((r) => r.text || '').join('') ||
        titleObj?.simpleText ||
        '';
      const ownerObj = (vr.ownerText || vr.longBylineText || vr.shortBylineText) as
        | { runs?: Array<{ text?: string }>; simpleText?: string }
        | undefined;
      const channel =
        ownerObj?.runs?.map((r) => r.text || '').join('') ||
        ownerObj?.simpleText ||
        'YouTube';
      const lengthObj = vr.lengthText as { simpleText?: string; runs?: Array<{ text?: string }> } | undefined;
      const durationText =
        lengthObj?.simpleText ||
        lengthObj?.runs?.map((r) => r.text || '').join('') ||
        '';
      const durationSec = parseDurationTextToSeconds(durationText);

      const thumbObj = vr.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
      const rawThumb = thumbObj?.thumbnails?.[thumbObj.thumbnails.length - 1]?.url;

      if (title.trim()) {
        seen.add(videoId);
        results.push({
          videoId,
          title: title.trim(),
          channel: channel.trim(),
          durationText: durationText || 'LIVE',
          durationSec,
          thumbnail: sanitizeThumbnail(videoId, rawThumb),
        });
      }
    }
    return;
  }

  for (const val of Object.values(record)) {
    if (val && typeof val === 'object') {
      collectVideoRenderers(val, results, seen);
      if (results.length >= 14) break;
    }
  }
}

async function searchYouTubePublic(query: string): Promise<YouTubeSearchItem[]> {
  const url = new URL('https://www.youtube.com/results');
  url.searchParams.set('search_query', query);
  // sp=EgIQAQ== restricts results to Videos only
  url.searchParams.set('sp', 'EgIQAQ==');

  const response = await fetch(url.toString(), {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
    },
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`YouTube search HTTP ${response.status}`);
  }

  const html = await response.text();
  const marker = 'var ytInitialData = ';
  const startIdx = html.indexOf(marker);
  if (startIdx === -1) {
    throw new Error('Could not locate YouTube search payload');
  }

  const jsonStart = startIdx + marker.length;
  const endMarker = ';</script>';
  const endIdx = html.indexOf(endMarker, jsonStart);
  if (endIdx === -1) {
    throw new Error('Could not terminate YouTube search payload');
  }

  const jsonString = html.slice(jsonStart, endIdx);
  const parsed = JSON.parse(jsonString) as unknown;

  const items: YouTubeSearchItem[] = [];
  const seen = new Set<string>();
  collectVideoRenderers(parsed, items, seen);
  return items;
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/youtube/search', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!rawQuery || rawQuery.length > 120) {
      res.status(400).json({ error: '검색어를 1~120자 이내로 입력해 주세요.' });
      return;
    }

    try {
      const apiKey = process.env.YOUTUBE_API_KEY?.trim();
      let items: YouTubeSearchItem[] = [];
      if (apiKey) {
        try {
          items = await searchWithDataApi(rawQuery, apiKey);
        } catch {
          items = await searchYouTubePublic(rawQuery);
        }
      } else {
        items = await searchYouTubePublic(rawQuery);
      }
      res.json({ items });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      console.error('[youtube/search] failed:', message);
      res.status(502).json({
        error: 'YouTube 검색 결과를 불러오지 못했습니다. 잠시 후 다시 시도하거나 YouTube URL을 직접 붙여넣어 주세요.',
        items: [],
      });
    }
  });

  app.get('/api/youtube/oembed', async (req: Request, res: Response) => {
    const rawId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
    if (!VIDEO_ID_REGEX.test(rawId)) {
      res.status(400).json({ error: '유효한 YouTube 영상 ID가 아닙니다.' });
      return;
    }

    try {
      const oembedUrl = new URL('https://www.youtube.com/oembed');
      oembedUrl.searchParams.set('url', `https://www.youtube.com/watch?v=${rawId}`);
      oembedUrl.searchParams.set('format', 'json');

      const response = await fetch(oembedUrl.toString(), {
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) {
        res.json({
          videoId: rawId,
          title: `YouTube Track (${rawId})`,
          channel: 'YouTube',
          durationText: '',
          durationSec: 0,
          thumbnail: `https://i.ytimg.com/vi/${rawId}/hqdefault.jpg`,
        });
        return;
      }

      const data = (await response.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      res.json({
        videoId: rawId,
        title: (data.title || `YouTube Track (${rawId})`).trim(),
        channel: (data.author_name || 'YouTube').trim(),
        durationText: '',
        durationSec: 0,
        thumbnail: sanitizeThumbnail(rawId, data.thumbnail_url),
      });
    } catch {
      res.json({
        videoId: rawId,
        title: `YouTube Track (${rawId})`,
        channel: 'YouTube',
        durationText: '',
        durationSec: 0,
        thumbnail: `https://i.ytimg.com/vi/${rawId}/hqdefault.jpg`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FrameTone server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer();
