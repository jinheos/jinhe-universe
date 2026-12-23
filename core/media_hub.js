/**
 * 金河宇宙 OS · 角色立绘与场景工坊 + 全宇宙五渠道生图中心与旧配置只读收编（v2.0.1）
 *
 * 严格边界：
 * 1. 只读读取当前酒馆角色卡本体、卡内自带世界书人物档案（严过乱红 0 阶段防剧透总闸）与当前楼层在场人物/地点，绝不改写原卡；
 * 2. 双轨真实生图：零配置直连酒馆自带 /sd 斜杠命令 + 独立密钥仓直连五渠道（novel / openai / comfy / chatu8 / baibai）真实发起请求；
 * 3. 只读探测并吸收旧键 jinhe-ext-config-v1，绝不删改旧键，保证无插件老玩家照常运行；
 * 4. 所有 API Key 物理隔离在独立本地仓 jinhe-os-media-secrets-v1，严禁进入备份导出、石碑码或诊断日志；
 * 5. 严格保留主界面“无人物”美学，立绘与图库仅在工坊与图鉴内按需展开。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';
import { sanitizeLoreText, sha256Hex } from './protocol_v1.js';

export const MEDIA_CHANNELS = ['novel', 'openai', 'comfy', 'chatu8', 'baibai'];
export const MEDIA_JOBS = ['scene', 'relic', 'portrait', 'album'];
export const MEDIA_SECRET_STORAGE_KEY = 'jinhe-os-media-secrets-v1';
export const LEGACY_EXT_CONFIG_KEY = 'jinhe-ext-config-v1';

export const NAI_MODELS = [
  { id: 'nai-diffusion-5-full', label: 'NAI V5 Full（最新）' },
  { id: 'nai-diffusion-5-curated', label: 'NAI V5 Curated' },
  { id: 'nai-diffusion-4-5-full', label: 'NAI V4.5 Full（推荐）' },
  { id: 'nai-diffusion-4-5-curated', label: 'NAI V4.5 Curated' },
  { id: 'nai-diffusion-4-full', label: 'NAI V4 Full' },
  { id: 'nai-diffusion-4-curated-preview', label: 'NAI V4 Curated' },
  { id: 'nai-diffusion-3', label: 'NAI V3 Anime' },
  { id: 'nai-diffusion-furry-3', label: 'NAI V3 Furry' },
];

export const NAI_SAMPLERS = [
  { id: 'k_euler_ancestral', label: 'Euler a（推荐）' },
  { id: 'k_euler', label: 'Euler' },
  { id: 'k_dpmpp_2m', label: 'DPM++ 2M' },
  { id: 'k_dpmpp_2s_ancestral', label: 'DPM++ 2S a' },
  { id: 'k_dpmpp_sde', label: 'DPM++ SDE' },
  { id: 'ddim_v3', label: 'DDIM V3' },
];

export const NAI_NOISE_SCHEDULES = [
  { id: 'karras', label: 'Karras（推荐）' },
  { id: 'native', label: 'Native' },
  { id: 'exponential', label: 'Exponential' },
  { id: 'polyexponential', label: 'Polyexponential' },
];

export const NAI_DEFAULT_QUALITY_PROMPT = 'best quality, amazing quality, very aesthetic, absurdres';
export const NAI_DEFAULT_NEGATIVE_PROMPT =
  'lowres, {bad}, error, fewer, extra, missing, worst quality, jpeg artifacts, bad quality, watermark, unfinished, displeasing, chromatic aberration, signature, extra digits, artistic error, username, scan, [abstract], bad anatomy, bad hands, mutated hands';

export const ASPECT_RATIOS = {
  portrait: { id: 'portrait', label: '竖版立绘 (2:3)', width: 832, height: 1216 },
  landscape: { id: 'landscape', label: '横版场景 (16:10)', width: 1024, height: 640 },
  square: { id: 'square', label: '方形头像 (1:1)', width: 896, height: 896 },
};

export const DEFAULT_CARD_STYLES = {
  ancient_ink: {
    id: 'ancient_ink',
    name: '青绿宣纸 · 古风厚涂',
    prefix: 'traditional Chinese blue-green gongbi ink wash painting, rice paper texture, refined painterly brushwork, cinematic lighting',
    negative: 'modern buildings, neon, lowres, blurry, watermark, extra fingers',
    width: 832,
    height: 1216,
  },
  modern_film: {
    id: 'modern_film',
    name: '县城夜市胶片 · 烟火人间',
    prefix: 'cinematic 35mm Kodak Portra film photography, humid summer night county town street, warm neon reflections, candid atmosphere',
    negative: 'lowres, blurry, watermark, plastic skin, bad anatomy',
    width: 832,
    height: 1216,
  },
  modern_campus: {
    id: 'modern_campus',
    name: '现代校园插画 · 清透日系',
    prefix: 'high quality anime illustration, sunlit university campus, clean lineart, soft cel shading, expressive eyes, breezy atmosphere',
    negative: 'lowres, blurry, watermark, bad anatomy, muddy colors',
    width: 832,
    height: 1216,
  },
  wasteland_oil: {
    id: 'wasteland_oil',
    name: '废土赤月厚涂 · 工业锈蚀',
    prefix: 'post-apocalyptic rusted industrial town under crimson moon, dramatic chiaroscuro lighting, textured oil painting, gritty detail',
    negative: 'cartoon, lowres, watermark, oversaturated',
    width: 1024,
    height: 640,
  },
  ink_scenery: {
    id: 'ink_scenery',
    name: '无人物水墨景致 · 山海留白',
    prefix: 'Chinese minimalist ink landscape, misty river and ancient stone bridge, atmospheric perspective, no humans, nobody, scenery only',
    negative: 'person, character, human, portrait, modern text, lowres, watermark',
    width: 1024,
    height: 640,
  },
};

function cleanStr(v, max = 400) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function clampInt(v, fallback, min, max) {
  const n = Number(v);
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function defaultMediaHubConfig() {
  return {
    enabled: false,
    intervalMs: 1500,
    channels: Object.fromEntries(
      MEDIA_CHANNELS.map((id) => [
        id,
        {
          id,
          base: '',
          model: id === 'novel' ? 'nai-diffusion-4-5-full' : '',
          method: 'image',
          width: 832,
          height: 1216,
          steps: 28,
          scale: id === 'novel' ? 5.5 : 6,
          artistPrompt: '',
          positivePrompt: '',
          negativePrompt: '',
          sampler: 'k_euler_ancestral',
          noiseSchedule: 'karras',
          sm: false,
          smDyn: false,
          cfgRescale: 0,
          dynamicThresholding: false,
          ucPreset: 0,
          qualityToggle: true,
          useStProxy: false,
          comfyWorkflow: '',
        },
      ]),
    ),
    tasks: Object.fromEntries(MEDIA_JOBS.map((job) => [job, { channel: '', style: '' }])),
    styles: Object.values(DEFAULT_CARD_STYLES),
    cardProfiles: {
      'jinhe.ancient.family': { channel: '', style: 'ancient_ink', directory: 'ancient_family', noPortraitMainUi: true },
      'jinhe.modern.county': { channel: '', style: 'modern_film', directory: 'modern_county', noPortraitMainUi: false },
      'jinhe.wasteland.torch': { channel: '', style: 'wasteland_oil', directory: 'wasteland_torch', noPortraitMainUi: false },
    },
    aiRouter: {
      presets: [], // 仅存 id/name/base/model，绝不存 key
    },
    sceneSwitch: {
      enabled: false,
      current: 'daily', // 'daily' | 'nsfw'
    },
  };
}

export function normalizeMediaHubConfig(raw) {
  const base = defaultMediaHubConfig();
  const src = raw && typeof raw === 'object' ? raw : {};

  const validSamplers = new Set(NAI_SAMPLERS.map((s) => s.id));
  const validSchedules = new Set(NAI_NOISE_SCHEDULES.map((s) => s.id));
  const channels = {};
  for (const id of MEDIA_CHANNELS) {
    const ch = src.channels?.[id] || {};
    const rawRescale = Number(ch.cfgRescale);
    const rawUc = Number(ch.ucPreset);
    channels[id] = {
      id,
      base: cleanStr(ch.base, 500),
      model: cleanStr(ch.model, 200),
      method: ch.method === 'chat' ? 'chat' : 'image',
      width: clampInt(ch.width, 832, 256, 2048),
      height: clampInt(ch.height, 1216, 256, 2048),
      steps: clampInt(ch.steps, 28, 1, 60),
      scale: Math.min(30, Math.max(1, Number(ch.scale ?? ch.cfg) || (id === 'novel' ? 5.5 : 6))),
      artistPrompt: cleanStr(ch.artistPrompt, 1200),
      positivePrompt: cleanStr(ch.positivePrompt, 1200),
      negativePrompt: cleanStr(ch.negativePrompt, 1500),
      sampler: validSamplers.has(ch.sampler) ? ch.sampler : 'k_euler_ancestral',
      noiseSchedule: validSchedules.has(ch.noiseSchedule) ? ch.noiseSchedule : 'karras',
      sm: Boolean(ch.sm),
      smDyn: Boolean(ch.smDyn),
      cfgRescale: Number.isFinite(rawRescale) ? Math.min(1, Math.max(0, rawRescale)) : 0,
      dynamicThresholding: Boolean(ch.dynamicThresholding),
      ucPreset: Number.isInteger(rawUc) ? Math.min(3, Math.max(0, rawUc)) : 0,
      qualityToggle: ch.qualityToggle !== false,
      useStProxy: Boolean(ch.useStProxy),
      comfyWorkflow: typeof ch.comfyWorkflow === 'string' ? ch.comfyWorkflow.trim().slice(0, 200000) : '',
    };
  }

  const tasks = {};
  for (const job of MEDIA_JOBS) {
    const t = src.tasks?.[job] || {};
    tasks[job] = {
      channel: MEDIA_CHANNELS.includes(t.channel) ? t.channel : '',
      style: cleanStr(t.style, 80),
    };
  }

  const rawStyles = Array.isArray(src.styles) && src.styles.length ? src.styles : base.styles;
  const styles = rawStyles
    .slice(0, 24)
    .map((st) => ({
      id: cleanStr(st?.id, 64) || `style_${Math.random().toString(36).slice(2, 7)}`,
      name: cleanStr(st?.name, 60),
      prefix: cleanStr(st?.prefix, 600),
      negative: cleanStr(st?.negative, 600),
      width: clampInt(st?.width, 832, 256, 2048),
      height: clampInt(st?.height, 1216, 256, 2048),
    }))
    .filter((st) => st.name);

  const cardProfiles = { ...base.cardProfiles };
  if (src.cardProfiles && typeof src.cardProfiles === 'object') {
    for (const [cid, prof] of Object.entries(src.cardProfiles)) {
      if (!/^[a-z][a-z0-9._-]{0,47}$/.test(cid) || !prof || typeof prof !== 'object') continue;
      const dir = cleanStr(prof.directory, 32).toLowerCase();
      cardProfiles[cid] = {
        channel: MEDIA_CHANNELS.includes(prof.channel) ? prof.channel : '',
        style: cleanStr(prof.style, 80),
        directory: /^[a-z0-9][a-z0-9_-]{0,31}$/.test(dir) ? dir : cid.replace(/\./g, '_'),
        noPortraitMainUi: Boolean(prof.noPortraitMainUi),
      };
    }
  }

  // 剔除任何意外夹带的 key 字段，确保配置对象绝对零明文密钥
  const presets = Array.isArray(src.aiRouter?.presets)
    ? src.aiRouter.presets.slice(0, 20).map((p, i) => ({
        id: cleanStr(p?.id, 64) || `preset_${i + 1}`,
        name: cleanStr(p?.name, 60) || `预设 ${i + 1}`,
        base: cleanStr(p?.base || p?.baseUrl, 400),
        model: cleanStr(p?.model, 160),
      }))
    : [];

  return {
    enabled: Boolean(src.enabled),
    intervalMs: clampInt(src.intervalMs ?? src.interval, 1500, 0, 30000),
    channels,
    tasks,
    styles: styles.length ? styles : base.styles,
    cardProfiles,
    aiRouter: { presets },
    sceneSwitch: {
      enabled: Boolean(src.sceneSwitch?.enabled),
      current: src.sceneSwitch?.current === 'nsfw' ? 'nsfw' : 'daily',
    },
  };
}

/**
 * 校验本地相对图库路径，严防目录穿越与外部远程脚本注入
 */
export function isSafeMediaPath(relPath) {
  if (typeof relPath !== 'string' || !relPath || relPath.includes('..') || relPath.includes('\\')) {
    return false;
  }
  return /^\/?user\/images\/jinhe-(?:os|phone)[a-z0-9_-]*\/(?:[a-z0-9_-]+\/)?[a-z0-9][a-z0-9_-]{0,119}\.(?:png|jpe?g|webp)$/i.test(
    relPath,
  );
}

/**
 * 独立媒体/路由密钥仓（与设置/石碑/备份物理隔离）
 */
export class MediaSecretVault {
  constructor(storageObj = null) {
    this._storage = storageObj || (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null);
    this._mem = { channels: {}, router: {} };
    this._fallbackMem = false;
  }

  _read() {
    if (!this._storage || this._fallbackMem) return JSON.parse(JSON.stringify(this._mem));
    try {
      const raw = this._storage.getItem(MEDIA_SECRET_STORAGE_KEY);
      if (!raw) return { channels: {}, router: {} };
      const parsed = JSON.parse(raw);
      return {
        channels: parsed?.channels && typeof parsed.channels === 'object' ? parsed.channels : {},
        router: parsed?.router && typeof parsed.router === 'object' ? parsed.router : {},
      };
    } catch {
      return JSON.parse(JSON.stringify(this._mem));
    }
  }

  _write(data) {
    const snap = JSON.parse(JSON.stringify(data));
    this._mem = snap;
    if (!this._storage) {
      this._fallbackMem = true;
      return;
    }
    try {
      this._storage.setItem(MEDIA_SECRET_STORAGE_KEY, JSON.stringify(snap));
      this._fallbackMem = false;
    } catch {
      this._fallbackMem = true;
    }
  }

  setChannelKey(channelId, key) {
    if (!MEDIA_CHANNELS.includes(channelId)) return false;
    const data = this._read();
    const cleaned = cleanStr(key, 4000);
    if (!cleaned) delete data.channels[channelId];
    else data.channels[channelId] = cleaned;
    this._write(data);
    return true;
  }

  getChannelKey(channelId) {
    return this._read().channels[channelId] || '';
  }

  setRouterKey(presetId, key) {
    const id = cleanStr(presetId, 64);
    if (!id) return false;
    const data = this._read();
    const cleaned = cleanStr(key, 4000);
    if (!cleaned) delete data.router[id];
    else data.router[id] = cleaned;
    this._write(data);
    return true;
  }

  getRouterKey(presetId) {
    return this._read().router[presetId] || '';
  }

  getPresenceSummary() {
    const data = this._read();
    return {
      channels: Object.fromEntries(MEDIA_CHANNELS.map((id) => [id, Boolean(data.channels[id])])),
      routerPresetKeyCount: Object.keys(data.router).length,
    };
  }
}

/**
 * 从《金河夜市 v5.3》遗留 localStorage 键 jinhe-ext-config-v1 只读无痛收编配置
 * 铁律：只读不改原键；密钥自动剥离进 MediaSecretVault，绝不留存在明文配置对象中。
 */
export function adoptLegacyCountyConfig({ storageObj = null, vault = new MediaSecretVault() } = {}) {
  const store = storageObj || (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null);
  if (!store) return { adopted: false, reason: 'NO_STORAGE', config: null, stats: {} };

  let raw;
  try {
    raw = store.getItem(LEGACY_EXT_CONFIG_KEY);
  } catch {
    return { adopted: false, reason: 'STORAGE_DENIED', config: null, stats: {} };
  }
  if (!raw) return { adopted: false, reason: 'NOT_FOUND', config: null, stats: {} };

  let legacy;
  try {
    legacy = JSON.parse(raw);
  } catch {
    return { adopted: false, reason: 'CORRUPT_LEGACY_JSON', config: null, stats: {} };
  }
  if (!legacy || typeof legacy !== 'object') {
    return { adopted: false, reason: 'EMPTY_LEGACY', config: null, stats: {} };
  }

  const base = defaultMediaHubConfig();
  let adoptedChannelKeys = 0;
  let adoptedRouterKeys = 0;

  // 1. 吸收五渠道生图配置（将 key 剥离送入独立密钥仓）
  const legacyChannels = legacy.imageHub?.channels || {};
  for (const id of MEDIA_CHANNELS) {
    const ch = legacyChannels[id];
    if (!ch || typeof ch !== 'object') continue;
    base.channels[id] = {
      ...base.channels[id],
      base: cleanStr(ch.base, 500),
      model: cleanStr(ch.model, 200),
      method: ch.method === 'chat' ? 'chat' : 'image',
      width: clampInt(ch.width, 832, 256, 2048),
      height: clampInt(ch.height, 1216, 256, 2048),
      steps: clampInt(ch.steps, 28, 1, 60),
      scale: Math.min(30, Math.max(1, Number(ch.scale ?? ch.cfg) || 6)),
    };
    if (typeof ch.key === 'string' && ch.key.trim()) {
      vault.setChannelKey(id, ch.key.trim());
      adoptedChannelKeys += 1;
    }
  }

  // 2. 吸收画风与间隔
  if (Array.isArray(legacy.imageHub?.styles) && legacy.imageHub.styles.length) {
    const mergedStyles = [...base.styles];
    const seen = new Set(mergedStyles.map((s) => s.id));
    for (const st of legacy.imageHub.styles) {
      if (st?.name && !seen.has(st.id)) {
        mergedStyles.push({
          id: cleanStr(st.id, 64) || `legacy_${mergedStyles.length}`,
          name: cleanStr(st.name, 60),
          prefix: cleanStr(st.prefix, 600),
          negative: cleanStr(st.negative, 600),
          width: clampInt(st.width, 832, 256, 2048),
          height: clampInt(st.height, 1216, 256, 2048),
        });
        seen.add(st.id);
      }
    }
    base.styles = mergedStyles.slice(0, 24);
  }
  base.intervalMs = clampInt(legacy.imageHub?.interval, 1500, 0, 30000);

  // 3. 吸收多预设 AI 路由（同样剥离明文 key 到独立密钥仓）
  const legacyPresets = Array.isArray(legacy.aiRouter?.presets) ? legacy.aiRouter.presets : [];
  base.aiRouter.presets = legacyPresets.slice(0, 20).map((p, idx) => {
    const pid = cleanStr(p?.id, 64) || `legacy_preset_${idx + 1}`;
    if (typeof p?.key === 'string' && p.key.trim()) {
      vault.setRouterKey(pid, p.key.trim());
      adoptedRouterKeys += 1;
    }
    return {
      id: pid,
      name: cleanStr(p?.name, 60) || `继承预设 ${idx + 1}`,
      base: cleanStr(p?.base || p?.baseUrl, 400),
      model: cleanStr(p?.model, 160),
    };
  });

  // 4. 吸收日常/瑟瑟快切状态
  if (legacy.sceneSwitch && typeof legacy.sceneSwitch === 'object') {
    base.sceneSwitch = {
      enabled: Boolean(legacy.sceneSwitch.enabled),
      current: legacy.sceneSwitch.current === 'nsfw' ? 'nsfw' : 'daily',
    };
  }

  base.enabled = adoptedChannelKeys > 0 || Object.values(base.channels).some((c) => Boolean(c.base || c.model));

  return {
    adopted: true,
    reason: 'OK',
    config: normalizeMediaHubConfig(base),
    stats: {
      adoptedChannelKeys,
      adoptedRouterKeys,
      presetCount: base.aiRouter.presets.length,
      styleCount: base.styles.length,
    },
  };
}

// =========================================================================
// v2.0.1 角色立绘与场景工坊：只读角色卡提取 + 提示词构建 + 双轨真实生图
// =========================================================================

const LUANHONG_SENSITIVE_RE = /(?:乱红|绯鸢|luanhong|奇物屋|天意锁|太古记忆)/i;
const SYSTEM_LORE_ENTRY_RE = /(?:^\[?(?:mvu|cot|system|rule|format|status|template|schema|init|plot|update)[^\]]*\]?|变量|规则|规范|指南|系统|世界概况|世界观|总纲|铁律|权柄|指令|格式|状态栏|提示词|输出|模板|机制|说明|设定集|目录|日程|时间表|地图|地点|势力|组织|学会|帮派|集团|商会|宗门|教会|军团|学院|俱乐部|公司|医院|新闻|日报|黑市|商店|商品|价格|任务|事件|成就|触发|剧本|演出|调色盘|潜规则|红头文件|更新|初始化|校验|日志|总结|记忆|开场|背景|概况)/i;
const RULE_LINE_RE = /(?:自定义覆盖|铁律|UpdateVariable|JSONPatch|stat_data|禁止|严禁|必须|不得|变量|规则|格式|输出|提示词|指令|模板|MVU|EJS|<%|%>|\b(?:typeof|getvar|setvar|var|const|let|function|return)\b|===|!==)/i;
const VISUAL_HINT_RE = /(?:外貌|容貌|长相|服装|穿搭|发色|头发|长发|短发|卷发|马尾|刘海|瞳|眸|眼睛|身材|衣着|身穿|穿着|佩戴|耳环|配饰|礼服|制服|旗袍|汉服|外套|裙|风衣|气质|眉眼|肤色|五官|脸庞|身高|立绘|黑发|白发|金发|红发|银发|棕发|蓝眸|黑眸|红眸)/;
const CHAR_TITLE_PREFIX_RE = /^(?:人物|角色|女主|男主|人物档案|角色档案|档案|立绘)[：:\-_\s]*/i;
const WORLD_CARD_NAME_RE = /(?:后启示录|执火者|精神小妹|浮世绘|金河大学|金河夜市|康乃馨俱乐部|祖宗在上|世界观|群像)/;

function cleanMarkdownSnippet(line) {
  return String(line || '')
    .replace(/^#+\s*/, '')
    .replace(/^[-*•·]\s*/, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function extractVisualSnippet(text, maxLen = 160) {
  const raw = String(text || '')
    .replace(/\r/g, '\n')
    // 先整块剥除跨行 EJS 脚本块与 XML/HTML 注释及代码块
    .replace(/<%[\s\S]*?%>/g, '\n')
    .replace(/```[\s\S]*?```/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '\n');
  if (!raw.trim()) return '';
  const lines = raw
    .split('\n')
    .map((l) => cleanMarkdownSnippet(l))
    .filter((l) => l && !l.startsWith('<') && !l.startsWith('```') && !l.startsWith('{{') && !RULE_LINE_RE.test(l));
  const prioritized = lines.filter((l) => VISUAL_HINT_RE.test(l));
  const chosen = (prioritized.length ? prioritized : lines).slice(0, 3).join('，');
  return sanitizeLoreText(chosen, maxLen);
}

function getLorebookEntriesArray(charObj) {
  const book = charObj?.data?.character_book || charObj?.character_book;
  if (!book || !book.entries) return [];
  if (Array.isArray(book.entries)) return book.entries;
  if (typeof book.entries === 'object') return Object.values(book.entries);
  return [];
}

function looksLikeCharacterEntry(title, content, keys) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle || cleanTitle.length > 24) return false;
  if (SYSTEM_LORE_ENTRY_RE.test(cleanTitle)) return false;
  // 带长说明冒号的通常是世界/系统/机制条目（但允许「人物：xxx」「档案：xxx」）
  const hasExplicitCharPrefix = CHAR_TITLE_PREFIX_RE.test(cleanTitle);
  const strippedTitle = cleanTitle.replace(CHAR_TITLE_PREFIX_RE, '').replace(/【.*?】/g, '').trim();
  if (!strippedTitle || strippedTitle.length > 14) return false;
  if (!hasExplicitCharPrefix && /[：:]/.test(strippedTitle)) return false;
  if (SYSTEM_LORE_ENTRY_RE.test(strippedTitle)) return false;

  const body = String(content || '');
  if (!body.trim()) return false;
  // 正文如果是 MVU/变量指令脚本，直接排除
  if (/<UpdateVariable>|<JSONPatch>|_\.set\(|registerMvuSchema/i.test(body)) return false;
  // 必须包含明确的视觉/外貌特征词，或标题显式标注为人物/角色/女主档案
  if (hasExplicitCharPrefix) return true;
  if (VISUAL_HINT_RE.test(body)) return true;
  if (Array.isArray(keys) && keys.some((k) => VISUAL_HINT_RE.test(String(k || '')))) return true;
  return false;
}

/**
 * 纯只读提取当前酒馆角色卡本体、卡内自带世界书人物档案（严格经乱红 0 阶段总闸过滤）、
 * 当前楼层在场人物与地点、以及已收藏石碑中的传世重器。
 */
export function extractCardSubjects(
  stContext,
  {
    cardId = null,
    campusStage = 0,
    luanhongUnlocked = false,
    presentActorIds = [],
    placeName = '',
    stones = [],
  } = {},
) {
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: luanhongUnlocked,
  });

  const isBlocked = (text) => !visibility.canMentionName && LUANHONG_SENSITIVE_RE.test(String(text || ''));
  let filteredCount = 0;

  const charObj =
    stContext && Array.isArray(stContext.characters) && stContext.characterId !== undefined && stContext.characterId !== null
      ? stContext.characters[stContext.characterId] || null
      : null;

  const cardName = sanitizeLoreText(charObj?.name || charObj?.data?.name || '', 40);
  const presentSet = new Set(
    (Array.isArray(presentActorIds) ? presentActorIds : [])
      .map((x) => sanitizeLoreText(String(x || ''), 32))
      .filter((x) => {
        if (!x) return false;
        if (isBlocked(x)) {
          filteredCount += 1;
          return false;
        }
        return true;
      }),
  );

  const characters = [];
  const seenNames = new Set();

  // 1. 先抽卡内自带世界书人物档案条目（纯只读，严格过乱红 0 阶段总闸）
  if (charObj) {
    const entries = getLorebookEntriesArray(charObj);
    entries.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      if (entry.enabled === false) return;
      const rawName = String(entry.comment || entry.name || (Array.isArray(entry.keys) ? entry.keys[0] : '') || '').trim();
      const rawContent = String(entry.content || '');
      const rawKeys = Array.isArray(entry.keys) ? entry.keys : Array.isArray(entry.key) ? entry.key : [];
      const combinedCheck = `${rawName} ${rawKeys.join(' ')} ${rawContent}`;
      if (isBlocked(combinedCheck)) {
        filteredCount += 1;
        return;
      }
      if (!looksLikeCharacterEntry(rawName, rawContent, rawKeys)) return;
      const cleanName = sanitizeLoreText(
        rawName.replace(CHAR_TITLE_PREFIX_RE, '').replace(/【.*?】/g, '').trim() || rawName,
        28,
      );
      if (!cleanName || seenNames.has(cleanName)) return;
      seenNames.add(cleanName);
      const isPresent =
        presentSet.has(cleanName) ||
        rawKeys.some((k) => presentSet.has(sanitizeLoreText(String(k || ''), 32)));
      characters.push({
        id: `lore_${entry.id ?? idx}`,
        name: cleanName,
        source: 'lorebook',
        sourceLabel: '卡内世界书档案',
        traits: scrubLuanhongLeak(extractVisualSnippet(rawContent, 180), visibility),
        isPresent,
      });
    });
  }

  // 2. 补充当前楼层 stat_data 探测到的在场人物
  for (const actorName of presentSet) {
    if (seenNames.has(actorName)) continue;
    seenNames.add(actorName);
    characters.push({
      id: `present_${characters.length}`,
      name: actorName,
      source: 'stat_data',
      sourceLabel: '当前楼层在场人物',
      traits: `${actorName}，当前剧情在场角色`,
      isPresent: true,
    });
  }

  // 3. 当前角色卡本体：仅在非群像世界卡，或尚未抽到任何具体角色时加入（避免把整张世界卡名混进人物立绘）
  if (charObj && cardName && !isBlocked(cardName) && !seenNames.has(cardName)) {
    const isMultiWorldCard = WORLD_CARD_NAME_RE.test(cardName) || (characters.length >= 2 && /[·：:]/.test(cardName));
    if (!isMultiWorldCard || characters.length === 0) {
      const desc = [charObj.description, charObj.data?.description, charObj.personality, charObj.data?.personality]
        .filter(Boolean)
        .join('\n');
      const summary = extractVisualSnippet(desc, 180);
      const safeSummary = scrubLuanhongLeak(summary, visibility);
      characters.push({
        id: 'card_main',
        name: cardName,
        source: 'card_main',
        sourceLabel: '当前角色卡本体',
        traits: safeSummary || '当前角色卡主角/主视觉',
        isPresent: presentSet.has(cardName) || presentSet.size === 0,
      });
      seenNames.add(cardName);
    }
  }

  // 排序：在场人物优先
  characters.sort((a, b) => (a.isPresent === b.isPresent ? 0 : a.isPresent ? -1 : 1));

  // 4. 当前场景对象
  const safePlace = scrubLuanhongLeak(sanitizeLoreText(placeName || '', 48), visibility);
  const scenarioText = charObj ? scrubLuanhongLeak(extractVisualSnippet(charObj.scenario || charObj.data?.scenario || '', 140), visibility) : '';
  const scenes = [
    {
      id: 'scene_current',
      name: safePlace || (cardName ? `${cardName} · 当前场景` : '金河风物景致'),
      source: safePlace ? 'stat_data' : 'default',
      sourceLabel: safePlace ? '当前楼层地点' : '默认场景',
      traits: [safePlace ? `地点：${safePlace}` : '', scenarioText || '金河烟火景致，细腻光影与氛围感']
        .filter(Boolean)
        .join('，'),
      isPresent: Boolean(safePlace),
    },
  ];

  // 5. 传世重器对象（来自本机已收藏石碑）
  const relics = [];
  const seenRelic = new Set();
  for (const rec of stones || []) {
    const stone = rec?.stone || rec;
    if (!stone?.relic?.name) continue;
    const rName = scrubLuanhongLeak(sanitizeLoreText(stone.relic.name, 28), visibility);
    if (!rName || seenRelic.has(rName)) continue;
    seenRelic.add(rName);
    const owner = scrubLuanhongLeak(sanitizeLoreText(stone.relic.owner || '', 20), visibility);
    const trail = (stone.relic.trail || []).map((t) => scrubLuanhongLeak(sanitizeLoreText(t, 28), visibility)).join(' → ');
    relics.push({
      id: `relic_${stone.relic.id || relics.length}`,
      name: rName,
      source: 'stone',
      sourceLabel: `${sanitizeLoreText(stone.clan || '金河', 12)}氏石碑重器`,
      traits: `传世重器「${rName}」${owner ? `，原主${owner}` : ''}${trail ? `，流转：${trail}` : ''}，特写静物摄影，无人物`,
      isPresent: false,
    });
  }
  if (!relics.length) {
    relics.push({
      id: 'relic_default',
      name: '金河传世旧物',
      source: 'default',
      sourceLabel: '示例重器',
      traits: '古旧木匣中的传世玉佩与泛黄信笺，微距静物特写，宣纸桌面，无人物',
      isPresent: false,
    });
  }

  return {
    cardName,
    currentPlace: safePlace,
    presentActorIds: [...presentSet],
    characters,
    scenes,
    relics,
    filteredCount,
  };
}

/**
 * 依据所选对象、画风、画幅与微调词，自动拼装正/负面提示词（严格防剧透脱敏）
 */
export function buildStudioPrompt({
  mode = 'character', // 'character' | 'scene' | 'relic'
  subject = null,
  style = null,
  aspect = 'portrait',
  extraPrompt = '',
  sceneNote = '',
  characterDna = '',
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
} = {}) {
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: luanhongUnlocked,
  });
  const ratio = ASPECT_RATIOS[aspect] || ASPECT_RATIOS.portrait;
  const cardDefaultStyleMap = {
    'jinhe.ancient.family': DEFAULT_CARD_STYLES.ancient_ink,
    'jinhe.modern.campus': DEFAULT_CARD_STYLES.modern_campus,
    'jinhe.wasteland.torch': DEFAULT_CARD_STYLES.wasteland_oil,
  };
  const st = style || cardDefaultStyleMap[cardId] || DEFAULT_CARD_STYLES.modern_film;

  const subjectParts = [];
  if (mode === 'character') {
    subjectParts.push('solo character portrait, upper body, expressive details');
  } else if (mode === 'relic') {
    subjectParts.push('still life macro shot of heirloom artifact, dramatic studio lighting, no humans');
  } else {
    subjectParts.push('atmospheric environment scene, wide establishing shot, rich architectural details');
  }
  if (subject?.name) subjectParts.push(subject.name);
  if (subject?.traits) subjectParts.push(subject.traits);
  if (sceneNote) subjectParts.push(sceneNote);
  if (characterDna) subjectParts.push(characterDna);
  if (extraPrompt) subjectParts.push(extraPrompt);

  // 画角色立绘或带在场人物 DNA 时自动剔除画风前缀中的「no characters / no humans」，避免与人物指令冲突
  const stylePrefix =
    mode === 'character' || characterDna
      ? String(st.prefix || '')
          .replace(/(?:^|,\s*)(?:no characters|no humans|no people)(?=,|$)/gi, '')
          .replace(/^,\s*|,\s*$/g, '')
          .replace(/,\s*,+/g, ', ')
          .trim()
      : String(st.prefix || '').trim();

  const rawPositive = [stylePrefix, ...subjectParts].filter(Boolean).join(', ');
  const sceneNegExtra = mode !== 'character' ? (characterDna ? 'crowded people' : 'character portrait, crowded people') : '';
  const rawNegative = [st.negative || 'lowres, blurry, watermark', sceneNegExtra]
    .filter(Boolean)
    .join(', ');

  return {
    prompt: scrubLuanhongLeak(sanitizeImagePrompt(rawPositive, 3600), visibility),
    negativePrompt: scrubLuanhongLeak(sanitizeImagePrompt(rawNegative, 1200), visibility),
    width: ratio.width,
    height: ratio.height,
    aspect: ratio.id,
    styleId: st.id || 'custom',
    styleName: st.name || '自定义画风',
  };
}

function extractImageUrlFromText(text) {
  const str = String(text || '').trim();
  if (!str) return '';
  const dataMatch = str.match(/data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+/i);
  if (dataMatch) return dataMatch[0];
  const mdMatch = str.match(/!\[[^\]]*\]\(([^)\s]+)\)/);
  if (mdMatch && SAFE_IMAGE_RESPONSE_URL_RE.test(mdMatch[1].trim())) return mdMatch[1].trim();
  const urlMatch = str.match(/(?:https?:\/\/|\/user\/images\/|\/img\/)[^\s"'<>)]+/i);
  if (urlMatch && SAFE_IMAGE_RESPONSE_URL_RE.test(urlMatch[0].trim())) return urlMatch[0].trim();
  return '';
}

// 人物面板只持久化一份轻量副本，发送前才做 NAI 画布适配，不裁脸、不拉伸。
async function prepareNaiReference(input) {
  if (typeof document === 'undefined' || typeof Image === 'undefined' || !/^data:image\//i.test(input)) {
    return input.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
  }
  const image = new Image();
  image.src = input;
  await image.decode();
  const aspect = image.naturalWidth / image.naturalHeight;
  const [width, height] = aspect < 0.82 ? [1024, 1536] : aspect > 1.22 ? [1536, 1024] : [1472, 1472];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const w = Math.round(image.naturalWidth * scale);
    const h = Math.round(image.naturalHeight * scale);
    ctx.drawImage(image, Math.floor((width - w) / 2), Math.floor((height - h) / 2), w, h);
    const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!png || !png.size) throw new Error('PNG');
    const encoded = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(png);
    });
    return encoded.split(',')[1];
  } finally {
    canvas.width = canvas.height = 0;
  }
}

/**
 * 双轨真实生图执行器：
 * - 轨 1（零配置）：直连酒馆自带 /sd 斜杠命令（executeSlashCommandsWithOptions / executeSlashCommands）
 * - 轨 2（独立密钥仓）：直连已配置的 OpenAI / NovelAI / ComfyUI / Chatu8 / Baibai 渠道
 */
function sanitizeImagePrompt(raw, maxLen = 7500) {
  return String(raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .replace(/<\/?script\b[^>]*>/gi, '')
    .trim()
    .slice(0, maxLen);
}

const SAFE_IMAGE_RESPONSE_URL_RE = /^(?:https?:\/\/|\/(?!\/)|blob:|data:image\/(?:png|jpe?g|webp|gif);base64,)/i;
const MEDIA_ERR_SECRET_RE = /(sk-[A-Za-z0-9_-]{6,}|AIza[0-9A-Za-z_-]{20,}|pst-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{20,}|Bearer\s+[A-Za-z0-9._-]+|[?&](?:sig|signature|token|key|api_key|auth)=[^&\s]+)/gi;

export async function executeImageGeneration({
  track = 'auto', // 'auto' | 'st_sd' | 'channel'
  channel = '',
  prompt = '',
  negativePrompt = '',
  width = null,
  height = null,
  steps = 28,
  scale = 6,
  seed = null,
  referenceImageBase64 = '',
  referenceStrength = 0.6,
  referenceFidelity = 0.6,
  referenceType = 'character&style',
  config = null,
  vault = null,
  stContext = null,
  fetchImpl = null,
  signal = null,
  timeoutMs = 120000,
} = {}) {
  // 专用于生图提示词的轻量清洗：保留 \n、{} 与 {{}} 权重语法及 NAI V4+ 多角色分行格式
  const cleanPrompt = sanitizeImagePrompt(prompt, 7500);
  if (!cleanPrompt) {
    return { ok: false, code: 'BAD_CODE', message: '生图提示词不能为空' };
  }
  const cleanNeg = sanitizeImagePrompt(negativePrompt, 2000);

  const hasSlashFn =
    typeof stContext?.executeSlashCommandsWithOptions === 'function' ||
    typeof stContext?.executeSlashCommands === 'function' ||
    typeof globalThis.executeSlashCommandsWithOptions === 'function' ||
    typeof globalThis.executeSlashCommands === 'function';

  const isChannelReady = (cid) => {
    const c = config?.channels?.[cid];
    if (!c) return false;
    if (cid === 'comfy' && c.useStProxy) return Boolean(c.base || c.comfyWorkflow);
    return Boolean(c.base);
  };
  // 自动选择可用自定义渠道
  const pickConfiguredChannel = () => {
    if (channel && MEDIA_CHANNELS.includes(channel) && isChannelReady(channel)) {
      return channel;
    }
    for (const cid of MEDIA_CHANNELS) {
      if (isChannelReady(cid)) return cid;
    }
    return '';
  };

  const chosenChannel = pickConfiguredChannel();
  const hasReference = Boolean(referenceImageBase64);
  const unsupportedRef = { ok: false, code: 'REFERENCE_UNSUPPORTED',
    message: '该渠道不能传人物参考图，未发起生图。请切到支持参考图的直连渠道，或先解除参考图。' };
  const useStSd = track === 'st_sd' || (track === 'auto' && (!chosenChannel || !config?.enabled));

  // 轨 1：零配置直连酒馆自带 /sd
  if (hasReference && (useStSd || (channel && chosenChannel !== channel))) return unsupportedRef;
  if (useStSd) {
    if (!hasSlashFn) {
      if (track === 'auto' && chosenChannel) {
        // 自动降级到轨 2
      } else {
        return {
          ok: false,
          code: 'HOST_API_UNAVAILABLE',
          message: '当前环境未暴露酒馆 /sd 斜杠命令，请先在酒馆启用生图扩展或在下方配置独立渠道',
        };
      }
    } else {
      const slashSafePrompt = cleanPrompt.replace(/[\r\n|]+/g, ' ').replace(/^\//, '').trim();
      const cmd = `/sd quiet=true ${slashSafePrompt}`;
      try {
        let rawRes = null;
        if (typeof stContext?.executeSlashCommandsWithOptions === 'function') {
          rawRes = await stContext.executeSlashCommandsWithOptions(cmd, { handleExecutionErrors: false });
        } else if (typeof stContext?.executeSlashCommands === 'function') {
          rawRes = await stContext.executeSlashCommands(cmd);
        } else if (typeof globalThis.executeSlashCommandsWithOptions === 'function') {
          rawRes = await globalThis.executeSlashCommandsWithOptions(cmd, { handleExecutionErrors: false });
        } else {
          rawRes = await globalThis.executeSlashCommands(cmd);
        }
        const pipeVal = typeof rawRes === 'string' ? rawRes : String(rawRes?.pipe || rawRes?.result || '');
        const imageUrl = extractImageUrlFromText(pipeVal);
        if (!imageUrl || !SAFE_IMAGE_RESPONSE_URL_RE.test(imageUrl.trim())) {
          return {
            ok: false,
            code: imageUrl ? 'UNSAFE_IMAGE_URL' : 'SD_EMPTY_IMAGE',
            message: imageUrl ? '酒馆 /sd 返回的图片地址协议不安全，已拦截' : '酒馆 /sd 未返回有效图片地址，已保留原有图片',
            pipeText: pipeVal.slice(0, 240),
          };
        }
        return {
          ok: true,
          track: 'st_sd',
          channel: 'st_sd',
          imageUrl,
          pipeText: pipeVal.slice(0, 240),
          prompt: cleanPrompt,
          negativePrompt: cleanNeg,
          width: Number(width) > 0 ? Number(width) : 832,
          height: Number(height) > 0 ? Number(height) : 1216,
        };
      } catch (err) {
        return {
          ok: false,
          code: 'SD_EXEC_FAILED',
          message: `酒馆 /sd 生图执行失败：${err?.message || '未知错误'}`,
        };
      }
    }
  }

  // 轨 2：独立密钥仓直连多渠道真实请求
  const targetChannel = chosenChannel || (MEDIA_CHANNELS.includes(channel) ? channel : '');
  if (!targetChannel || !isChannelReady(targetChannel)) {
    return {
      ok: false,
      code: 'CHANNEL_NOT_CONFIGURED',
      message: '尚未配置有效的生图渠道接口地址（请在底部「高级生图渠道」中填写 Base URL）',
    };
  }

  const chCfg = config.channels[targetChannel];
  const apiKey = vault ? vault.getChannelKey(targetChannel) : '';
  const doFetch = fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
  if (!doFetch) {
    return { ok: false, code: 'FETCH_UNAVAILABLE', message: '当前运行环境不支持 fetch 网络请求' };
  }

  const base = String(chCfg.base || '').replace(/\/+$/, '');
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const mergePromptParts = (...parts) => {
    const out = [];
    for (const p of parts) {
      const s = String(p || '').trim().replace(/^,+|,+$/g, '').trim();
      if (!s) continue;
      if (!out.some((prev) => prev.toLowerCase() === s.toLowerCase())) out.push(s);
    }
    return out.join(', ');
  };
  const finalPrompt = mergePromptParts(chCfg.artistPrompt, chCfg.positivePrompt, cleanPrompt);
  const finalNeg = mergePromptParts(chCfg.negativePrompt, cleanNeg);
  const effWidth = Number(width) > 0 ? Number(width) : (chCfg.width || 832);
  const effHeight = Number(height) > 0 ? Number(height) : (chCfg.height || 1216);
  const effSteps = Number(chCfg.steps) || Number(steps) || 28;
  const effScale = Number(chCfg.scale) || Number(scale) || (targetChannel === 'novel' ? 5.5 : 6);
  const parsedSeed = seed === null || seed === undefined || seed === '' ? -1 : Number(seed);
  const effSeed = Number.isInteger(parsedSeed) && parsedSeed >= 0
    ? parsedSeed
    : Math.floor(Math.random() * 2147483647);
  let effModel = chCfg.model || '';
  const mapOpenAiImageSize = (modelName, w, h) => {
    const m = String(modelName || '').toLowerCase();
    if (/^dall-e-2$/.test(m)) return '1024x1024';
    if (/^dall-e-3$/.test(m)) return w === h ? '1024x1024' : w > h ? '1792x1024' : '1024x1792';
    return w === h ? '1024x1024' : w > h ? '1536x1024' : '1024x1536';
  };

  let endpoint = base;
  let bodyPayload = {};
  let isWaveSpeed = false;
  let editForm = null;
  if (hasReference && !['novel', 'openai'].includes(targetChannel)) return unsupportedRef;

  if (targetChannel === 'openai') {
    if (/wavespeed/i.test(base) || /wavespeed[-_]?ai\//i.test(chCfg.model || '')) {
      if (hasReference) return unsupportedRef;
      isWaveSpeed = true;
      const wsModel = String(chCfg.model || '').replace(/^\/+/, '');
      if (!/^[a-z0-9_-]+(?:\/[a-z0-9_.-]+)+$/i.test(wsModel)) {
        return { ok: false, code: 'BAD_WAVESPEED_MODEL', message: '请填写合法的 WaveSpeed 模型路径（如 wavespeed-ai/flux-dev）' };
      }
      effModel = wsModel;
      endpoint = `${base.replace(/\/api\/v3\/?.*$/i, '').replace(/\/+$/, '')}/api/v3/${wsModel}`;
      bodyPayload = {
        prompt: finalPrompt,
        negative_prompt: finalNeg,
        size: `${effWidth}*${effHeight}`,
        seed: effSeed,
        enable_base64_output: true,
      };
    } else if (chCfg.method === 'chat') {
      effModel = chCfg.model || 'gpt-image-1';
      endpoint = /\/chat\/completions$/i.test(base) ? base : `${base}/chat/completions`;
      bodyPayload = {
        model: effModel,
        messages: [{ role: 'user', content: hasReference ? [
          { type: 'text', text: 'Use the reference for character identity and facial features. ' + finalPrompt },
          { type: 'image_url', image_url: { url: referenceImageBase64 } },
        ] : finalPrompt }],
      };
    } else if (hasReference) {
      if (/^dall-e/i.test(chCfg.model || '')) return unsupportedRef;
      const ref = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i.exec(referenceImageBase64);
      if (!ref) return { ok: false, code: 'BAD_REFERENCE', message: '参考图格式无效，请重新选择图片' };
      effModel = chCfg.model || 'gpt-image-1';
      endpoint = base.replace(/\/images\/(?:generations|edits)\/?$/i, '').replace(/\/$/, '') + '/images/edits';
      delete headers['Content-Type'];
      editForm = new FormData();
      editForm.append('model', effModel);
      editForm.append('prompt', 'Keep the identity and facial features of the reference person. ' + finalPrompt);
      editForm.append('size', mapOpenAiImageSize(effModel, effWidth, effHeight));
      const bytes = Uint8Array.from(atob(ref[2]), c => c.charCodeAt(0));
      editForm.append('image', new Blob([bytes], { type: ref[1] }), 'reference.' + ref[1].split('/')[1]);
    } else {
      effModel = chCfg.model || 'dall-e-3';
      endpoint = /\/images\/generations$/i.test(base) ? base : `${base}/images/generations`;
      bodyPayload = {
        model: effModel,
        prompt: finalPrompt,
        n: 1,
        size: mapOpenAiImageSize(effModel, effWidth, effHeight),
      };
    }
  } else if (targetChannel === 'novel') {
    endpoint = /\/generate-image$/i.test(base) ? base : `${base}/ai/generate-image`;
    const naiModel = chCfg.model || 'nai-diffusion-4-5-full';
    effModel = naiModel;
    const isV4 = /^nai-diffusion-[45]/i.test(naiModel);
    const parseNaiCenter = (val) => {
      const m = /^([A-E])([1-5])$/i.exec(String(val || '').trim());
      return m ? { x: (2 * (m[1].toUpperCase().charCodeAt(0) - 65) + 1) / 10, y: (2 * Number(m[2]) - 1) / 10 } : { x: 0.5, y: 0.5 };
    };
    const parseNaiCharacters = (rawPrompt) => {
      const discovered = [
        ...String(rawPrompt || '').matchAll(
          /(?:^|\n)\s*Character\s+\d+\s+Prompt\s*[:：]\s*([^|\r\n]+)(?:\|[ \t]*centers\s*:\s*([A-E][1-5]))?/gi,
        ),
      ].map((m) => ({ prompt: m[1].trim(), center: m[2] || '' }));
      return discovered
        .slice(0, 6)
        .map((item) => ({ char_caption: item.prompt.slice(0, 1200), centers: [parseNaiCenter(item.center)] }))
        .filter((item) => item.char_caption);
    };
    const characters = isV4 ? parseNaiCharacters(finalPrompt) : [];
    const sceneCaption = characters.length
      ? finalPrompt
          .replace(/\n\s*Character\s+\d+\s+Prompt[\s\S]*/i, '')
          .replace(/^Scene Composition\s*[:：]\s*/i, '')
          .trim() || finalPrompt
      : finalPrompt;
    const naiParams = {
      params_version: 3,
      width: effWidth,
      height: effHeight,
      steps: effSteps,
      scale: effScale,
      seed: effSeed,
      sampler: chCfg.sampler || 'k_euler_ancestral',
      noise_schedule: chCfg.noiseSchedule || 'karras',
      sm: isV4 ? false : Boolean(chCfg.sm),
      sm_dyn: isV4 ? false : Boolean(chCfg.smDyn),
      cfg_rescale: Number(chCfg.cfgRescale) || 0,
      dynamic_thresholding: Boolean(chCfg.dynamicThresholding),
      ucPreset: Number.isInteger(chCfg.ucPreset) ? chCfg.ucPreset : 0,
      qualityToggle: chCfg.qualityToggle !== false,
      n_samples: 1,
      legacy: false,
      legacy_v3_extend: false,
      negative_prompt: finalNeg,
    };
    if (isV4) {
      naiParams.v4_prompt = {
        caption: { base_caption: sceneCaption, char_captions: characters },
        use_coords: characters.length > 0,
        use_order: true,
      };
      naiParams.v4_negative_prompt = {
        caption: {
          base_caption: finalNeg,
          char_captions: characters.map((item) => ({ ...item, char_caption: '' })),
        },
      };
      if (characters.length > 0) {
        naiParams.characterPrompts = characters.map((item) => ({
          prompt: item.char_caption,
          uc: '',
          center: item.centers[0],
        }));
      }
    }
    if (hasReference) {
      const v5 = /^nai-diffusion-5(?:-|$)/i.test(naiModel);
      if (!v5 && !/^nai-diffusion-4-5(?:-|$)/i.test(naiModel)) {
        return { ok: false, code: 'NAI_REFERENCE_MODEL',
          message: '此模型不支持精准参考。请选择 NAI V4.5 或 V5，或解除参考图。未发起生图。' };
      }
      let image;
      try { image = await prepareNaiReference(String(referenceImageBase64)); } catch { /* 下方统一提示 */ }
      if (!image) return { ok: false, code: 'BAD_REFERENCE', message: '无法转换参考图，请重新选图。未发起生图。' };
      const strength = Math.min(v5 ? 5 : 1, Math.max(0, Number(referenceStrength) || 0));
      const fidelity = Math.min(1, Math.max(0, Number(referenceFidelity) || 0));
      naiParams.director_reference_images = [image];
      naiParams.director_reference_descriptions = [
        { caption: { base_caption: String(referenceType || 'character'), char_captions: [] }, legacy_uc: false },
      ];
      naiParams.director_reference_information_extracted = [1];
      naiParams.director_reference_strength_values = [strength];
      naiParams.director_reference_secondary_strength_values = [v5 ? 0 : Math.round((1 - fidelity) * 100) / 100];
    }
    bodyPayload = {
      input: sceneCaption,
      model: naiModel,
      action: 'generate',
      parameters: naiParams,
    };
  } else if (targetChannel === 'comfy' && chCfg.useStProxy) {
    // 借鉴九号随身机：通过酒馆服务端 /api/sd/comfy/generate 代理调用本地 ComfyUI，彻底绕开浏览器 CORS
    if (!chCfg.comfyWorkflow) {
      return {
        ok: false,
        code: 'MISSING_COMFY_WORKFLOW',
        message: 'ComfyUI 代理模式需要先在高级渠道中填写 API 格式工作流 JSON',
      };
    }
    endpoint = '/api/sd/comfy/generate';
    delete headers.Authorization;
    const stHeaders = typeof stContext?.getRequestHeaders === 'function' ? stContext.getRequestHeaders() : {};
    Object.assign(headers, stHeaders);
    const slots = {
      prompt: finalPrompt,
      negative_prompt: finalNeg,
      width: effWidth,
      height: effHeight,
      steps: effSteps,
      cfg: effScale,
      scale: effScale,
      model_name: chCfg.model || '',
      seed: effSeed,
    };
    const fillWorkflow = (val) => {
      if (Array.isArray(val)) return val.map(fillWorkflow);
      if (val && typeof val === 'object') {
        return Object.fromEntries(Object.entries(val).map(([k, v]) => [k, fillWorkflow(v)]));
      }
      if (typeof val !== 'string') return val;
      const exact = /^%([a-z_]+)%$/i.exec(val);
      if (exact && Object.hasOwn(slots, exact[1].toLowerCase())) return slots[exact[1].toLowerCase()];
      return val.replace(/%([a-z_]+)%/gi, (full, name) => (Object.hasOwn(slots, name.toLowerCase()) ? String(slots[name.toLowerCase()]) : full));
    };
    let parsedWorkflow = null;
    try {
      parsedWorkflow = fillWorkflow(JSON.parse(chCfg.comfyWorkflow));
    } catch {
      return { ok: false, code: 'BAD_COMFY_WORKFLOW', message: 'ComfyUI 工作流 JSON 格式无效，请检查后重试' };
    }
    bodyPayload = {
      url: base,
      prompt: JSON.stringify(parsedWorkflow),
      negative_prompt: finalNeg,
      width: effWidth,
      height: effHeight,
      steps: effSteps,
      cfg_scale: effScale,
      seed: effSeed,
      model: chCfg.model || undefined,
    };
  } else {
    // comfy(直连) / chatu8 / baibai 通用 JSON 生图接口
    bodyPayload = {
      model: chCfg.model || undefined,
      prompt: finalPrompt,
      negative_prompt: finalNeg,
      width: effWidth,
      height: effHeight,
      steps: effSteps,
      cfg_scale: effScale,
      seed: effSeed,
    };
  }

  const extractImageFromZipBytes = async (zipBytes) => {
    if (zipBytes.length < 30 || zipBytes[0] !== 0x50 || zipBytes[1] !== 0x4b || zipBytes[2] !== 0x03 || zipBytes[3] !== 0x04) {
      return null;
    }
    const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
    const method = view.getUint16(8, true);
    let compSize = view.getUint32(18, true);
    const nameLen = view.getUint16(26, true);
    const extraLen = view.getUint16(28, true);
    const dataStart = 30 + nameLen + extraLen;
    if (dataStart >= zipBytes.length) return null;
    if (compSize === 0) {
      // 流式 ZIP（Data Descriptor）从 Central Directory 读真实压缩长度，兜底查找 PK\x01\x02 / PK\x07\x08
      for (let i = zipBytes.length - 22; i >= Math.max(0, zipBytes.length - 65558); i -= 1) {
        if (zipBytes[i] === 0x50 && zipBytes[i + 1] === 0x4b && zipBytes[i + 2] === 0x05 && zipBytes[i + 3] === 0x06) {
          const cdOffset = view.getUint32(i + 16, true);
          if (cdOffset + 46 <= zipBytes.length && zipBytes[cdOffset] === 0x50 && zipBytes[cdOffset + 1] === 0x4b && zipBytes[cdOffset + 2] === 0x01 && zipBytes[cdOffset + 3] === 0x02) {
            compSize = view.getUint32(cdOffset + 20, true);
          }
          break;
        }
      }
      if (compSize === 0) {
        for (let i = dataStart; i <= zipBytes.length - 4; i += 1) {
          if (zipBytes[i] === 0x50 && zipBytes[i + 1] === 0x4b && ((zipBytes[i + 2] === 0x07 && zipBytes[i + 3] === 0x08) || (zipBytes[i + 2] === 0x01 && zipBytes[i + 3] === 0x02))) {
            compSize = i - dataStart;
            break;
          }
        }
      }
    }
    const sliceEnd = compSize > 0 && dataStart + compSize <= zipBytes.length ? dataStart + compSize : zipBytes.length;
    const payload = zipBytes.subarray(dataStart, sliceEnd);
    if (method === 0) return payload;
    if (method === 8 && typeof DecompressionStream === 'function') {
      const MAX_DECOMPRESSED_ZIP_BYTES = 32 * 1024 * 1024;
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      const reader = ds.readable.getReader();
      const writeTask = (async () => {
        try {
          await writer.write(payload);
          await writer.close();
        } catch {
          // 忽略 reader 提前取消引发的写端异常
        }
      })();
      const chunks = [];
      let total = 0;
      let overflow = false;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) {
            total += value.length;
            if (total > MAX_DECOMPRESSED_ZIP_BYTES) {
              overflow = true;
              await reader.cancel().catch(() => {});
              break;
            }
            chunks.push(value);
          }
        }
      } catch {
        await writeTask.catch(() => {});
        return null;
      }
      await writeTask.catch(() => {});
      if (overflow) return null;
      const merged = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) {
        merged.set(c, off);
        off += c.length;
      }
      return merged;
    }
    return null;
  };

  const encodeBinaryImage = (bytes, declaredMime) => {
    const check = validateMediaBinary({ bytes, declaredMime });
    if (!check.ok) {
      return {
        ok: false,
        code: check.code,
        message: `生图渠道 ${targetChannel} 返回的图片数据无效：${check.message}`,
      };
    }
    let b64;
    if (typeof btoa === 'function') {
      const parts = [];
      const CHUNK = 8192;
      for (let i = 0; i < bytes.length; i += CHUNK) {
        parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK)));
      }
      b64 = btoa(parts.join(''));
    } else {
      b64 = Buffer.from(bytes).toString('base64');
    }
    return {
      ok: true,
      track: 'channel',
      channel: targetChannel,
      model: effModel,
      imageUrl: `data:${check.mime};base64,${b64}`,
      prompt: finalPrompt,
      negativePrompt: finalNeg,
      width: check.width || effWidth,
      height: check.height || effHeight,
      steps: effSteps,
      cfgScale: effScale,
      seed: effSeed,
    };
  };

  const trimmedEndpoint = String(endpoint || '').trim();
  if (!/^(?:https?:\/\/|\/(?!\/))/i.test(trimmedEndpoint)) {
    return {
      ok: false,
      code: 'INVALID_ENDPOINT_PROTOCOL',
      message: `生图渠道 ${targetChannel} 地址协议不受支持，仅允许 http(s):// 或同源相对路径`,
    };
  }

  const reqController = typeof AbortController === 'function' ? new AbortController() : null;
  let abortedByUser = Boolean(signal?.aborted);
  let timedOut = false;
  const onExternalAbort = () => {
    abortedByUser = true;
    try { reqController?.abort(); } catch {}
  };
  if (signal && typeof signal.addEventListener === 'function') {
    if (signal.aborted) onExternalAbort();
    else signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const effectiveTimeout = Math.max(5000, Math.min(300000, Number(timeoutMs) || 120000));
  const reqTimer = reqController
    ? setTimeout(() => {
        timedOut = true;
        try { reqController.abort(); } catch {}
      }, effectiveTimeout)
    : null;

  try {
    if (abortedByUser) {
      return { ok: false, code: 'ABORTED', message: `生图渠道 ${targetChannel} 请求已取消` };
    }
    const resp = await doFetch(trimmedEndpoint, {
      method: 'POST',
      headers,
      body: editForm || JSON.stringify(bodyPayload),
      signal: reqController ? reqController.signal : undefined,
    });
    if (!resp || !resp.ok) {
      let detail = '';
      try {
        if (resp && typeof resp.text === 'function') {
          const errRaw = (await resp.text()).trim();
          if (errRaw && !/^\s*(?:<!doctype\s+html|<html\b)/i.test(errRaw)) {
            try {
              const errJson = JSON.parse(errRaw);
              detail = String(
                errJson?.error?.message ||
                  errJson?.message ||
                  errJson?.detail ||
                  (typeof errJson?.error === 'string' ? errJson.error : '') ||
                  '',
              ).trim();
            } catch {
              detail = errRaw;
            }
          }
        }
      } catch {}
      const safeDetail = detail
        .replace(MEDIA_ERR_SECRET_RE, '***')
        .replace(/\s+/g, ' ')
        .slice(0, 240);
      return {
        ok: false,
        code: 'UPSTREAM_ERROR',
        message: `生图渠道 ${targetChannel} 返回异常（HTTP ${resp?.status ?? 'unknown'}）${safeDetail ? `：${safeDetail}` : ''}`,
      };
    }
    const contentType = String(resp.headers?.get?.('content-type') || '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
      return {
        ok: false,
        code: 'UPSTREAM_HTML_ERROR',
        message: `生图渠道 ${targetChannel} 返回了网页错误页（HTML），未生成图片`,
      };
    }
    if (contentType.startsWith('image/')) {
      const buf = await resp.arrayBuffer();
      return encodeBinaryImage(new Uint8Array(buf), contentType.split(';')[0]);
    }
    if (contentType.includes('zip') || contentType.includes('octet-stream')) {
      const buf = await resp.arrayBuffer();
      const rawBytes = new Uint8Array(buf);
      const pngBytes = (await extractImageFromZipBytes(rawBytes)) || rawBytes;
      // 传空 declaredMime 交由二进制魔数头识别真实格式（PNG/JPEG/WebP），避免误拒非 PNG
      return encodeBinaryImage(pngBytes, '');
    }
    let json = null;
    if (typeof resp.text === 'function') {
      const rawText = await resp.text();
      if (/^\s*(?:<!doctype\s+html|<html\b)/i.test(rawText)) {
        return {
          ok: false,
          code: 'UPSTREAM_HTML_ERROR',
          message: `生图渠道 ${targetChannel} 返回了网页错误页（HTML），未生成图片`,
        };
      }
      try {
        json = JSON.parse(rawText);
      } catch {
        return {
          ok: false,
          code: 'UPSTREAM_INVALID_RESPONSE',
          message: `生图渠道 ${targetChannel} 返回了非 JSON 响应，解析失败`,
        };
      }
    } else {
      json = await resp.json();
    }
    let imageUrl = '';
    if (isWaveSpeed) {
      let wsData = json?.data || json;
      const pollBase = base.replace(/\/api\/v3\/?.*$/i, '').replace(/\/+$/, '');
      if (!wsData?.outputs?.length && /^[\w-]+$/.test(String(wsData?.id || ''))) {
        const pollUrl = `${pollBase}/api/v3/predictions/${wsData.id}/result`;
        const pollHeaders = apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
        for (let attempt = 0; attempt < 45; attempt += 1) {
          if (abortedByUser || timedOut || reqController?.signal?.aborted) break;
          await new Promise((r) => setTimeout(r, 1500));
          if (abortedByUser || timedOut || reqController?.signal?.aborted) break;
          const pResp = await doFetch(pollUrl, {
            method: 'GET',
            headers: pollHeaders,
            signal: reqController ? reqController.signal : undefined,
          });
          if (!pResp.ok) break;
          const pJson = await pResp.json();
          wsData = pJson?.data || pJson;
          if (wsData?.outputs?.length) break;
          if (/failed|canceled/i.test(String(wsData?.status || ''))) {
            return { ok: false, code: 'WAVESPEED_FAILED', message: 'WaveSpeed 生成失败或已取消' };
          }
        }
      }
      const firstOut = Array.isArray(wsData?.outputs) ? String(wsData.outputs[0] || '') : '';
      if (firstOut) {
        imageUrl = firstOut.startsWith('data:') || firstOut.startsWith('http') || firstOut.startsWith('/')
          ? firstOut
          : `data:image/png;base64,${firstOut}`;
      }
    }
    if (!imageUrl && json?.data?.[0]?.b64_json) {
      imageUrl = `data:image/png;base64,${json.data[0].b64_json}`;
    } else if (!imageUrl && json?.data?.[0]?.url) {
      imageUrl = String(json.data[0].url);
    } else if (!imageUrl && (json?.url || json?.image_url)) {
      imageUrl = String(json.url || json.image_url);
    } else if (!imageUrl && json?.image) {
      const rawImg = String(json.image);
      imageUrl = rawImg.startsWith('data:') || rawImg.startsWith('http') || rawImg.startsWith('/')
        ? rawImg
        : `data:image/png;base64,${rawImg}`;
    } else if (!imageUrl && Array.isArray(json?.images) && json.images[0]) {
      const first = String(json.images[0]);
      imageUrl = first.startsWith('data:') || first.startsWith('http') || first.startsWith('/')
        ? first
        : `data:image/png;base64,${first}`;
    } else if (!imageUrl && json?.choices?.[0]?.message) {
      const msg = json.choices[0].message;
      const image = msg.images?.[0] || (Array.isArray(msg.content) && msg.content.find(x => x?.image_url));
      imageUrl = image?.image_url?.url || image?.image_url || extractImageUrlFromText(msg.content);
      if (typeof imageUrl !== 'string') imageUrl = '';

    }

    if (!imageUrl || !SAFE_IMAGE_RESPONSE_URL_RE.test(imageUrl.trim())) {
      return {
        ok: false,
        code: imageUrl ? 'UNSAFE_IMAGE_URL' : 'EMPTY_IMAGE_RESPONSE',
        message: imageUrl
          ? `渠道 ${targetChannel} 返回的图片地址协议不安全，已拦截`
          : `渠道 ${targetChannel} 请求成功但未解析到图片地址`,
      };
    }

    return {
      ok: true,
      track: 'channel',
      channel: targetChannel,
      model: effModel,
      imageUrl,
      prompt: cleanPrompt,
      negativePrompt: cleanNeg,
      width: effWidth,
      height: effHeight,
      steps: effSteps,
      cfgScale: effScale,
      seed: effSeed,
    };
  } catch (err) {
    if (abortedByUser) {
      return { ok: false, code: 'ABORTED', message: `生图渠道 ${targetChannel} 请求已取消` };
    }
    if (timedOut) {
      return { ok: false, code: 'TIMEOUT', message: `生图渠道 ${targetChannel} 请求超时` };
    }
    const safeMsg = String(err?.message || '网络异常').replace(MEDIA_ERR_SECRET_RE, '[REDACTED]');
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: `连接生图渠道 ${targetChannel} 失败：${safeMsg}`,
    };
  } finally {
    if (reqTimer) clearTimeout(reqTimer);
    if (signal && typeof signal.removeEventListener === 'function') {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export const MAX_GALLERY_INLINE_DATA_URL_CHARS = 360_000;
export const MAX_GALLERY_DATA_URL_CHARS = Math.ceil((10 * 1024 * 1024 * 4) / 3) + 128;

export function normalizePortraitGalleryItem(raw = {}) {
  const id = cleanStr(raw.id, 64) || `gal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const cardId = cleanStr(raw.cardId, 64) || 'global';
  const actorId = cleanStr(raw.actorId || raw.subjectId, 80);
  const subjectName = sanitizeLoreText(raw.subjectName || raw.subjectLabel || '未命名对象', 36);
  const ownerId = cleanStr(raw.ownerId, 64) || 'local';
  const stage = cleanStr(raw.stage, 48);
  const visibility = raw.visibility === 'private' ? 'private' : 'shared';
  const mode = ['character', 'scene', 'relic'].includes(raw.mode) ? raw.mode : 'character';
  const styleName = sanitizeLoreText(raw.styleName || '', 48);
  const aspect = ASPECT_RATIOS[raw.aspect] ? raw.aspect : 'portrait';
  const prompt = sanitizeLoreText(raw.prompt || '', 500);
  // 允许常规安全 URL 及不超过 10 MiB 上限的 data:image URL；超过 360k 字符由 saveGalleryItem 外置落原件仓，不再静默清空
  const rawImg = typeof raw.imageUrl === 'string' ? raw.imageUrl.trim() : '';
  const imageUrl =
    rawImg.toLowerCase().startsWith('data:image/') && rawImg.length > MAX_GALLERY_DATA_URL_CHARS
      ? ''
      : SAFE_IMAGE_RESPONSE_URL_RE.test(rawImg)
        ? rawImg
        : '';
  return {
    id,
    cardId,
    actorId,
    subjectId: actorId,
    subjectName,
    ownerId,
    stage,
    visibility,
    selected: Boolean(raw.selected),
    originalSha256: cleanStr(raw.originalSha256, 80) || null,
    originalAssetId: cleanStr(raw.originalAssetId, 80) || null,
    mode,
    styleName,
    aspect,
    prompt,
    imageUrl,
    createdAt: Number(raw.createdAt) || Date.now(),
  };
}

// =========================================================================
// v4.0 F3 媒体原件保护、魔数与尺寸校验、同名防串图绑定、五级画风与删除引用保护
// =========================================================================

export const MEDIA_LIMITS = Object.freeze({
  maxBytes: 10 * 1024 * 1024,
  maxWidth: 4096,
  maxHeight: 4096,
  maxPixels: 16_777_216,
  maxAssets: 200,
});

const ALLOWED_MEDIA_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function toUint8Array(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  return null;
}

function readAscii(bytes, start, len) {
  let out = '';
  const end = Math.min(bytes.length, start + len);
  for (let i = start; i < end; i += 1) out += String.fromCharCode(bytes[i]);
  return out;
}

function readU32BE(bytes, offset) {
  return ((bytes[offset] << 24) >>> 0) + (bytes[offset + 1] << 16) + (bytes[offset + 2] << 8) + bytes[offset + 3];
}

function readU16BE(bytes, offset) {
  return (bytes[offset] << 8) + bytes[offset + 1];
}

function readU16LE(bytes, offset) {
  return bytes[offset] + (bytes[offset + 1] << 8);
}

function inspectPngMetadataChunks(bytes) {
  let isCharacterCardPng = false;
  let hasGenerationParams = false;
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const len = readU32BE(bytes, offset);
    const type = readAscii(bytes, offset + 4, 4);
    const dataStart = offset + 8;
    const nextOffset = dataStart + len + 4;
    if (nextOffset > bytes.length || nextOffset <= offset) break;
    if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
      const head = readAscii(bytes, dataStart, Math.min(len, 24)).toLowerCase();
      if (head.startsWith('chara\0') || head.startsWith('ccv3\0')) isCharacterCardPng = true;
      if (head.startsWith('parameters\0') || head.startsWith('prompt\0') || head.startsWith('workflow\0')) {
        hasGenerationParams = true;
      }
    }
    if (type === 'IEND') break;
    offset = nextOffset;
  }
  return { isCharacterCardPng, hasGenerationParams };
}

export function detectImageBinaryHeader(rawBytes) {
  const bytes = toUint8Array(rawBytes);
  if (!bytes || bytes.length < 12) return { ok: false, code: 'INVALID_MAGIC_HEADER', message: '文件内容过短，不是合法图片' };

  // PNG: 89 50 4E 47 0D 0A 1A 0A + IHDR
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a &&
    readAscii(bytes, 12, 4) === 'IHDR'
  ) {
    const width = readU32BE(bytes, 16);
    const height = readU32BE(bytes, 20);
    const meta = inspectPngMetadataChunks(bytes);
    return { ok: true, mime: 'image/png', width, height, ...meta };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    let offset = 2;
    let width = 0;
    let height = 0;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset += 1; continue; }
      const marker = bytes[offset + 1];
      offset += 2;
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.length) break;
      const segLen = readU16BE(bytes, offset);
      if (segLen < 2 || offset + segLen > bytes.length) break;
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (offset + 7 <= bytes.length) {
          height = readU16BE(bytes, offset + 3);
          width = readU16BE(bytes, offset + 5);
        }
        break;
      }
      offset += segLen;
    }
    return { ok: true, mime: 'image/jpeg', width, height, isCharacterCardPng: false, hasGenerationParams: false };
  }

  // WebP: RIFF .... WEBP
  if (bytes.length >= 30 && readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'WEBP') {
    const chunk = readAscii(bytes, 12, 4);
    let width = 0;
    let height = 0;
    if (chunk === 'VP8X' && bytes.length >= 30) {
      width = 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16);
      height = 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16);
    } else if (chunk === 'VP8 ' && bytes.length >= 30) {
      width = readU16LE(bytes, 26) & 0x3fff;
      height = readU16LE(bytes, 28) & 0x3fff;
    } else if (chunk === 'VP8L' && bytes.length >= 25) {
      const b0 = bytes[21];
      const b1 = bytes[22];
      const b2 = bytes[23];
      const b3 = bytes[24];
      width = 1 + (((b1 & 0x3f) << 8) | b0);
      height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    }
    return { ok: true, mime: 'image/webp', width, height, isCharacterCardPng: false, hasGenerationParams: false };
  }

  return { ok: false, code: 'INVALID_MAGIC_HEADER', message: '文件头魔数与合法 PNG/JPEG/WebP 图片不符（疑似伪格式）' };
}

export function validateMediaBinary({ bytes: rawBytes, declaredMime = '', limits = MEDIA_LIMITS } = {}) {
  const lim = { ...MEDIA_LIMITS, ...(limits || {}) };
  const bytes = toUint8Array(rawBytes);
  if (!bytes || bytes.length === 0) {
    return { ok: false, code: 'EMPTY_MEDIA', message: '媒体文件为空' };
  }
  if (bytes.length > lim.maxBytes) {
    return { ok: false, code: 'FILE_TOO_LARGE', message: `文件体积 ${bytes.length}B 超出上限 ${lim.maxBytes}B` };
  }
  const normDecl = String(declaredMime || '').trim().toLowerCase().split(';')[0];
  if (normDecl && !ALLOWED_MEDIA_MIMES.has(normDecl)) {
    return { ok: false, code: 'UNSUPPORTED_MIME', message: `不支持的媒体类型：${normDecl}` };
  }
  const header = detectImageBinaryHeader(bytes);
  if (!header.ok) return header;
  if (normDecl && normDecl !== header.mime) {
    return {
      ok: false,
      code: 'MIME_HEADER_MISMATCH',
      message: `声明类型 ${normDecl} 与真实文件头 ${header.mime} 不一致（拒绝伪格式）`,
    };
  }
  if (!Number.isInteger(header.width) || !Number.isInteger(header.height) || header.width <= 0 || header.height <= 0) {
    return { ok: false, code: 'INVALID_DIMENSIONS', message: '无法解析合法图片宽高尺寸' };
  }
  if (header.width > lim.maxWidth || header.height > lim.maxHeight || header.width * header.height > lim.maxPixels) {
    return {
      ok: false,
      code: 'DIMENSIONS_EXCEEDED',
      message: `图片尺寸 ${header.width}x${header.height} 超出安全上限`,
    };
  }
  return {
    ok: true,
    mime: header.mime,
    byteLength: bytes.length,
    width: header.width,
    height: header.height,
    isCharacterCardPng: Boolean(header.isCharacterCardPng),
    hasGenerationParams: Boolean(header.hasGenerationParams),
  };
}

export async function importMediaAsset({
  bytes: rawBytes,
  declaredMime = '',
  ownerId = 'local',
  cardId = 'global',
  actorId = '',
  actorName = '',
  usage = 'portrait',
  stage = '',
  outfit = '',
  expression = '',
  scene = '',
  visibility = 'shared',
  source = 'import',
  existingCount = 0,
  limits = MEDIA_LIMITS,
} = {}) {
  const lim = { ...MEDIA_LIMITS, ...(limits || {}) };
  if (Number(existingCount) >= lim.maxAssets) {
    return { ok: false, code: 'ASSET_LIMIT_EXCEEDED', message: `媒体资源数量已达上限（${lim.maxAssets}）` };
  }
  const bytes = toUint8Array(rawBytes);
  const check = validateMediaBinary({ bytes, declaredMime, limits: lim });
  if (!check.ok) return check;
  const originalSha256 = await sha256Hex(bytes);
  const assetId = `med_${originalSha256.slice(0, 12)}_${Date.now().toString(36)}`;
  return {
    ok: true,
    asset: {
      assetId,
      ownerId: cleanStr(ownerId, 64) || 'local',
      cardId: cleanStr(cardId, 64) || 'global',
      actorId: cleanStr(actorId, 80),
      actorName: sanitizeLoreText(actorName || '', 36),
      usage: cleanStr(usage, 32) || 'portrait',
      originalSha256,
      mime: check.mime,
      byteLength: check.byteLength,
      width: check.width,
      height: check.height,
      source: cleanStr(source, 32) || 'import',
      visibility: visibility === 'private' ? 'private' : 'shared',
      isOriginal: true,
      readonlyOriginal: true,
      derivedFromId: null,
      isCharacterCardPng: check.isCharacterCardPng,
      hasGenerationParams: check.hasGenerationParams,
      tags: {
        stage: cleanStr(stage, 48),
        outfit: cleanStr(outfit, 48),
        expression: cleanStr(expression, 48),
        scene: cleanStr(scene, 64),
      },
      createdAt: Date.now(),
    },
  };
}

export function createDerivedThumbnailSpec(originalAsset, { format = 'image/webp', maxEdge = 320, stripPrivateMetadata = true } = {}) {
  if (!originalAsset?.assetId || !originalAsset?.originalSha256) return null;
  const w = Math.max(1, Number(originalAsset.width) || maxEdge);
  const h = Math.max(1, Number(originalAsset.height) || maxEdge);
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  return {
    assetId: `thumb_${originalAsset.assetId}`,
    ownerId: originalAsset.ownerId,
    cardId: originalAsset.cardId,
    actorId: originalAsset.actorId,
    isOriginal: false,
    isDerived: true,
    regenerable: true,
    derivedFromId: originalAsset.assetId,
    originalSha256: originalAsset.originalSha256,
    mime: ALLOWED_MEDIA_MIMES.has(format) ? format : 'image/webp',
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    metadataStripped: Boolean(stripPrivateMetadata),
  };
}

export function resolveActorMediaAsset(actor, assets = [], { ownerId = 'local', stage = '', selectedAssetId = '' } = {}) {
  const targetId = cleanStr(actor?.actorId || actor?.id, 80);
  const targetName = cleanStr(actor?.name, 48);
  const normStage = cleanStr(stage || actor?.stage, 48);
  if (!targetId && !targetName) return null;

  const eligible = (Array.isArray(assets) ? assets : []).filter((item) => {
    if (!item || typeof item !== 'object') return false;
    if (item.visibility === 'private' && item.ownerId && item.ownerId !== ownerId) return false;
    const itemActorId = cleanStr(item.actorId || item.subjectId, 80);
    if (itemActorId) {
      return Boolean(targetId && itemActorId === targetId);
    }
    const itemName = cleanStr(item.actorName || item.subjectName || item.subjectLabel || item.title, 48);
    return Boolean(targetName && itemName === targetName);
  });

  if (eligible.length === 0) return null;
  if (selectedAssetId) {
    const explicit = eligible.find((it) => (it.assetId || it.id) === selectedAssetId);
    if (explicit) return explicit;
  }
  const markedSelected = eligible.find((it) => Boolean(it.selected));
  if (markedSelected) return markedSelected;
  if (normStage) {
    const stageMatch = eligible.find((it) => cleanStr(it.stage || it.tags?.stage, 48) === normStage);
    if (stageMatch) return stageMatch;
  }
  const generic = eligible.find((it) => !cleanStr(it.stage || it.tags?.stage, 48));
  return generic || eligible[0] || null;
}

export function resolveFiveLevelStylePrompt({ model = {}, global = {}, card = {}, actor = {}, current = {} } = {}) {
  const levels = [model, global, card, actor, current];
  const positiveParts = [];
  const negativeParts = [];
  const referenceAssetIds = [];
  const params = { width: 832, height: 1216, steps: 28, scale: 6, styleId: 'custom' };

  for (const lv of levels) {
    if (!lv || typeof lv !== 'object') continue;
    if (lv.overridePositive) {
      positiveParts.length = 0;
      positiveParts.push(cleanStr(lv.overridePositive, 600));
    } else if (lv.positive) {
      positiveParts.push(cleanStr(lv.positive, 600));
    }
    if (lv.overrideNegative) {
      negativeParts.length = 0;
      negativeParts.push(cleanStr(lv.overrideNegative, 450));
    } else if (lv.negative) {
      negativeParts.push(cleanStr(lv.negative, 450));
    }
    if (Array.isArray(lv.referenceAssetIds)) {
      for (const rid of lv.referenceAssetIds) {
        const cleanRid = cleanStr(rid, 80);
        if (cleanRid && !referenceAssetIds.includes(cleanRid)) referenceAssetIds.push(cleanRid);
      }
    }
    if (lv.width) params.width = clampInt(lv.width, params.width, 256, 2048);
    if (lv.height) params.height = clampInt(lv.height, params.height, 256, 2048);
    if (lv.steps) params.steps = clampInt(lv.steps, params.steps, 1, 60);
    if (lv.scale) params.scale = Math.min(30, Math.max(1, Number(lv.scale) || params.scale));
    if (lv.styleId) params.styleId = cleanStr(lv.styleId, 64);
  }

  return {
    prompt: sanitizeLoreText(positiveParts.filter(Boolean).join(', '), 900),
    negativePrompt: sanitizeLoreText(negativeParts.filter(Boolean).join(', '), 450),
    referenceAssetIds,
    params,
    levelsApplied: ['model', 'global', 'card', 'actor', 'current'],
  };
}

export function findMediaReferences(assetId, { gallery = [], floorIllustrations = [], journals = [], actors = [] } = {}) {
  const id = cleanStr(assetId, 80);
  if (!id) return [];
  const refs = [];
  for (const g of gallery) {
    if (g?.assetId === id || g?.id === id || g?.originalAssetId === id) {
      refs.push({ kind: 'gallery', id: g.id || id, label: g.subjectName || '立绘库' });
    }
  }
  for (const f of floorIllustrations) {
    if (f?.assetId === id || f?.id === id) refs.push({ kind: 'floor_illustration', id: String(f.floorId ?? f.id), label: `第 ${f.floorId ?? '?'} 楼绘卷` });
  }
  for (const j of journals) {
    if (j?.assetId === id || j?.mediaAssetId === id) refs.push({ kind: 'journal', id: j.id || id, label: j.title || '随身手账' });
  }
  for (const a of actors) {
    if (a?.avatarAssetId === id || a?.selectedAssetId === id) refs.push({ kind: 'actor', id: a.actorId || a.id || id, label: a.name || '人物档案' });
  }
  return refs;
}

export function canDeleteMediaAsset(assetId, collections = {}) {
  const references = findMediaReferences(assetId, collections);
  if (references.length > 0) {
    return {
      ok: false,
      code: 'MEDIA_IN_USE',
      message: `原件仍被 ${references.length} 处引用，禁止直接删除`,
      references,
    };
  }
  return { ok: true, references: [] };
}

export async function verifyMediaBundleRestore(restoredEntries = []) {
  const mismatches = [];
  let verifiedCount = 0;
  for (const entry of Array.isArray(restoredEntries) ? restoredEntries : []) {
    const bytes = toUint8Array(entry?.bytes);
    if (!bytes || !entry?.expectedSha256) {
      mismatches.push({ assetId: entry?.assetId || 'unknown', reason: 'MISSING_BYTES_OR_HASH' });
      continue;
    }
    const actualSha256 = await sha256Hex(bytes);
    if (actualSha256 !== entry.expectedSha256) {
      mismatches.push({ assetId: entry.assetId || 'unknown', expected: entry.expectedSha256, actual: actualSha256 });
    } else {
      verifiedCount += 1;
    }
  }
  return { ok: mismatches.length === 0, verifiedCount, mismatches };
}
