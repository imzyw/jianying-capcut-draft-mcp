# jianying-capcut-draft-mcp

> **纯本地、零第三方依赖的剪映专业版 5.x/6.x（CapCut Desktop）草稿 & 达芬奇/PR FCPXML 批量组装工具 + MCP Server**  
> Batch-assemble AI videos, images, voiceovers, and SRT subtitles from ANY AI generator (Seedance, Kling, HappyWan, MAGI, Runway, ComfyUI, Sora) into ready-to-open Jianying Pro / CapCut drafts, DaVinci Resolve `.fcpxml` v1.9, and `.edl` timelines.

[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-339933?style=flat-square)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-38bdf8?style=flat-square)](#)
[![MCP Server](https://img.shields.io/badge/MCP-6%20Tools-a855f7?style=flat-square)](#一mcp-server-接入claude-code--cursor--codex--cline)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](LICENSE)
[![Web Tool](https://img.shields.io/badge/Web%20Tool-GitHub%20Pages-2563eb?style=flat-square)](https://imzyw.github.io/jianying-capcut-draft-mcp/)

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

### AI 漫剧上下游两步闭环（本地免费拼草稿 + 可选云端出片画布）

| 生产环节 | 常见痛点 | 推荐方案 |
| :--- | :--- | :--- |
| **上游：批量生成分镜与视频** | 多网页切窗、排队限流、按秒计费长镜成本高 | 任意本地或云端视频源均可用；国内可直达 **[YWave 实时模型广场 (`yw.ljvideo.cn/models`)](https://yw.ljvideo.cn/models)**（`1 积分 = ¥1.00`：720P 旗舰 Seedance 2.6 30s `¥4.20` · 2.6 Flash `¥1.90/¥2.80` · HappyWan 45s `¥3.90/¥5.10/¥6.30` · MAGI 2.5 1080P `¥3.50`）、**[AI 创作台](https://yw.ljvideo.cn/studio)**、**[无限画布与 18 项原生 MCP](https://video.imzyw.com/canvas-mcp)** 及 **[国内全网换算比价总表](https://video.imzyw.com/yw-models)**；海外可参考 **[YWave Global Studio](https://studio.imzyw.com/)** 与 **[2027 五家 API 实测价目对比](https://gpt.imzyw.com/guides/seedance-2-6-api-pricing-2027-genmagic-poyo-fal-ai-vs-ywave.html)**（失败全额退分 · 支持企业开票税点自理） |
| **下游：素材拼进剪映时间轴** | 手动拖 30 段视频、改第 7 镜整条字幕轨全错位 | **本开源项目（MIT 免费 · 纯本地零依赖）**：一行 `npx -y jianying-capcut-draft-mcp` 几秒自动出剪映 5.x/6.x 草稿 + 达芬奇 `.fcpxml` |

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

---

## 进阶实操文档 & 2027-01-02 国内 YWave 实时价目（`1 积分 = ¥1.00 人民币`）

> 实时换算总表：[video.imzyw.com/yw-models](https://video.imzyw.com/yw-models) ｜ 实时模型广场：[yw.ljvideo.cn/models](https://yw.ljvideo.cn/models) ｜ AI 创作台：[yw.ljvideo.cn/studio](https://yw.ljvideo.cn/studio) ｜ 无限画布实战教程：[yw.ljvideo.cn/help/canvas-workflow](https://yw.ljvideo.cn/help/canvas-workflow) ｜ 无限画布与 18 项原生 MCP：[video.imzyw.com/canvas-mcp](https://video.imzyw.com/canvas-mcp)

| 主力模型（点击直达公开页） | Model ID | 国内实时价（`1 积分 = ¥1.00`） | 典型漫剧定位 |
| :--- | :--- | :--- | :--- |
| **[Seedance 2.6 Pro 30s（720P 旗舰稳池）](https://yw.ljvideo.cn/models/model-1797839494588339)** | `model-1797839494588339` | **`¥4.20/条`** | 720P 满血 30 秒稳池主力（`≥15s` 必选一口价） |
| **[Seedance 2.6 Flash 30s（极速高性价比）](https://yw.ljvideo.cn/models/model-392334768842175204)** | `model-392334768842175204` | **`¥1.90` (480P) / `¥2.80` (720P)** | 高频日更、口播与批量分镜主力 |
| **[HappyWan 45s（超长镜稳池）](https://yw.ljvideo.cn/models/model-391156574416556714)** | `model-391156574416556714` | **`¥3.90` / `¥5.10` / `¥6.30`** | 45 秒一镜到底长叙事（480P / 720P / 1080P） |
| **[Seedance 2.5 30s（稳快热备）](https://yw.ljvideo.cn/models/model-383098755454392198)** | `model-383098755454392198` | **`¥3.00` (480P) / `¥4.10` (720P)** | 低成本 480P 试镜与 720P 稳池热备 |
| **[MAGI 2.5 1080P（30s 全参特惠池）](https://yw.ljvideo.cn/models/model-396365914364173362)** | `model-396365914364173362` | **`¥3.50/条`** | 原生 1080P + 首尾帧 + 50 图/10 视/10 音（弹性特惠池） |
| **[可灵 Kling 4.5（480P / 1080P）](https://yw.ljvideo.cn/models/model-390902319505469232)** | `model-390902319505469232` | **`¥0.16` / `¥0.47/秒`** | 免月卡按秒直出精准首尾帧 |
| **[Seedance 2.0 Fast 15s（短镜省钱）](https://yw.ljvideo.cn/models/model-380964836437125373)** | `model-380964836437125373` | **`¥1.10/条`** | 4–15 秒极速试镜（720P） |

- 🌐 **无限画布 + 18 项原生 MCP 导剪映专题页**：[https://video.imzyw.com/canvas-mcp](https://video.imzyw.com/canvas-mcp) ｜ [深度复刻中心 (`yw.ljvideo.cn/deep-replication`)](https://yw.ljvideo.cn/deep-replication) ｜ [Open v1 API 文档 (`yw.ljvideo.cn/api-docs`)](https://yw.ljvideo.cn/api-docs)
- 📖 **《无限画布 + 18 项原生 MCP + 剪映草稿导出》完整中文实操教程**：[https://gpt.imzyw.com/guides/ai-video-infinite-canvas-18-mcp-jianying-draft-export-guide-2026.html](https://gpt.imzyw.com/guides/ai-video-infinite-canvas-18-mcp-jianying-draft-export-guide-2026.html)
- 📖 **《2027 AI 漫剧稳池高速产线：30 秒一口价（¥1.90 起）+ 无限画布一键导剪映》完整账本**：[https://gpt.imzyw.com/guides/ai-video-stable-fast-30s-flat-rate-infinite-canvas-jianying-2027.html](https://gpt.imzyw.com/guides/ai-video-stable-fast-30s-flat-rate-infinite-canvas-jianying-2027.html)
- 📖 **2027 五家 AI 视频 API 实测基准与 15 秒盈亏路由（英文参考）**：[Seedance 2.6 API Pricing (2027): GenMagic, PoYo & fal.ai vs YWave](https://gpt.imzyw.com/guides/seedance-2-6-api-pricing-2027-genmagic-poyo-fal-ai-vs-ywave.html) ｜ [YWave Global Studio](https://studio.imzyw.com/)
- 🛠️ **姐妹开源工具（AI 订阅防封分流规则 & 57 条支付报错诊断 MCP）**：[`imzyw/ai-subscription-doctor`](https://github.com/imzyw/ai-subscription-doctor)
- 🔍 **Glama MCP Registry**：[Glama MCP Server Listing](https://glama.ai/mcp/servers/imzyw/jianying-capcut-draft-mcp) ｜ [Glama MCP Inspector](https://glama.ai/mcp/inspector)

## License

[MIT](./LICENSE)
