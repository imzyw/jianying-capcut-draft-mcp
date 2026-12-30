#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { scanMediaFolder } from '../src/probe.mjs';
import { buildFcpxml, buildEdl, writeDraftBundle, validateDraftDir, RATIO_PRESETS } from '../src/exporters.mjs';
import { estimateDramaBudget } from '../src/ywave-helper.mjs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const HELP = `jianying-capcut-draft-mcp v${pkg.version} (CLI + MCP Server)
零依赖本地剪映专业版 5.x/6.x 草稿、达芬奇 FCPXML v1.9 与 EDL 批量组装工具

用法：
  jy-draft scan <media-folder> [--no-ffprobe] [--json]
  jy-draft build --input <folder|manifest.json> --out <draft-dir> [options]
  jy-draft validate <draft-dir> [--json]
  jy-draft budget [--shots 20] [--avg-sec 20] [--resolution 1080p] [--currency CNY|USD] [--json]
  jy-draft-mcp   启动 stdio MCP Server（供 Claude Code / Cursor / Codex / Cline 调用）

build 常用参数：
  --name <title>       草稿名称（默认 AI_Drama_Timeline）
  --ratio <preset>     画布比例：${Object.keys(RATIO_PRESETS).join(' | ')}（默认自动检测或 9:16）
  --fps <n>            帧率（默认 30）
  --srt <path>         指定外部 .srt 字幕文件自动挂载为字幕轨道
  --copy-media         将本地素材复制到草稿 media/ 目录（便携打包）
  --absolute-paths     直接使用本机绝对路径而不使用草稿占位路径
  --no-ffprobe         跳过 ffprobe 探测，按默认秒数快速组装
  --json               输出结构化 JSON`;

function parseFlags(args) {
  const flags = { _: [] };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      if (['json', 'copy-media', 'absolute-paths', 'no-ffprobe', 'recursive', 'help', 'version'].includes(key)) {
        flags[key] = true;
      } else {
        flags[key] = args[++i];
      }
    } else {
      flags._.push(a);
    }
  }
  return flags;
}

function loadSpecFromInput(inputPath, flags) {
  const abs = resolve(inputPath);
  const useFfprobe = !flags['no-ffprobe'];
  let spec = {};
  if (abs.toLowerCase().endsWith('.json')) {
    spec = JSON.parse(readFileSync(abs, 'utf8'));
  } else {
    const scanned = scanMediaFolder(abs, { useFfprobe, recursive: Boolean(flags.recursive) });
    spec = {
      draftName: flags.name || abs.split(/[\\/]/).pop(),
      visual: scanned.visual,
      audio: scanned.audio,
    };
    if (!flags.srt && scanned.subtitles.length) {
      spec.srtText = readFileSync(scanned.subtitles[0].path, 'utf8');
    }
  }
  if (flags.name) spec.draftName = flags.name;
  if (flags.ratio) spec.ratio = flags.ratio;
  if (flags.fps) spec.fps = Number(flags.fps);
  if (flags.srt) spec.srtText = readFileSync(resolve(flags.srt), 'utf8');
  if (flags['absolute-paths']) spec.portable = false;
  return spec;
}

async function main(argv) {
  if (!argv.length || argv.includes('--help') || argv.includes('-h')) {
    console.log(HELP);
    return;
  }
  if (argv.includes('--version') || argv.includes('-v')) {
    console.log(pkg.version);
    return;
  }
  const [cmd, ...rest] = argv;
  const flags = parseFlags(rest);

  try {
    if (cmd === 'scan') {
      const dir = flags._[0];
      if (!dir) throw new Error('请指定待扫描的素材目录，例如：jy-draft scan ./clips');
      const res = scanMediaFolder(dir, { useFfprobe: !flags['no-ffprobe'], recursive: Boolean(flags.recursive) });
      if (flags.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`目录：${res.folder}（ffprobe：${res.ffprobeAvailable ? '可用' : '未安装，已用默认时长'}）`);
        console.log(`视频/图片：${res.counts.visual} ｜ 音频：${res.counts.audio} ｜ SRT 字幕：${res.counts.subtitles}`);
        for (const v of res.visual) console.log(`  [V] ${v.filename} | ${v.durationSec}s | ${v.width || '?'}x${v.height || '?'}`);
        for (const a of res.audio) console.log(`  [A] ${a.filename} | ${a.durationSec}s`);
        for (const s of res.subtitles) console.log(`  [S] ${s.filename}`);
      }
      return;
    }

    if (cmd === 'build') {
      const input = flags.input || flags._[0];
      const out = flags.out || flags._[1];
      if (!input || !out) throw new Error('请同时提供 --input <目录或清单JSON> 和 --out <输出草稿目录>');
      const spec = loadSpecFromInput(input, flags);
      const res = writeDraftBundle(spec, out, { copyMedia: Boolean(flags['copy-media']) });
      if (flags.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`✅ 剪映草稿与多端工程已生成：${res.outputDir}`);
        console.log(`   名称：${res.draftName} | 画布：${res.canvas.width}x${res.canvas.height} @ ${res.canvas.fps}fps | 总时长：${res.totalDurationSec}s`);
        console.log(`   轨道：视频 ${res.counts.videoClips} 段 · 音频 ${res.counts.audioClips} 段 · 字幕 ${res.counts.subtitleCues} 条`);
        console.log(`   产物：${res.files.join(', ')}`);
      }
      return;
    }

    if (cmd === 'validate') {
      const dir = flags._[0];
      if (!dir) throw new Error('请指定要校验的剪映草稿目录');
      const report = validateDraftDir(dir);
      if (flags.json) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        console.log(`${report.valid ? '✅ 草稿校验通过' : '❌ 草稿存在问题'}：${report.draftDir}`);
        console.log(`   名称：${report.draftName} | 轨道：${report.trackCount} | 片段：${report.segmentCount} | 总时长：${report.durationSec}s`);
        for (const e of report.issues) console.log(`   [错误] ${e}`);
        for (const w of report.warnings) console.log(`   [提示] ${w}`);
      }
      if (!report.valid) process.exitCode = 1;
      return;
    }

    if (cmd === 'budget') {
      const res = estimateDramaBudget({
        shots: flags.shots,
        avgSec: flags['avg-sec'],
        resolution: flags.resolution,
        retryFactor: flags['retry-factor'],
        currency: flags.currency,
        storyboardImages: flags.images,
      });
      if (flags.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        const sym = res.currency === 'USD' ? '$' : '¥';
        console.log(`AI 漫剧/短视频成本对比（${res.snapshotDate}｜${res.input.shots} 镜 × ${res.input.avgSec}s = ${res.input.totalSeconds}s，含 ${res.input.retryFactor}x 重试系数）`);
        console.log(`按秒官转基线（仅视频）：约 ${sym}${res.meteredBaselineVideoOnly}`);
        for (const o of res.options) {
          console.log(`  • ${o.name} => 单条 ${sym}${o.unitPrice}（折合 ${sym}${o.effectivePerSec}/s）｜总计 ${sym}${o.grandTotalWithImages}（省 ${o.savingsVsMeteredPct}%）`);
        }
        console.log(`实时价目：${res.livePricingUrl}`);
      }
      return;
    }

    if (cmd === 'fcpxml') {
      const input = flags.input || flags._[0];
      if (!input) throw new Error('请指定输入目录或清单 JSON');
      console.log(buildFcpxml(loadSpecFromInput(input, flags)));
      return;
    }

    if (cmd === 'edl') {
      const input = flags.input || flags._[0];
      if (!input) throw new Error('请指定输入目录或清单 JSON');
      console.log(buildEdl(loadSpecFromInput(input, flags)));
      return;
    }

    throw new Error(`未知子命令：${cmd}`);
  } catch (err) {
    console.error(`错误：${err.message}`);
    process.exitCode = 2;
  }
}

await main(process.argv.slice(2));
