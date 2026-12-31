export const PRICING_SNAPSHOT_DATE = '2026-12-31';

const MODELS = [
  {
    id: 'seedance-2.6-1080p-flat',
    name: 'Seedance 2.6 原生 1080P 全参（4–30s 一口价）',
    maxSec: 30,
    resolution: '1080p',
    billing: 'flat',
    cnyPerCall: 3.3,
    usdPerCall: 1.52,
    features: '30图 + 10参考视频 + 10音频，原生 1080P',
  },
  {
    id: 'magi-2.5-1080p-flat',
    name: 'MAGI 2.5 原生 1080P 全参（4–30s 一口价）',
    maxSec: 30,
    resolution: '1080p',
    billing: 'flat',
    cnyPerCall: 3.5,
    usdPerCall: 1.24,
    features: '支持首尾帧锁定 + 50图/10参考视频/10音频',
  },
  {
    id: 'seedance-2.6-720p-flat',
    name: 'Seedance 2.6 720P 满血稳池（5–30s 一口价）',
    maxSec: 30,
    resolution: '720p',
    billing: 'flat',
    cnyPerCall: 4.2,
    usdPerCall: 1.48,
    features: '≥15秒即优于按秒计费，30图 + 10音频',
  },
  {
    id: 'seedance-2.5-flat',
    name: 'Seedance 2.5 满血 30s 一口价（480P / 720P）',
    maxSec: 30,
    resolution: '480p',
    billing: 'flat',
    cnyPerCall: 2.9,
    usdPerCall: 1.03,
    features: '低成本 480P 试镜（720P 为 ¥4.10）',
  },
  {
    id: 'seedance-2.6-flash-flat',
    name: 'Seedance 2.6 Flash 30s 一口价（480P / 720P）',
    maxSec: 30,
    resolution: '720p',
    billing: 'flat',
    cnyPerCall: 2.8,
    usdPerCall: 0.99,
    features: '高频日更与口播主力（480P 仅 ¥1.90，按秒 ¥0.09–¥0.11/s）',
  },
  {
    id: 'happywan-45s-flat',
    name: 'HappyWan 45 秒超长稳池（480P / 720P / 1080P）',
    maxSec: 45,
    resolution: '1080p',
    billing: 'flat',
    cnyPerCall: 6.3,
    usdPerCall: 2.23,
    features: '45 秒一镜到底长叙事（480P ¥3.90 · 720P ¥5.10）',
  },
  {
    id: 'seedance-2.0-fast-15s',
    name: 'Seedance 2.0 Fast 15s 一口价（720P）',
    maxSec: 15,
    resolution: '720p',
    billing: 'flat',
    cnyPerCall: 0.9,
    usdPerCall: 0.16,
    features: '¥10 可出 11 条 15 秒短视频，极速破冰',
  },
];

export function estimateDramaBudget({
  shots = 20,
  avgSec = 20,
  resolution = '1080p',
  retryFactor = 1.25,
  currency = 'CNY',
  storyboardImages = 40,
} = {}) {
  const nShots = Math.max(1, Math.round(Number(shots) || 20));
  const sec = Math.max(4, Math.min(45, Number(avgSec) || 20));
  const retries = Math.max(1, Number(retryFactor) || 1.25);
  const res = String(resolution || '1080p').toLowerCase();
  const curr = String(currency || 'CNY').toUpperCase() === 'USD' ? 'USD' : 'CNY';
  const totalSeconds = nShots * sec;
  const imgCount = Math.max(0, Math.round(Number(storyboardImages) || 0));

  const meteredPerSec = curr === 'USD' ? (res === '1080p' ? 0.25 : 0.18) : (res === '1080p' ? 1.5 : 0.9);
  const meteredBaseline = Math.round(totalSeconds * meteredPerSec * retries * 100) / 100;
  const imageCost = Math.round(imgCount * (curr === 'USD' ? 0.008 : 0.04) * 100) / 100;

  const options = MODELS.filter(m => sec <= m.maxSec).map(m => {
    const unit = curr === 'USD' ? m.usdPerCall : m.cnyPerCall;
    const effectivePerSec = Math.round((unit / sec) * 1000) / 1000;
    const videoTotal = Math.round(nShots * unit * retries * 100) / 100;
    const grandTotal = Math.round((videoTotal + imageCost) * 100) / 100;
    const savingsPct = meteredBaseline > 0 ? Math.max(0, Math.round((1 - videoTotal / meteredBaseline) * 1000) / 10) : 0;
    return {
      id: m.id,
      name: m.name,
      resolution: m.resolution,
      unitPrice: unit,
      effectivePerSec,
      videoTotalWithRetries: videoTotal,
      grandTotalWithImages: grandTotal,
      savingsVsMeteredPct: savingsPct,
      features: m.features,
    };
  });

  return {
    snapshotDate: PRICING_SNAPSHOT_DATE,
    currency: curr,
    input: { shots: nShots, avgSec: sec, totalSeconds, resolution: res, retryFactor: retries, storyboardImages: imgCount },
    imageCost,
    meteredBaselineVideoOnly: meteredBaseline,
    options,
    livePricingUrl: curr === 'USD' ? 'https://studio.imzyw.com/canvas' : 'https://ai.gptyw.pro/video.html',
    guideUrl: curr === 'USD'
      ? 'https://gpt.imzyw.com/guides/ai-video-infinite-canvas-mcp-server-capcut-davinci-export-2026.html'
      : 'https://gpt.imzyw.com/guides/ai-video-infinite-canvas-18-mcp-jianying-draft-export-guide-2026.html',
    note: curr === 'USD'
      ? 'No monthly subscription required. Hosted 16-tool Canvas MCP available at https://studio.imzyw.com/api/mcp.'
      : '¥10 起充永不过期、失败自动全额退分，支持企业/工作室开票（税点自理）；无限画布内置 18 项原生 MCP 可直接导出剪映草稿。',
  };
}
