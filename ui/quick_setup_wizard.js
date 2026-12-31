/**
 * 金河宇宙 OS 7.6 · 全插件一站式新手快捷设置向导（全量就地直配版，纯 DOM，零 innerHTML）
 *
 * 目标：让玩家在这一个弹窗里把“画面、口音、AI 渠道、副 API、生图渠道、记忆与隐私”一次性配齐测通，
 * 绝不出现“选了按需现画/仅副 API，保存出去点一下才发现没配报错”的割裂体验；想做更细的高级微调再一键跳专项工坊。
 */

import { ensureStyleSheet } from '../core/style_loader.js';
import { loadPhoneAiConfig, savePhoneAiConfig } from '../core/phone_ai_hub.js';
import { loadPhoneSocialState, updatePhoneSocialState } from '../core/phone_social_store.js';
import { loadPhoneWindowConfig, savePhoneWindowConfig } from '../core/phone_theme.js';
import { MEDIA_CHANNELS, NAI_MODELS } from '../core/media_hub.js';
import { getStoryPortraitMode, setStoryPortraitMode } from './story_portrait_director.js';

export const QUICK_SETUP_DONE_KEY = 'jinhe_os_quick_setup_done_v1';
export const QUICK_SETUP_PREFS_KEY = 'jinhe_os_quick_setup_prefs_v1';

export const QUICK_SETUP_PRESETS = Object.freeze([
  {
    id: 'balanced',
    name: '省心全体验',
    tag: '推荐默认',
    desc: '沉浸舞台 + 轻小说排版 + 全员说普通话 + 正文无框立绘 + 自动用酒馆主模型（无需配副API）+ 防串脸按需现画 + 本地零耗记忆。',
    values: {
      shellMode: 'immersive',
      readingMode: 'novel',
      dialogueLanguage: 'mandarin',
      portraitMode: 'inline',
      contentTier: 'ecchi',
      phoneSurface: 'full_focus',
      soundEnabled: false,
      phoneAiRoute: 'auto',
      commentModel: true,
      phoneProactive: 'allow',
      phoneStoryBridge: 'normal',
      imageGenMode: 'manual_r2',
      memoryMode: 'manual_only',
      livingWorldEnabled: true,
    },
  },
  {
    id: 'lite_zero',
    name: '极简省额度',
    tag: '0 额外消耗',
    desc: '保留酒馆原生界面不遮挡，关闭手机 AI、公开评论模型与生图，记忆纯本地零消耗，绝不产生任何主线外扣费。',
    values: {
      shellMode: 'companion',
      readingMode: 'novel',
      dialogueLanguage: 'mandarin',
      portraitMode: 'inline',
      contentTier: 'sfw',
      phoneSurface: 'sheet_float',
      soundEnabled: false,
      phoneAiRoute: 'off',
      commentModel: false,
      phoneProactive: 'pause',
      phoneStoryBridge: 'silent',
      imageGenMode: 'r2_only',
      memoryMode: 'off',
      livingWorldEnabled: false,
    },
  },
  {
    id: 'full_immersion',
    name: '高配沉浸拉满',
    tag: '双语全开',
    desc: '沉浸舞台 + 气泡对话 + 方言双语原味 + 正文与侧边双立绘 + 手机 AI 全开 + 刷帖支持自动现画 + 大世界活态推演。',
    values: {
      shellMode: 'immersive',
      readingMode: 'chat',
      dialogueLanguage: 'bilingual',
      portraitMode: 'both',
      contentTier: 'ecchi',
      phoneSurface: 'full_focus',
      soundEnabled: true,
      phoneAiRoute: 'auto',
      commentModel: true,
      phoneProactive: 'allow',
      phoneStoryBridge: 'normal',
      imageGenMode: 'auto_ai',
      memoryMode: 'manual_only',
      livingWorldEnabled: true,
    },
  },
]);

const QUICK_MEDIA_PROVIDERS = Object.freeze([
  { id: 'st_sd', label: '酒馆自带 /sd（零配置）', hint: '直接复用你在 SillyTavern 原装生图扩展里已经配好的画图后端，无需重复填 Key' },
  { id: 'openai', label: 'OpenAI 兼容生图 API', hint: '适合硅基流动、各类中转站或支持 /images/generations 的生图接口' },
  { id: 'novel', label: 'NovelAI 官方 / 中转', hint: '支持 NAI V4.5 / V5 高画质立绘直出（填官方地址或反代地址 + Token）' },
  { id: 'comfy', label: '本地 ComfyUI', hint: '填本地 ComfyUI 地址（如 http://127.0.0.1:8188），复杂工作流可点右侧跳立绘工坊粘贴' },
]);

function h(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'disabled' || k === 'hidden' || k === 'open') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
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

export function isQuickSetupDone() {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(QUICK_SETUP_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markQuickSetupDone(done = true) {
  try {
    if (typeof localStorage !== 'undefined') {
      if (done) localStorage.setItem(QUICK_SETUP_DONE_KEY, '1');
      else localStorage.removeItem(QUICK_SETUP_DONE_KEY);
    }
  } catch {}
}

export function loadSavedQuickSetupPrefs() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(QUICK_SETUP_PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveQuickSetupPrefs(prefs) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(QUICK_SETUP_PREFS_KEY, JSON.stringify(prefs || {}));
    }
  } catch {}
}

export function readCurrentQuickSetupState({ api, scopeKey = 'default' } = {}) {
  const done = isQuickSetupDone();
  const saved = loadSavedQuickSetupPrefs();
  if (!done && !saved) {
    return { ...QUICK_SETUP_PRESETS[0].values };
  }
  const sh = api?.shell?.getState?.()?.data || {};
  const shellMode = sh.mode === 'companion' ? 'companion' : 'immersive';
  const readingMode = sh.readingMode === 'chat' ? 'chat' : 'novel';
  const liveLang = api?.countyControl?.getDialogueLanguage?.()?.data?.mode || '';
  const dialogueLanguage = saved?.dialogueLanguage || liveLang || 'mandarin';
  const portraitMode = getStoryPortraitMode() || 'inline';
  const phoneAiRoute = loadPhoneAiConfig().routeMode || 'auto';
  const socialSt = loadPhoneSocialState(scopeKey);
  const imageGenMode = socialSt?.prefs?.imageGenMode || 'manual_r2';
  const contentTier = socialSt?.prefs?.imageGenTier || (socialSt?.prefs?.ecchiFeed === false ? 'sfw' : 'ecchi');
  const wcfg = loadPhoneWindowConfig();
  const phoneSurface = (wcfg.mobileMode === 'sheet' || wcfg.passThrough) ? 'sheet_float' : 'full_focus';
  const soundEnabled = typeof api?.sound?.isEnabled === 'function' ? Boolean(api.sound.isEnabled()) : Boolean(saved?.soundEnabled);
  const livingWorldEnabled = typeof api?.livingWorld?.isEnabled === 'function'
    ? Boolean(api.livingWorld.isEnabled())
    : (saved?.livingWorldEnabled !== false);

  return {
    shellMode,
    readingMode,
    dialogueLanguage,
    portraitMode,
    contentTier: ['sfw', 'ecchi', 'nsfw'].includes(contentTier) ? contentTier : 'ecchi',
    phoneSurface,
    soundEnabled,
    phoneAiRoute,
    commentModel: saved?.commentModel !== false,
    phoneProactive: saved?.phoneProactive === 'pause' ? 'pause' : 'allow',
    phoneStoryBridge: saved?.phoneStoryBridge === 'silent' ? 'silent' : 'normal',
    imageGenMode,
    memoryMode: saved?.memoryMode || 'manual_only',
    livingWorldEnabled,
  };
}

/**
 * 实时体检本机副 API、生图渠道（严格按 core/media_hub.js 真实字段）与本局偏好
 */
export async function probeQuickSetupEnvironment(api) {
  const info = {
    assistantReady: false,
    assistantModel: '',
    assistantBaseUrl: '',
    assistantHasKey: false,
    mediaReady: false,
    mediaChannelId: 'st_sd',
    mediaChannelLabel: '酒馆自带 /sd',
    mediaBaseUrl: '',
    mediaModel: '',
    mediaHasKey: false,
    memoryMode: 'manual_only',
    countyPrefs: null,
  };
  try {
    const asst = await api?.chronicle?.getAssistantStatus?.();
    if (asst?.ok && asst.data?.config) {
      const slot = asst.data.config.slots?.diaryClerk || {};
      const hasKey = Boolean(asst.data.keyPresence?.diaryClerk);
      info.assistantBaseUrl = String(slot.baseUrl || '');
      info.assistantModel = String(slot.model || '');
      info.assistantHasKey = hasKey;
      info.assistantReady = Boolean(slot.enabled && slot.baseUrl && slot.model && hasKey);
    }
  } catch {}
  try {
    const med = await api?.media?.getStatus?.();
    if (med?.ok && med.data?.config) {
      const cfg = med.data.config;
      const chs = cfg.channels || {};
      const keyMap = med.data.keyPresence?.channels || {};
      const preferredCid = cfg.tasks?.portrait?.channel || cfg.tasks?.scene?.channel || '';
      const activeList = MEDIA_CHANNELS.filter((cid) => {
        const c = chs[cid];
        if (!c) return false;
        if (cid === 'comfy') return Boolean(c.comfyWorkflow || (c.base && c.useStProxy === false));
        return Boolean(c.base);
      });
      const chosen = (preferredCid && activeList.includes(preferredCid)) ? preferredCid : (activeList[0] || '');
      if (cfg.enabled && chosen) {
        info.mediaReady = true;
        info.mediaChannelId = chosen;
        info.mediaChannelLabel = chosen;
        info.mediaBaseUrl = String(chs[chosen]?.base || '');
        info.mediaModel = String(chs[chosen]?.model || '');
        info.mediaHasKey = Boolean(keyMap[chosen]);
      } else {
        info.mediaReady = false;
        info.mediaChannelId = 'st_sd';
        info.mediaChannelLabel = '酒馆自带 /sd（未启用独立渠道）';
      }
    }
  } catch {}
  try {
    const beh = await api?.behavior?.get?.();
    if (beh?.ok && beh.data?.config?.memoryMode) {
      info.memoryMode = beh.data.config.memoryMode;
    }
  } catch {}
  try {
    const ph = await api?.phone?.getStateModel?.();
    if (ph?.ok && ph.data?.countyPhone?.preferences) {
      info.countyPrefs = {
        stamp: ph.data?.countyScope?.stamp || '',
        prefs: ph.data.countyPhone.preferences,
      };
    }
  } catch {}
  return info;
}

/**
 * 原地保存生图渠道到 api.media.configure（100% 写入 core/media_hub.js 真实字段）
 */
export async function saveQuickMediaChannel({
  api,
  provider = 'st_sd',
  baseUrl = '',
  apiKey = '',
  model = '',
} = {}) {
  if (typeof api?.media?.configure !== 'function') {
    return { ok: false, error: '当前环境未挂载生图配置接口' };
  }
  if (provider === 'st_sd') {
    const res = await api.media.configure({
      enabled: false,
      tasks: {
        portrait: { channel: '' },
        scene: { channel: '' },
        album: { channel: '' },
      },
    });
    return res?.ok
      ? { ok: true, label: '酒馆自带 /sd（零配置）', channelId: 'st_sd' }
      : { ok: false, error: res?.error?.message || '保存失败' };
  }
  const cleanUrl = String(baseUrl || '').trim();
  if (!cleanUrl) {
    return { ok: false, error: '请先填写生图渠道接口地址（Base URL）' };
  }
  const cleanModel = String(model || (provider === 'novel' ? 'nai-diffusion-4-5-full' : '')).trim();
  const channelPatch = {
    [provider]: {
      id: provider,
      base: cleanUrl,
      model: cleanModel,
      ...(provider === 'comfy' ? { useStProxy: false } : {}),
    },
  };
  const keysPatch = apiKey && String(apiKey).trim()
    ? { channels: { [provider]: String(apiKey).trim() } }
    : {};
  const res = await api.media.configure(
    {
      enabled: true,
      channels: channelPatch,
      tasks: {
        portrait: { channel: provider },
        scene: { channel: provider },
        album: { channel: provider },
      },
    },
    keysPatch,
  );
  return res?.ok
    ? { ok: true, label: `${provider}${cleanModel ? ` · ${cleanModel}` : ''}`, channelId: provider }
    : { ok: false, error: res?.error?.message || '保存生图渠道失败' };
}

/**
 * 一次性把全部 14 项一站式配置真实落盘到各自子系统
 */
export async function applyQuickSetupState({
  api,
  scopeKey = 'default',
  state,
  immersiveShell = null,
  onToast = () => {},
} = {}) {
  const next = { ...QUICK_SETUP_PRESETS[0].values, ...(state || {}) };

  if (typeof api?.countyControl?.setDialogueLanguage === 'function') {
    await api.countyControl.setDialogueLanguage({ mode: next.dialogueLanguage }).catch(() => {});
  }
  if (api?.family?.enabled?.()) {
    import('../adapters/services/family_news.js')
      .then((m) => m.applyAncientProseStyle(next.ancientProseStyle || (next.dialogueLanguage === 'bilingual' ? 'semi_classical' : 'vernacular')))
      .catch(() => {});
  }

  setStoryPortraitMode(next.portraitMode);
  api?.countyControl?.syncScenePortraitPrompt?.({ enabled: next.portraitMode !== 'off' });

  api?.shell?.setReadingMode?.(next.readingMode === 'chat' ? 'chat' : 'novel');

  savePhoneAiConfig({ routeMode: next.phoneAiRoute });

  updatePhoneSocialState(scopeKey, (s) => {
    if (!s.prefs || typeof s.prefs !== 'object') s.prefs = {};
    s.prefs.imageGenMode = next.imageGenMode;
    s.prefs.imageGenTier = next.contentTier || 'ecchi';
    s.prefs.ecchiFeed = next.contentTier !== 'sfw';
    return s;
  });

  try {
    const stamp = api?.phone?.countyScope?.()?.stamp;
    if (stamp && typeof api?.phone?.dispatch === 'function') {
      await api.phone.dispatch({ type: 'preferences', stamp, key: 'commentModel', value: Boolean(next.commentModel) });
      await api.phone.dispatch({ type: 'preferences', stamp, key: 'pause', value: next.phoneProactive === 'pause' });
      await api.phone.dispatch({ type: 'preferences', stamp, key: 'silent', value: next.phoneStoryBridge === 'silent' });
    }
  } catch {}

  if (typeof api?.behavior?.configure === 'function') {
    await api.behavior.configure({
      scope: 'global',
      patch: { memoryMode: next.memoryMode || 'manual_only' },
    }).catch(() => {});
  }

  if (typeof api?.livingWorld?.setEnabled === 'function') {
    await api.livingWorld.setEnabled(Boolean(next.livingWorldEnabled)).catch(() => {});
  }
  if (typeof api?.sound?.setEnabled === 'function') {
    await api.sound.setEnabled(Boolean(next.soundEnabled)).catch(() => {});
  }

  const curWin = loadPhoneWindowConfig();
  if (next.phoneSurface === 'sheet_float') {
    savePhoneWindowConfig({ ...curWin, mobileMode: 'sheet', prevMobileMode: 'sheet', passThrough: true });
  } else {
    savePhoneWindowConfig({ ...curWin, mobileMode: 'full', prevMobileMode: 'full', passThrough: false });
  }

  if (next.shellMode === 'immersive') {
    api?.shell?.setMode?.('immersive');
    if (typeof immersiveShell?.enterImmersive === 'function') {
      immersiveShell.enterImmersive('stage');
    }
  } else {
    api?.shell?.setMode?.('companion');
    if (typeof immersiveShell?.exitImmersive === 'function') {
      immersiveShell.exitImmersive();
    }
  }

  saveQuickSetupPrefs(next);
  markQuickSetupDone(true);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('jinhe_phone_os76_guide_done_v1', '1');
    }
  } catch {}

  onToast('全插件一站式配置已保存生效，随时可在扩展栏、顶栏「向导」或手机设置里重调', 'info');
  return { ok: true, applied: next };
}

function detectMatchingPresetId(state) {
  const keys = ['shellMode', 'dialogueLanguage', 'portraitMode', 'phoneAiRoute', 'imageGenMode', 'memoryMode'];
  for (const p of QUICK_SETUP_PRESETS) {
    if (keys.every((k) => state[k] === p.values[k])) return p.id;
  }
  return '';
}

/**
 * 打开全插件一站式新手快捷设置向导弹窗
 */
export function openQuickSetupWizard({
  api,
  scopeKey = 'default',
  immersiveShell = null,
  onApplied = null,
  onToast = () => {},
} = {}) {
  if (typeof document === 'undefined') return null;
  ensureStyleSheet('quick_setup');

  const existing = document.getElementById('jinhe-quick-setup-modal');
  if (existing) existing.remove();

  const state = readCurrentQuickSetupState({ api, scopeKey });
  let envInfo = {
    loading: true,
    assistantReady: false,
    assistantModel: '',
    assistantBaseUrl: '',
    assistantHasKey: false,
    mediaReady: false,
    mediaChannelId: 'st_sd',
    mediaChannelLabel: '酒馆自带 /sd',
    mediaBaseUrl: '',
    mediaModel: '',
    mediaHasKey: false,
  };
  let saving = false;
  let closed = false;
  let footerWarnMsg = '';

  // 副 API 就地配置态
  let auxExpanded = false;
  let auxUrl = '';
  let auxKey = '';
  let auxModel = '';
  let auxBusy = false;
  let auxMsg = '';

  // 生图渠道就地配置态
  let mediaExpanded = false;
  let mediaProvider = 'st_sd';
  let mediaUrl = '';
  let mediaKey = '';
  let mediaModel = '';
  let mediaBusy = false;
  let mediaMsg = '';

  const backdrop = h(document, 'div', {
    id: 'jinhe-quick-setup-modal',
    className: 'jh-qs-backdrop',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': '金河宇宙全插件一站式新手快捷设置',
  });

  function closeAndSkip() {
    closed = true;
    markQuickSetupDone(true);
    backdrop.remove();
  }

  function jumpToDrawerTab(tabId) {
    closed = true;
    markQuickSetupDone(true);
    backdrop.remove();
    api?.openDrawer?.(tabId);
  }

  const activeCardId = String(api?.shell?.getSession?.()?.cardId || (api?.family?.enabled?.() ? 'jinhe.ancient.family' : '') || '');
  const isCountyCard = activeCardId === 'jinhe.modern.county';
  const isAncientCard = activeCardId === 'jinhe.ancient.family' || Boolean(api?.family?.enabled?.());

  const visualRows = [
    {
      key: 'shellMode',
      title: '界面形态',
      costText: '0 额度',
      isModelCost: false,
      desc: '沉浸舞台像一体 App，右上角随时点「原生」1 秒退回酒馆原界面。',
      options: [
        { id: 'immersive', label: '沉浸舞台（推荐）' },
        { id: 'companion', label: '保留酒馆原生界面' },
      ],
    },
    {
      key: 'readingMode',
      title: '正文阅读排版',
      costText: '0 额度',
      isModelCost: false,
      desc: '喜欢像读轻小说选长段，喜欢像聊天选角色气泡。',
      options: [
        { id: 'novel', label: '轻小说长段（推荐）' },
        { id: 'chat', label: '角色气泡对话' },
      ],
    },
    ...(isCountyCard
      ? [
          {
            key: 'dialogueLanguage',
            title: '角色说话口音',
            costText: '0 额外请求',
            isModelCost: false,
            desc: '仅作用于当前县城卡的正文和微信口音，下一轮对话立即生效。',
            options: [
              { id: 'mandarin', label: '全员说普通话（默认）' },
              { id: 'bilingual', label: '方言+普通话意译' },
              { id: 'dialect', label: '纯方言原声' },
            ],
          },
        ]
      : isAncientCard
        ? [
            {
              key: 'ancientProseStyle',
              title: '古代叙事文风',
              costText: '0 额外请求',
              isModelCost: false,
              desc: '仅作用于《祖宗在上》的正文与书信口吻，随时可切。',
              options: [
                { id: 'vernacular', label: '顺口古风白话（推荐）' },
                { id: 'semi_classical', label: '雅致半文言' },
              ],
            },
          ]
        : []),
    {
      key: 'portraitMode',
      title: '正文场景立绘',
      costText: '图库免费看',
      isModelCost: false,
      desc: '正文换场景/人物自动出高清立绘，撞见废图点 × 永久拉黑秒切。',
      options: [
        { id: 'inline', label: '正文无框嵌卡（推荐）' },
        { id: 'both', label: '正文+侧边双显' },
        { id: 'galgame', label: '仅右侧立绘' },
        { id: 'off', label: '关闭立绘' },
      ],
    },
    ...(isCountyCard
      ? [
          {
            key: 'contentTier',
            title: '默认图库与氛围尺度',
            costText: '0 额度',
            isModelCost: false,
            desc: '决定日常立绘、九号机社交与生图默认的画面氛围尺度。',
            options: [
              { id: 'sfw', label: '日常写实' },
              { id: 'ecchi', label: '擦边氛围（默认）' },
              { id: 'nsfw', label: '私密高辣' },
            ],
          },
        ]
      : []),
    {
      key: 'phoneSurface',
      title: isCountyCard ? '九号机窗口形态' : isAncientCard ? '族务锦匣窗口形态' : '随身工具窗口形态',
      costText: '随时可换',
      isModelCost: false,
      desc: '手机端为全屏/半屏抽屉，电脑端为专注窗口/悬浮穿透边看正文。',
      options: [
        { id: 'full_focus', label: '全屏 / 专注模式' },
        { id: 'sheet_float', label: '半屏抽屉 / 悬浮穿透' },
      ],
    },
  ];

  const aiRows = [
    {
      key: 'phoneAiRoute',
      title: isCountyCard ? '九号机 AI 走哪个模型' : '扩展 AI 走哪个模型',
      costText: '核心额度总闸',
      isModelCost: true,
      fullWidth: true,
      desc: '没配副 API 选「自动」会直接用你现在的酒馆主模型，绝不报错；想用独立副 API 点下方就地配置即可。',
      options: [
        { id: 'auto', label: '自动(没配副API就用主模型)' },
        { id: 'st_main', label: '固定只用酒馆主模型' },
        { id: 'assistant_only', label: '仅用独立副API' },
        { id: 'off', label: '关闭扩展AI(0消耗)' },
      ],
    },
    {
      key: 'imageGenMode',
      title: isCountyCard ? '社交配图策略（防串脸）' : '本卡配图与现画策略',
      costText: isCountyCard ? '15姝免费看' : '按需现画',
      isModelCost: false,
      fullWidth: true,
      desc: isCountyCard
        ? '15 姝本人直出云端 R2；陌生精神小妹先出毛玻璃待显影卡，想「现画」直接在下方配好生图渠道（或走酒馆 /sd）。'
        : '优先使用当前角色卡自带图库；想用 AI 现画立绘或场景，可在下方配置生图渠道或走酒馆自带 /sd。',
      options: [
        { id: 'manual_r2', label: '图库+按需现画（推荐）' },
        { id: 'r2_only', label: '仅用图库（关生图）' },
        { id: 'auto_ai', label: '自动现画' },
      ],
    },
    ...(isCountyCard
      ? [
          {
            key: 'commentModel',
            title: '公开平台评论调模型',
            costText: '可单独关省额',
            isModelCost: true,
            desc: '想微信私聊用 AI、但微博/Ins/影院评论别扣额度时，单独关掉这项即可。',
            options: [
              { id: true, label: '开启（真实AI互动）' },
              { id: false, label: '关闭（仅微信用AI）' },
            ],
          },
        ]
      : []),
    {
      key: 'phoneProactive',
      title: '人物主动给你发微信',
      costText: '按游戏时间触发',
      isModelCost: false,
      desc: '开启后熟人会随时间主动发来消息；不想被打扰可暂停。',
      options: [
        { id: 'allow', label: '允许主动联系（推荐）' },
        { id: 'pause', label: '暂停主动来信' },
      ],
    },
    {
      key: 'phoneStoryBridge',
      title: '手机互动是否影响主线正文',
      costText: '隐私可控',
      isModelCost: false,
      desc: '选「完全独立」时手机里怎么聊都不往正文传摘要，纯私密游玩。',
      options: [
        { id: 'normal', label: '按私聊授权互通' },
        { id: 'silent', label: '手机完全独立（静默）' },
      ],
    },
    {
      key: 'memoryMode',
      title: '太史令记忆增强（防忘剧情）',
      costText: '默认 0 消耗',
      isModelCost: false,
      desc: '本地模式完全不调模型、不烧余额；只有选「副API自动总结」才在后台补记。',
      options: [
        { id: 'manual_only', label: '本地零消耗（推荐）' },
        { id: 'off', label: '关闭记忆注入' },
        { id: 'full_scribe', label: '副API自动总结' },
      ],
    },
    {
      key: 'livingWorldEnabled',
      title: '大世界活态推演',
      costText: '纯本地 0 消耗',
      isModelCost: false,
      desc: '大世界自动推演县城店铺营业状态与事件（纯本地算，0 模型消耗）。',
      options: [
        { id: true, label: '开启推演（推荐）' },
        { id: false, label: '关闭推演' },
      ],
    },
    {
      key: 'soundEnabled',
      title: '界面互动提示音效',
      costText: '0 额度',
      isModelCost: false,
      desc: '翻页与收消息时的轻量拟真音效，默认静音不打扰。',
      options: [
        { id: false, label: '静音（默认）' },
        { id: true, label: '开启轻音效' },
      ],
    },
  ];

  function syncActiveStyles() {
    const activePresetId = detectMatchingPresetId(state);
    backdrop.querySelectorAll?.('.jh-qs-preset[data-preset-id]')?.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.presetId === activePresetId);
    });
    backdrop.querySelectorAll?.('.jh-qs-opt[data-qs-key]')?.forEach((btn) => {
      const k = btn.dataset.qsKey;
      const idx = Number(btn.dataset.qsOptIdx);
      const row = [...visualRows, ...aiRows].find((r) => r.key === k);
      const opt = row?.options?.[idx];
      if (opt) btn.classList.toggle('is-active', state[k] === opt.id);
    });
  }

  function renderInlineAuxDrawer() {
    const needsAux = (state.phoneAiRoute === 'assistant_only' || state.memoryMode === 'full_scribe') && !envInfo.assistantReady;
    const isOpen = auxExpanded || needsAux;
    const headerBar = h(document, 'div', { className: 'jh-qs-inline-bar' }, [
      h(document, 'span', {
        className: `jh-qs-inline-status${envInfo.assistantReady ? ' is-ok' : (needsAux ? ' is-warn' : '')}`,
        text: envInfo.assistantReady
          ? `已配好副 API：${envInfo.assistantModel}`
          : (needsAux ? '提示：你选了仅副 API/自动总结，请就在下面填好并测通' : '未配副 API（选「自动」会直接用酒馆主模型；有便宜副 API 可点右侧原地填）'),
      }),
      h(document, 'div', { className: 'jh-qs-inline-btns' }, [
        h(document, 'button', {
          type: 'button',
          className: 'jh-qs-mini-btn',
          text: isOpen ? '收起配置' : '原地配置副 API',
          onClick: () => {
            auxExpanded = !isOpen;
            render();
          },
        }),
        h(document, 'button', {
          type: 'button',
          className: 'jh-qs-mini-btn',
          text: '跳高级副手页 →',
          onClick: () => jumpToDrawerTab('assistants'),
        }),
      ]),
    ]);

    if (!isOpen) return h(document, 'div', { className: 'jh-qs-inline-box' }, [headerBar]);

    const urlInp = h(document, 'input', {
      type: 'text',
      className: 'jh-qs-input',
      value: auxUrl,
      placeholder: 'API 地址，例如 https://api.siliconflow.cn/v1',
    });
    urlInp.addEventListener('input', () => { auxUrl = urlInp.value; });

    const keyInp = h(document, 'input', {
      type: 'password',
      className: 'jh-qs-input',
      value: auxKey,
      placeholder: envInfo.assistantHasKey ? '已保存过密钥（留空沿用旧密钥，输入则覆盖）' : 'API Key（仅存本机浏览器，绝不进导出备份）',
    });
    keyInp.addEventListener('input', () => { auxKey = keyInp.value; });

    const modelInp = h(document, 'input', {
      type: 'text',
      className: 'jh-qs-input',
      value: auxModel,
      placeholder: '便宜小模型名，例如 Qwen/Qwen2.5-7B-Instruct 或 deepseek-chat',
    });
    modelInp.addEventListener('input', () => { auxModel = modelInp.value; });

    return h(document, 'div', { className: `jh-qs-inline-box${needsAux ? ' is-highlight' : ''}` }, [
      headerBar,
      h(document, 'div', { className: 'jh-qs-inline-form' }, [
        h(document, 'div', { className: 'jh-qs-form-row' }, [
          urlInp,
          h(document, 'button', {
            type: 'button',
            className: 'jh-qs-mini-btn',
            text: '填硅基示例',
            onClick: () => {
              auxUrl = 'https://api.siliconflow.cn/v1';
              if (!auxModel) auxModel = 'Qwen/Qwen2.5-7B-Instruct';
              render();
            },
          }),
        ]),
        keyInp,
        h(document, 'div', { className: 'jh-qs-form-row' }, [
          modelInp,
          h(document, 'button', {
            type: 'button',
            className: 'jh-qs-mini-btn',
            disabled: auxBusy,
            text: '拉取模型',
            onClick: async () => {
              if (!auxUrl.trim()) { auxMsg = '请先填 API 地址再拉取模型'; render(); return; }
              auxBusy = true;
              auxMsg = '正在拉取可用模型列表…';
              render();
              try {
                const r = await api?.chronicle?.fetchAssistantModels?.({ baseUrl: auxUrl.trim(), slot: 'diaryClerk', apiKey: auxKey.trim() });
                if (r?.ok && Array.isArray(r.data?.models) && r.data.models.length > 0) {
                  auxModel = r.data.models[0];
                  auxMsg = `拉取成功（共 ${r.data.models.length} 个），已填入首个模型：${auxModel}，可自行修改`;
                } else {
                  auxMsg = r?.error?.message || '未拉取到模型列表，请手动填写模型名';
                }
              } finally {
                auxBusy = false;
                render();
              }
            },
          }),
        ]),
        h(document, 'div', { className: 'jh-qs-seg' }, [
          h(document, 'button', {
            type: 'button',
            className: 'jh-qs-opt is-active',
            disabled: auxBusy,
            text: auxBusy ? '保存并测活中…' : '保存并测试副 API 连通',
            onClick: async () => {
              if (auxBusy) return;
              const cleanUrl = auxUrl.trim();
              const cleanModel = auxModel.trim();
              if (!cleanUrl || !cleanModel) {
                auxMsg = '请先填好 API 地址和模型名';
                render();
                return;
              }
              auxBusy = true;
              auxMsg = '正在保存并测试连接…';
              render();
              try {
                const patch = {
                  sharePrimaryKey: true,
                  slots: { diaryClerk: { enabled: true, baseUrl: cleanUrl, model: cleanModel } },
                };
                const keys = auxKey.trim() ? { diaryClerk: auxKey.trim() } : {};
                await api?.chronicle?.configureAssistants?.(patch, keys);
                const tRes = await api?.chronicle?.testAssistantSlot?.({
                  slot: 'diaryClerk',
                  configPatch: patch,
                  apiKey: auxKey.trim(),
                });
                if (tRes?.ok) {
                  envInfo.assistantReady = true;
                  envInfo.assistantHasKey = true;
                  envInfo.assistantModel = cleanModel;
                  footerWarnMsg = '';
                  auxMsg = `副 API 已连通可用！模型 ${tRes.data?.modelId || cleanModel}（${tRes.data?.latencyMs || 0}ms）`;
                } else {
                  auxMsg = `配置已写入，但测试未通：${tRes?.error?.message || '请核对地址、Key 与模型名'}`;
                }
              } catch (err) {
                auxMsg = `测试异常：${err?.message || '网络错误'}`;
              } finally {
                auxBusy = false;
                render();
              }
            },
          }),
        ]),
        auxMsg ? h(document, 'div', { className: 'jh-qs-aux-msg', text: auxMsg }) : null,
      ]),
    ]);
  }

  function renderInlineMediaDrawer() {
    const wantsGen = state.imageGenMode !== 'r2_only';
    const autoOpenWarn = state.imageGenMode === 'auto_ai' && !envInfo.mediaReady;
    const isOpen = mediaExpanded || autoOpenWarn;
    const headerBar = h(document, 'div', { className: 'jh-qs-inline-bar' }, [
      h(document, 'span', {
        className: `jh-qs-inline-status${envInfo.mediaReady ? ' is-ok' : (wantsGen ? '' : '')}`,
        text: envInfo.mediaReady
          ? `独立生图渠道已就绪：${envInfo.mediaChannelLabel}`
          : (wantsGen
              ? '当前生图通道：酒馆自带 /sd（如未装酒馆生图扩展，点右侧原地配置独立生图渠道）'
              : '已关闭手机生图，15 姝云端 R2 图库照常免费看'),
      }),
      h(document, 'div', { className: 'jh-qs-inline-btns' }, [
        h(document, 'button', {
          type: 'button',
          className: 'jh-qs-mini-btn',
          text: isOpen ? '收起生图配置' : '原地配置生图渠道',
          onClick: () => {
            mediaExpanded = !isOpen;
            render();
          },
        }),
        h(document, 'button', {
          type: 'button',
          className: 'jh-qs-mini-btn',
          text: '跳完整立绘工坊 →',
          onClick: () => jumpToDrawerTab('media'),
        }),
      ]),
    ]);

    if (!isOpen) return h(document, 'div', { className: 'jh-qs-inline-box' }, [headerBar]);

    const curProv = QUICK_MEDIA_PROVIDERS.find((p) => p.id === mediaProvider) || QUICK_MEDIA_PROVIDERS[0];

    const urlInp = h(document, 'input', {
      type: 'text',
      className: 'jh-qs-input',
      value: mediaUrl,
      placeholder: mediaProvider === 'novel'
        ? '例如 https://image.novelai.net（或反代地址）'
        : (mediaProvider === 'comfy'
            ? '例如 http://127.0.0.1:8188'
            : 'OpenAI 兼容生图地址，例如 https://api.siliconflow.cn/v1'),
    });
    urlInp.addEventListener('input', () => { mediaUrl = urlInp.value; });

    const keyInp = h(document, 'input', {
      type: 'password',
      className: 'jh-qs-input',
      value: mediaKey,
      placeholder: envInfo.mediaHasKey ? '已保存过密钥（留空沿用旧密钥，输入则覆盖）' : (mediaProvider === 'novel' ? 'NovelAI Token（仅存本机）' : '生图 API Key（本地 ComfyUI 可留空）'),
    });
    keyInp.addEventListener('input', () => { mediaKey = keyInp.value; });

    const modelInp = h(document, 'input', {
      type: 'text',
      className: 'jh-qs-input',
      value: mediaModel,
      placeholder: mediaProvider === 'novel'
        ? '例如 nai-diffusion-4-5-full / nai-diffusion-5-full'
        : '生图模型名，例如 Kwai-Kolors/Kolors 或 black-forest-labs/FLUX.1-schnell',
    });
    modelInp.addEventListener('input', () => { mediaModel = modelInp.value; });

    return h(document, 'div', { className: `jh-qs-inline-box${autoOpenWarn ? ' is-highlight' : ''}` }, [
      headerBar,
      h(document, 'div', { className: 'jh-qs-inline-form' }, [
        h(document, 'div', { className: 'jh-qs-seg' }, QUICK_MEDIA_PROVIDERS.map((p) =>
          h(document, 'button', {
            type: 'button',
            className: `jh-qs-opt${mediaProvider === p.id ? ' is-active' : ''}`,
            text: p.label,
            onClick: () => {
              mediaProvider = p.id;
              if (p.id === 'novel' && !mediaUrl) mediaUrl = 'https://image.novelai.net';
              if (p.id === 'novel' && !mediaModel) mediaModel = NAI_MODELS[2]?.id || 'nai-diffusion-4-5-full';
              if (p.id === 'comfy' && !mediaUrl) mediaUrl = 'http://127.0.0.1:8188';
              if (p.id === 'openai' && !mediaUrl) mediaUrl = 'https://api.siliconflow.cn/v1';
              render();
            },
          }),
        )),
        h(document, 'p', { className: 'jh-qs-row-desc', text: curProv.hint }),
        mediaProvider !== 'st_sd' ? urlInp : null,
        mediaProvider !== 'st_sd' && mediaProvider !== 'comfy' ? keyInp : null,
        mediaProvider !== 'st_sd' && mediaProvider !== 'comfy' ? modelInp : null,
        h(document, 'div', { className: 'jh-qs-seg' }, [
          h(document, 'button', {
            type: 'button',
            className: 'jh-qs-opt is-active',
            disabled: mediaBusy,
            text: mediaBusy ? '正在保存生图渠道…' : '保存生图渠道设置',
            onClick: async () => {
              if (mediaBusy) return;
              mediaBusy = true;
              mediaMsg = '正在保存生图配置…';
              render();
              try {
                const res = await saveQuickMediaChannel({
                  api,
                  provider: mediaProvider,
                  baseUrl: mediaUrl,
                  apiKey: mediaKey,
                  model: mediaModel,
                });
                if (res.ok) {
                  envInfo.mediaReady = mediaProvider !== 'st_sd';
                  envInfo.mediaChannelId = res.channelId;
                  envInfo.mediaChannelLabel = res.label;
                  if (mediaKey.trim()) envInfo.mediaHasKey = true;
                  mediaMsg = `已保存生效！当前生图通道：${res.label}`;
                } else {
                  mediaMsg = res.error || '保存失败';
                }
              } finally {
                mediaBusy = false;
                render();
              }
            },
          }),
          h(document, 'button', {
            type: 'button',
            className: 'jh-qs-mini-btn',
            text: '需要精细步数/画风/Comfy工作流？跳立绘工坊 →',
            onClick: () => jumpToDrawerTab('media'),
          }),
        ]),
        mediaMsg ? h(document, 'div', { className: 'jh-qs-aux-msg', text: mediaMsg }) : null,
      ]),
    ]);
  }

  function renderRowCard(row) {
    const children = [
      h(document, 'div', { className: 'jh-qs-row-hd' }, [
        h(document, 'strong', { text: row.title }),
        h(document, 'span', { className: `jh-qs-cost${row.isModelCost ? ' is-model' : ''}`, text: row.costText }),
      ]),
      h(document, 'p', { className: 'jh-qs-row-desc', text: row.desc }),
      h(document, 'div', { className: 'jh-qs-seg' }, row.options.map((opt, idx) => {
        const btn = h(document, 'button', {
          type: 'button',
          className: `jh-qs-opt${state[row.key] === opt.id ? ' is-active' : ''}`,
          text: opt.label,
          onClick: () => {
            const prevRoute = state.phoneAiRoute;
            const prevImg = state.imageGenMode;
            const prevMem = state.memoryMode;
            state[row.key] = opt.id;
            footerWarnMsg = '';
            // 仅当切换触发就地抽屉显隐变化时才重绘（带滚动锁）；其余普通开关零重建原地切高亮
            const needDrawerRefresh =
              (row.key === 'phoneAiRoute' && (opt.id === 'assistant_only' || prevRoute === 'assistant_only'))
              || (row.key === 'memoryMode' && (opt.id === 'full_scribe' || prevMem === 'full_scribe'))
              || (row.key === 'imageGenMode' && (opt.id === 'auto_ai' || prevImg === 'auto_ai' || opt.id === 'r2_only' || prevImg === 'r2_only'));
            if (needDrawerRefresh) render();
            else syncActiveStyles();
          },
        });
        btn.dataset.qsKey = row.key;
        btn.dataset.qsOptIdx = String(idx);
        return btn;
      })),
    ];
    if (row.key === 'phoneAiRoute') children.push(renderInlineAuxDrawer());
    if (row.key === 'imageGenMode') children.push(renderInlineMediaDrawer());

    return h(document, 'div', { className: `jh-qs-row${row.fullWidth ? ' is-full' : ''}` }, children);
  }

  function render() {
    if (closed) return;
    const prevBody = backdrop.querySelector?.('.jh-qs-body');
    const prevScrollTop = prevBody ? prevBody.scrollTop : 0;
    backdrop.textContent = '';
    const activePresetId = detectMatchingPresetId(state);

    const statusBar = h(document, 'div', { className: 'jh-qs-env-bar' }, [
      h(document, 'span', {
        className: `jh-qs-env-pill${envInfo.assistantReady ? ' is-ok' : ''}`,
        text: envInfo.loading
          ? '正在体检副 API 状态…'
          : (envInfo.assistantReady
              ? `副 API 已就绪：${envInfo.assistantModel}`
              : '未配副 API → 选「自动」将直接用你的酒馆主模型（无需填 Key）'),
      }),
      h(document, 'span', {
        className: `jh-qs-env-pill${envInfo.mediaReady ? ' is-ok' : ''}`,
        text: envInfo.loading
          ? '正在体检生图渠道…'
          : (envInfo.mediaReady
              ? `独立生图渠道已就绪：${envInfo.mediaChannelLabel}`
              : '当前生图：酒馆自带 /sd（15姝R2图库免费看，也可在下方直配独立生图渠道）'),
      }),
    ]);

    const card = h(document, 'div', { className: 'jh-qs-card' }, [
      h(document, 'div', { className: 'jh-qs-header' }, [
        h(document, 'div', { className: 'jh-qs-title-wrap' }, [
          h(document, 'h3', { className: 'jh-qs-title', text: '金河宇宙 · 全插件一站式新手快捷设置' }),
          h(document, 'p', {
            className: 'jh-qs-sub',
            text: '这一个窗口就能把画面、口音、AI 渠道、副 API 和生图渠道一次配齐；想做更复杂的微调再一键跳对应工坊。',
          }),
        ]),
        h(document, 'button', {
          type: 'button',
          className: 'jh-qs-close',
          text: '先跳过',
          onClick: closeAndSkip,
        }),
      ]),

      h(document, 'div', { className: 'jh-qs-body' }, [
        statusBar,

        h(document, 'section', {}, [
          h(document, 'div', { className: 'jh-qs-sec-title' }, [
            h(document, 'span', { text: '第一步：一键选套懒人开局方案（默认全员说普通话，没配副 API 直接可用）' }),
          ]),
          h(document, 'div', { className: 'jh-qs-presets' }, QUICK_SETUP_PRESETS.map((p) => {
            const pBtn = h(document, 'button', {
              type: 'button',
              className: `jh-qs-preset${activePresetId === p.id ? ' is-active' : ''}`,
              onClick: () => {
                const prevImg = state.imageGenMode;
                Object.assign(state, p.values);
                footerWarnMsg = '';
                if (prevImg !== state.imageGenMode) render();
                else syncActiveStyles();
              },
            }, [
              h(document, 'div', { className: 'jh-qs-preset-top' }, [
                h(document, 'span', { className: 'jh-qs-preset-name', text: p.name }),
                h(document, 'span', { className: 'jh-qs-preset-tag', text: p.tag }),
              ]),
              h(document, 'p', { className: 'jh-qs-preset-desc', text: p.desc }),
            ]);
            pBtn.dataset.presetId = p.id;
            return pBtn;
          })),
        ]),

        h(document, 'section', {}, [
          h(document, 'div', { className: 'jh-qs-sec-title' }, [
            h(document, 'span', { text: '第二步：画面、阅读与氛围（全部 0 额外模型消耗）' }),
            h(document, 'span', { className: 'jh-qs-sec-hint', text: '不改直接点右下角保存即可' }),
          ]),
          h(document, 'div', { className: 'jh-qs-grid' }, visualRows.map(renderRowCard)),
        ]),

        h(document, 'section', {}, [
          h(document, 'div', { className: 'jh-qs-sec-title' }, [
            h(document, 'span', { text: '第三步：AI 模型、生图渠道、记忆与额度控制（就地直配，绝不空选）' }),
          ]),
          h(document, 'div', { className: 'jh-qs-grid' }, aiRows.map(renderRowCard)),
        ]),

        h(document, 'section', {}, [
          h(document, 'div', { className: 'jh-qs-sec-title' }, [
            h(document, 'span', { text: '第四步：想做更复杂的高级微调？一键直达专项工坊' }),
          ]),
          h(document, 'div', { className: 'jh-qs-seg' }, [
            h(document, 'button', { type: 'button', className: 'jh-qs-opt', text: '完整副手与提示词预算中心 →', onClick: () => jumpToDrawerTab('assistants') }),
            h(document, 'button', { type: 'button', className: 'jh-qs-opt', text: '完整立绘与五渠道生图工坊 →', onClick: () => jumpToDrawerTab('media') }),
            ...(isCountyCard ? [h(document, 'button', { type: 'button', className: 'jh-qs-opt', text: '6.2 人物显隐 / 万象角色档案 →', onClick: () => jumpToDrawerTab('wanxiang') })] : []),
            h(document, 'button', { type: 'button', className: 'jh-qs-opt', text: '打开金河完整高级控制台 →', onClick: () => jumpToDrawerTab('overview') }),
          ]),
        ]),

        h(document, 'div', { className: 'jh-qs-cheatsheet' }, [
          h(document, 'strong', { text: '3 句话看懂怎么玩：' }),
          h(document, 'span', {
            text: isCountyCard
              ? '① 看人看地图看手机：沉浸模式顶栏/底栏直接点「人物志 / 大世界 / 随身机」；原生模式点屏幕悬浮球。'
              : '① 看状态看立绘看随身工具：沉浸模式顶栏直接点「人物志 / 随身设备 / 手账」；原生模式点屏幕悬浮球。',
          }),
          h(document, 'span', {
            text: isCountyCard
              ? '② 刷全城动态省额度：打开九号机首页点「刷全城7平台(1次AI)」一次刷新 7 个平台；微信点「+」可打实时语音/视频通话。'
              : '② 自动立绘与状态同步：进入沉浸舞台自动识别当前角色卡自带立绘与状态栏，随时可在随身设备的「人物立绘」中切换或隐藏。',
          }),
          h(document, 'span', { text: '③ 随时切回酒馆原生：沉浸模式右上角点「原生」1 秒恢复酒馆原界面；在任意 App 左边缘向右滑可返回上一级。' }),
        ]),
      ]),

      h(document, 'div', { className: 'jh-qs-footer' }, [
        h(document, 'span', {
          className: `jh-qs-foot-tip${footerWarnMsg ? ' is-warn' : ''}`,
          text: footerWarnMsg || (isCountyCard ? '以后随时可在扩展菜单 / 沉浸顶栏「向导」 / 九号机「设置」里重新打开' : '以后随时可在扩展菜单 / 沉浸顶栏「向导」里重新打开'),
        }),
        h(document, 'div', { className: 'jh-qs-foot-btns' }, [
          h(document, 'button', {
            type: 'button',
            className: 'jh-qs-close',
            text: '先跳过',
            onClick: closeAndSkip,
          }),
          h(document, 'button', {
            type: 'button',
            className: 'jh-qs-save-btn',
            disabled: saving,
            text: saving ? '正在应用全插件配置…' : '保存全部配置并开始游玩',
            onClick: async () => {
              if (saving) return;
              // 防呆校验：选了“仅独立副 API”却没配好且没填输入框，阻止保存死配置并自动展开提示
              if (state.phoneAiRoute === 'assistant_only' && !envInfo.assistantReady && !(auxUrl.trim() && auxModel.trim())) {
                auxExpanded = true;
                footerWarnMsg = '你选了「仅用独立副API」但还没填写副 API；请先在上方填好，或改成「自动(没配副API就用主模型)」';
                render();
                return;
              }
              saving = true;
              render();
              try {
                // 如果玩家在输入框里填了副 API 但忘点单独保存，总保存时顺手一起保存落盘
                if (auxUrl.trim() && auxModel.trim()) {
                  await api?.chronicle?.configureAssistants?.(
                    { sharePrimaryKey: true, slots: { diaryClerk: { enabled: true, baseUrl: auxUrl.trim(), model: auxModel.trim() } } },
                    auxKey.trim() ? { diaryClerk: auxKey.trim() } : {},
                  ).catch(() => {});
                }
                // 如果玩家填了独立生图渠道但忘点单独保存，总保存时顺手一起保存落盘
                if (mediaProvider !== 'st_sd' && mediaUrl.trim()) {
                  await saveQuickMediaChannel({
                    api,
                    provider: mediaProvider,
                    baseUrl: mediaUrl,
                    apiKey: mediaKey,
                    model: mediaModel,
                  }).catch(() => {});
                }
                const res = await applyQuickSetupState({ api, scopeKey, state, immersiveShell, onToast });
                closed = true;
                backdrop.remove();
                if (typeof onApplied === 'function') onApplied(res.applied);
              } finally {
                saving = false;
              }
            },
          }),
        ]),
      ]),
    ]);

    backdrop.appendChild(card);
    if (prevScrollTop > 0) {
      const nextBody = backdrop.querySelector?.('.jh-qs-body');
      if (nextBody) {
        nextBody.scrollTop = prevScrollTop;
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => { nextBody.scrollTop = prevScrollTop; });
        }
      }
    }
  }

  render();
  document.body.appendChild(backdrop);

  probeQuickSetupEnvironment(api).then((probed) => {
    if (closed) return;
    envInfo = { loading: false, ...probed };
    if (!auxUrl && probed.assistantBaseUrl) auxUrl = probed.assistantBaseUrl;
    if (!auxModel && probed.assistantModel) auxModel = probed.assistantModel;
    if (probed.mediaChannelId) mediaProvider = probed.mediaChannelId;
    if (!mediaUrl && probed.mediaBaseUrl) mediaUrl = probed.mediaBaseUrl;
    if (!mediaModel && probed.mediaModel) mediaModel = probed.mediaModel;
    if (isQuickSetupDone()) {
      if (probed.memoryMode) state.memoryMode = probed.memoryMode;
      if (probed.countyPrefs?.prefs) {
        state.commentModel = probed.countyPrefs.prefs.commentModel !== false;
        state.phoneProactive = probed.countyPrefs.prefs.pause ? 'pause' : 'allow';
        state.phoneStoryBridge = probed.countyPrefs.prefs.silent ? 'silent' : 'normal';
      }
    }
    render();
  }).catch(() => {
    if (!closed) {
      envInfo.loading = false;
      render();
    }
  });

  return { close: () => { closed = true; backdrop.remove(); } };
}
