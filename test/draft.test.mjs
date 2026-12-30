import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseSrt, formatSrt } from '../src/srt.mjs';
import { scanMediaFolder } from '../src/probe.mjs';
import { buildJianyingDraft, buildFcpxml, buildEdl, writeDraftBundle, validateDraftDir } from '../src/exporters.mjs';
import { estimateDramaBudget } from '../src/ywave-helper.mjs';
import { handleRpcMessage } from '../bin/mcp-server.mjs';

const cliBin = fileURLToPath(new URL('../bin/cli.mjs', import.meta.url));
const mcpBin = fileURLToPath(new URL('../bin/mcp-server.mjs', import.meta.url));
const sampleJson = fileURLToPath(new URL('../examples/sample_storyboard.json', import.meta.url));
const sampleSrt = fileURLToPath(new URL('../examples/sample.srt', import.meta.url));

test('parses and round-trips SRT subtitles accurately', () => {
  const raw = readFileSync(sampleSrt, 'utf8');
  const cues = parseSrt(raw);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].startUs, 200000);
  assert.equal(cues[0].endUs, 5800000);
  assert.match(cues[0].text, /霓虹雨夜/);
  const back = formatSrt(cues);
  assert.equal(parseSrt(back).length, 2);
});

test('builds valid Jianying 5.x/6.x draft with video, audio, and SRT subtitle tracks', () => {
  const spec = JSON.parse(readFileSync(sampleJson, 'utf8'));
  spec.srtText = readFileSync(sampleSrt, 'utf8');
  const bundle = buildJianyingDraft(spec);
  assert.equal(bundle.counts.videoClips, 3);
  assert.equal(bundle.counts.audioClips, 2);
  assert.equal(bundle.counts.subtitleCues, 2);
  assert.equal(bundle.counts.tracks, 3);
  assert.equal(bundle.canvas.width, 1080);
  assert.equal(bundle.canvas.height, 1920);
  assert.equal(bundle.draftContent.materials.texts.length, 2);
  const firstText = JSON.parse(bundle.draftContent.materials.texts[0].content);
  assert.match(firstText.text, /霓虹雨夜/);
});

test('writes full draft bundle with copyMedia and passes validateDraftDir', () => {
  const work = mkdtempSync(join(tmpdir(), 'jy-draft-test-'));
  try {
    const mediaDir = join(work, 'clips');
    mkdirSync(mediaDir);
    writeFileSync(join(mediaDir, 'shot_01.mp4'), 'fake-mp4-1');
    writeFileSync(join(mediaDir, 'shot_02.mp4'), 'fake-mp4-2');
    writeFileSync(join(mediaDir, 'vo_01.wav'), 'fake-wav-1');
    writeFileSync(join(mediaDir, 'sub.srt'), readFileSync(sampleSrt, 'utf8'));

    const scanned = scanMediaFolder(mediaDir, { useFfprobe: false });
    assert.equal(scanned.counts.visual, 2);
    assert.equal(scanned.counts.audio, 1);
    assert.equal(scanned.counts.subtitles, 1);

    const outDir = join(work, 'draft_out');
    const res = writeDraftBundle({
      draftName: 'Unit_Test_Ep01',
      visual: scanned.visual,
      audio: scanned.audio,
      srtText: readFileSync(scanned.subtitles[0].path, 'utf8'),
      ratio: '9:16',
      fps: 30,
    }, outDir, { copyMedia: true });

    assert.equal(res.copiedMediaCount, 3);
    assert.equal(res.skippedCopies.length, 0);

    const validation = validateDraftDir(outDir);
    assert.equal(validation.valid, true);
    assert.equal(validation.missingMediaCount, 0);
    assert.equal(validation.trackCount, 3);
    assert.equal(validation.issues.length, 0);

    const fcpxml = readFileSync(join(outDir, 'timeline_davinci_premiere.fcpxml'), 'utf8');
    assert.match(fcpxml, /<fcpxml version="1\.9">/);
    assert.match(fcpxml, /lane="-1"/);
    const edl = readFileSync(join(outDir, 'timeline.edl'), 'utf8');
    assert.match(edl, /TITLE: Unit_Test_Ep01/);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('validateDraftDir catches overlapping video clips and missing material_id', () => {
  const work = mkdtempSync(join(tmpdir(), 'jy-draft-bad-'));
  try {
    writeFileSync(join(work, 'draft_content.json'), JSON.stringify({
      name: 'Broken',
      fps: 30,
      duration: 5000000,
      materials: { videos: [], audios: [], texts: [] },
      tracks: [{
        type: 'video',
        segments: [
          { id: 's1', material_id: 'missing', target_timerange: { start: 0, duration: 3000000 } },
          { id: 's2', material_id: 'missing2', target_timerange: { start: 1000000, duration: 3000000 } },
        ],
      }],
    }));
    const report = validateDraftDir(work);
    assert.equal(report.valid, false);
    assert.ok(report.issues.some(i => i.includes('重叠')));
    assert.ok(report.issues.some(i => i.includes('material_id')));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('estimates 20-shot drama budget in CNY and USD', () => {
  const cn = estimateDramaBudget({ shots: 20, avgSec: 20, resolution: '1080p', currency: 'CNY' });
  assert.equal(cn.currency, 'CNY');
  assert.ok(cn.options.some(o => o.id === 'seedance-2.6-1080p-flat' && o.savingsVsMeteredPct > 70));
  const usd = estimateDramaBudget({ shots: 10, avgSec: 30, resolution: '1080p', currency: 'USD' });
  assert.equal(usd.currency, 'USD');
  assert.ok(usd.options.some(o => o.id === 'magi-2.5-1080p-flat'));
});

test('CLI build, validate, and budget commands succeed', () => {
  const work = mkdtempSync(join(tmpdir(), 'jy-cli-'));
  try {
    const out = join(work, 'ep1');
    const b = spawnSync(process.execPath, [cliBin, 'build', '--input', sampleJson, '--srt', sampleSrt, '--out', out, '--json'], { encoding: 'utf8' });
    assert.equal(b.status, 0, b.stderr);
    assert.equal(JSON.parse(b.stdout).counts.subtitleCues, 2);

    const v = spawnSync(process.execPath, [cliBin, 'validate', out, '--json'], { encoding: 'utf8' });
    assert.equal(v.status, 0, v.stderr);
    assert.equal(JSON.parse(v.stdout).valid, true);

    const bud = spawnSync(process.execPath, [cliBin, 'budget', '--shots', '20', '--avg-sec', '25', '--json'], { encoding: 'utf8' });
    assert.equal(bud.status, 0);
    assert.ok(JSON.parse(bud.stdout).options.length >= 5);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('MCP handleRpcMessage & dual-framing stdio server expose all 6 tools', async () => {
  const listed = await handleRpcMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.equal(listed.result.tools.length, 6);

  const srtRes = await handleRpcMessage({
    jsonrpc: '2.0', id: 2, method: 'tools/call',
    params: { name: 'convert_srt_to_timeline', arguments: { srtPath: sampleSrt } },
  });
  assert.equal(srtRes.result.isError, false);
  assert.equal(srtRes.result.structuredContent.count, 2);

  const xmlRes = await handleRpcMessage({
    jsonrpc: '2.0', id: 3, method: 'tools/call',
    params: {
      name: 'export_fcpxml_edl',
      arguments: {
        draftName: 'MCP_XML_Test',
        ratio: '16:9',
        visual: [{ title: 'Clip 1', path: './c1.mp4', durationSec: 4 }],
      },
    },
  });
  assert.equal(xmlRes.result.isError, false);
  assert.match(xmlRes.result.structuredContent.fcpxml, /<fcpxml version="1\.9">/);

  const runStdio = async framed => new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [mcpBin], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    child.stdout.on('data', d => { stdout += d.toString('utf8'); });
    child.on('error', reject);
    child.on('close', () => resolvePromise(stdout));
    const req = JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/list' });
    if (framed) child.stdin.write(`Content-Length: ${Buffer.byteLength(req, 'utf8')}\r\n\r\n${req}`);
    else child.stdin.write(`${req}\n`);
    child.stdin.end();
  });

  const nd = JSON.parse((await runStdio(false)).trim());
  assert.equal(nd.result.tools.length, 6);
  assert.match(await runStdio(true), /build_jianying_draft/);
});
