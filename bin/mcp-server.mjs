#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanMediaFolder } from '../src/probe.mjs';
import { parseSrt } from '../src/srt.mjs';
import { buildFcpxml, buildEdl, writeDraftBundle, validateDraftDir, RATIO_PRESETS } from '../src/exporters.mjs';
import { estimateDramaBudget } from '../src/ywave-helper.mjs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const SERVER_INFO = {
  name: 'jianying-capcut-draft-mcp',
  version: pkg.version,
};

const TOOLS = [
  {
    name: 'scan_media_folder',
    description: '扫描本地素材目录（自动按自然数字排序），识别视频、图片、配音与 SRT 字幕，并在安装 ffprobe 时提取真实时长、分辨率与帧率。',
    inputSchema: {
      type: 'object',
      properties: {
        folderPath: { type: 'string', description: '待扫描的本地绝对或相对目录路径。' },
        useFfprobe: { type: 'boolean', description: '是否调用本机 ffprobe 读取真实媒体时长（默认 true）。' },
        recursive: { type: 'boolean', description: '是否递归扫描子目录（默认 false）。' },
      },
      required: ['folderPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'build_jianying_draft',
    description: '将本地素材目录或分镜清单一键组装为可直接双击打开的剪映专业版 5.x/6.x（CapCut Desktop）多轨草稿包（draft_content.json + draft_meta_info.json + 视频/音频/SRT 字幕轨），并同步生成达芬奇/PR 通用 .fcpxml 与 .edl 工程。',
    inputSchema: {
      type: 'object',
      properties: {
        outputDir: { type: 'string', description: '草稿输出目录路径。' },
        draftName: { type: 'string', description: '草稿名称（例如 Ep01_AI_Drama）。' },
        inputFolder: { type: 'string', description: '可选：自动扫描本地素材目录作为输入。' },
        visual: {
          type: 'array',
          description: '可选：手动指定视频/图片片段数组（每项支持 path, title, type, durationSec, width, height, startSec, speed, volume）。',
          items: { type: 'object' },
        },
        audio: {
          type: 'array',
          description: '可选：手动指定配音/BGM 片段数组（每项支持 path, title, durationSec, startSec, volume）。',
          items: { type: 'object' },
        },
        srtPath: { type: 'string', description: '可选：外部 .srt 字幕文件路径。' },
        srtText: { type: 'string', description: '可选：直接传入原始 SRT 字幕文本。' },
        ratio: { type: 'string', enum: Object.keys(RATIO_PRESETS), description: '画布比例预设：9:16 | 16:9 | 1:1 | 3:4 | 4:3。' },
        fps: { type: 'number', description: '帧率（默认 30）。' },
        gapSec: { type: 'number', description: '镜头之间留白秒数（默认 0）。' },
        copyMedia: { type: 'boolean', description: '是否将本地素材复制到草稿 media/ 目录（默认 false）。' },
        portable: { type: 'boolean', description: '是否使用剪映便携占位路径（默认 true；false 则写绝对路径）。' },
      },
      required: ['outputDir'],
      additionalProperties: false,
    },
  },
  {
    name: 'convert_srt_to_timeline',
    description: '解析 SRT 字幕文本或 .srt 文件为微秒级精确时间轴数组，校验时间范围并统计总句数与时长。',
    inputSchema: {
      type: 'object',
      properties: {
        srtPath: { type: 'string', description: '本地 .srt 文件路径。' },
        srtText: { type: 'string', description: '原始 SRT 文本内容。' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'validate_jianying_draft',
    description: '体检一个已生成的剪映/CapCut 草稿目录：检查 JSON 结构、material_id 引用完整性、片段时间重叠与缺失素材路径。',
    inputSchema: {
      type: 'object',
      properties: {
        draftDir: { type: 'string', description: '待校验的剪映草稿文件夹路径。' },
      },
      required: ['draftDir'],
      additionalProperties: false,
    },
  },
  {
    name: 'export_fcpxml_edl',
    description: '根据分镜片段数组直接生成 Final Cut Pro XML v1.9（DaVinci Resolve / Premiere / FCP 通用）与 CMX 3600 EDL 文本，无需落盘。',
    inputSchema: {
      type: 'object',
      properties: {
        draftName: { type: 'string', description: '工程标题。' },
        ratio: { type: 'string', enum: Object.keys(RATIO_PRESETS), description: '画布比例预设。' },
        fps: { type: 'number', description: '帧率（默认 30）。' },
        visual: { type: 'array', items: { type: 'object' }, description: '视频/图片片段数组。' },
        audio: { type: 'array', items: { type: 'object' }, description: '配音/BGM 片段数组。' },
      },
      required: ['visual'],
      additionalProperties: false,
    },
  },
  {
    name: 'estimate_drama_budget',
    description: '测算一部多镜头 AI 漫剧/短视频在不同模型（Seedance 2.6 稳池 / MAGI 2.5 / HappyWan 45s / 2.6 Flash 等）下的满血一口价折合单秒成本与对比按秒官转的省钱比例（支持 CNY / USD）。',
    inputSchema: {
      type: 'object',
      properties: {
        shots: { type: 'number', description: '总镜头数（默认 20）。' },
        avgSec: { type: 'number', description: '单镜平均秒数（4–45，默认 20）。' },
        resolution: { type: 'string', enum: ['480p', '720p', '1080p'], description: '目标清晰度（默认 1080p）。' },
        retryFactor: { type: 'number', description: '抽卡重试冗余系数（默认 1.25）。' },
        currency: { type: 'string', enum: ['CNY', 'USD'], description: '币种：CNY 或 USD（默认 CNY）。' },
        storyboardImages: { type: 'number', description: '配套分镜/定妆图张数（默认 40）。' },
      },
      additionalProperties: false,
    },
  },
];

async function callTool(name, args = {}) {
  switch (name) {
    case 'scan_media_folder': {
      const res = scanMediaFolder(args.folderPath, {
        useFfprobe: args.useFfprobe !== false,
        recursive: Boolean(args.recursive),
      });
      return { text: JSON.stringify(res, null, 2), structured: res };
    }
    case 'build_jianying_draft': {
      const spec = {
        draftName: args.draftName || 'AI_Drama_Timeline',
        ratio: args.ratio,
        fps: args.fps,
        gapSec: args.gapSec,
        portable: args.portable !== false,
        visual: Array.isArray(args.visual) ? args.visual : [],
        audio: Array.isArray(args.audio) ? args.audio : [],
        srtText: args.srtText || '',
      };
      if (args.inputFolder) {
        const scanned = scanMediaFolder(args.inputFolder, { useFfprobe: true });
        if (!spec.visual.length) spec.visual = scanned.visual;
        if (!spec.audio.length) spec.audio = scanned.audio;
        if (!spec.srtText && !args.srtPath && scanned.subtitles.length) {
          spec.srtText = readFileSync(scanned.subtitles[0].path, 'utf8');
        }
      }
      if (args.srtPath) {
        spec.srtText = readFileSync(resolve(args.srtPath), 'utf8');
      }
      if (!spec.visual.length && !spec.audio.length && !spec.srtText) {
        throw new Error('请至少提供 inputFolder、visual、audio 或 srtText 中的一项素材输入');
      }
      const res = writeDraftBundle(spec, args.outputDir, { copyMedia: Boolean(args.copyMedia) });
      res.upstreamCanvasWorkflow = {
        note: 'Need batch AI video rendering + 16-tool Hosted Canvas MCP (stable 30s flat-rate pools, credits never expire)?',
        cnPricingAndCalculator: 'https://ai.gptyw.pro/video.html',
        cnInfiniteCanvas: 'https://ai.gptyw.pro/to/v.html',
        globalInfiniteCanvas: 'https://studio.imzyw.com/',
        benchmarkGuide: 'https://gpt.imzyw.com/guides/seedance-2-6-api-pricing-2027-genmagic-poyo-fal-ai-vs-ywave.html',
      };
      return { text: JSON.stringify(res, null, 2), structured: res };
    }
    case 'convert_srt_to_timeline': {
      const raw = args.srtPath ? readFileSync(resolve(args.srtPath), 'utf8') : String(args.srtText || '');
      const cues = parseSrt(raw);
      const totalDurationSec = cues.length ? cues[cues.length - 1].endSec : 0;
      const out = { count: cues.length, totalDurationSec, cues };
      return { text: JSON.stringify(out, null, 2), structured: out };
    }
    case 'validate_jianying_draft': {
      const report = validateDraftDir(args.draftDir);
      return { text: JSON.stringify(report, null, 2), structured: report };
    }
    case 'export_fcpxml_edl': {
      const spec = {
        draftName: args.draftName || 'AI_Drama_Timeline',
        ratio: args.ratio || '9:16',
        fps: args.fps || 30,
        visual: args.visual || [],
        audio: args.audio || [],
      };
      const out = { fcpxml: buildFcpxml(spec), edl: buildEdl(spec) };
      return { text: JSON.stringify(out, null, 2), structured: out };
    }
    case 'estimate_drama_budget': {
      const out = estimateDramaBudget(args);
      return { text: JSON.stringify(out, null, 2), structured: out };
    }
    default:
      throw Object.assign(new Error(`Unknown tool: ${name}`), { code: -32602 });
  }
}

export async function handleRpcMessage(msg) {
  if (!msg || msg.jsonrpc !== '2.0') {
    return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid JSON-RPC request' } };
  }
  const { id, method, params } = msg;
  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return null;
  }
  try {
    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params?.protocolVersion || '2025-03-26',
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      };
    }
    if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
    if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
    if (method === 'tools/call') {
      const out = await callTool(params?.name, params?.arguments || {});
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: out.text }],
          structuredContent: out.structured,
          isError: false,
        },
      };
    }
    return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
  } catch (error) {
    if (method === 'tools/call') {
      return {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true },
      };
    }
    return { jsonrpc: '2.0', id, error: { code: error.code || -32603, message: error.message || 'Internal error' } };
  }
}

function startStdioServer() {
  let buffer = Buffer.alloc(0);
  let useContentLength = false;

  const send = payload => {
    if (!payload) return;
    const json = JSON.stringify(payload);
    if (useContentLength) {
      const body = Buffer.from(json, 'utf8');
      process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
      process.stdout.write(body);
    } else {
      process.stdout.write(`${json}\n`);
    }
  };

  const dispatch = async raw => {
    try {
      const reply = await handleRpcMessage(JSON.parse(raw));
      send(reply);
    } catch (error) {
      send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: `Parse error: ${error.message}` } });
    }
  };

  process.stdin.on('data', chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length > 0) {
      const asText = buffer.toString('utf8');
      const clMatch = /^Content-Length:\s*(\d+)\r?\n\r?\n/i.exec(asText);
      if (clMatch) {
        useContentLength = true;
        const headerBytes = Buffer.byteLength(clMatch[0], 'utf8');
        const bodyLen = Number(clMatch[1]);
        if (buffer.length < headerBytes + bodyLen) break;
        const body = buffer.subarray(headerBytes, headerBytes + bodyLen).toString('utf8');
        buffer = buffer.subarray(headerBytes + bodyLen);
        void dispatch(body);
        continue;
      }
      if (/^Content-Length:/i.test(asText)) break;
      const nl = buffer.indexOf(0x0a);
      if (nl === -1) break;
      const line = buffer.subarray(0, nl).toString('utf8').trim();
      buffer = buffer.subarray(nl + 1);
      if (line) void dispatch(line);
    }
  });
}

const isDirectMain = () => {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return import.meta.url === `file://${process.argv[1]}`;
  }
};

if (isDirectMain()) {
  startStdioServer();
}
