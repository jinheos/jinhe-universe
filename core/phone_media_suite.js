/**
 * 金河宇宙 OS 7.0 S4.3 · 随身机媒体/立绘/衣柜/语音/指导/暗访/档案/全局搜索/记忆/石碑协同套件
 * （纯浏览器 ESM，零 DOM，按需懒加载）
 *
 * 职责：
 * 1. 统一复用 character_studio、media_hub、story_images、ai_router、private_visit_engine、
 *    dossier_engine、memory_vault 与 S2.5 社交卡片解析组件（供动态圈/同城贴吧微博小红薯/淘货共用）；
 * 2. 统一任务护栏：严格覆盖模型不可用（自动本地兜底）、配额不足、切聊丢弃陈旧结果、
 *    用户取消、通话挂断与停权拦截；
 * 3. 可见缩略图资源池：图片仅取可见项缩略图，关闭或离开视口立即释放临时资源（零泄漏）；
 * 4. 断网可用全局搜索 + 暗访隐藏与曝光检查 + 乱红大学 0 阶段防剧透。
 */

import { resolveFeatureAiRoute } from './ai_router.js';
import { parseStoryImageBlocks } from './story_images.js';
import { buildLocalPrivateVisitTurns } from './private_visit_engine.js';
import { buildLocalRichDossier } from './dossier_engine.js';
import { parseSocialCardBlocks } from './social_card_parser.js';
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';

export const PHONE_MEDIA_SUITE_MODULES = Object.freeze([
  { id: 'images', label: '图像', backing: 'story_images + media_hub' },
  { id: 'portraits', label: '立绘', backing: 'character_studio' },
  { id: 'wardrobe', label: '衣柜', backing: 'character_studio' },
  { id: 'voice', label: '语音', backing: 'ai_router + sound_fx' },
  { id: 'director', label: '指导', backing: 'director_mixer + ai_router' },
  { id: 'private_visit', label: '暗访', backing: 'private_visit_engine' },
  { id: 'dossier', label: '档案', backing: 'dossier_engine' },
  { id: 'global_search', label: '全局搜索', backing: 'offline_unified_search' },
  { id: 'memory', label: '记忆', backing: 'memory_vault' },
  { id: 'stones', label: '石碑', backing: 'annals_lineage_graph' },
]);

export const PHONE_SOCIAL_CARD_BUCKETS = Object.freeze({
  moments: Object.freeze(['moments', 'x', '朋友圈', 'X']),
  local_square: Object.freeze(['tieba', 'weibo', 'hotsearch', 'xhs', 'douban', 'zhihu', 'forum', 'news', 'police', '百度贴吧', '贴吧', '微博', '小红书', '小红薯', '豆瓣小组', '知乎', '论坛']),
  marketplace: Object.freeze(['xianyu', 'taobao', 'order', '闲鱼', '淘宝', '订单账单', '外卖']),
});

function cleanStr(val, max = 200) {
  return String(val ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/**
 * 复用 S2.5 社交卡片解析器，将正文/动态文本分组为随身机「动态圈 / 同城广场 / 淘货」统一卡片数据
 */
export function buildPhoneSocialCardFeed(
  rawText = '',
  { cardId = 'jinhe.modern.county', campusStage = 0, luanhongUnlocked = false } = {},
) {
  const parsed = parseSocialCardBlocks(String(rawText || ''), {
    cardId,
    campusStage,
    luanhongUnlocked,
  });

  const buckets = {
    moments: [],
    localSquare: [],
    marketplace: [],
    other: [],
  };

  for (const block of parsed.blocks || []) {
    const plat = cleanStr(block.platformLabel || block.platform || block.platformName || block.platformId || '', 32);
    const card = {
      id: block.id || `sc_${buckets.moments.length + buckets.localSquare.length + buckets.marketplace.length + buckets.other.length}`,
      platformId: block.platformId || '',
      platform: plat,
      title: block.title || plat,
      rawText: block.rawText || '',
      entries: Array.isArray(block.entries) ? block.entries : [],
      stats: block.stats || null,
      decorativeOnly: true,
      rendererContract: 's25_pure_dom_social_card',
    };

    const pid = cleanStr(block.platformId || '', 32);
    if (PHONE_SOCIAL_CARD_BUCKETS.moments.includes(pid) || PHONE_SOCIAL_CARD_BUCKETS.moments.includes(plat)) {
      buckets.moments.push(card);
    } else if (PHONE_SOCIAL_CARD_BUCKETS.local_square.includes(pid) || PHONE_SOCIAL_CARD_BUCKETS.local_square.includes(plat)) {
      buckets.localSquare.push(card);
    } else if (PHONE_SOCIAL_CARD_BUCKETS.marketplace.includes(pid) || PHONE_SOCIAL_CARD_BUCKETS.marketplace.includes(plat)) {
      buckets.marketplace.push(card);
    } else {
      buckets.other.push(card);
    }
  }

  // 同时识别剧情内嵌图标记（复用 story_images）
  const storyImages = parseStoryImageBlocks(String(rawText || ''));

  return {
    totalCards: (parsed.blocks || []).length,
    buckets,
    storyImages,
  };
}

/**
 * 可见缩略图资源池：仅加载视口内可见项缩略图，关闭或滑出视口时立即释放临时对象
 */
export function createVisibleThumbnailPool({
  loadThumb = (item) => `blob:thumb_${item.id}`,
  releaseThumb = () => {},
} = {}) {
  const active = new Map(); // id -> { id, thumbUrl, loadedAt }
  const loadCalls = [];
  const releasedUrls = [];

  function syncVisible(items = [], visibleIds = []) {
    const visibleSet = new Set(Array.isArray(visibleIds) ? visibleIds.map(String) : []);
    const itemMap = new Map((Array.isArray(items) ? items : []).map((x) => [String(x.id), x]));

    // 释放不再可见的缩略图
    for (const [id, rec] of Array.from(active.entries())) {
      if (!visibleSet.has(id)) {
        try {
          releaseThumb(rec.thumbUrl, id);
        } catch {}
        releasedUrls.push(rec.thumbUrl);
        active.delete(id);
      }
    }

    // 仅加载新进入可见区的缩略图
    for (const id of visibleSet) {
      if (active.has(id)) continue;
      const item = itemMap.get(id);
      if (!item) continue;
      const thumbUrl = loadThumb(item);
      loadCalls.push(id);
      active.set(id, { id, thumbUrl, loadedAt: Date.now() });
    }

    return Array.from(active.values()).map((x) => ({ ...x }));
  }

  function close() {
    let count = 0;
    for (const [id, rec] of Array.from(active.entries())) {
      try {
        releaseThumb(rec.thumbUrl, id);
      } catch {}
      releasedUrls.push(rec.thumbUrl);
      active.delete(id);
      count += 1;
    }
    return { releasedCount: count, activeCount: active.size };
  }

  return {
    syncVisible,
    close,
    getActiveCount: () => active.size,
    getLoadCalls: () => [...loadCalls],
    getReleasedUrls: () => [...releasedUrls],
  };
}

/**
 * 暗访隐藏与曝光检查：
 * - 暗访（private_visit）与 isPrivate 条目严禁流入公开动态、同城广场或未授权搜索；
 * - 同步执行乱红大学 0 阶段防剧透核验。
 */
export function evaluatePrivateVisitExposure({
  records = [],
  surface = 'public_search',
  viewerAuthorized = false,
  includePrivate = false,
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
} = {}) {
  const visibility = evaluateLuanhongVisibility({
    cardId,
    campusStage,
    explicitlyUnlocked: Boolean(luanhongUnlocked),
  });
  const scrub = (s) => scrubLuanhongLeak(String(s || ''), visibility);

  const publicSurfaces = new Set(['public_search', 'moments', 'local_square', 'feed', 'tingfeng']);
  const allowPrivateHere = !publicSurfaces.has(surface) && Boolean(viewerAuthorized) && Boolean(includePrivate);

  const visible = [];
  const hiddenIds = [];

  for (const rec of Array.isArray(records) ? records : []) {
    if (!rec || typeof rec !== 'object') continue;
    const isPrivateRec = Boolean(rec.isPrivate || rec.kind === 'private_visit' || rec.visibility === 'private');
    if (isPrivateRec && !allowPrivateHere) {
      hiddenIds.push(rec.id || rec.title || 'private_item');
      continue;
    }
    visible.push({
      ...rec,
      title: scrub(rec.title || ''),
      text: scrub(rec.text || rec.summary || rec.detail || ''),
      actorName: scrub(rec.actorName || ''),
    });
  }

  const serializedVisible = JSON.stringify(visible);
  const leakedPrivateCount = allowPrivateHere
    ? 0
    : visible.filter((r) => Boolean(r.isPrivate || r.kind === 'private_visit')).length;
  const luanhongClean = visibility.canMentionName ? true : !serializedVisible.includes('乱红');

  return {
    visible,
    hiddenCount: hiddenIds.length,
    hiddenIds,
    exposureAudit: {
      surface,
      allowPrivateHere,
      leakedPrivateCount,
      luanhongClean,
      passed: leakedPrivateCount === 0 && luanhongClean,
    },
  };
}

/**
 * 断网可用的统一全局搜索（覆盖记忆、档案、社交卡片与石碑；严格隐匿暗访/私密项与乱红 0 阶段）
 */
export function searchUnifiedSuiteOffline({
  query = '',
  networkOnline = false,
  vault = null,
  dossiers = [],
  socialCards = [],
  stones = [],
  privateVisits = [],
  includePrivate = false,
  viewerAuthorized = false,
  cardId = null,
  campusStage = 0,
  luanhongUnlocked = false,
} = {}) {
  const q = cleanStr(query, 64).toLowerCase();
  if (!q) {
    return {
      ok: true,
      offlineReady: true,
      networkOnline: Boolean(networkOnline),
      hits: [],
      hiddenPrivateCount: 0,
    };
  }

  const candidates = [];

  // 1. 记忆库（events / threads / world / items）
  if (vault && typeof vault === 'object') {
    for (const table of ['events', 'threads', 'world', 'items']) {
      for (const row of Array.isArray(vault[table]) ? vault[table] : []) {
        candidates.push({
          id: row.id || `${table}_${candidates.length}`,
          source: `memory:${table}`,
          title: row.title || row.topic || row.name || '',
          text: row.detail || row.state || row.provenance || '',
          isPrivate: Boolean(row.isPrivate),
        });
      }
    }
  }

  // 2. 档案
  for (const d of Array.isArray(dossiers) ? dossiers : []) {
    candidates.push({
      id: d.id || `dossier_${candidates.length}`,
      source: 'dossier',
      title: d.actorName || d.title || '',
      text: d.summary || d.content || '',
      actorName: d.actorName || '',
      isPrivate: Boolean(d.isPrivate),
    });
  }

  // 3. 社交卡片
  for (const c of Array.isArray(socialCards) ? socialCards : []) {
    candidates.push({
      id: c.id || `social_${candidates.length}`,
      source: 'social_card',
      title: c.title || c.platform || '',
      text: c.rawText || c.text || '',
      isPrivate: Boolean(c.isPrivate),
    });
  }

  // 4. 石碑
  for (const s of Array.isArray(stones) ? stones : []) {
    candidates.push({
      id: s.id || `stone_${candidates.length}`,
      source: 'stone',
      title: s.title || s.era || '',
      text: s.inscription || s.text || '',
      isPrivate: false,
    });
  }

  // 5. 暗访记录（默认强制隐藏）
  for (const pv of Array.isArray(privateVisits) ? privateVisits : []) {
    candidates.push({
      id: pv.id || `pv_${candidates.length}`,
      source: 'private_visit',
      kind: 'private_visit',
      title: pv.title || pv.actorName || '',
      text: pv.summary || pv.text || '',
      actorName: pv.actorName || '',
      isPrivate: true,
    });
  }

  const exposure = evaluatePrivateVisitExposure({
    records: candidates,
    surface: includePrivate && viewerAuthorized ? 'private_vault_search' : 'public_search',
    viewerAuthorized,
    includePrivate,
    cardId,
    campusStage,
    luanhongUnlocked,
  });

  const hits = exposure.visible.filter((item) => {
    const hay = `${item.title || ''} ${item.text || ''} ${item.actorName || ''}`.toLowerCase();
    return hay.includes(q);
  });

  return {
    ok: true,
    offlineReady: true,
    networkOnline: Boolean(networkOnline),
    hits,
    hiddenPrivateCount: exposure.hiddenCount,
    exposureAudit: exposure.exposureAudit,
  };
}

/**
 * 统一任务护栏运行器：
 * 覆盖模型不可用（自动本地兜底）、配额不足、切聊、用户取消、通话挂断与停权拦截。
 */
export function createSuiteTaskRunner({
  getSessionToken = () => 'sess_default',
  aiRouterConfig = null,
  quotas = {},
  revokedFeatures = [],
} = {}) {
  const usageByFeature = {};
  const revokedSet = new Set(Array.isArray(revokedFeatures) ? revokedFeatures.map(String) : []);
  const cancelledTaskIds = new Set();

  function setFeatureRevoked(featureKey, revoked = true) {
    if (revoked) revokedSet.add(String(featureKey));
    else revokedSet.delete(String(featureKey));
  }

  function cancelTask(taskId) {
    cancelledTaskIds.add(String(taskId));
  }

  function getQuotaStatus(featureKey) {
    const key = String(featureKey || '');
    const limit = Number.isFinite(Number(quotas[key])) ? Math.max(0, Math.trunc(Number(quotas[key]))) : Infinity;
    const used = usageByFeature[key] || 0;
    return { featureKey: key, used, limit, remaining: limit === Infinity ? Infinity : Math.max(0, limit - used) };
  }

  async function runGuardedTask({
    taskId = `task_${Date.now().toString(36)}`,
    featureKey = 'dossier',
    sceneMode = 'daily',
    actorName = '无名氏',
    actorProfile = {},
    modelCall = null,
    localFallback = null,
    callState = null,
    signal = null,
  } = {}) {
    const tid = String(taskId);
    const fkey = String(featureKey || 'dossier');

    // 1. 停权检查
    if (revokedSet.has(fkey)) {
      return { ok: false, code: 'PERMISSION_REVOKED', taskId: tid, featureKey: fkey, committed: false };
    }

    // 2. 通话挂断检查（语音/通话类）
    if (callState && callState.hungUp) {
      return { ok: false, code: 'CALL_HUNG_UP', taskId: tid, featureKey: fkey, committed: false };
    }

    // 3. 配额检查
    const q = getQuotaStatus(fkey);
    if (q.remaining <= 0) {
      return { ok: false, code: 'QUOTA_EXCEEDED', taskId: tid, featureKey: fkey, committed: false, quota: q };
    }

    // 4. 启动前取消检查
    if (cancelledTaskIds.has(tid) || signal?.aborted) {
      return { ok: false, code: 'USER_CANCELLED', taskId: tid, featureKey: fkey, committed: false };
    }

    const startSession = getSessionToken();
    const route = resolveFeatureAiRoute(aiRouterConfig, fkey, { sceneMode });

    const runFallback = () => {
      if (typeof localFallback === 'function') return localFallback();
      if (fkey === 'dossier') {
        return { text: buildLocalRichDossier({ actorName, actorProfile }), mode: 'local_dossier' };
      }
      if (fkey === 'private_visit') {
        return {
          turns: buildLocalPrivateVisitTurns({ actorName, partnerName: '玩家', era: 'modern' }),
          mode: 'local_private_visit',
        };
      }
      return { text: `【本地兜底】${fkey} 当前以离线模式运行`, mode: 'local_generic' };
    };

    // 5. 模型不可用时自动走本地兜底（不消耗外部模型配额）
    if (typeof modelCall !== 'function') {
      const fb = runFallback();
      if (getSessionToken() !== startSession) {
        return { ok: false, code: 'CHAT_CHANGED', taskId: tid, featureKey: fkey, committed: false };
      }
      return {
        ok: true,
        code: 'MODEL_UNAVAILABLE_FALLBACK',
        fallbackUsed: true,
        taskId: tid,
        featureKey: fkey,
        route,
        committed: true,
        data: fb,
      };
    }

    try {
      const data = await modelCall({ route, taskId: tid, signal });

      // 6. 异步返回后再次核验：通话挂断 / 用户取消 / 切聊
      if (callState && callState.hungUp) {
        return { ok: false, code: 'CALL_HUNG_UP', taskId: tid, featureKey: fkey, committed: false };
      }
      if (cancelledTaskIds.has(tid) || signal?.aborted) {
        return { ok: false, code: 'USER_CANCELLED', taskId: tid, featureKey: fkey, committed: false };
      }
      if (getSessionToken() !== startSession) {
        return { ok: false, code: 'CHAT_CHANGED', taskId: tid, featureKey: fkey, committed: false };
      }

      usageByFeature[fkey] = (usageByFeature[fkey] || 0) + 1;
      return {
        ok: true,
        code: 'OK',
        fallbackUsed: false,
        taskId: tid,
        featureKey: fkey,
        route,
        committed: true,
        data,
        quota: getQuotaStatus(fkey),
      };
    } catch (err) {
      if (cancelledTaskIds.has(tid) || signal?.aborted || err?.name === 'AbortError') {
        return { ok: false, code: 'USER_CANCELLED', taskId: tid, featureKey: fkey, committed: false };
      }
      if (getSessionToken() !== startSession) {
        return { ok: false, code: 'CHAT_CHANGED', taskId: tid, featureKey: fkey, committed: false };
      }
      const fb = runFallback();
      return {
        ok: true,
        code: 'MODEL_UNAVAILABLE_FALLBACK',
        fallbackUsed: true,
        errorReason: cleanStr(err?.message || 'MODEL_ERROR', 96),
        taskId: tid,
        featureKey: fkey,
        route,
        committed: true,
        data: fb,
      };
    }
  }

  return {
    runGuardedTask,
    cancelTask,
    setFeatureRevoked,
    getQuotaStatus,
  };
}
