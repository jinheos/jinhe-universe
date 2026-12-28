/**
 * 金河宇宙 OS 7.6 · 社交配图分流、陌生账号一人一档视觉锁与毛玻璃待显影卡片（纯 DOM，零 innerHTML）
 *
 * 铁律：
 * 1. 15 姝主角团（预设角色）只用本人 R2 图，绝不借给任何陌生精神小妹/外网黄推/路人账号；
 * 2. 陌生账号按账号唯一键锁定「一人一档」外貌种子与已画头像：同一账号永远保持一致长相与头像，绝不串脸；
 * 3. 陌生账号尚未生图时，统一渲染暗黑毛玻璃「待显影实拍卡 + 一键现画配图」按钮（方案 A），由玩家按需显影。
 */

import { resolveCountyBuiltinPortrait } from '../core/county_portrait_pool.js';
import { findStrangerPersona } from '../core/phone_persona_pool.js';
import { loadPhoneSocialState, updatePhoneSocialState } from '../core/phone_social_store.js';

function h(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'disabled' || k === 'hidden') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
    } else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
  }
  return node;
}

export function isPresetCastAuthor(name = '') {
  const clean = String(name || '').replace(/^\d+_/, '').trim();
  if (!clean) return false;
  return Boolean(resolveCountyBuiltinPortrait(clean));
}

export function normalizeStrangerAccountKey(author = '', handle = '') {
  const cleanHandle = String(handle || '').replace(/^@/, '').trim().toLowerCase();
  const cleanName = String(author || '').replace(/^\d+_/, '').trim().toLowerCase();
  return cleanName || cleanHandle || 'stranger_unknown';
}

/**
 * 读取或首次锁定陌生账号的「一人一档」视觉档案（外貌种子 + 已锁头像）
 */
export function ensureStrangerProfile(scopeKey, { author = '', handle = '', archetype = '', imagePrompt = '' } = {}) {
  const cleanAuthor = String(author || '').trim();
  if (!cleanAuthor || isPresetCastAuthor(cleanAuthor)) return null;
  const key = normalizeStrangerAccountKey(cleanAuthor, handle);
  const st = loadPhoneSocialState(scopeKey);
  const existing = st.strangerProfiles?.[key];
  if (existing) return existing;

  const built = findStrangerPersona(cleanAuthor);
  const seed = String(built?.visualPrompt || imagePrompt || archetype || `${cleanAuthor} 独立面孔与穿搭风格`).trim().slice(0, 260);
  const profile = {
    key,
    name: cleanAuthor,
    handle: String(handle || built?.handle || '').trim(),
    archetype: String(archetype || built?.archetype || '独立陌生博主').trim(),
    visualSeed: seed,
    avatarUrl: '',
    lockedAt: Date.now(),
  };
  updatePhoneSocialState(scopeKey, (s) => {
    if (!s.strangerProfiles || typeof s.strangerProfiles !== 'object') s.strangerProfiles = {};
    if (!s.strangerProfiles[key]) s.strangerProfiles[key] = profile;
    return s;
  });
  return profile;
}

/**
 * 解析发帖人头像：
 * - 15 姝本人：返回其本人 R2 头像；
 * - 陌生人：仅返回其在本局已锁定的专属现画头像（绝不借用 15 姝的脸），未画过返回空字符串。
 */
export function resolveSocialAuthorAvatar(scopeKey, { author = '', handle = '', explicitAvatar = '' } = {}) {
  const cleanAuthor = String(author || '').trim();
  if (!cleanAuthor || cleanAuthor === '我') return '';
  if (isPresetCastAuthor(cleanAuthor)) {
    return resolveCountyBuiltinPortrait(cleanAuthor);
  }
  const key = normalizeStrangerAccountKey(cleanAuthor, handle);
  const st = loadPhoneSocialState(scopeKey);
  const locked = st.strangerProfiles?.[key]?.avatarUrl || '';
  if (locked) return locked;
  // 若帖子自带显式头像且不是 15 姝内置图，允许使用；否则留空由 UI 渲染首字渐变徽章
  if (explicitAvatar && !String(explicitAvatar).includes('/county_girls/')) return explicitAvatar;
  return '';
}

/**
 * 陌生博主现画成功后，将其首张成图永久锁定为该账号在本局的专属头像，并同步更新该账号在各平台的旧帖头像
 */
export function lockStrangerAvatar(scopeKey, { author = '', handle = '', archetype = '', imagePrompt = '', url = '' } = {}) {
  const cleanAuthor = String(author || '').trim();
  const cleanUrl = String(url || '').trim();
  if (!cleanAuthor || !cleanUrl || cleanAuthor === '我' || isPresetCastAuthor(cleanAuthor)) return;
  const key = normalizeStrangerAccountKey(cleanAuthor, handle);
  updatePhoneSocialState(scopeKey, (s) => {
    if (!s.strangerProfiles || typeof s.strangerProfiles !== 'object') s.strangerProfiles = {};
    const prev = s.strangerProfiles[key] || {
      key,
      name: cleanAuthor,
      handle: String(handle || '').trim(),
      archetype: String(archetype || '独立陌生博主').trim(),
      visualSeed: String(imagePrompt || archetype || cleanAuthor).slice(0, 260),
      avatarUrl: '',
      lockedAt: Date.now(),
    };
    if (!prev.avatarUrl) prev.avatarUrl = cleanUrl;
    if (!prev.visualSeed && imagePrompt) prev.visualSeed = String(imagePrompt).slice(0, 260);
    s.strangerProfiles[key] = prev;

    const matchAccount = (itemAuthor, itemHandle) => normalizeStrangerAccountKey(itemAuthor, itemHandle) === key;
    for (const tw of s.twitter?.tweets || []) {
      if (matchAccount(tw.author, tw.handle) && !tw.avatar) tw.avatar = prev.avatarUrl;
    }
    for (const p of s.ins?.posts || []) {
      if (matchAccount(p.author, p.handle) && !p.avatar) p.avatar = prev.avatarUrl;
    }
    for (const wb of s.weibo?.posts || []) {
      if (matchAccount(wb.author, '') && !wb.avatar) wb.avatar = prev.avatarUrl;
    }
    return s;
  });
}

/**
 * 渲染方案 A：暗黑毛玻璃「待显影实拍卡 + 一键现画配图」
 */
export function renderPendingPhotoCard(doc, {
  author = '',
  archetype = '',
  caption = '',
  imagePrompt = '',
  appLabel = '实拍配图',
  compact = false,
  aspect = 'wide', // 'wide' | 'portrait' | 'video'
  busy = false,
  buttonText = '点击现画配图',
  onGenerate = null,
} = {}) {
  const sceneHint = String(imagePrompt || caption || `${author || '博主'} 的现场实拍画面`).trim();
  const shortHint = sceneHint.length > (compact ? 42 : 96)
    ? `${sceneHint.slice(0, compact ? 42 : 96)}…`
    : sceneHint;
  const tagText = archetype ? `独立人设 · ${archetype}` : `独立人设 · ${appLabel}`;

  const cls = [
    'jh-ph-pending-photo',
    compact ? 'is-compact' : '',
    aspect === 'portrait' ? 'is-portrait' : (aspect === 'video' ? 'is-video' : ''),
  ].filter(Boolean).join(' ');

  return h(doc, 'div', { className: cls }, [
    h(doc, 'div', { className: 'jh-ph-pending-badge-row' }, [
      h(doc, 'span', { className: 'jh-ph-pending-tag', text: '待显影实拍' }),
      h(doc, 'span', { className: 'jh-ph-pending-sub', text: tagText }),
    ]),
    h(doc, 'p', {
      className: 'jh-ph-pending-desc',
      text: shortHint,
    }),
    typeof onGenerate === 'function'
      ? h(doc, 'button', {
          type: 'button',
          className: 'jh-ph-pending-btn',
          disabled: Boolean(busy),
          text: busy ? '显影绘制中…' : buttonText,
          onClick: (ev) => {
            ev.stopPropagation();
            onGenerate(ev);
          },
        })
      : h(doc, 'span', { className: 'jh-ph-pending-hint', text: '点开详情可按需现画（不借用 15 姝立绘）' }),
  ]);
}
