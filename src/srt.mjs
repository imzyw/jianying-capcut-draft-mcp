function parseTimestampUs(raw) {
  const m = /^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/.exec(String(raw || '').trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  const ss = Number(m[3]);
  const ms = Number(m[4].padEnd(3, '0'));
  return ((hh * 3600 + mm * 60 + ss) * 1000 + ms) * 1000;
}

export function formatTimestampSrt(us) {
  const totalMs = Math.max(0, Math.round(Number(us || 0) / 1000));
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const ss = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const mm = totalMin % 60;
  const hh = Math.floor(totalMin / 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function parseSrt(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!text) return [];
  const blocks = text.split(/\n{2,}/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    let timeLineIdx = lines.findIndex(l => l.includes('-->'));
    if (timeLineIdx === -1) continue;
    const parts = lines[timeLineIdx].split('-->').map(s => s.trim().split(/\s+/)[0]);
    if (parts.length < 2) continue;
    const startUs = parseTimestampUs(parts[0]);
    const endUs = parseTimestampUs(parts[1]);
    if (startUs === null || endUs === null || endUs <= startUs) continue;
    const body = lines
      .slice(timeLineIdx + 1)
      .join('\n')
      .replace(/<\/?[^>]+>/g, '')
      .trim();
    if (!body) continue;
    cues.push({
      index: cues.length + 1,
      startUs,
      endUs,
      durationUs: endUs - startUs,
      startSec: Math.round((startUs / 1e6) * 1000) / 1000,
      endSec: Math.round((endUs / 1e6) * 1000) / 1000,
      text: body,
    });
  }
  return cues.sort((a, b) => a.startUs - b.startUs).map((cue, idx) => ({ ...cue, index: idx + 1 }));
}

export function formatSrt(cues) {
  return (cues || [])
    .map((cue, idx) => {
      const startUs = cue.startUs ?? Math.round((cue.startSec || 0) * 1e6);
      const endUs = cue.endUs ?? (startUs + Math.round((cue.durationSec || 2) * 1e6));
      return `${idx + 1}\n${formatTimestampSrt(startUs)} --> ${formatTimestampSrt(endUs)}\n${String(cue.text || '').trim()}`;
    })
    .filter(Boolean)
    .join('\n\n') + ((cues && cues.length) ? '\n' : '');
}
