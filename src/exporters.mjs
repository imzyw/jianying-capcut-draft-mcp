import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { formatSrt, parseSrt } from './srt.mjs';

export const DRAFT_PATH_PLACEHOLDER = '##_draftpath_placeholder_0E685133-18CE-45ED-8CB8-2904A212EC80_##';

export const RATIO_PRESETS = {
  '9:16': { width: 1080, height: 1920 },
  '16:9': { width: 1920, height: 1080 },
  '1:1': { width: 1080, height: 1080 },
  '3:4': { width: 1080, height: 1440 },
  '4:3': { width: 1440, height: 1080 },
};

const uuid = () => randomUUID().toUpperCase();
const toUs = sec => Math.max(100000, Math.round(Number(sec || 0) * 1e6));

function escXml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function gcd(a, b) {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function formatRationalTime(frames, fps) {
  const f = Math.max(0, Math.round(frames));
  if (f === 0) return '0s';
  const g = gcd(f, fps);
  return `${f / g}/${fps / g}s`;
}

function formatSmpte(frames, fps) {
  const total = Math.max(0, Math.round(frames));
  const ff = total % fps;
  const totalSec = Math.floor(total / fps);
  const ss = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const mm = totalMin % 60;
  const hh = Math.floor(totalMin / 60);
  return [hh, mm, ss, ff].map(n => String(n).padStart(2, '0')).join(':');
}

function resolveCanvasConfig(spec) {
  const fps = Math.min(60, Math.max(15, Math.round(Number(spec.fps) || 30)));
  if (spec.width && spec.height) {
    return { width: Number(spec.width), height: Number(spec.height), fps, ratio: spec.ratio || 'original' };
  }
  if (spec.ratio && Object.hasOwn(RATIO_PRESETS, spec.ratio)) {
    return { ...RATIO_PRESETS[spec.ratio], fps, ratio: spec.ratio };
  }
  const firstSized = (spec.visual || []).find(v => v.width && v.height);
  if (firstSized) {
    return { width: firstSized.width, height: firstSized.height, fps, ratio: 'original' };
  }
  return { ...RATIO_PRESETS['9:16'], fps, ratio: '9:16' };
}

function normalizeClips(rawList, defaultType, defaultDur) {
  return (rawList || []).map((item, idx) => {
    const rawPath = String(item.path || item.file || item.src || `clip_${String(idx + 1).padStart(2, '0')}.${defaultType === 'audio' ? 'wav' : 'mp4'}`);
    const filename = item.filename || basename(rawPath);
    const type = item.type === 'image' || item.type === 'photo'
      ? 'image'
      : (defaultType === 'audio' ? 'audio' : 'video');
    return {
      index: idx + 1,
      title: String(item.title || item.name || filename),
      path: rawPath,
      filename,
      type,
      durationSec: Number(item.durationSec ?? item.duration) > 0 ? Number(item.durationSec ?? item.duration) : defaultDur,
      startSec: Number.isFinite(Number(item.startSec)) ? Number(item.startSec) : null,
      width: Number(item.width) || null,
      height: Number(item.height) || null,
      volume: Number.isFinite(Number(item.volume)) ? Number(item.volume) : 1.0,
      speed: Number(item.speed) > 0 ? Number(item.speed) : 1.0,
      hasAudio: item.hasAudio !== undefined ? Boolean(item.hasAudio) : type !== 'image',
    };
  });
}

function resolveSubtitles(spec) {
  if (typeof spec.srtText === 'string' && spec.srtText.trim()) {
    return parseSrt(spec.srtText);
  }
  if (Array.isArray(spec.subtitles)) {
    return spec.subtitles.map((cue, idx) => {
      const startUs = cue.startUs ?? Math.round((Number(cue.startSec) || 0) * 1e6);
      const endUs = cue.endUs ?? (startUs + Math.max(200000, Math.round((Number(cue.durationSec) || 2.5) * 1e6)));
      return {
        index: idx + 1,
        startUs,
        endUs,
        durationUs: Math.max(200000, endUs - startUs),
        text: String(cue.text || '').trim(),
      };
    }).filter(c => c.text);
  }
  return [];
}

function buildTextMaterialContent(text, fontSize = 8) {
  const clean = String(text || '');
  return JSON.stringify({
    styles: [
      {
        fill: {
          alpha: 1.0,
          content: {
            render_type: 'solid',
            solid: { alpha: 1.0, color: [1.0, 1.0, 1.0] },
          },
        },
        font: { id: '', path: '' },
        range: [0, clean.length],
        size: fontSize,
        strokes: [
          {
            content: { solid: { alpha: 1.0, color: [0.0, 0.0, 0.0] } },
            width: 0.08,
          },
        ],
      },
    ],
    text: clean,
  });
}

export function buildJianyingDraft(spec = {}) {
  const draftName = String(spec.draftName || spec.name || 'AI_Drama_Timeline').trim() || 'AI_Drama_Timeline';
  const canvas = resolveCanvasConfig(spec);
  const portable = spec.portable !== false;
  const gapUs = Math.max(0, Math.round((Number(spec.gapSec) || 0) * 1e6));
  const visual = normalizeClips(spec.visual || spec.clips, 'video', 5);
  const audio = normalizeClips(spec.audio, 'audio', 5);
  const subtitles = resolveSubtitles(spec);

  const draftId = uuid();
  const nowUs = Date.now() * 1000;
  const nowSec = Math.floor(nowUs / 1e6);

  const videoMaterials = [];
  const audioMaterials = [];
  const textMaterials = [];
  const speedMaterials = [];
  const metaMaterials = [];
  const videoSegments = [];
  const audioSegments = [];
  const textSegments = [];

  let videoCursorUs = 0;
  for (let i = 0; i < visual.length; i += 1) {
    const clip = visual[i];
    const matId = uuid();
    const segId = uuid();
    const speedId = uuid();
    const sourceDurUs = toUs(clip.durationSec);
    const targetDurUs = Math.max(100000, Math.round(sourceDurUs / clip.speed));
    const startUs = clip.startSec !== null ? Math.max(0, Math.round(clip.startSec * 1e6)) : videoCursorUs;
    const targetFilename = `${String(i + 1).padStart(3, '0')}_${clip.filename.replace(/[^\w.\-\u4e00-\u9fff]+/g, '_')}`;
    const matPath = portable ? `${DRAFT_PATH_PLACEHOLDER}/media/${targetFilename}` : resolve(clip.path);
    const isPhoto = clip.type === 'image';

    videoMaterials.push({
      id: matId,
      unique_id: uuid(),
      type: isPhoto ? 'photo' : 'video',
      path: matPath,
      material_name: clip.title,
      width: clip.width || canvas.width,
      height: clip.height || canvas.height,
      duration: sourceDurUs,
      source_platform: 0,
      category_name: 'local',
      crop: {
        upper_left_x: 0.0, upper_left_y: 0.0,
        upper_right_x: 1.0, upper_right_y: 0.0,
        lower_left_x: 0.0, lower_left_y: 1.0,
        lower_right_x: 1.0, lower_right_y: 1.0,
      },
      crop_ratio: 'free',
      crop_scale: 1.0,
      extra_type_option: 0,
      has_audio: clip.hasAudio,
    });

    speedMaterials.push({ id: speedId, type: 'speed', mode: 0, speed: clip.speed, curve_speed: null });

    videoSegments.push({
      id: segId,
      material_id: matId,
      target_timerange: { start: startUs, duration: targetDurUs },
      source_timerange: { start: 0, duration: sourceDurUs },
      speed: clip.speed,
      volume: clip.volume,
      visible: true,
      reverse: false,
      render_index: 0,
      track_render_index: 0,
      enable_adjust: true,
      enable_color_curves: true,
      enable_color_wheels: true,
      enable_lut: true,
      clip: {
        alpha: 1.0,
        flip: { horizontal: false, vertical: false },
        rotation: 0.0,
        scale: { x: 1.0, y: 1.0 },
        transform: { x: 0.0, y: 0.0 },
      },
      extra_material_refs: [speedId],
    });

    metaMaterials.push({
      id: matId,
      metetype: isPhoto ? 'photo' : 'video',
      file_Path: portable ? `./media/${targetFilename}` : resolve(clip.path),
      extra_info: clip.title,
      duration: sourceDurUs,
      width: clip.width || canvas.width,
      height: clip.height || canvas.height,
      create_time: nowSec,
      import_time: nowSec,
      type: 0,
      _sourcePath: clip.path,
      _targetFilename: targetFilename,
    });

    videoCursorUs = Math.max(videoCursorUs, startUs + targetDurUs) + (i < visual.length - 1 ? gapUs : 0);
  }

  let audioCursorUs = 0;
  for (let j = 0; j < audio.length; j += 1) {
    const clip = audio[j];
    const matId = uuid();
    const segId = uuid();
    const speedId = uuid();
    const sourceDurUs = toUs(clip.durationSec);
    const targetDurUs = Math.max(100000, Math.round(sourceDurUs / clip.speed));
    const startUs = clip.startSec !== null ? Math.max(0, Math.round(clip.startSec * 1e6)) : audioCursorUs;
    const targetFilename = `A${String(j + 1).padStart(3, '0')}_${clip.filename.replace(/[^\w.\-\u4e00-\u9fff]+/g, '_')}`;
    const matPath = portable ? `${DRAFT_PATH_PLACEHOLDER}/media/${targetFilename}` : resolve(clip.path);

    audioMaterials.push({
      id: matId,
      type: 'extract_music',
      path: matPath,
      name: clip.title,
      duration: sourceDurUs,
      category_name: 'local',
      source_platform: 0,
    });

    speedMaterials.push({ id: speedId, type: 'speed', mode: 0, speed: clip.speed, curve_speed: null });

    audioSegments.push({
      id: segId,
      material_id: matId,
      target_timerange: { start: startUs, duration: targetDurUs },
      source_timerange: { start: 0, duration: sourceDurUs },
      speed: clip.speed,
      volume: clip.volume,
      visible: true,
      reverse: false,
      render_index: 0,
      track_render_index: 1,
      extra_material_refs: [speedId],
    });

    metaMaterials.push({
      id: matId,
      metetype: 'music',
      file_Path: portable ? `./media/${targetFilename}` : resolve(clip.path),
      extra_info: clip.title,
      duration: sourceDurUs,
      create_time: nowSec,
      import_time: nowSec,
      type: 0,
      _sourcePath: clip.path,
      _targetFilename: targetFilename,
    });

    audioCursorUs = Math.max(audioCursorUs, startUs + targetDurUs);
  }

  let subMaxUs = 0;
  for (const cue of subtitles) {
    const matId = uuid();
    const segId = uuid();
    textMaterials.push({
      id: matId,
      type: 'subtitle',
      content: buildTextMaterialContent(cue.text, Number(spec.subtitleFontSize) || 8),
      alignment: 1,
      global_alpha: 1.0,
      letter_spacing: 0.0,
      line_spacing: 0.02,
      recognize_type: 0,
      font_size: Number(spec.subtitleFontSize) || 8,
    });
    textSegments.push({
      id: segId,
      material_id: matId,
      target_timerange: { start: cue.startUs, duration: cue.durationUs },
      visible: true,
      render_index: 14000,
      track_render_index: 2,
      clip: {
        alpha: 1.0,
        flip: { horizontal: false, vertical: false },
        rotation: 0.0,
        scale: { x: 1.0, y: 1.0 },
        transform: { x: 0.0, y: -0.78 },
      },
      extra_material_refs: [],
    });
    subMaxUs = Math.max(subMaxUs, cue.startUs + cue.durationUs);
  }

  const totalUs = Math.max(videoCursorUs, audioCursorUs, subMaxUs);
  const tracks = [
    { id: uuid(), type: 'video', flag: 0, attribute: 0, segments: videoSegments },
  ];
  if (audioSegments.length) {
    tracks.push({ id: uuid(), type: 'audio', flag: 0, attribute: 0, segments: audioSegments });
  }
  if (textSegments.length) {
    tracks.push({ id: uuid(), type: 'text', flag: 0, attribute: 0, segments: textSegments });
  }

  const draftContent = {
    id: draftId,
    name: draftName,
    fps: canvas.fps,
    duration: totalUs,
    canvas_config: {
      width: canvas.width,
      height: canvas.height,
      ratio: canvas.ratio,
    },
    color_space: 0,
    version: 360000,
    new_version: '110.0.0',
    platform: {
      app_id: 3704,
      app_source: 'lv',
      os: process.platform === 'win32' ? 'windows' : 'mac',
    },
    materials: {
      videos: videoMaterials,
      audios: audioMaterials,
      texts: textMaterials,
      effects: [],
      filters: [],
      transitions: [],
      speeds: speedMaterials,
      canvases: [],
      stickers: [],
      sound_channel_mappings: [],
      material_animations: [],
      vocal_separations: [],
    },
    tracks,
  };

  const cleanMetaMaterials = metaMaterials.map(({ _sourcePath, _targetFilename, ...rest }) => rest);
  const draftMetaInfo = {
    draft_id: draftId,
    draft_name: draftName,
    draft_fold_path: '',
    tm_draft_create: nowUs,
    tm_draft_modified: nowUs,
    tm_duration: totalUs,
    draft_materials: [{ type: 0, value: cleanMetaMaterials }],
    draft_removable_storage_device: '',
  };

  return {
    draftId,
    draftName,
    canvas,
    portable,
    totalDurationSec: Math.round((totalUs / 1e6) * 1000) / 1000,
    counts: {
      videoClips: videoSegments.length,
      audioClips: audioSegments.length,
      subtitleCues: textSegments.length,
      tracks: tracks.length,
    },
    mediaCopies: metaMaterials.map(m => ({ sourcePath: m._sourcePath, targetFilename: m._targetFilename })),
    subtitles,
    draftContent,
    draftMetaInfo,
  };
}

export function buildFcpxml(spec = {}) {
  const draftName = String(spec.draftName || spec.name || 'AI_Drama_Timeline').trim() || 'AI_Drama_Timeline';
  const canvas = resolveCanvasConfig(spec);
  const visual = normalizeClips(spec.visual || spec.clips, 'video', 5);
  const audio = normalizeClips(spec.audio, 'audio', 5);
  const portable = spec.portable !== false;
  const formatName = `FFVideoFormat${canvas.height}p${canvas.fps}`;

  const visualEntries = [];
  let vFrames = 0;
  for (let i = 0; i < visual.length; i += 1) {
    const clip = visual[i];
    const durFrames = Math.max(1, Math.round(clip.durationSec * canvas.fps));
    const targetFilename = `${String(i + 1).padStart(3, '0')}_${clip.filename.replace(/[^\w.\-\u4e00-\u9fff]+/g, '_')}`;
    visualEntries.push({
      assetId: `r${i + 2}`,
      clip,
      src: portable ? `./media/${targetFilename}` : `file://${encodeURI(resolve(clip.path))}`,
      offsetFrames: vFrames,
      durFrames,
      attachedAudio: [],
    });
    vFrames += durFrames;
  }

  const audioEntries = [];
  let aFrames = 0;
  for (let j = 0; j < audio.length; j += 1) {
    const clip = audio[j];
    const durFrames = Math.max(1, Math.round(clip.durationSec * canvas.fps));
    const targetFilename = `A${String(j + 1).padStart(3, '0')}_${clip.filename.replace(/[^\w.\-\u4e00-\u9fff]+/g, '_')}`;
    const offsetFrames = clip.startSec !== null ? Math.max(0, Math.round(clip.startSec * canvas.fps)) : aFrames;
    audioEntries.push({
      assetId: `r${visual.length + j + 2}`,
      clip,
      src: portable ? `./media/${targetFilename}` : `file://${encodeURI(resolve(clip.path))}`,
      offsetFrames,
      durFrames,
    });
    aFrames = Math.max(aFrames, offsetFrames + durFrames);
  }

  if (visualEntries.length) {
    for (const a of audioEntries) {
      let parent = visualEntries[visualEntries.length - 1];
      for (const v of visualEntries) {
        if (a.offsetFrames >= v.offsetFrames && a.offsetFrames < v.offsetFrames + v.durFrames) {
          parent = v;
          break;
        }
      }
      parent.attachedAudio.push(a);
    }
  }

  const totalFrames = Math.max(vFrames, aFrames, 0);
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE fcpxml>',
    '<fcpxml version="1.9">',
    '  <resources>',
    `    <format id="r1" name="${escXml(formatName)}" frameDuration="1/${canvas.fps}s" width="${canvas.width}" height="${canvas.height}" colorSpace="1-1-1 (Rec. 709)"/>`,
  ];
  for (const v of visualEntries) {
    const hasAudio = v.clip.type === 'image' ? '0' : (v.clip.hasAudio ? '1' : '0');
    lines.push(`    <asset id="${v.assetId}" name="${escXml(v.clip.title)}" uid="${uuid()}" src="${escXml(v.src)}" start="0s" duration="${formatRationalTime(v.durFrames, canvas.fps)}" hasVideo="1" hasAudio="${hasAudio}" format="r1">`);
    lines.push(`      <media-rep kind="original-media" src="${escXml(v.src)}"/>`);
    lines.push('    </asset>');
  }
  for (const a of audioEntries) {
    lines.push(`    <asset id="${a.assetId}" name="${escXml(a.clip.title)}" uid="${uuid()}" src="${escXml(a.src)}" start="0s" duration="${formatRationalTime(a.durFrames, canvas.fps)}" hasVideo="0" hasAudio="1" audioSources="1" audioChannels="2" audioRate="48000">`);
    lines.push(`      <media-rep kind="original-media" src="${escXml(a.src)}"/>`);
    lines.push('    </asset>');
  }
  lines.push('  </resources>');
  lines.push('  <library>');
  lines.push('    <event name="Jianying Draft MCP">');
  lines.push(`      <project name="${escXml(draftName)}">`);
  lines.push(`        <sequence format="r1" duration="${formatRationalTime(totalFrames, canvas.fps)}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">`);
  lines.push('          <spine>');
  for (const v of visualEntries) {
    const dur = formatRationalTime(v.durFrames, canvas.fps);
    const off = formatRationalTime(v.offsetFrames, canvas.fps);
    if (v.attachedAudio.length) {
      lines.push(`            <asset-clip ref="${v.assetId}" offset="${off}" name="${escXml(v.clip.title)}" start="0s" duration="${dur}" format="r1" tcFormat="NDF">`);
      for (const a of v.attachedAudio) {
        const rel = a.offsetFrames - v.offsetFrames;
        lines.push(`              <asset-clip ref="${a.assetId}" lane="-1" offset="${formatRationalTime(rel, canvas.fps)}" name="${escXml(a.clip.title)}" start="0s" duration="${formatRationalTime(a.durFrames, canvas.fps)}" role="dialogue"/>`);
      }
      lines.push('            </asset-clip>');
    } else {
      lines.push(`            <asset-clip ref="${v.assetId}" offset="${off}" name="${escXml(v.clip.title)}" start="0s" duration="${dur}" format="r1" tcFormat="NDF"/>`);
    }
  }
  lines.push('          </spine>');
  lines.push('        </sequence>');
  lines.push('      </project>');
  lines.push('    </event>');
  lines.push('  </library>');
  lines.push('</fcpxml>');
  return lines.join('\n') + '\n';
}

export function buildEdl(spec = {}) {
  const draftName = String(spec.draftName || spec.name || 'AI_DRAMA').replace(/[^\w\- ]+/g, '').slice(0, 64) || 'AI_DRAMA';
  const canvas = resolveCanvasConfig(spec);
  const visual = normalizeClips(spec.visual || spec.clips, 'video', 5);
  const audio = normalizeClips(spec.audio, 'audio', 5);
  const lines = [`TITLE: ${draftName}`, 'FCM: NON-DROP FRAME', ''];
  let idx = 1;
  let vFrames = 0;
  for (const clip of visual) {
    const dur = Math.max(1, Math.round(clip.durationSec * canvas.fps));
    lines.push(`${String(idx).padStart(3, '0')}  JY${String(idx).padStart(3, '0')}    V     C        ${formatSmpte(0, canvas.fps)} ${formatSmpte(dur, canvas.fps)} ${formatSmpte(vFrames, canvas.fps)} ${formatSmpte(vFrames + dur, canvas.fps)}`);
    lines.push(`* FROM CLIP NAME: ${clip.title}`);
    lines.push('');
    vFrames += dur;
    idx += 1;
  }
  let aFrames = 0;
  for (const clip of audio) {
    const dur = Math.max(1, Math.round(clip.durationSec * canvas.fps));
    const start = clip.startSec !== null ? Math.max(0, Math.round(clip.startSec * canvas.fps)) : aFrames;
    lines.push(`${String(idx).padStart(3, '0')}  JA${String(idx).padStart(3, '0')}    A     C        ${formatSmpte(0, canvas.fps)} ${formatSmpte(dur, canvas.fps)} ${formatSmpte(start, canvas.fps)} ${formatSmpte(start + dur, canvas.fps)}`);
    lines.push(`* FROM CLIP NAME: ${clip.title}`);
    lines.push('');
    aFrames = Math.max(aFrames, start + dur);
    idx += 1;
  }
  return lines.join('\n');
}

export function writeDraftBundle(spec, outDir, { copyMedia = false } = {}) {
  const targetDir = resolve(outDir);
  mkdirSync(targetDir, { recursive: true });
  const bundle = buildJianyingDraft(spec);
  const fcpxml = buildFcpxml(spec);
  const edl = buildEdl(spec);

  writeFileSync(join(targetDir, 'draft_content.json'), JSON.stringify(bundle.draftContent, null, 2), 'utf8');
  writeFileSync(join(targetDir, 'draft_meta_info.json'), JSON.stringify(bundle.draftMetaInfo, null, 2), 'utf8');
  writeFileSync(join(targetDir, 'timeline_davinci_premiere.fcpxml'), fcpxml, 'utf8');
  writeFileSync(join(targetDir, 'timeline.edl'), edl, 'utf8');

  if (bundle.subtitles.length) {
    writeFileSync(join(targetDir, 'subtitles.srt'), formatSrt(bundle.subtitles), 'utf8');
  }

  let copiedCount = 0;
  const skippedCopies = [];
  if (copyMedia && bundle.mediaCopies.length) {
    const mediaDir = join(targetDir, 'media');
    mkdirSync(mediaDir, { recursive: true });
    for (const item of bundle.mediaCopies) {
      if (item.sourcePath && existsSync(item.sourcePath)) {
        copyFileSync(item.sourcePath, join(mediaDir, item.targetFilename));
        copiedCount += 1;
      } else {
        skippedCopies.push(item.sourcePath);
      }
    }
  }

  const readme = [
    `# ${bundle.draftName}`,
    '',
    'Generated by jianying-capcut-draft-mcp (https://github.com/imzyw/jianying-capcut-draft-mcp)',
    '',
    '## 剪映专业版 5.x/6.x / CapCut Desktop 导入步骤',
    '1. 复制整个草稿文件夹到剪映草稿目录：',
    '   - macOS: ~/Movies/JianyingPro/User Data/Projects/com.lveditor.draft/',
    '   - Windows: %LOCALAPPDATA%\\JianyingPro\\User Data\\Projects\\com.lveditor.draft\\',
    '2. 重启剪映专业版，首页即可直接打开该多轨工程（含视频轨、音轨与 SRT 字幕轨）。',
    '',
    '## DaVinci Resolve / Adobe Premiere Pro / Final Cut Pro 导入步骤',
    '- File -> Import -> Timeline -> 选择 timeline_davinci_premiere.fcpxml（或 timeline.edl）。',
    '',
  ].join('\n');
  writeFileSync(join(targetDir, 'README.txt'), readme, 'utf8');

  return {
    outputDir: targetDir,
    draftId: bundle.draftId,
    draftName: bundle.draftName,
    canvas: bundle.canvas,
    totalDurationSec: bundle.totalDurationSec,
    counts: bundle.counts,
    copiedMediaCount: copiedCount,
    skippedCopies,
    files: [
      'draft_content.json',
      'draft_meta_info.json',
      'timeline_davinci_premiere.fcpxml',
      'timeline.edl',
      ...(bundle.subtitles.length ? ['subtitles.srt'] : []),
      'README.txt',
    ],
  };
}

export function validateDraftDir(draftDir) {
  const dir = resolve(draftDir);
  const issues = [];
  const warnings = [];
  const contentPath = join(dir, 'draft_content.json');
  const metaPath = join(dir, 'draft_meta_info.json');

  if (!existsSync(contentPath)) {
    return { valid: false, draftDir: dir, issues: ['缺少 draft_content.json'], warnings };
  }
  let content;
  try {
    content = JSON.parse(readFileSync(contentPath, 'utf8'));
  } catch (err) {
    return { valid: false, draftDir: dir, issues: [`draft_content.json 解析失败：${err.message}`], warnings };
  }
  if (!existsSync(metaPath)) {
    warnings.push('缺少 draft_meta_info.json（部分剪映版本可能无法在首页列表显示草稿名称）');
  } else {
    try {
      JSON.parse(readFileSync(metaPath, 'utf8'));
    } catch (err) {
      issues.push(`draft_meta_info.json 解析失败：${err.message}`);
    }
  }

  const tracks = Array.isArray(content.tracks) ? content.tracks : [];
  if (!tracks.length) issues.push('tracks 为空，未包含任何时间轴轨道');

  const matIds = new Set([
    ...(content.materials?.videos || []).map(m => m.id),
    ...(content.materials?.audios || []).map(m => m.id),
    ...(content.materials?.texts || []).map(m => m.id),
  ]);

  let totalSegments = 0;
  for (const track of tracks) {
    const segs = [...(track.segments || [])].sort((a, b) => (a.target_timerange?.start || 0) - (b.target_timerange?.start || 0));
    totalSegments += segs.length;
    let prevEnd = 0;
    for (const seg of segs) {
      if (seg.material_id && !matIds.has(seg.material_id)) {
        issues.push(`轨道 ${track.type} 片段 ${seg.id} 引用了不存在的 material_id: ${seg.material_id}`);
      }
      const start = seg.target_timerange?.start ?? 0;
      const dur = seg.target_timerange?.duration ?? 0;
      if (dur <= 0) issues.push(`轨道 ${track.type} 片段 ${seg.id} 时长无效 (${dur})`);
      if (track.type !== 'text' && start < prevEnd) {
        issues.push(`轨道 ${track.type} 存在片段时间重叠：${start} < ${prevEnd}`);
      }
      prevEnd = Math.max(prevEnd, start + dur);
    }
  }

  const missingMedia = [];
  for (const m of [...(content.materials?.videos || []), ...(content.materials?.audios || [])]) {
    if (!m.path) continue;
    const resolved = m.path.startsWith(DRAFT_PATH_PLACEHOLDER)
      ? join(dir, m.path.slice(DRAFT_PATH_PLACEHOLDER.length + 1))
      : m.path;
    if (!existsSync(resolved)) missingMedia.push(m.path);
  }
  if (missingMedia.length) {
    warnings.push(`有 ${missingMedia.length} 个素材文件尚未落盘到草稿 media 目录（如使用远程或占位路径属正常）`);
  }

  return {
    valid: issues.length === 0,
    draftDir: dir,
    draftName: content.name || '',
    fps: content.fps || 30,
    canvas: content.canvas_config || null,
    durationSec: Math.round(((content.duration || 0) / 1e6) * 1000) / 1000,
    trackCount: tracks.length,
    segmentCount: totalSegments,
    missingMediaCount: missingMedia.length,
    issues,
    warnings,
  };
}
