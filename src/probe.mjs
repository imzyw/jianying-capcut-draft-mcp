import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const VIDEO_EXTS = new Set(['.mp4', '.mov', '.mkv', '.webm', '.m4v', '.avi']);
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp']);
const AUDIO_EXTS = new Set(['.wav', '.mp3', '.m4a', '.aac', '.flac', '.ogg', '.opus']);
const SUBTITLE_EXTS = new Set(['.srt']);

let cachedFfprobeAvailable = null;

export function hasFfprobe() {
  if (cachedFfprobeAvailable !== null) return cachedFfprobeAvailable;
  try {
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore', timeout: 2000 });
    cachedFfprobeAvailable = true;
  } catch {
    cachedFfprobeAvailable = false;
  }
  return cachedFfprobeAvailable;
}

export function classifyMediaExt(filename) {
  const ext = extname(String(filename || '')).toLowerCase();
  if (VIDEO_EXTS.has(ext)) return 'video';
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (AUDIO_EXTS.has(ext)) return 'audio';
  if (SUBTITLE_EXTS.has(ext)) return 'subtitle';
  return 'other';
}

function parseFps(raw) {
  if (!raw || raw === '0/0') return null;
  const parts = String(raw).split('/');
  if (parts.length === 2) {
    const n = Number(parts[0]);
    const d = Number(parts[1]);
    if (n > 0 && d > 0) return Math.round((n / d) * 100) / 100;
  }
  const v = Number(raw);
  return v > 0 ? Math.round(v * 100) / 100 : null;
}

export function probeMediaFile(filePath, { useFfprobe = true } = {}) {
  const abs = resolve(filePath);
  const type = classifyMediaExt(abs);
  const st = statSync(abs);
  const base = {
    path: abs,
    filename: abs.split(/[\\/]/).pop(),
    type,
    sizeBytes: st.size,
    durationSec: type === 'image' ? 3 : 5,
    width: null,
    height: null,
    fps: null,
    hasAudio: type === 'audio',
    probed: false,
  };

  if (!useFfprobe || type === 'subtitle' || type === 'other' || !hasFfprobe()) {
    return base;
  }
  try {
    const raw = execFileSync(
      'ffprobe',
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', abs],
      { encoding: 'utf8', timeout: 8000, maxBuffer: 2 * 1024 * 1024 },
    );
    const info = JSON.parse(raw);
    const streams = Array.isArray(info.streams) ? info.streams : [];
    const vStream = streams.find(s => s.codec_type === 'video');
    const aStream = streams.find(s => s.codec_type === 'audio');
    const rawDur = Number(info.format?.duration ?? vStream?.duration ?? aStream?.duration);
    return {
      ...base,
      durationSec: type === 'image' ? 3 : (Number.isFinite(rawDur) && rawDur > 0 ? Math.round(rawDur * 1000) / 1000 : base.durationSec),
      width: Number(vStream?.width) || null,
      height: Number(vStream?.height) || null,
      fps: parseFps(vStream?.avg_frame_rate || vStream?.r_frame_rate),
      hasAudio: Boolean(aStream),
      probed: true,
    };
  } catch {
    return base;
  }
}

const naturalCompare = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

export function scanMediaFolder(folderPath, { useFfprobe = true, recursive = false } = {}) {
  const rootDir = resolve(folderPath);
  const files = [];

  function walk(dir) {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => naturalCompare(a.name, b.name));
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (recursive) walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      const kind = classifyMediaExt(entry.name);
      if (kind !== 'other') files.push(full);
    }
  }

  walk(rootDir);
  const visual = [];
  const audio = [];
  const subtitles = [];

  for (const full of files) {
    const kind = classifyMediaExt(full);
    if (kind === 'subtitle') {
      subtitles.push({ path: full, filename: full.split(/[\\/]/).pop(), sizeBytes: statSync(full).size });
    } else if (kind === 'audio') {
      audio.push(probeMediaFile(full, { useFfprobe }));
    } else if (kind === 'video' || kind === 'image') {
      visual.push(probeMediaFile(full, { useFfprobe }));
    }
  }

  return {
    folder: rootDir,
    ffprobeAvailable: hasFfprobe(),
    counts: { visual: visual.length, audio: audio.length, subtitles: subtitles.length },
    visual,
    audio,
    subtitles,
  };
}
