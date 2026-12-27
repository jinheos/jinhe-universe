/**
 * 金河宇宙 OS 7.0 · S3.2 稳定人物多平台网名、独立头像三级回退、设备激活护栏与界面互斥状态机
 *
 * 授权复用自 changkaishe-hue/sillytavern-social-renderer（身份模块 v2.1.1），保留署名。
 * 红线：
 * 1. 取消原版独立右侧悬浮球（STANDALONE_IDENTITY_FAB_ENABLED = false），统一并入人脉/通讯录与人物档案；
 * 2. 一真名（稳定 actorId）→ 多平台网名 → 平台独立头像（三级回退 + 160px WebP 压缩规格）；
 * 3. 只读兼容旧聊天变量 ms_net_ids / ms_net_avatars，绝不改写原对象；
 * 4. OS 7.0 新路径取消旧机二选一弹窗；未明确声明新版统一设备时不唤醒、不扫描旧机、不写提示；
 * 5. 桌面、锁屏、通知中心、当前应用页严格互斥，同一时刻只存在一个活动界面层。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';
import { PHONE_DEVICE_PROFILES } from './phone_engine.js';

export const SOCIAL_IDENTITY_ATTRIBUTION = Object.freeze({
  source: 'changkaishe-hue/sillytavern-social-renderer',
  url: 'https://github.com/changkaishe-hue/sillytavern-social-renderer',
  identityVersion: '2.1.1',
});

/** 取消原版独立右侧悬浮球，强制归入随身机通讯录与人物档案 */
export const STANDALONE_IDENTITY_FAB_ENABLED = false;

/** 头像统一压缩目标规格（160px WebP） */
export const AVATAR_COMPRESSION_SPEC = Object.freeze({
  maxSizePx: 160,
  format: 'image/webp',
  quality: 0.82,
});

/** 随身机互斥界面状态 */
export const PHONE_SURFACES = Object.freeze({
  CLOSED: 'closed',
  LOCKSCREEN: 'lockscreen',
  HOME: 'home',
  APP: 'app',
  NOTIFICATION_SHADE: 'notification_shade',
});

const SAFE_AVATAR_URL_RE = /^(?:https?:\/\/|data:image\/(?:webp|png|jpeg);base64,|\.?\/?assets\/)/i;

export function isSafeAvatarUrl(url) {
  const s = String(url || '').trim();
  if (!s) return false;
  if (/^(?:javascript|vbscript|file|data:text\/html|data:image\/svg)/i.test(s)) return false;
  return SAFE_AVATAR_URL_RE.test(s);
}

export function normalizeAvatarAsset(rawUrl, meta = {}) {
  const url = String(rawUrl || '').trim();
  if (!isSafeAvatarUrl(url)) return null;
  const maxSize = AVATAR_COMPRESSION_SPEC.maxSizePx;
  const width = Number.isFinite(Number(meta.width)) ? Math.min(maxSize, Math.max(1, Math.round(Number(meta.width)))) : maxSize;
  const height = Number.isFinite(Number(meta.height)) ? Math.min(maxSize, Math.max(1, Math.round(Number(meta.height)))) : maxSize;
  const format = /^data:image\/webp/i.test(url) || /\.webp(?:\?|$)/i.test(url)
    ? 'image/webp'
    : String(meta.format || AVATAR_COMPRESSION_SPEC.format);
  return {
    url,
    width,
    height,
    format,
    targetSpec: AVATAR_COMPRESSION_SPEC,
  };
}

/**
 * 浏览器端 160px WebP 压缩工具（在无 Canvas 的离线 Node 环境下安全回退原安全地址）
 */
export async function compressAvatarToWebp160(imageSource, { doc = null } = {}) {
  const safeUrl = typeof imageSource === 'string' ? imageSource.trim() : '';
  const d = doc || (typeof document !== 'undefined' ? document : null);
  if (!d || typeof d.createElement !== 'function' || typeof imageSource === 'string') {
    const asset = normalizeAvatarAsset(safeUrl);
    return asset ? { ok: true, compressed: false, asset } : { ok: false, error: 'UNSAFE_OR_EMPTY_AVATAR_URL', asset: null };
  }
  try {
    const canvas = d.createElement('canvas');
    const size = AVATAR_COMPRESSION_SPEC.maxSizePx;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return { ok: false, error: 'NO_2D_CONTEXT', asset: null };
    ctx.drawImage(imageSource, 0, 0, size, size);
    const dataUrl = canvas.toDataURL(AVATAR_COMPRESSION_SPEC.format, AVATAR_COMPRESSION_SPEC.quality);
    const asset = normalizeAvatarAsset(dataUrl, { width: size, height: size, format: AVATAR_COMPRESSION_SPEC.format });
    return asset ? { ok: true, compressed: true, asset } : { ok: false, error: 'ENCODE_FAILED', asset: null };
  } catch (err) {
    return { ok: false, error: err?.message || 'COMPRESS_FAILED', asset: null };
  }
}

/**
 * OS 7.0 新版统一设备激活评估（S3.2 红线）：
 * - 取消旧机二选一弹窗（showTwoChoicePopup 恒为 false）；
 * - 未明确声明新版统一设备且玩家未手动点开时：绝不唤醒、绝不扫描旧机脚本、绝不写提示词。
 */
export function evaluateUnifiedPhoneActivation({
  explicitUnifiedDeclared = false,
  userManualOpen = false,
  contractDisabled = false,
} = {}) {
  if (contractDisabled) {
    return {
      action: 'disabled',
      wakeUp: false,
      scanOldPhone: false,
      injectPrompt: false,
      showTwoChoicePopup: false,
      reason: 'EXPLICITLY_DISABLED',
    };
  }
  if (!explicitUnifiedDeclared && !userManualOpen) {
    return {
      action: 'silent_standby',
      wakeUp: false,
      scanOldPhone: false,
      injectPrompt: false,
      showTwoChoicePopup: false,
      reason: 'UNDECLARED_CARD_SILENT_STANDBY',
    };
  }
  return {
    action: 'open_unified',
    wakeUp: true,
    scanOldPhone: false,
    injectPrompt: Boolean(explicitUnifiedDeclared),
    showTwoChoicePopup: false,
    reason: explicitUnifiedDeclared ? 'UNIFIED_DEVICE_DECLARED' : 'USER_MANUAL_OPEN',
  };
}

/**
 * 列出当前时代可用设备清单（供设置与设备切换使用）
 */
export function listAvailablePhoneDevices({ era = '', cardId = '' } = {}) {
  const normEra = String(era || '').trim().toLowerCase();
  const isModern = normEra === 'modern' || /^jinhe\.modern\./i.test(String(cardId || '').trim());
  const isWasteland = normEra === 'wasteland' || /^jinhe\.wasteland\./i.test(String(cardId || '').trim());
  const isAncient = normEra === 'ancient' || normEra === 'dynasty' || /^jinhe\.ancient\./i.test(String(cardId || '').trim());

  const recommended = isAncient
    ? 'ledger'
    : isWasteland
      ? 'terminal'
      : isModern
        ? 'ninebot_phone'
        : 'phone';

  return Object.values(PHONE_DEVICE_PROFILES).map((p) => ({
    deviceType: p.deviceType,
    title: p.title,
    subtitle: p.subtitle,
    skin: p.skin,
    carrier: p.carrier,
    recommended: p.deviceType === recommended,
  }));
}

/**
 * 随身机互斥界面控制器：桌面 / 锁屏 / 通知中心 / 当前应用页严格互斥，绝不叠层。
 */
export function createPhoneSurfaceController() {
  let surface = PHONE_SURFACES.CLOSED;
  let activeAppId = null;
  let activeThreadId = null;

  function setSurface(nextSurface, { appId = null, threadId = null } = {}) {
    surface = nextSurface;
    activeAppId = nextSurface === PHONE_SURFACES.APP ? appId : null;
    activeThreadId = nextSurface === PHONE_SURFACES.APP ? threadId : null;
    return getState();
  }

  function getState() {
    return {
      surface,
      activeAppId,
      activeThreadId,
      isOpen: surface !== PHONE_SURFACES.CLOSED,
      isLockScreen: surface === PHONE_SURFACES.LOCKSCREEN,
      isHome: surface === PHONE_SURFACES.HOME,
      isApp: surface === PHONE_SURFACES.APP,
      isNotificationShade: surface === PHONE_SURFACES.NOTIFICATION_SHADE,
    };
  }

  return {
    openLockScreen: () => setSurface(PHONE_SURFACES.LOCKSCREEN),
    unlockToHome: () => setSurface(PHONE_SURFACES.HOME),
    openHome: () => setSurface(PHONE_SURFACES.HOME),
    openNotificationShade: () => setSurface(PHONE_SURFACES.NOTIFICATION_SHADE),
    openApp: (appId, threadId = null) => setSurface(PHONE_SURFACES.APP, { appId: String(appId || 'chat'), threadId }),
    backToHome: () => setSurface(PHONE_SURFACES.HOME),
    close: () => setSurface(PHONE_SURFACES.CLOSED),
    getState,
  };
}

/**
 * 稳定人物多平台网名与独立头像注册表（一真名 → 多平台网名 → 三级回退独立头像）。
 * 严格接入 luanhong_gate，并只读兼容旧聊天变量 ms_net_ids / ms_net_avatars。
 */
export function createSocialIdentityRegistry({
  cardId = '',
  campusStage = 0,
  explicitlyUnlocked = false,
  luanhongVisibility = null,
} = {}) {
  const visibility = luanhongVisibility
    || evaluateLuanhongVisibility({
      cardId,
      campusStage,
      explicitlyUnlocked: Boolean(explicitlyUnlocked),
    });

  /** @type {Map<string, { actorId: string, realName: string, defaultAvatar: object|null, platformHandles: Record<string, string>, platformAvatars: Record<string, object>, sources: Record<string, string> }>} */
  const records = new Map();
  const nameToActorId = new Map();

  const scrub = (s) => scrubLuanhongLeak(String(s ?? '').trim(), visibility);

  function ensureRecord(actorId, realName = '') {
    const cleanId = String(actorId || '').trim() || `actor:${scrub(realName) || 'unknown'}`;
    if (!records.has(cleanId)) {
      const cleanName = scrub(realName || cleanId);
      records.set(cleanId, {
        actorId: cleanId,
        realName: cleanName,
        defaultAvatar: null,
        platformHandles: {},
        platformAvatars: {},
        sources: {},
      });
      if (cleanName) nameToActorId.set(cleanName, cleanId);
    } else if (realName) {
      const rec = records.get(cleanId);
      const cleanName = scrub(realName);
      if (cleanName) {
        rec.realName = cleanName;
        nameToActorId.set(cleanName, cleanId);
      }
    }
    return records.get(cleanId);
  }

  function registerActor({ actorId, realName, defaultAvatar = null } = {}) {
    const rec = ensureRecord(actorId, realName);
    if (defaultAvatar) {
      const asset = normalizeAvatarAsset(typeof defaultAvatar === 'string' ? defaultAvatar : defaultAvatar.url, defaultAvatar);
      if (asset) rec.defaultAvatar = asset;
    }
    return rec;
  }

  function setPlatformHandle(actorId, platformId, handle, { realName = '', source = 'os7' } = {}) {
    const pid = String(platformId || '').trim().toLowerCase();
    const cleanHandle = scrub(handle);
    if (!pid || !cleanHandle) return null;
    const rec = ensureRecord(actorId, realName);
    // OS 7.0 显式写入优先级高于只读旧变量导入
    if (source === 'legacy_readonly' && rec.sources[`handle:${pid}`] === 'os7') {
      return rec;
    }
    rec.platformHandles[pid] = cleanHandle;
    rec.sources[`handle:${pid}`] = source;
    return rec;
  }

  function setPlatformAvatar(actorId, platformId, avatarUrl, { realName = '', source = 'os7', width, height, format } = {}) {
    const pid = String(platformId || '').trim().toLowerCase();
    const asset = normalizeAvatarAsset(avatarUrl, { width, height, format });
    if (!pid || !asset) return null;
    const rec = ensureRecord(actorId, realName);
    if (source === 'legacy_readonly' && rec.sources[`avatar:${pid}`] === 'os7') {
      return rec;
    }
    if (pid === '_default' || pid === 'default') {
      if (!(source === 'legacy_readonly' && rec.defaultAvatar)) {
        rec.defaultAvatar = asset;
      }
    } else {
      rec.platformAvatars[pid] = asset;
      rec.sources[`avatar:${pid}`] = source;
    }
    return rec;
  }

  /**
   * 三级头像回退解析：
   * 1. 平台独立头像（platform_specific）
   * 2. 人物通用头像（character_default）
   * 3. 确定性首字兜底（monogram_fallback）
   */
  function resolvePlatformAvatar(actorId, platformId = '') {
    const rec = records.get(String(actorId || '').trim());
    const pid = String(platformId || '').trim().toLowerCase();
    const displayName = (pid && rec?.platformHandles?.[pid]) || rec?.realName || '友';

    if (rec && pid && rec.platformAvatars[pid]) {
      return {
        tier: 'platform_specific',
        url: rec.platformAvatars[pid].url,
        asset: rec.platformAvatars[pid],
        fallbackText: displayName.slice(0, 1),
        displayName,
      };
    }
    if (rec && rec.defaultAvatar) {
      return {
        tier: 'character_default',
        url: rec.defaultAvatar.url,
        asset: rec.defaultAvatar,
        fallbackText: displayName.slice(0, 1),
        displayName,
      };
    }
    return {
      tier: 'monogram_fallback',
      url: null,
      asset: null,
      fallbackText: displayName.slice(0, 1),
      displayName,
    };
  }

  /**
   * 只读兼容旧聊天变量 ms_net_ids 与 ms_net_avatars（绝不改写原对象）
   */
  function importLegacyNetIdentityReadOnly({ ms_net_ids = null, ms_net_avatars = null } = {}) {
    let importedHandles = 0;
    let importedAvatars = 0;

    if (ms_net_ids && typeof ms_net_ids === 'object') {
      for (const [k, v] of Object.entries(ms_net_ids)) {
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          // 结构 A：{ "真名": { "weibo": "网名A", "xhs": "网名B" } }
          const cleanName = scrub(k);
          const actorId = nameToActorId.get(cleanName) || `actor:${cleanName}`;
          ensureRecord(actorId, cleanName);
          for (const [pid, handle] of Object.entries(v)) {
            if (typeof handle === 'string' && handle.trim()) {
              const before = records.get(actorId)?.platformHandles?.[pid.toLowerCase()];
              setPlatformHandle(actorId, pid, handle, { realName: cleanName, source: 'legacy_readonly' });
              if (!before && records.get(actorId)?.platformHandles?.[pid.toLowerCase()]) importedHandles += 1;
            }
          }
        } else if (typeof v === 'string' && k.includes(':')) {
          // 结构 B：{ "weibo:网名A": "真名" }
          const idx = k.indexOf(':');
          const pid = k.slice(0, idx).trim();
          const handle = k.slice(idx + 1).trim();
          const cleanName = scrub(v);
          const actorId = nameToActorId.get(cleanName) || `actor:${cleanName}`;
          ensureRecord(actorId, cleanName);
          const before = records.get(actorId)?.platformHandles?.[pid.toLowerCase()];
          setPlatformHandle(actorId, pid, handle, { realName: cleanName, source: 'legacy_readonly' });
          if (!before && records.get(actorId)?.platformHandles?.[pid.toLowerCase()]) importedHandles += 1;
        }
      }
    }

    if (ms_net_avatars && typeof ms_net_avatars === 'object') {
      for (const [nameKey, val] of Object.entries(ms_net_avatars)) {
        const cleanName = scrub(nameKey);
        const actorId = nameToActorId.get(cleanName) || `actor:${cleanName}`;
        ensureRecord(actorId, cleanName);
        if (typeof val === 'string') {
          if (setPlatformAvatar(actorId, '_default', val, { realName: cleanName, source: 'legacy_readonly' })) {
            importedAvatars += 1;
          }
        } else if (val && typeof val === 'object' && !Array.isArray(val)) {
          for (const [pid, url] of Object.entries(val)) {
            if (typeof url === 'string') {
              if (setPlatformAvatar(actorId, pid, url, { realName: cleanName, source: 'legacy_readonly' })) {
                importedAvatars += 1;
              }
            }
          }
        }
      }
    }

    return { importedHandles, importedAvatars, readOnly: true };
  }

  function findActorByPlatformHandle(platformId, handle) {
    const pid = String(platformId || '').trim().toLowerCase();
    const target = scrub(handle).toLowerCase();
    if (!pid || !target) return null;
    for (const rec of records.values()) {
      if (String(rec.platformHandles[pid] || '').toLowerCase() === target) {
        return rec;
      }
    }
    return null;
  }

  function listIdentities() {
    return Array.from(records.values()).map((r) => ({
      actorId: r.actorId,
      realName: r.realName,
      defaultAvatar: r.defaultAvatar,
      platformHandles: { ...r.platformHandles },
      platformAvatars: { ...r.platformAvatars },
    }));
  }

  return {
    registerActor,
    setPlatformHandle,
    setPlatformAvatar,
    resolvePlatformAvatar,
    importLegacyNetIdentityReadOnly,
    findActorByPlatformHandle,
    listIdentities,
    standaloneFabEnabled: STANDALONE_IDENTITY_FAB_ENABLED,
  };
}
