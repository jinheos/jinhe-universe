/**
 * 金河宇宙 OS 7.0 · 正文场景立绘智能配图引擎（纯 ESM，零 DOM，0 Token 本地实时计算）
 *
 * 核心能力：
 * 1. 读取最新楼层正文 + MVU 状态（active_girls / scene.location_name / space_level / content_mode），
 *    严格尊重 v6.1 人物显隐过滤（countyFilter），被屏蔽角色绝不漏出；
 * 2. 自动识别本楼出场人物（13 姝 + DLC1 双大佬秦若微/顾清岚，共 15 人）、当前场景地点（22 类）
 *    与尺度梯度（sfw 日常 / ecchi 极致擦边 / cosplay 57战服 / nsfw 私密高辣）+ 具体穿搭/体位动作词；
 * 3. 对 R2 全量图库（3,271 张 WebP）进行多维加权打分 + 近 5 楼防撞图去重，输出按匹配度排序的候选列表。
 */

import { COUNTY_BUILTIN_PORTRAIT_MANIFEST, COUNTY_DEFAULT_PORTRAITS } from './county_portrait_pool.js';
import { filterBlockedPortraits, isPortraitBlocked } from './portrait_blacklist.js';

export const PORTRAIT_TIERS = Object.freeze([
  { id: 'auto', label: '自动匹配' },
  { id: 'sfw', label: '日常 SFW' },
  { id: 'ecchi', label: '极致擦边' },
  { id: 'cosplay', label: '57战服' },
  { id: 'nsfw', label: '私密 NSFW' },
]);

export const ALL_COUNTY_CHARACTERS = Object.freeze([
  '林雅琪', '周雨柔', '陈梦瑶', '唐诗涵', '苏梓萱',
  '宋思媛', '韩予棠', '沈秀莲', '陆曼', '任小满',
  '许楠', '邓阿桃', '赵小弦', '秦若微', '顾清岚',
]);

// 匹配正文内的场景立绘标签：[场景立绘:林雅琪|擦边|台球厅俯身] / [立绘：宋思媛|日常|夜市]
export const SCENE_PORTRAIT_TAG_RE = /\[(?:场景立绘|立绘)\s*[:：]\s*([^\]|｜]+?)(?:\s*[|｜]\s*([^\]|｜]*?))?(?:\s*[|｜]\s*([^\]]*?))?\s*\]/g;

function normalizeTagTier(raw = '') {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || /自动|auto/.test(s)) return 'auto';
  if (/nsfw|私密|高辣|色情|亲密|做爱|性交|高潮|肉/.test(s)) return 'nsfw';
  if (/cos|战服|制服|女仆|旗袍|修女|护士|兔女郎|jk/.test(s)) return 'cosplay';
  if (/擦边|ecchi|黑丝|丝袜|睡衣|湿身|微醺|性感|挑逗|暧昧/.test(s)) return 'ecchi';
  if (/日常|sfw|街拍|普通|清纯|常服/.test(s)) return 'sfw';
  return 'auto';
}

export function parseScenePortraitTags(floorText = '', { visibilityFilter = null } = {}) {
  const text = String(floorText || '');
  if (!text) return [];
  const out = [];
  const re = new RegExp(SCENE_PORTRAIT_TAG_RE.source, 'g');
  let m;
  while ((m = re.exec(text)) !== null) {
    const rawChar = normalizeCharName(m[1] || '');
    if (!rawChar) continue;
    const matchedChar = ALL_COUNTY_CHARACTERS.find((c) => rawChar === c || rawChar.includes(c) || c.includes(rawChar)) || rawChar;
    if (visibilityFilter?.hit?.(matchedChar)) continue;
    const tier = normalizeTagTier(m[2] || '');
    const hint = String(m[3] || '').trim().slice(0, 32);
    out.push({
      rawTag: m[0],
      character: matchedChar,
      tier,
      sceneHint: hint,
      offset: m.index,
    });
  }
  return out;
}

export function buildFloorSceneClips({
  floorText = '',
  locationName = '',
  spaceLevel = '',
  contentMode = '',
  activeGirls = [],
  visibilityFilter = null,
} = {}) {
  const tags = parseScenePortraitTags(floorText, { visibilityFilter });
  const baseSignals = detectSceneSignals({
    floorText,
    locationName,
    spaceLevel,
    contentMode,
    activeGirls,
    visibilityFilter,
  });

  if (tags.length > 0) {
    const tierWeight = { nsfw: 4, cosplay: 3, ecchi: 2, sfw: 1, auto: 1 };
    const clips = tags.map((t, idx) => {
      const hintCombo = `${locationName}\n${t.sceneHint}\n${floorText}`;
      const subSig = detectSceneSignals({
        floorText: t.sceneHint || floorText,
        locationName,
        spaceLevel,
        contentMode,
        activeGirls: [{ name: t.character, present: true }],
        visibilityFilter,
      });
      const resolvedTier = t.tier !== 'auto' ? t.tier : subSig.detectedTier;
      const venues = subSig.detectedVenues.length ? subSig.detectedVenues : baseSignals.detectedVenues;
      const actions = subSig.detectedActions.length ? subSig.detectedActions : baseSignals.detectedActions;
      return {
        clipId: `tag_${idx}`,
        fromTag: true,
        rawTag: t.rawTag,
        offset: t.offset,
        character: t.character,
        detectedTier: resolvedTier,
        detectedVenues: venues,
        detectedActions: actions,
        sceneHint: t.sceneHint || venues[0] || actions[0] || '',
        priority: (tierWeight[resolvedTier] || 1) * 10 + idx,
      };
    });
    let primaryIndex = 0;
    for (let i = 1; i < clips.length; i += 1) {
      if (clips[i].priority >= clips[primaryIndex].priority) primaryIndex = i;
    }
    return {
      hasExplicitTags: true,
      clips,
      primaryIndex,
      baseSignals,
    };
  }

  // 无显式标签的历史/兜底楼层：把本楼命中人物组装为可左右切换的场景切片
  if (baseSignals.characters.length === 0) {
    return { hasExplicitTags: false, clips: [], primaryIndex: 0, baseSignals };
  }
  const clips = baseSignals.characters.slice(0, 4).map((ch, idx) => ({
    clipId: `auto_${idx}`,
    fromTag: false,
    rawTag: '',
    offset: -1,
    character: ch,
    detectedTier: baseSignals.detectedTier,
    detectedVenues: baseSignals.detectedVenues,
    detectedActions: baseSignals.detectedActions,
    sceneHint: baseSignals.detectedVenues[0] || baseSignals.detectedActions[0] || '',
    priority: 10 - idx,
  }));
  return {
    hasExplicitTags: false,
    clips,
    primaryIndex: 0,
    baseSignals,
  };
}

const VENUE_DETECT_RULES = Object.freeze([
  { tag: '皇冠台球厅', kws: ['台球', '球桌', '球杆', '架杆', '皇冠'] },
  { tag: '夜巴黎酒吧', kws: ['夜巴黎', '酒吧', '夜店', '卡座', '酒桌', '起泡酒', '骰盅'] },
  { tag: '夜色爵士清吧', kws: ['爵士', '清吧', '单向玻璃', '驻唱'] },
  { tag: '龙腾足疗', kws: ['龙腾', '足疗', '足道', '技师', '按摩', '暗灯包间', '加钟'] },
  { tag: '丝足会馆', kws: ['丝袜会所', '丝足', '暗格包厢', '会馆'] },
  { tag: '金水湾私汤', kws: ['私汤', '温泉', '金水湾', '云顶', '汤池'] },
  { tag: '星光直播间', kws: ['直播间', '直播', '补光灯', '公屏', '桌下', '榜一'] },
  { tag: '改装豪车', kws: ['豪车', '副驾', '车内', '后座', '贴膜', '车厢', '大G', '保时捷', '迈巴赫', '车震', '遮光帘'] },
  { tag: '桥北合租卧室', kws: ['合租', '桥北', '出租屋', '薄墙', '卧室', '被窝', '床沿', '软榻', '清晨'] },
  { tag: 'KTV包厢', kws: ['KTV', 'ktv', '点歌', '金色年华', '红磨坊', '欢乐迪', '包厢沙发'] },
  { tag: '网咖电竞', kws: ['网吧', '网咖', '电竞', '零点', '开黑', '飞宇'] },
  { tag: '金街奶茶店', kws: ['奶茶店', '奶茶', '吸管', '果茶', '杨枝甘露'] },
  { tag: '时尚美发店', kws: ['美发店', '洗头', '吹风', '理发', '时尚造型'] },
  { tag: '试衣间更衣室', kws: ['试衣间', '更衣室', '潮牌店', '服装店', '换衣', '拉链'] },
  { tag: '浴室出浴', kws: ['浴室', '洗澡', '淋浴', '出浴', '浴巾', '浴缸', '泡泡浴', '雾镜'] },
  { tag: '酒店电梯走廊', kws: ['酒店', '旅舍', '走廊', '刷卡', '电梯', '房卡', '开房'] },
  { tag: '暴雨夜街', kws: ['暴雨', '大雨', '淋湿', '雨衣', '桥洞', '铁皮棚', '夜街', '湿透'] },
  { tag: '厨房居家', kws: ['厨房', '围裙', '做饭', '熬粥', '居家'] },
  { tag: '健身普拉提', kws: ['健身房', '普拉提', '瑜伽', '拉伸', '瑜伽裤'] },
  { tag: '总裁办公室', kws: ['总裁', '办公室', '盛华', '合同', '办公桌', '会议室'] },
  { tag: '青禾照相馆', kws: ['照相馆', '青禾', '暗房', '私房', '修图', '相机'] },
  { tag: '雅韵琴行', kws: ['琴行', '雅韵', '古筝', '练琴'] },
]);

const ACTION_DETECT_RULES = Object.freeze([
  { tag: '口交', tierHint: 'nsfw', kws: ['口交', '深喉', '含住', '吞吐', '舔弄', '口活', '含着'] },
  { tag: '足交', tierHint: 'nsfw', kws: ['足交', '脚心', '玉足', '脚趾夹', '踩弄'] },
  { tag: '乳交', tierHint: 'nsfw', kws: ['乳交', '夹住肉棒', '双乳夹', '胸推'] },
  { tag: '后入', tierHint: 'nsfw', kws: ['后入', '翘臀', '从后面', '按腰顶', '背入'] },
  { tag: '骑乘', tierHint: 'nsfw', kws: ['骑乘', '女上位', '跨坐', '自己动', '坐上来'] },
  { tag: '传教士', tierHint: 'nsfw', kws: ['传教士', '压在身下', '正面压制', '分开双腿'] },
  { tag: '高潮', tierHint: 'nsfw', kws: ['高潮', '潮喷', '失神', '翻白眼', '内射', '精液', '灌满', '抽搐'] },
  { tag: '调教SM', tierHint: 'nsfw', kws: ['调教', '项圈', '跪下', '跪姿', '打屁股', '束缚', '绳子', '母狗', '主奴'] },
  { tag: '露出涂鸦', tierHint: 'nsfw', kws: ['涂鸦', '露出', '单向玻璃', '人前', '跳蛋', '遥控'] },
  { tag: '性交', tierHint: 'nsfw', kws: ['狠操', '抽插', '肉棒', '穴', '花心', '宫口', '顶进去', '操得'] },
  { tag: '制服COS', tierHint: 'cosplay', kws: ['修女', '女仆', '护士', '婚纱', '巫女', '忍者', '乳牛', '旗袍', '兔女郎', '空姐', '警服', 'JK', 'jk', '洛丽塔', '战服', 'COS', 'cos'] },
  { tag: '湿身透肉', tierHint: 'ecchi', kws: ['湿身', '湿透', '透肉', '半透', '白衬衫', '水珠'] },
  { tag: '黑丝丝袜', tierHint: 'ecchi', kws: ['黑丝', '白丝', '灰丝', '渔网袜', '丝袜', '吊带袜', '勒肉'] },
  { tag: '真空睡衣', tierHint: 'ecchi', kws: ['真空', '睡衣', '睡袍', '薄纱', '吊带', '水钻黑纱', '蕾丝', '内衣', '文胸', '丁字裤'] },
  { tag: '深沟压胸', tierHint: 'ecchi', kws: ['乳沟', '深沟', '下乳', '侧乳', '解扣', '领口', '贴身', '俯身', '挑逗', '撩'] },
]);

function normalizeCharName(raw) {
  return String(raw || '').replace(/^\d+_/, '').replace(/^actor:/, '').replace(/^present:/, '').trim();
}

export function detectSceneSignals({
  floorText = '',
  locationName = '',
  spaceLevel = '',
  contentMode = '',
  activeGirls = [],
  visibilityFilter = null,
} = {}) {
  const text = String(floorText || '');
  const loc = String(locationName || '');
  const combined = `${loc}\n${text}`;

  // 1. 角色识别：严格以本楼纯正文实际出场人物为准（绝不把正文未提及的 MVU 残留/默认人物硬塞进来）
  const textCounts = new Map();
  for (const nm of ALL_COUNTY_CHARACTERS) {
    if (visibilityFilter?.hit?.(nm)) continue;
    let count = 0;
    let pos = 0;
    while ((pos = text.indexOf(nm, pos)) !== -1) {
      count += 1;
      pos += nm.length;
    }
    if (count > 0) {
      textCounts.set(nm, count);
    }
  }

  const charScores = new Map();
  const activeBonusMap = new Map();
  for (const ag of Array.isArray(activeGirls) ? activeGirls : []) {
    const nm = normalizeCharName(ag?.name || ag);
    if (!nm || visibilityFilter?.hit?.(nm)) continue;
    if (ag?.present !== false) {
      activeBonusMap.set(nm, (activeBonusMap.get(nm) || 0) + 4);
    }
  }

  if (textCounts.size > 0) {
    // 正文有明确人名时：只保留正文真正提到的人物，MVU 仅作同分微弱加权
    for (const [nm, count] of textCounts.entries()) {
      charScores.set(nm, count * 10 + (activeBonusMap.get(nm) || 0));
    }
  } else {
    // 正文全程用“她”未出现姓名时：仅回退到当前明确在场（present !== false）的人物
    for (const ag of Array.isArray(activeGirls) ? activeGirls : []) {
      const nm = normalizeCharName(ag?.name || ag);
      if (!nm || visibilityFilter?.hit?.(nm)) continue;
      if (ag?.present === false) continue;
      charScores.set(nm, (charScores.get(nm) || 0) + 12);
    }
  }

  const characters = [...charScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);

  // 2. 场景地点识别：当前所在地点（locationName）绝对优先，其次按正文命中频次排序（杜绝数组首位抢占）
  const venueScores = new Map();
  for (const rule of VENUE_DETECT_RULES) {
    let score = 0;
    if (loc && (loc.includes(rule.tag) || rule.kws.some((k) => loc.includes(k)))) {
      score += 100;
    }
    for (const k of rule.kws) {
      if (text.includes(k)) score += 10;
    }
    if (score > 0) venueScores.set(rule.tag, score);
  }
  const detectedVenues = [...venueScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([tag]) => tag);

  // 3. 动作/服装识别与尺度判定
  const detectedActions = [];
  let nsfwHits = 0;
  let cosplayHits = 0;
  let ecchiHits = 0;
  for (const rule of ACTION_DETECT_RULES) {
    if (rule.kws.some((k) => text.includes(k))) {
      detectedActions.push(rule.tag);
      if (rule.tierHint === 'nsfw') nsfwHits += 1;
      else if (rule.tierHint === 'cosplay') cosplayHits += 1;
      else if (rule.tierHint === 'ecchi') ecchiHits += 1;
    }
  }

  const modeUpper = String(contentMode || '').toUpperCase();
  const spaceUpper = String(spaceLevel || '').toUpperCase();
  let detectedTier = 'sfw';
  if (nsfwHits >= 1 || (modeUpper === 'NSFW' && spaceUpper === 'L3')) {
    detectedTier = 'nsfw';
  } else if (cosplayHits >= 1) {
    detectedTier = 'cosplay';
  } else if (ecchiHits >= 1 || spaceUpper === 'L2' || spaceUpper === 'L3' || modeUpper === 'NSFW') {
    detectedTier = 'ecchi';
  }

  return {
    characters,
    primaryChar: characters[0] || '',
    detectedVenues,
    detectedActions,
    detectedTier,
  };
}

const COSPLAY_HINT_RE = /(?:洛丽塔|JK制服|jk制服|战服|修女|女仆|护士|兔女郎|乳牛|旗袍|婚纱|巫女|忍者|空姐|警服|水手服|制服|cosplay|03_战服|03_57战服)/i;
const ECCHI_HINT_RE = /(?:夜店辣妹|纯欲|居家睡衣|睡衣|睡袍|比基尼|泳装|内衣|文胸|丁字裤|黑丝|白丝|灰丝|渔网袜|吊带袜|湿身|透肉|私房|微醺|深沟|下乳|侧乳|擦边|诱惑|ecchi|02_极致擦边|02_擦边)/i;
const NSFW_HINT_RE = /(?:口交|足交|乳交|后入|骑乘|传教士|高潮|潮喷|调教|露出|性交|内射|精液|私密高辣|nsfw|04_私密|04_NSFW)/i;

export function resolveEffectivePortraitTier(item = {}) {
  const kind = String(item?.kind || 'sfw').toLowerCase();
  const explicit = String(item?.tier || '').toLowerCase();
  const hay = `${item?.file || ''} ${item?.title || ''} ${item?.slot || ''} ${(item?.tags || []).join(' ')} ${(item?.actionTags || []).join(' ')}`;

  if (kind === 'nsfw' || explicit === 'nsfw' || NSFW_HINT_RE.test(hay)) return 'nsfw';
  if (explicit === 'cosplay') return 'cosplay';
  if (explicit === 'ecchi') return 'ecchi';
  // 未显式区分或旧批次仅标 kind=sfw 时，按主题词兜底矫正，防止夜店辣妹/睡衣/JK/洛丽塔混入纯日常池
  if (COSPLAY_HINT_RE.test(hay)) return 'cosplay';
  if (ECCHI_HINT_RE.test(hay)) return 'ecchi';
  return 'sfw';
}

function getTierAffinityScore(itemTier, targetTier) {
  if (!targetTier || targetTier === 'auto') return 0;
  if (itemTier === targetTier) return 45;
  if (targetTier === 'ecchi' && (itemTier === 'sfw' || itemTier === 'cosplay')) return 14;
  if (targetTier === 'nsfw' && (itemTier === 'cosplay' || itemTier === 'ecchi')) return 12;
  if (targetTier === 'cosplay' && itemTier === 'ecchi') return 14;
  if (targetTier === 'sfw' && itemTier === 'ecchi') return 10;
  return -18;
}

export function scorePortraitCandidates({
  items = [],
  characterName = '',
  detectedTier = 'sfw',
  tierOverride = 'auto',
  defaultTier = 'auto',
  detectedVenues = [],
  detectedActions = [],
  recentUrls = [],
  limit = 16,
} = {}) {
  const cleanChar = normalizeCharName(characterName);
  if (!cleanChar) return [];
  const normOverride = String(tierOverride || 'auto').toLowerCase();
  const normDefault = String(defaultTier || 'auto').toLowerCase();
  // 全局设为「日常写实(sfw)」时，除非当前楼层显式手动切换了其他尺度，否则强制锁在 sfw，不随正文关键词自动升级擦边/私密
  const lockedDaily = normOverride === 'sfw' || (normOverride === 'auto' && normDefault === 'sfw');
  const wantTier = lockedDaily
    ? 'sfw'
    : (normOverride !== 'auto'
      ? normOverride
      : (['ecchi', 'cosplay', 'nsfw'].includes(normDefault) && detectedTier === 'sfw' ? normDefault : detectedTier));
  const recentSet = new Set(Array.isArray(recentUrls) ? recentUrls : []);

  // 合并传入图包项 + 内置兜底项（确保就算远程 manifest 尚未拉完也能 0ms 出图），并彻底剔除已拉黑废图
  let pool = filterBlockedPortraits(
    (Array.isArray(items) ? items : []).filter((it) => {
      const ch = normalizeCharName(it?.characterName || it?.character);
      return ch === cleanChar || ch.includes(cleanChar) || cleanChar.includes(ch);
    }),
  );

  if (pool.length === 0) {
    const builtin = (COUNTY_BUILTIN_PORTRAIT_MANIFEST?.items || [])
      .filter((it) => normalizeCharName(it.character) === cleanChar)
      .map((it) => ({
        ...it,
        characterName: cleanChar,
        tier: it.tier || resolveEffectivePortraitTier(it),
        qualityTier: 'v1_r2',
        venueTags: [],
        actionTags: [],
        url: it.url || `${COUNTY_BUILTIN_PORTRAIT_MANIFEST.baseUrl}/${it.file}`,
      }));
    pool = filterBlockedPortraits(builtin);
  }

  // 硬过滤：锁定日常(sfw)或单楼显式指定了特定尺度时，优先仅保留严格匹配的尺度池，防止非目标类型靠场地加分或去重扣分反超
  if (lockedDaily) {
    const dailyOnly = pool.filter((it) => resolveEffectivePortraitTier(it) === 'sfw');
    if (dailyOnly.length > 0) {
      pool = dailyOnly;
    } else {
      const nonNsfw = pool.filter((it) => resolveEffectivePortraitTier(it) !== 'nsfw');
      if (nonNsfw.length > 0) pool = nonNsfw;
    }
  } else if (['ecchi', 'cosplay', 'nsfw'].includes(normOverride)) {
    const exactOnly = pool.filter((it) => resolveEffectivePortraitTier(it) === normOverride);
    if (exactOnly.length > 0) pool = exactOnly;
  }

  if (pool.length === 0 && COUNTY_DEFAULT_PORTRAITS[cleanChar] && !isPortraitBlocked(COUNTY_DEFAULT_PORTRAITS[cleanChar])) {
    pool = [{
      id: `${cleanChar}:default`,
      character: cleanChar,
      characterName: cleanChar,
      title: '默认高清立绘',
      kind: 'sfw',
      tier: 'sfw',
      qualityTier: 'hd',
      venueTags: [],
      actionTags: [],
      tags: [],
      url: COUNTY_DEFAULT_PORTRAITS[cleanChar],
    }];
  }

  const scored = [];
  for (const item of pool) {
    if (!item?.url) continue;
    const itemTier = resolveEffectivePortraitTier(item);
    let score = 20;
    const matchedReasons = [];

    score += getTierAffinityScore(itemTier, wantTier);

    // 高清 1024x1536 优先，但保留旧版草稿在翻页/全库中可选
    if (item.qualityTier === 'hd') score += 16;
    else if (item.qualityTier === 'v1_r2') score += 12;
    else if (item.qualityTier === 'legacy_v3') score += 5;
    else if (item.qualityTier === 'legacy_v2') score += 3;

    const hay = `${item.title || ''} ${(item.tags || []).join(' ')} ${(item.venueTags || []).join(' ')} ${(item.actionTags || []).join(' ')}`;

    for (const v of detectedVenues) {
      if ((item.venueTags || []).includes(v) || hay.includes(v)) {
        score += 36;
        matchedReasons.push(v);
      }
    }
    for (const a of detectedActions) {
      if ((item.actionTags || []).includes(a) || hay.includes(a)) {
        score += 24;
        matchedReasons.push(a);
      }
    }

    if (recentSet.has(item.url)) {
      score -= 85;
    }

    const tierLabels = { sfw: '日常', ecchi: '极致擦边', cosplay: '战服', nsfw: '私密' };
    const reason = matchedReasons.length > 0
      ? matchedReasons.slice(0, 2).join(' · ')
      : (item.title && item.title.length <= 16 ? item.title : (tierLabels[itemTier] || '场景立绘'));

    scored.push({ item, score, reason, tier: itemTier });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, Math.max(1, limit));
}
