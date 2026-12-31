# jianying-capcut-draft-mcp

> **纯本地、零第三方依赖的剪映专业版 5.x/6.x（CapCut Desktop）草稿 & 达芬奇/PR FCPXML 批量组装工具 + MCP Server**  
> Batch-assemble AI videos, images, voiceovers, and SRT subtitles from ANY AI generator (Seedance, Kling, HappyWan, MAGI, Runway, ComfyUI, Sora) into ready-to-open Jianying Pro / CapCut drafts, DaVinci Resolve `.fcpxml` v1.9, and `.edl` timelines.

[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-339933?style=flat-square)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-38bdf8?style=flat-square)](#)
[![MCP Server](https://img.shields.io/badge/MCP-6%20Tools-a855f7?style=flat-square)](#一mcp-server-接入claude-code--cursor--codex--cline)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](LICENSE)
[![Web Tool](https://img.shields.io/badge/Web%20Tool-GitHub%20Pages-2563eb?style=flat-square)](https://imzyw.github.io/jianying-capcut-draft-mcp/)
[![imzyw/jianying-capcut-draft-mcp MCP server](https://glama.ai/mcp/servers/imzyw/jianying-capcut-draft-mcp/badges/score.svg)](https://glama.ai/mcp/servers/imzyw/jianying-capcut-draft-mcp)

---

## Glama MCP Registry & Online Inspection

You can inspect all 6 MCP tools, view quality/security grades, or test this server online before installing via the **[Glama MCP Server Listing](https://glama.ai/mcp/servers/imzyw/jianying-capcut-draft-mcp)** and [Glama MCP Inspector](https://glama.ai/mcp/inspector).

---

## 为什么做这个开源工具？

做 AI 漫剧、AI 短剧、批量口播或混剪的人都有同一个痛点：  
生成 20～50 条视频片段 + 20 段配音 + 1 份 SRT 字幕后，**手动拖进剪映专业版一条条对齐时间轴、挂字幕、调音轨是最耗时间的脏活**；一旦第 7 镜重生成换了时长，后面 20 个镜头全部要手动重挪。

`jianying-capcut-draft-mcp` 完全免费、纯本地运行、**零 npm 外部依赖、不上传任何本地素材**：
- **自动扫描目录（对接本机 `ffprobe`）**：自然数字排序 `shot_01.mp4 → shot_20.mp4`，读取真实分辨率、帧率与毫秒级时长；
- **一键输出多端可编辑工程**：同步生成标准 **剪映专业版 5.x/6.x / CapCut Desktop 草稿（`draft_content.json` + `draft_meta_info.json`）**、**DaVinci Resolve / Premiere / FCP 通用 `.fcpxml` v1.9** 与 **CMX 3600 `.edl`**；
- **SRT 字幕自动挂轨**：自动解析 `.srt` 字幕时间轴并写入剪映原生文本轨道；
- **草稿防错自检**：校验任意剪映草稿的 `material_id` 引用完整性、轨道片段重叠与缺失素材路径；
- **AI 编程助手直接调用（6 项 MCP 工具）**：一句话让 Claude Code / Cursor / Codex 把本地素材组装成可双击打开的剪映工程。

---

## 🌐 在线免安装预览 & 草稿生成工具（GitHub Pages）

不想装 Node.js？直接在浏览器粘贴分镜 JSON 与 SRT 字幕，本地生成 `draft_content.json` / `draft_meta_info.json` / `.fcpxml` / `.edl`（纯前端计算，数据不离本机）：

👉 **[https://imzyw.github.io/jianying-capcut-draft-mcp/](https://imzyw.github.io/jianying-capcut-draft-mcp/)**

---

## 不会写代码？把下面这句话发给你的 AI，10 秒自动装好

无论你在用 **Cursor、Claude Code、Codex、Trae 还是 Cline**，直接把下面这段话原封不动发给 AI，它会自动通过 `npx -y jianying-capcut-draft-mcp` 帮你完成 MCP 配置、扫描你的素材文件夹并生成可直接双击打开的剪映草稿：

```text
请帮我按 GitHub 开源项目 imzyw/jianying-capcut-draft-mcp 的 README 说明，
通过 npx -y jianying-capcut-draft-mcp 配置好剪映草稿 MCP 服务，
然后扫描我指定的本地素材文件夹，自动生成剪映专业版 5.x/6.x 草稿并做一遍防错体检。
```

---

## 一、MCP Server 接入（Claude Code / Cursor / Codex / Cline）

**推荐方式：一行 `npx` 免克隆秒装（已上架官方 npm `jianying-capcut-draft-mcp`）**：

```json
{
  "mcpServers": {
    "jianying-draft": {
      "command": "npx",
      "args": ["-y", "jianying-capcut-draft-mcp"]
    }
  }
}
```

也可以克隆源码零依赖直跑：

```json
{
  "mcpServers": {
    "jianying-draft": {
      "command": "node",
      "args": ["/绝对路径/jianying-capcut-draft-mcp/bin/mcp-server.mjs"]
    }
  }
}
```

### 6 个可执行 MCP 工具

| 工具名 | 实用能力 |
| :--- | :--- |
| `scan_media_folder` | 自动扫描素材目录并按自然数字排序，调用 `ffprobe` 提取真实时长、分辨率与帧率 |
| `build_jianying_draft` | 一键生成剪映 5.x/6.x 草稿（视频轨 + 配音轨 + SRT 字幕轨）+ `.fcpxml` + `.edl`，可选复制素材到 `media/` |
| `convert_srt_to_timeline` | 将 `.srt` 文件或原始字幕文本解析为微秒级精确时间轴数组与时长统计 |
| `validate_jianying_draft` | 体检剪映草稿目录：排查 JSON 语法、断链 `material_id`、轨道重叠与缺失素材 |
| `export_fcpxml_edl` | 不落盘直接生成 DaVinci Resolve / Premiere `.fcpxml` v1.9 与 `.edl` 工程文本 |
| `estimate_drama_budget` | 测算 20 镜漫剧在 Seedance 2.6 / MAGI 2.5 / HappyWan 45s / 2.6 Flash 满血一口价下的真实预算（CNY / USD） |

**在 Cursor / Claude Code 里直接这样说**：
> “扫描 `./episode03` 里的视频、配音和字幕，帮我生成一份 `9:16` 30fps 的剪映专业版草稿到 `./out/Ep03_Draft`，把素材拷贝进去，然后帮我做一次草稿自检。”

---

## 二、命令行 CLI 快速上手

```bash
git clone https://github.com/imzyw/jianying-capcut-draft-mcp.git
cd jianying-capcut-draft-mcp

# 1. 用自带示例分镜 + SRT 一键体验生成草稿
node bin/cli.mjs build \
  --input examples/sample_storyboard.json \
  --srt examples/sample.srt \
  --out ./tmp/demo_draft \
  --ratio 9:16 --fps 30

# 2. 扫描你自己的素材文件夹并一键拼成剪映草稿 + 拷贝素材
node bin/cli.mjs scan ./my_episode_clips
node bin/cli.mjs build \
  --input ./my_episode_clips \
  --out ~/Movies/JianyingPro/User\ Data/Projects/com.lveditor.draft/Ep01_AI \
  --name "Ep01_AI漫剧" \
  --ratio 9:16 --copy-media

# 3. 体检任意剪映草稿目录（查重叠、断链、缺失文件）
node bin/cli.mjs validate ./tmp/demo_draft

# 4. 算一笔 20 镜 1080P 漫剧预算（对比按秒官转 vs 满血一口价）
node bin/cli.mjs budget --shots 20 --avg-sec 20 --resolution 1080p --currency CNY
```

---

## 三、导入剪映专业版与达芬奇位置速查

- **剪映专业版（macOS）**：`~/Movies/JianyingPro/User Data/Projects/com.lveditor.draft/`
- **剪映专业版（Windows）**：`%LOCALAPPDATA%\JianyingPro\User Data\Projects\com.lveditor.draft\`
- **DaVinci Resolve / Premiere Pro / Final Cut Pro**：`File -> Import -> Timeline` 选择生成的 `timeline_davinci_premiere.fcpxml` 或 `timeline.edl`。

---

## 四、云端一站式无限画布 + 18 项原生 MCP（配套推荐）

本仓库负责**本地零成本剪辑工程组装**，完全免费且不绑定任何上游。如果你同时在做 AI 漫剧/短剧，希望把**「小说分章 → 官方导演 Skill 锁脸定妆 → 无限画布 30 路并发出片 → 18 项原生 MCP 托管 → 一键导出剪映草稿 ZIP」**直接跑通在同一块画布里，可直接搭配我们的云端工作台 **YWave**（单号默认 30 并发不拒单、失败与拦截 100% 自动全额退分、**支持企业/工作室开票、税点客户自理**）：

- **国内创作者与漫剧工作室（免月卡 · ¥10 起充永不过期）**：
  - 🎬 **实时价目与按秒/一口价算账器**：[https://ai.gptyw.pro/video.html](https://ai.gptyw.pro/video.html)（Seedance 2.6 原生 1080P 30s 一口价 **¥3.30** 合 ¥0.11/秒 · MAGI 2.5 1080P **¥3.50** · HappyWan 45s **¥3.90–¥6.30** · 1K 分镜图 **¥0.04/张**）
  - ⚡ **一键直达国内无限画布工作台**：[https://ai.gptyw.pro/to/v.html](https://ai.gptyw.pro/to/v.html)
  - 📖 **《无限画布 + 18 项原生 MCP + 剪映草稿导出》完整中文实操教程**：[https://gpt.imzyw.com/guides/ai-video-infinite-canvas-18-mcp-jianying-draft-export-guide-2026.html](https://gpt.imzyw.com/guides/ai-video-infinite-canvas-18-mcp-jianying-draft-export-guide-2026.html)
- **Global Creators (EN / RU · Card / Apple Pay / 0% USDT +5% Bonus)**:
  - 🌐 **Browser Infinite Canvas & Hosted 16-Tool Streamable HTTP MCP**: [https://studio.imzyw.com/canvas](https://studio.imzyw.com/canvas) (`POST https://studio.imzyw.com/api/mcp`)
- **姐妹开源工具（`github.com/imzyw`）**：
  - 🛠️ **AI 订阅防封分流规则 & 57 条支付报错诊断 MCP**：[`imzyw/ai-subscription-doctor`](https://github.com/imzyw/ai-subscription-doctor)

---

## License

[MIT](./LICENSE)
