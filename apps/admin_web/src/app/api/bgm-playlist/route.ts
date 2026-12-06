import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export interface BgmTrackItem {
  id: string;
  title: string;
  fileName: string;
  url: string;
}

const DEFAULT_FALLBACK_TRACKS: BgmTrackItem[] = [
  {
    id: 'bgm-0',
    title: 'Lightning Moment',
    fileName: 'Lightning_Moment.mp3',
    url: '/sfx/background_music/Lightning_Moment.mp3',
  },
];

export async function GET() {
  try {
    const bgmDir = path.join(process.cwd(), 'public', 'sfx', 'background_music');
    if (!fs.existsSync(bgmDir)) {
      return NextResponse.json({ tracks: DEFAULT_FALLBACK_TRACKS });
    }

    const files = fs
      .readdirSync(bgmDir)
      .filter((f) => /\.(mp3|wav|ogg|m4a|flac)$/i.test(f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

    if (files.length === 0) {
      return NextResponse.json({ tracks: DEFAULT_FALLBACK_TRACKS });
    }

    const tracks: BgmTrackItem[] = files.map((fileName, idx) => {
      const cleanTitle = fileName
        .replace(/\.(mp3|wav|ogg|m4a|flac)$/i, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      return {
        id: `bgm-${idx}`,
        title: cleanTitle || `Track ${idx + 1}`,
        fileName,
        url: `/sfx/background_music/${encodeURIComponent(fileName)}`,
      };
    });

    return NextResponse.json({ tracks });
  } catch {
    return NextResponse.json({ tracks: DEFAULT_FALLBACK_TRACKS });
  }
}

