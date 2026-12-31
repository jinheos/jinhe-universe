import {openFamilySection} from '../family_link.js';
import {peopleManager} from '../people_manager.js';
/**
 * 金河宇宙 OS · 人物管理与多形态立绘独立面板（v4.0.7 一期，纯 DOM，零 innerHTML）
 *
 * 核心能力：
 * 1. 人物名册（自动聚合当前卡人物 + 主角 + 手动新增人物）；
 * 2. 角色一致性 DNA（永久外貌 + 永久身材 + 一键本地提炼建议 + 可选同人标签，默认关）；
 * 3. 4 种构图 × 6 大立绘主题 + 情绪微表情 + 2 个默认关闭开关（包含主角第二人 / 亲密 NSFW 主题）；
 * 4. 单角色多图库管理（设为主立绘、加入/移出随机立绘池、同参数重绘、大图灯箱预览、删除）；
 * 5. 6 大分组轻量视觉档案（固定特征与当轮状态分开，折叠按需编辑）。
 */

import {
  CHARACTER_VISUAL_GROUPS,
  listCharacterOutfits,
  PORTRAIT_EMOTIONS,
  PORTRAIT_PRESETS,
  PORTRAIT_THEMES,
  resolveDisplayedPortrait,
  WARDROBE_CATEGORIES,
} from '../../core/character_studio.js';
import { MEDIA_CHANNELS, validateMediaBinary } from '../../core/media_hub.js';
import { openImageLightbox } from '../image_lightbox.js';
import { enhanceImageEl } from '../modal_a11y.js';
import { captureChatScope } from '../../core/chat_scope.js';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'hidden' || k === 'value' || k === 'open') {
      node[k] = v;
    } else {
      node.setAttribute(k, String(v));
    }
  }
  for (const c of Array.isArray(children) ? children : [children]) {
    if (c === undefined || c === null || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

const uiState = {
  selectedActorKey: '',
  activeSubTab: 'generate', // 'generate' | 'gallery' | 'profile'
  preset: 'halfbody',
  theme: 'default',
  emotion: 'auto',
  styleId: '',
  promptPresetId: '',
  includeProtagonist: false,
  allowNsfwTheme: false,
  extraPrompt: '',
  customPrompt: '',
  customNegative: '',
  promptDirty: false,
  busy: false,
  // 二期状态：正文差异提炼结果 & 图库多选集合
  diffActorKey: '',
  diffMode: '',
  diffReason: '',
  diffCandidates: [],
  diffChecked: new Set(),
  diffBusy: false,
  selectedPortraitIds: new Set(),
  zipBusy: false,
  packUrlInput: '',
  packTagFilter: '',
  packLoading: false,
};

export function selectCharacterInHub(actorKey) {
  if (actorKey) {
    uiState.selectedActorKey = String(actorKey);
    uiState.promptDirty = false;
  }
}

// 展开时才创建选择列表。勾选与确认都限于当前这次面板渲染。
function rosterActions({ characters, hiddenActors, active, run }) {
  const menu = el('div', { className: 'jh-roster-tools' });
  const panel = el('div', { className: 'jh-roster-panel', hidden: true });
  const button = (text, onClick, attrs = {}) => el('button', {
    type: 'button', className: 'jh-btn jh-btn-xs', text, onClick, ...attrs,
  });
  const note = text => el('div', { className: 'jh-muted', text });
  const actions = (...children) => el('div', { className: 'jh-roster-actions' }, children);
  let mode = '';
  function show(next, ...children) {
    mode = next;
    panel.textContent = '';
    panel.hidden = !mode;
    for (const child of children) if (child) panel.appendChild(child);
  }
  const close = () => show('');
  function confirmChange(action, rows, back) {
    const label = action === 'delete' ? '删除' : '重置';
    const count = rows.reduce((sum, row) => sum + row.portraits.length, 0);
    show('confirm',
      el('strong', { text: `确认${label}「${rows.map(row => row.name).join('、')}」？` }),
      note(`将清除本卡这 ${rows.length} 人的图包头像设置、外貌档案、自定义穿搭和 ${count} 张人物立绘。` +
        (action === 'delete' ? '人物也将从名册删除。' : '保留人物，恢复默认资料。') +
        '本卡各聊天共用，操作无法撤销。不会删除图包或修改剧情存档。'),
      actions(button('取消', back), button(`确认${label}`, () => run(action, rows), { className: 'jh-btn jh-btn-xs jh-btn-warn' })));
  }
  function single() {
    show('single', note(`${active.name} · ${active.manual ? '手动新增' : active.role === 'protagonist' ? '主角' : '自动识别'}`),
      actions(button('隐藏人物', () => run('hide', [active])),
        button('重置人物', () => confirmChange('reset', [active], single)),
        active.manual ? button('删除人物', () => confirmChange('delete', [active], single),
          { className: 'jh-btn jh-btn-xs jh-btn-warn' }) : null,
        button('收起', close)));
  }
  function batch(restoring, selected = new Set()) {
    const rows = restoring ? hiddenActors : characters;
    const list = el('div', { className: 'jh-roster-choices' });
    const chosen = () => rows.filter(row => selected.has(row.actorKey));
    const submit = button(restoring ? '恢复所选' : '隐藏所选', () => run(restoring ? 'restore' : 'hide', chosen()));
    const remove = button('删除所选', () => confirmChange('delete', chosen(), () => batch(false, selected)),
      { className: 'jh-btn jh-btn-xs jh-btn-warn' });
    const count = note('');
    const choices = rows.map(row => {
      const choice = button(row.name + (!restoring && row.manual ? ' · 手动' : ''), () => {
        if (selected.has(row.actorKey)) selected.delete(row.actorKey);
        else selected.add(row.actorKey);
        sync();
      });
      list.appendChild(choice);
      return choice;
    });
    function sync() {
      choices.forEach((btn, i) => btn.setAttribute('aria-pressed', String(selected.has(rows[i].actorKey))));
      submit.disabled = !selected.size;
      remove.disabled = !selected.size || chosen().some(row => !row.manual);
      count.textContent = `已选 ${selected.size} / ${rows.length}` + (restoring ? '' : ' · 仅手动人物可删除');
    }
    const select = predicate => {
      selected = new Set(rows.filter(predicate).map(row => row.actorKey));
      sync();
    };
    show(restoring ? 'hidden' : 'batch',
      actions(button('全选', () => select(() => true)),
        restoring ? null : button('全选手动', () => select(row => row.manual)),
        button('清空选择', () => select(() => false)), button('收起', close)),
      list, count, actions(submit, restoring ? null : remove));
    sync();
  }
  const bar = actions(
    characters.length ? button('批量管理', () => mode === 'batch' ? close() : batch(false)) : null,
    hiddenActors.length ? button(`已隐藏（${hiddenActors.length}）`, () => mode === 'hidden' ? close() : batch(true)) : null,
  );
  menu.appendChild(bar);
  menu.appendChild(panel);
  const trigger = button('⋯ 管理', () => {
    if (mode === 'single') return close();
    single();
    panel.scrollIntoView?.({ block: 'nearest' });
  }, { 'aria-label': '管理当前人物' });
  return { menu, trigger };
}

// 只在主动选图时解码一次，去除原图元数据，后续出图复用压缩副本。
async function makeReferencePhoto(source) {
  let blob = source;
  const maxSize = 10 * 1024 * 1024;
  if (typeof source === 'string') {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 16000);
    try {
      const res = await fetch(source, { credentials: 'same-origin', referrerPolicy: 'no-referrer', signal: abort.signal });
      if (!res.ok) throw new Error();
      if (Number(res.headers.get('content-length')) > maxSize) throw new Error();
      blob = await res.blob();
    } catch {
      throw new Error('无法读取原图，可能已过期或图床限制跨域。请保存图片后点「从设备选图」。');
    } finally {
      clearTimeout(timer);
    }
  }
  if (!blob || !blob.size || blob.size > maxSize) throw new Error('请选择 10 MiB 以内的 PNG、JPEG 或 WebP 图片');
  const check = validateMediaBinary({ bytes: await blob.arrayBuffer() });
  if (!check.ok) throw new Error(check.message || '图片损坏，请重新选图');
  const img = new Image();
  const url = URL.createObjectURL(blob);
  try {
    img.src = url;
    try { await img.decode(); } catch { throw new Error('这张图片无法解码，请换一张完整原图'); }
    const scale = Math.min(1, 896 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.91);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function compressUploadedPortrait(blob) {
  if (!blob || !blob.size) throw new Error('图片内容为空');
  const img = new Image();
  const url = URL.createObjectURL(blob);
  try {
    img.src = url;
    try { await img.decode(); } catch { throw new Error('这张图片无法解码，请换一张完整图片'); }
    const maxEdge = 1280;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const aspect = w > h * 1.15 ? 'landscape' : h > w * 1.15 ? 'portrait' : 'square';
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.9), aspect };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderCharacterHubPanel(container, { api, sess, onReturnToBook, styles = [], mediaConfig = null, onRefresh, onToast } = {}) {
  const toast = (msg, kind = 'info') => onToast?.(msg, kind);
  const rawCardId = sess?.cardId || 'global';
  const scope = captureChatScope(sess);
  const promptScope = JSON.stringify([rawCardId, sess?.cardName || '', sess?.chatKey, sess?.branchKey]);
  if (uiState.promptScope !== promptScope) {
    uiState.promptScope = promptScope;
    uiState.promptDirty = false;
    uiState.customPrompt = uiState.customNegative = uiState.extraPrompt = '';
  }
  const [listRes, presetRes] = await Promise.all([
    api.characterStudio.list({ cardId: rawCardId }),
    api.characterStudio.listPromptPresets ? api.characterStudio.listPromptPresets() : Promise.resolve({ ok: true, data: { all: [], custom: [], activePresetId: '' } }),
    api.media?.ensureCardPacks ? api.media.ensureCardPacks({ cardId: rawCardId }).catch(() => null) : Promise.resolve(null),
  ]);
  const cardId = listRes?.ok && listRes.data?.cardId ? listRes.data.cardId : rawCardId;
  const characters = listRes?.ok ? listRes.data?.characters || [] : [];
  const hiddenActors = listRes?.ok ? listRes.data?.hiddenActors || [] : [];
  const promptPresets = presetRes?.ok ? presetRes.data?.all || [] : [];
  if (!uiState.promptPresetId && presetRes?.data?.activePresetId) {
    uiState.promptPresetId = presetRes.data.activePresetId;
  }
  if (uiState.promptPresetId && !promptPresets.some((p) => p.id === uiState.promptPresetId)) {
    uiState.promptPresetId = '';
  }

  if (!characters.some((c) => c.actorKey === uiState.selectedActorKey)) {
    uiState.selectedActorKey = characters[0]?.actorKey || '';
    uiState.allowNsfwTheme = Boolean(characters[0]?.allowNsfwTheme);
    uiState.includeProtagonist = Boolean(characters[0]?.includeProtagonistDefault);
    if (!uiState.allowNsfwTheme && uiState.theme === 'nsfw') uiState.theme = 'default';
    uiState.promptDirty = false;
    uiState.selectedPortraitIds.clear();
  }
  const active = characters.find((c) => c.actorKey === uiState.selectedActorKey) || characters[0] || null;
  if (active && uiState.diffActorKey !== active.actorKey) {
    uiState.diffCandidates = [];
    uiState.diffChecked.clear();
    uiState.diffMode = '';
    uiState.diffActorKey = active.actorKey;
  }

  if (!styles.some((s) => s.id === uiState.styleId)) {
    uiState.styleId = styles[0]?.id || '';
  }

  // 当未手动修改提示词时，自动按当前人物+构图+主题+情绪+命名预设同步预览词
  if (active && !uiState.promptDirty) {
    const builtRes = await api.characterStudio.buildPortraitPrompt({
      cardId,
      actorKey: active.actorKey,
      name: active.name,
      preset: uiState.preset,
      theme: uiState.theme,
      emotion: uiState.emotion,
      styleId: uiState.styleId,
      promptPresetId: uiState.promptPresetId,
      includeProtagonist: uiState.includeProtagonist,
      allowNsfwTheme: uiState.allowNsfwTheme,
      extraPrompt: uiState.extraPrompt,
    });
    if (builtRes?.ok && builtRes.data) {
      uiState.customPrompt = builtRes.data.prompt;
      uiState.customNegative = builtRes.data.negativePrompt;
    }
  }

  const wrap = el('div', { className: 'jh-char-hub' });

  // ── 1. 顶部人物名册栏 ──
  const rosterCard = el('div', { className: 'jh-card jh-char-roster-card' });
  const newNameInput = el('input', {
    className: 'jh-input',
    type: 'text',
    placeholder: '新人物姓名（如：苏娘子）',
    'aria-label': '新增人物姓名',
  });
  rosterCard.appendChild(
    el('div', { className: 'jh-row-between' }, [
      el('div', { className: 'jh-card-title', text: `全卡立绘名册（共 ${characters.length} 位）` }),
      el('div', { className: 'jh-char-add-row' }, [
        newNameInput,
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '＋ 新增人物',
          onClick: async () => {
            const name = newNameInput.value.trim();
            if (!name) {
              toast('请先填写人物姓名', 'error');
              return;
            }
            if (hiddenActors.some(row => row.name === name)) return toast('此人已隐藏，请在「已隐藏」中恢复', 'error');
            if (characters.some(row => row.name === name)) return toast('名册中已有同名人物', 'error');
            const res = await api.characterStudio.saveProfile({
              cardId,
              actorKey: `actor:${name}`,
              patch: { name },
            });
            if (res?.ok) {
              uiState.selectedActorKey = res.data.actorKey;
              uiState.promptDirty = false;
              toast(`已建档：${name}`);
              onRefresh?.();
            }
          },
        }),
      ]),
    ]),
  );

  const chipList = el(
    'div',
    { className: 'jh-char-list' },
    characters.map((ch) => {
      const cover = resolveDisplayedPortrait(ch, { rng: () => 0 });
      const isAct = active && ch.actorKey === active.actorKey;
      return el(
        'button',
        {
          type: 'button',
          className: `jh-char-pill${isAct ? ' is-active' : ''}`,
          onClick: () => {
            if (uiState.selectedActorKey !== ch.actorKey) uiState.packTagFilter = '';
            uiState.selectedActorKey = ch.actorKey;
            uiState.allowNsfwTheme = Boolean(ch.allowNsfwTheme);
            uiState.includeProtagonist = Boolean(ch.includeProtagonistDefault);
            if (!uiState.allowNsfwTheme && uiState.theme === 'nsfw') uiState.theme = 'default';
            uiState.promptDirty = false;
            onRefresh?.();
          },
        },
        [
          cover?.imageUrl
            ? enhanceImageEl(el('img', { src: cover.imageUrl, alt: ch.name, className: 'jh-char-pill-thumb' }), {
                fallbackText: ch.name.slice(0, 1),
              })
            : el('span', { className: 'jh-char-pill-avatar', text: ch.name.slice(0, 1) }),
          el('span', { className: 'jh-char-pill-name', text: ch.name }),
          el('span', { className: 'jh-char-pill-count', text: `${ch.portraits?.length || 0}图` }),
        ],
      );
    }),
  );
  rosterCard.appendChild(chipList);
  let managing = false;
  async function runRosterAction(action, rows) {
    if (managing || !rows.length || wrap.isConnected === false) return;
    if (!scope.isCurrent(sess)) return toast('会话已变化，请重新打开名册', 'error');
    if (uiState.busy || uiState.diffBusy || uiState.zipBusy || avatarBusy) {
      return toast('人物操作进行中，请完成后再管理名册', 'error');
    }
    managing = true;
    try {
      const result = await api.characterStudio.manageRoster({
        cardId, action, actorKeys: rows.map(row => row.actorKey),
        expected: rows.map(({ actorKey, name, updatedAt }) => ({ actorKey, name, updatedAt })),
      });
      if (wrap.isConnected === false || !scope.isCurrent(sess)) return;
      if (!result?.ok) return toast(result?.error?.message || '名册更新失败', 'error');
      if (action === 'restore') uiState.selectedActorKey = rows[0].actorKey;
      if (rows.some(row => row.actorKey === uiState.selectedActorKey)) {
        uiState.promptDirty = false;
        uiState.selectedPortraitIds.clear();
        uiState.diffActorKey = '';
        uiState.extraPrompt = uiState.customPrompt = uiState.customNegative = uiState.packTagFilter = '';
        uiState.allowNsfwTheme = uiState.includeProtagonist = false;
        if (uiState.theme === 'nsfw') uiState.theme = 'default';
      }
      const verb = { hide: '隐藏', restore: '恢复', reset: '重置', delete: '删除' }[action];
      toast(`已${verb} ${rows.length} 位人物`);
      await onRefresh?.();
    } catch {
      toast('更新名册时出错，请重新打开核对', 'error');
    } finally {
      managing = false;
    }
  }
  let avatarBusy = false;
  const controls = api.characterStudio.manageRoster &&
    rosterActions({ characters, hiddenActors, active, run: runRosterAction });
  if (controls) rosterCard.appendChild(controls.menu);
  if(api.family?.enabled?.()){
    const roster=document.createElement('button');
    roster.type='button';
    roster.className='jh-btn';
    roster.textContent='展卷管理宗亲 · 隐藏、删除与恢复';
    roster.onclick=()=>{
      if(openFamilySection(api,'宗亲'))onReturnToBook?.();
      else toast('请先在最新楼层完成开族或处理待确认的家事。');
    };
    wrap.appendChild(roster);
  }else if(api.people)wrap.appendChild(peopleManager(api,onRefresh,toast));
  wrap.appendChild(rosterCard);

  if (!active) {
    wrap.appendChild(el('div', { className: 'jh-card jh-muted',
      text: hiddenActors.length ? '人物已全部隐藏，可从「已隐藏」恢复。' : '暂无人物，点击上方「＋ 新增人物」即可开始建档。' }));
    container.appendChild(wrap);
    return;
  }

  // ── 2. 人物概览卡头 ──
  async function setPackAvatar(url, deferRefresh = false) {
    if (avatarBusy || wrap.isConnected === false || uiState.selectedActorKey !== active.actorKey) return false;
    avatarBusy = true;
    try {
      const res = await api.characterStudio.saveProfile({
        cardId, actorKey: active.actorKey,
        patch: { name: active.name, packAvatarUrl: url },
      });
      if (!res?.ok) {
        toast(res?.error?.message || '头像保存失败', 'error');
        return false;
      }
      toast(url ? `已设为「${active.name}」的头像` : '已恢复原头像');
      if (!deferRefresh) onRefresh?.();
      return true;
    } catch {
      toast('头像保存失败，请稍后重试', 'error');
      return false;
    } finally {
      avatarBusy = false;
    }
  }
  const reference = active.dnaReference;
  const portraitChannel = mediaConfig?.tasks?.portrait?.channel || mediaConfig?.cardProfiles?.[cardId]?.channel ||
    MEDIA_CHANNELS.find(id => {
      const c = mediaConfig?.channels?.[id];
      return id === 'comfy' ? Boolean(c?.comfyWorkflow || (c?.base && c.useStProxy === false)) : Boolean(c?.base);
    });
  const channelName = mediaConfig?.enabled && portraitChannel ? portraitChannel : '酒馆 /sd';
  const refHint = channelName === 'novel'
    ? 'NovelAI · ' + (mediaConfig.channels.novel.model || 'nai-diffusion-4-5-full') + ' · 人物精准参考。中转站可能额外计费。'
    : '生成时将这张压缩图交给 ' + channelName + '。换头像或重绘不会换参考图。';
  async function setReference(source, label, sourceId, button) {
    if (avatarBusy || uiState.busy || wrap.isConnected === false) return;
    avatarBusy = true;
    const original = button?.textContent;
    if (button) { button.disabled = true; button.textContent = '处理中…'; }
    try {
      const image = source ? await makeReferencePhoto(source) : '';
      if (!scope.isCurrent(sess) || wrap.isConnected === false || uiState.selectedActorKey !== active.actorKey || uiState.promptScope !== promptScope) {
        toast('人物已切换，未更改参考图', 'error');
        return;
      }
      const res = await api.characterStudio.saveProfile({
        cardId, actorKey: active.actorKey,
        patch: {
          name: active.name,
          dnaReference: image
            ? {
                image,
                label,
                sourceId,
                strength: reference?.strength ?? 1,
                fidelity: reference?.fidelity ?? 1,
                type: reference?.type || 'character',
              }
            : null,
        },
      });
      if (!res?.ok) throw new Error(res?.error?.message || '参考图未保存');
      toast(image ? '已锁定「' + active.name + '」的生图参考，换头像不会改变它' : '已解除参考图，文字 DNA 设置保留');
      onRefresh?.();
    } catch (err) {
      toast(err?.message || '参考图读取失败', 'error');
    } finally {
      avatarBusy = false;
      if (button) { button.disabled = false; button.textContent = original; }
    }
  }
  const refButton = (src, label, id) => {
    const selected = Boolean(id && reference?.sourceId === id);
    return el('button', {
      type: 'button', className: 'jh-btn jh-btn-xs', disabled: selected,
      text: selected ? '✓ 已锁为参考图' : id === 'cover' ? '用当前头像' : '锁为参考图',
      title: '仅用于该人物生图，生成时会把压缩图发给生图渠道',
      onClick: e => setReference(src, label, id, e.currentTarget),
    });
  };
  const currentCover = resolveDisplayedPortrait(active, { rng: () => 0 });
  const hasDna = Boolean(active.charTags?.appearance || active.charTags?.body);
  const fanMode = active.fanwork && (active.fanTags?.character || active.fanTags?.copyright);
  const dnaStatus = fanMode ? '同人标签优先，固定 DNA 暂停' : !hasDna ? '未设固定 DNA'
    : active.useCharTags === false ? '固定 DNA 自动拼入已关闭' : '生图自动拼入固定 DNA';
  const headCard = el('div', { className: 'jh-card jh-char-head-card' }, [
    el('div', { className: 'jh-char-head-inner' }, [
      currentCover?.imageUrl
        ? el(
            'button',
            {
              type: 'button',
              className: 'jh-char-cover-btn',
              title: '点击查看大图',
              onClick: () => {
                openImageLightbox({
                  items: active.packAvatarUrl
                    ? [{ imageUrl: active.packAvatarUrl, title: `${active.name} · 图包头像` }]
                    : active.portraits.map((p, i) => ({
                        floorId: i + 1,
                        imageUrl: p.imageUrl,
                        caption: `${active.name} · ${PORTRAIT_PRESETS.find((x) => x.id === p.preset)?.label || p.preset} · ${PORTRAIT_THEMES.find((x) => x.id === p.theme)?.label || p.theme}`,
                      })),
                  startIndex: Math.max(0, active.portraits.findIndex((p) => p.id === currentCover.id)),
                  onToast: toast,
                });
              },
            },
            [
              enhanceImageEl(el('img', { src: currentCover.imageUrl, alt: active.name, className: 'jh-char-cover-img' }), {
                fallbackText: `${active.name}主立绘`,
              }),
            ],
          )
        : el('div', { className: 'jh-char-cover-empty', text: active.name.slice(0, 2) }),
      el('div', { className: 'jh-char-head-meta' }, [
        el('div', { className: 'jh-roster-actions jh-roster-heading' }, [
          el('div', { className: 'jh-card-title', text: `${active.name}${active.role === 'protagonist' ? '（主角）' : ''}` }),
          controls?.trigger,
        ]),
        el('div', { className: 'jh-char-badges' }, [
          el('span', {
            className: `jh-status-pill${hasDna && !fanMode && active.useCharTags !== false ? ' is-ok' : ''}`,
            text: dnaStatus,
          }),
          el('span', { className: 'jh-status-pill', text: `已存立绘 ${active.portraits.length} 张` }),
          active.packAvatarUrl ? el('button', {
            type: 'button', className: 'jh-btn jh-btn-xs',
            text: '图包头像 · 恢复原头像', onClick: () => setPackAvatar(''),
          }) : el('span', {
            className: `jh-status-pill${active.randomPoolIds.length >= 2 ? ' is-ok' : ''}`,
            text: active.randomPoolIds.length >= 2 ? `随机池 ${active.randomPoolIds.length} 张轮换` : '随机池未启用',
          }),
        ]),
        active.summary
          ? el('div', { className: 'jh-muted', text: active.summary.slice(0, 140) })
          : el('div', { className: 'jh-muted', text: '可同时使用文字 DNA 和参考图，帮助不同立绘保持人物特征。' }),
      ]),
    ]),
  ]);
  wrap.appendChild(headCard);

  // 人物内部分栏切页（各管一件事，告别一页堆成高墙）
  const segItems = [
    { id: 'generate', label: '🎨 生成立绘' },
    { id: 'gallery', label: `🖼 人物图库（${active.portraits.length}）` },
    { id: 'profile', label: '📋 档案与 DNA' },
  ];
  wrap.appendChild(
    el(
      'div',
      { className: 'jh-char-segbar', role: 'tablist', 'aria-label': '人物管理子页' },
      segItems.map((tab) =>
        el('button', {
          type: 'button',
          role: 'tab',
          className: `jh-char-segbtn${uiState.activeSubTab === tab.id ? ' is-active' : ''}`,
          'aria-selected': uiState.activeSubTab === tab.id ? 'true' : 'false',
          text: tab.label,
          onClick: () => {
            uiState.activeSubTab = tab.id;
            onRefresh?.();
          },
        }),
      ),
    ),
  );

  const filePicker = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true });
  const pickFile = el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '从设备选图', onClick: () => filePicker.click() });
  filePicker.addEventListener('change', () => {
    const file = filePicker.files?.[0];
    filePicker.value = '';
    if (file) setReference(file, '本机照片', 'file', pickFile);
  });
  let refTuneRow = null;
  if (reference) {
    const saveRefTune = async (patch) => {
      if (avatarBusy || uiState.busy || wrap.isConnected === false) return;
      if (!scope.isCurrent(sess)) return toast('会话已切换，未保存参考参数', 'error');
      avatarBusy = true;
      try {
        const res = await api.characterStudio.saveProfile({
          cardId,
          actorKey: active.actorKey,
          patch: { name: active.name, dnaReference: { ...reference, ...patch } },
        });
        if (!res?.ok) {
          toast(res?.error?.message || '参考参数保存失败', 'error');
        } else {
          onRefresh?.();
        }
      } finally {
        avatarBusy = false;
      }
    };
    const curStrength = reference.strength ?? 1;
    const curFidelity = reference.fidelity ?? 1;
    const curType = reference.type || 'character';
    const typeSel = el(
      'select',
      {
        className: 'jh-select',
        'aria-label': '参考图作用类型',
        onChange: () => saveRefTune({ type: typeSel.value }),
      },
      [
        el('option', { value: 'character', selected: curType === 'character', text: '仅锁人物五官 (character)' }),
        el('option', { value: 'character&style', selected: curType === 'character&style', text: '人物 + 画风 (character&style)' }),
      ],
    );
    const strLabel = el('span', { className: 'jh-muted', text: `参考强度 ${curStrength.toFixed(2)}` });
    const strRange = el('input', {
      type: 'range',
      min: '0.1',
      max: '1',
      step: '0.05',
      value: String(curStrength),
      onInput: () => { strLabel.textContent = `参考强度 ${Number(strRange.value).toFixed(2)}`; },
      onChange: () => saveRefTune({ strength: Number(strRange.value) }),
    });
    const fidLabel = el('span', { className: 'jh-muted', text: `保真度 ${curFidelity.toFixed(2)}` });
    const fidRange = el('input', {
      type: 'range',
      min: '0.1',
      max: '1',
      step: '0.05',
      value: String(curFidelity),
      onInput: () => { fidLabel.textContent = `保真度 ${Number(fidRange.value).toFixed(2)}`; },
      onChange: () => saveRefTune({ fidelity: Number(fidRange.value) }),
    });
    refTuneRow = el('div', { className: 'jh-stack-sm' }, [
      el('div', { className: 'jh-inline-form' }, [typeSel]),
      el('div', { className: 'jh-inline-form' }, [
        el('label', { className: 'jh-field' }, [strLabel, strRange]),
        el('label', { className: 'jh-field' }, [fidLabel, fidRange]),
      ]),
      el('div', { className: 'jh-muted', text: 'NAI 精准参考默认满档（1.00）；如感觉姿势/构图粘死，可调低至 0.60~0.80。' }),
    ]);
  }
  wrap.appendChild(el('div', { className: 'jh-card jh-reference-card' }, [
    reference ? el('img', {
      className: 'jh-reference-thumb', src: reference.image, alt: '已锁定的生图参考图',
      onClick: () => openImageLightbox({ items: [{ imageUrl: reference.image, title: active.name + ' · 生图参考' }] }),
    }) : null,
    el('div', { className: 'jh-stack-sm' }, [
      el('div', { className: 'jh-mini-title', text: reference ? '已锁定参考图 · ' + reference.label : '人物生图参考 · 未选图' }),
      el('div', { className: 'jh-muted', text: reference
        ? refHint
        : '可在人物图库或外部图包中锁定一张正脸照。头像和文字 DNA 独立设置。' }),
      refTuneRow,
      el('div', { className: 'jh-row-actions' }, [
        filePicker, pickFile,
        !reference && currentCover?.imageUrl ? refButton(currentCover.imageUrl, '当前头像', 'cover') : null,
        reference ? el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '解除参考图',
          onClick: e => setReference(null, '', '', e.currentTarget) }) : null,
      ]),
    ]),
  ]));

  // ── 3. 角色一致性 DNA & 同人标签（归入「档案与 DNA」页默认展开） ──
  const dnaDetails = el('details', { className: 'jh-card jh-char-details', open: true });
  dnaDetails.appendChild(
    el('summary', {
      className: 'jh-card-title',
      text: `角色一致性 DNA（防止多次出图变脸）${hasDna ? ' · 已填' : ' · 建议先设一次'}`,
    }),
  );
  const appArea = el('textarea', {
    className: 'jh-textarea',
    rows: 2,
    placeholder: '永久外貌标签（英文 danbooru 或中文描述皆可，如：long black hair, phoenix eyes, pale skin, mole under eye）',
    value: active.charTags?.appearance || '',
  });
  const bodyArea = el('textarea', {
    className: 'jh-textarea',
    rows: 2,
    placeholder: '永久身材标签（如：tall, slender waist, graceful posture）',
    value: active.charTags?.body || '',
  });
  const useDnaCheck = el('input', { type: 'checkbox', checked: active.useCharTags !== false });
  const fanworkCheck = el('input', { type: 'checkbox', checked: Boolean(active.fanwork) });
  const fanCharInput = el('input', {
    className: 'jh-input',
    type: 'text',
    placeholder: '原作角色标签（如：rem_(re:zero)）',
    value: active.fanTags?.character || '',
  });
  const fanCopyInput = el('input', {
    className: 'jh-input',
    type: 'text',
    placeholder: '原作作品标签（如：re:zero_kara_hajimeru_isekai_seikatsu）',
    value: active.fanTags?.copyright || '',
  });
  const fanFieldsBox = el('div', { className: 'jh-form-grid', hidden: !active.fanwork }, [
    el('label', { className: 'jh-field' }, [el('span', { text: '原作人物 tag' }), fanCharInput]),
    el('label', { className: 'jh-field' }, [el('span', { text: '原作作品 tag' }), fanCopyInput]),
  ]);
  fanworkCheck.addEventListener('change', () => {
    fanFieldsBox.hidden = !fanworkCheck.checked;
  });

  dnaDetails.appendChild(
    el('div', { className: 'jh-stack-sm' }, [
      el('div', { className: 'jh-row-actions' }, [
        el('label', { className: 'jh-check-inline' }, [useDnaCheck, el('span', { text: '生图自动拼入固定 DNA（文字）' })]),
        el('label', { className: 'jh-check-inline' }, [fanworkCheck, el('span', { text: '同人角色模式（默认关闭）' })]),
      ]),
      el('label', { className: 'jh-field' }, [el('span', { text: '永久外貌（脸型 / 发色 / 瞳色 / 固定印记）' }), appArea]),
      el('label', { className: 'jh-field' }, [el('span', { text: '永久身材（身高印象 / 体型轮廓）' }), bodyArea]),
      fanFieldsBox,
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '✨ 一键从资料初拟 DNA',
          onClick: async () => {
            const res = await api.characterStudio.suggestDna({
              cardId,
              actorKey: active.actorKey,
              name: active.name,
              summary: active.summary,
            });
            if (res?.ok && res.data) {
              appArea.value = res.data.appearance || appArea.value;
              bodyArea.value = res.data.body || bodyArea.value;
              toast('已填入初拟外貌 DNA，核对后点「保存 DNA」即可锁定');
            }
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary jh-btn-xs',
          text: '💾 保存 DNA',
          onClick: async () => {
            const res = await api.characterStudio.saveProfile({
              cardId,
              actorKey: active.actorKey,
              patch: {
                name: active.name,
                useCharTags: useDnaCheck.checked,
                fanwork: fanworkCheck.checked,
                charTags: { appearance: appArea.value.trim(), body: bodyArea.value.trim() },
                fanTags: { character: fanCharInput.value.trim(), copyright: fanCopyInput.value.trim() },
              },
            });
            if (!res?.ok) return toast(res?.error?.message || 'DNA 保存失败', 'error');
            if (res.ok) {
              uiState.promptDirty = false;
              toast(useDnaCheck.checked ? '人物 DNA 设置已保存' : '已保存，固定 DNA 自动拼入已关闭');
              onRefresh?.();
            }
          },
        }),
      ]),
    ]),
  );
  if (uiState.activeSubTab === 'profile') {
    wrap.appendChild(dnaDetails);

    // ── Phase 3 联动：与该人物相关的本局记忆轴（结构化记忆表 v2） ──
    if (sess.chatKey && api.memoryVault?.get) {
      const vaultRes = await api.memoryVault
        .get({
          cardId: rawCardId,
          chatKey: sess.chatKey,
          branchKey: sess.branchKey || 'b.main',
          liveMessages: sess.messages || null,
        })
        .catch(() => null);
      const vf = vaultRes?.data?.filtered || { events: [], characters: [], threads: [], items: [] };
      const actorName = String(active.name || '').trim();
      const cards = [];

      const charRow = (vf.characters || []).find(
        (c) => c.name === actorName || (actorName.length >= 2 && (c.name.includes(actorName) || actorName.includes(c.name))),
      );
      if (charRow) {
        const lines = [
          charRow.impression ? `印象：${charRow.impression}` : '',
          charRow.habits ? `习惯：${charRow.habits}` : '',
          charRow.relationNotes ? `关联：${charRow.relationNotes}` : '',
          charRow.quotes ? `原话：${charRow.quotes}` : '',
        ].filter(Boolean);
        if (lines.length) {
          cards.push({ head: `[人物记忆]${charRow.locked ? ' 🔒 已锁' : ''}`, body: lines.join('；') });
        }
      }
      for (const t of (vf.threads || []).filter(
        (x) =>
          (x.parties || []).includes(actorName) ||
          (x.witnesses || []).includes(actorName) ||
          (actorName.length >= 2 && `${x.title} ${x.detail}`.includes(actorName)),
      )) {
        const w = (t.witnesses || []).length ? `（仅 ${t.witnesses.join('/')} 知情）` : '';
        cards.push({ head: `[伏笔与约定 · ${t.status === 'active' ? '进行中' : '已结束'}] ${t.title}${w}`, body: t.detail });
      }
      for (const it of (vf.items || []).filter(
        (x) => x.holder === actorName || (actorName.length >= 2 && `${x.name} ${x.provenance}`.includes(actorName)),
      )) {
        cards.push({
          head: `[重要物品] ${it.name}${it.heirloom ? ' · 跨世传承' : ''}`,
          body: `持有：${it.holder || '未知'}${it.provenance ? `；${it.provenance}` : ''}`,
        });
      }
      for (const ev of (vf.events || []).filter(
        (x) =>
          (x.actors || []).includes(actorName) ||
          (actorName.length >= 2 && `${x.title} ${x.detail}`.includes(actorName)),
      )) {
        const floorText = ev.sourceFloor != null ? `第 ${ev.sourceFloor} 楼` : '手动录入';
        cards.push({
          head: `[剧情细录 · ${floorText}] ${ev.title}${ev.locked ? ' 🔒' : ''}`,
          body: ev.detail,
        });
      }

      const memCard = el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-row-between' }, [
          el('div', { className: 'jh-card-title', text: `🗂 与「${active.name}」相关的本局记忆（${cards.length} 条）` }),
          el('span', { className: 'jh-muted', text: '来自结构化记忆表' }),
        ]),
      ]);
      if (!cards.length) {
        memCard.appendChild(
          el('div', {
            className: 'jh-muted',
            text: `暂未在结构化记忆表中检索到「${active.name}」的记录；可在「本局记忆中心」点「0耗同步MVU变动」「补记近况」或手动录入。`,
          }),
        );
      } else {
        for (const c of cards.slice(0, 8)) {
          memCard.appendChild(
            el('div', { className: 'jh-stone-item' }, [
              el('div', { className: 'jh-stone-head', text: c.head }),
              el('div', { className: 'jh-kv', text: c.body }),
            ]),
          );
        }
      }
      wrap.appendChild(memCard);
    }
  }

  // ── 4. 多形态立绘生成器（4 构图 × 6 主题 + 情绪 + 默认关闭开关） ──
  const genCard = el('div', { className: 'jh-card' });
  genCard.appendChild(el('div', { className: 'jh-card-title', text: `多形态立绘生成 · ${active.name}` }));

  // 构图 4 选 1
  genCard.appendChild(
    el('div', { className: 'jh-char-option-group' }, [
      el('span', { className: 'jh-char-option-lbl', text: '构图预设' }),
      el(
        'div',
        { className: 'jh-launcher-filters' },
        PORTRAIT_PRESETS.map((p) =>
          el('button', {
            type: 'button',
            className: `jh-chip-btn${uiState.preset === p.id ? ' is-active' : ''}`,
            text: p.label,
            onClick: () => {
              uiState.preset = p.id;
              uiState.promptDirty = false;
              onRefresh?.();
            },
          }),
        ),
      ),
    ]),
  );

  // 主题选择（亲密主题仅在手动勾选 allowNsfwTheme 后出现，默认关闭）
  const visibleThemes = PORTRAIT_THEMES.filter((t) => !t.optInOnly || uiState.allowNsfwTheme);
  genCard.appendChild(
    el('div', { className: 'jh-char-option-group' }, [
      el('span', { className: 'jh-char-option-lbl', text: '立绘主题' }),
      el(
        'div',
        { className: 'jh-launcher-filters' },
        visibleThemes.map((t) =>
          el('button', {
            type: 'button',
            className: `jh-chip-btn${uiState.theme === t.id ? ' is-active' : ''}`,
            text: t.label,
            onClick: () => {
              uiState.theme = t.id;
              uiState.promptDirty = false;
              onRefresh?.();
            },
          }),
        ),
      ),
    ]),
  );

  // 通用角色衣柜（8 套跨时代预设 + 最多 40 套自定义，分类筛选 + 收藏 + 一键换装不动固定 DNA）
  const outfitData = listCharacterOutfits(active);
  const activeOutfitObj = outfitData.all.find((o) => o.id === outfitData.activeOutfitId) || null;
  const selectedCat = uiState.wardrobeCategory || 'all';
  const visibleOutfits = outfitData.all.filter((o) => {
    if (selectedCat === 'all') return true;
    if (selectedCat === 'favorite') return Boolean(o.favorite);
    return (o.category || '自定义') === selectedCat;
  });
  const catFilterChips = [
    { id: 'all', label: `全部 (${outfitData.all.length})` },
    { id: 'favorite', label: `⭐ 收藏 (${outfitData.all.filter((o) => o.favorite).length})` },
    ...WARDROBE_CATEGORIES.filter((cat) => outfitData.all.some((o) => (o.category || '自定义') === cat)).map((cat) => ({ id: cat, label: cat })),
  ].map((c) =>
    el('button', {
      type: 'button',
      className: `jh-chip-btn${selectedCat === c.id ? ' is-active' : ''}`,
      text: c.label,
      onClick: () => {
        uiState.wardrobeCategory = c.id;
        onRefresh?.();
      },
    }),
  );
  const outfitChips = [
    el('button', {
      type: 'button',
      className: `jh-chip-btn${!outfitData.activeOutfitId ? ' is-active' : ''}`,
      text: '跟随当前档案',
      onClick: async () => {
        await api.characterStudio.applyOutfit({ cardId, actorKey: active.actorKey, name: active.name, outfitId: '' });
        uiState.promptDirty = false;
        onRefresh?.();
      },
    }),
    ...visibleOutfits.map((o) =>
      el('button', {
        type: 'button',
        className: `jh-chip-btn${outfitData.activeOutfitId === o.id ? ' is-active' : ''}`,
        text: `${o.favorite ? '★ ' : ''}${o.name}${o.builtIn ? '' : ' · 自定'}`,
        onClick: async () => {
          await api.characterStudio.applyOutfit({ cardId, actorKey: active.actorKey, name: active.name, outfitId: o.id });
          uiState.promptDirty = false;
          toast(`已切换衣柜穿搭「${o.name}」（固定 DNA 不受影响）`);
          onRefresh?.();
        },
      }),
    ),
  ];
  const outfitActions = [];
  if (activeOutfitObj && !activeOutfitObj.builtIn && api.characterStudio.toggleOutfitFavorite) {
    outfitActions.push(
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        text: activeOutfitObj.favorite ? '☆ 取消收藏' : '⭐ 收藏穿搭',
        onClick: async () => {
          const res = await api.characterStudio.toggleOutfitFavorite({
            cardId,
            actorKey: active.actorKey,
            name: active.name,
            outfitId: activeOutfitObj.id,
          });
          if (res?.ok) {
            toast(res.data?.outfit?.favorite ? `已收藏「${activeOutfitObj.name}」` : `已取消收藏「${activeOutfitObj.name}」`);
            onRefresh?.();
          }
        },
      }),
    );
  }
  if (activeOutfitObj && !activeOutfitObj.builtIn) {
    outfitActions.push(
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-warn',
        text: `删除「${activeOutfitObj.name}」`,
        onClick: async () => {
          const res = await api.characterStudio.deleteOutfit({ cardId, actorKey: active.actorKey, outfitId: activeOutfitObj.id });
          if (res?.ok) {
            uiState.promptDirty = false;
            toast(`已删除自定义穿搭「${activeOutfitObj.name}」`);
            onRefresh?.();
          }
        },
      }),
    );
  }
  const outfitBox = el('div', { className: 'jh-char-outfit-box' }, [
    el('div', { className: 'jh-row-between' }, [
      el('span', {
        className: 'jh-char-option-lbl',
        text: `👗 角色衣柜（内置 ${outfitData.builtIn.length} 套 + 自定义 ${outfitData.custom.length}/40 套，换装不动固定 DNA）`,
      }),
      outfitActions.length ? el('div', { className: 'jh-row-actions' }, outfitActions) : null,
    ]),
    el('div', { className: 'jh-launcher-filters' }, catFilterChips),
    el('div', { className: 'jh-launcher-filters' }, outfitChips),
    activeOutfitObj
      ? el('div', {
          className: 'jh-muted jh-char-preset-preview',
          text: `[${activeOutfitObj.category || '自定义'}] ${activeOutfitObj.clothing || activeOutfitObj.tags}${activeOutfitObj.accessories ? ` · 配饰：${activeOutfitObj.accessories}` : ''}${activeOutfitObj.note ? ` · 备注：${activeOutfitObj.note}` : ''}`,
        })
      : null,
  ]);
  const newOutfitDetails = el('details', { className: 'jh-char-subdetails' });
  newOutfitDetails.appendChild(el('summary', { text: '＋ 设计新穿搭并存入角色衣柜' }));
  const ofName = el('input', { className: 'jh-input', type: 'text', placeholder: '穿搭名称（如：冬日披风 / 宫宴红装 / 机能冲锋衣）' });
  const ofCat = el(
    'select',
    { className: 'jh-select', 'aria-label': '衣柜分类' },
    WARDROBE_CATEGORIES.map((cat) => el('option', { value: cat, text: cat, selected: cat === '自定义' })),
  );
  const ofCloth = el('input', {
    className: 'jh-input',
    type: 'text',
    placeholder: '服装描述（默认预填当前档案中的外衣）',
    value: active.visualFields?.clothing?.['外衣/上装']?.value || '',
  });
  const ofAcc = el('input', {
    className: 'jh-input',
    type: 'text',
    placeholder: '配饰描述（可选）',
    value: active.visualFields?.accessories?.['发饰耳饰']?.value || '',
  });
  const ofTags = el('input', { className: 'jh-input', type: 'text', placeholder: '英文标签补充（可选，如：crimson hanfu, fur cloak）' });
  const ofNote = el('input', { className: 'jh-input', type: 'text', placeholder: '适用场景/穿搭备注（可选，如：雨夜潜行 / 约会）' });
  newOutfitDetails.appendChild(
    el('div', { className: 'jh-stack-sm' }, [
      el('div', { className: 'jh-form-grid' }, [
        el('label', { className: 'jh-field' }, [el('span', { text: '穿搭名称' }), ofName]),
        el('label', { className: 'jh-field' }, [el('span', { text: '衣柜分类' }), ofCat]),
      ]),
      el('div', { className: 'jh-form-grid' }, [
        el('label', { className: 'jh-field' }, [el('span', { text: '服装描述' }), ofCloth]),
        el('label', { className: 'jh-field' }, [el('span', { text: '配饰细节' }), ofAcc]),
      ]),
      el('div', { className: 'jh-form-grid' }, [
        el('label', { className: 'jh-field' }, [el('span', { text: '英文标签' }), ofTags]),
        el('label', { className: 'jh-field' }, [el('span', { text: '场景备注' }), ofNote]),
      ]),
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary jh-btn-xs',
          text: '💾 存入衣柜并立即换装',
          onClick: async () => {
            const name = ofName.value.trim();
            if (!name) {
              toast('请先填写穿搭名称', 'error');
              return;
            }
            const res = await api.characterStudio.saveOutfit({
              cardId,
              actorKey: active.actorKey,
              name: active.name,
              outfit: {
                name,
                category: ofCat.value,
                clothing: ofCloth.value.trim(),
                accessories: ofAcc.value.trim(),
                tags: ofTags.value.trim(),
                note: ofNote.value.trim(),
              },
            });
            if (res?.ok) {
              uiState.promptDirty = false;
              toast(`已存入衣柜并套用穿搭「${name}」`);
              onRefresh?.();
            } else {
              toast(res?.error?.message || '保存穿搭失败', 'error');
            }
          },
        }),
      ]),
    ]),
  );
  outfitBox.appendChild(newOutfitDetails);
  genCard.appendChild(outfitBox);

  // 情绪 + 画风 + 补充要求
  const emoSelect = el(
    'select',
    { className: 'jh-select', 'aria-label': '情绪微表情' },
    PORTRAIT_EMOTIONS.map((e) => el('option', { value: e.id, text: e.label, selected: uiState.emotion === e.id })),
  );
  emoSelect.addEventListener('change', () => {
    uiState.emotion = emoSelect.value;
    uiState.promptDirty = false;
    onRefresh?.();
  });

  const styleSelect = el(
    'select',
    { className: 'jh-select', 'aria-label': '画风预设' },
    styles.map((s) => el('option', { value: s.id, text: s.name, selected: uiState.styleId === s.id })),
  );
  styleSelect.addEventListener('change', () => {
    uiState.styleId = styleSelect.value;
    uiState.promptDirty = false;
    onRefresh?.();
  });

  const extraInput = el('input', {
    className: 'jh-input',
    type: 'text',
    placeholder: '补充服装、动作或场景细节（可选，如：手持折扇、廊下微雨）',
    value: uiState.extraPrompt,
  });
  extraInput.addEventListener('input', () => {
    uiState.extraPrompt = extraInput.value;
    uiState.promptDirty = false;
  });

  // 默认关闭的叠加开关
  const includeProtagCheck = el('input', { type: 'checkbox', checked: uiState.includeProtagonist });
  includeProtagCheck.addEventListener('change', () => {
    uiState.includeProtagonist = includeProtagCheck.checked;
    uiState.promptDirty = false;
    onRefresh?.();
  });
  const allowNsfwCheck = el('input', { type: 'checkbox', checked: uiState.allowNsfwTheme });
  allowNsfwCheck.addEventListener('change', () => {
    uiState.allowNsfwTheme = allowNsfwCheck.checked;
    if (!uiState.allowNsfwTheme && uiState.theme === 'nsfw') uiState.theme = 'default';
    uiState.promptDirty = false;
    onRefresh?.();
  });

  // 二期：画师串 + 正负向命名预设一键切换
  const activePresetObj = promptPresets.find((p) => p.id === uiState.promptPresetId) || null;
  const promptPresetSelect = el(
    'select',
    { className: 'jh-select', 'aria-label': '画师串与正负向命名预设' },
    [
      el('option', { value: '', text: '（不使用画师串预设）', selected: !uiState.promptPresetId }),
      ...promptPresets.map((p) =>
        el('option', {
          value: p.id,
          text: `${p.name}${p.builtIn ? ' · 内置' : ' · 自定义'}`,
          selected: uiState.promptPresetId === p.id,
        }),
      ),
    ],
  );
  promptPresetSelect.addEventListener('change', async () => {
    uiState.promptPresetId = promptPresetSelect.value;
    uiState.promptDirty = false;
    if (api.characterStudio.applyPromptPreset) {
      await api.characterStudio.applyPromptPreset({ id: uiState.promptPresetId });
    }
    onRefresh?.();
  });

  genCard.appendChild(
    el('div', { className: 'jh-form-grid' }, [
      el('label', { className: 'jh-field' }, [el('span', { text: '情绪微表情' }), emoSelect]),
      el('label', { className: 'jh-field' }, [el('span', { text: '画风模板' }), styleSelect]),
    ]),
  );

  const presetBar = el('div', { className: 'jh-char-preset-box' }, [
    el('div', { className: 'jh-row-between' }, [
      el('label', { className: 'jh-field jh-char-preset-select-wrap' }, [
        el('span', { text: '画师串 + 正负向命名预设（一键切换）' }),
        promptPresetSelect,
      ]),
      el('div', { className: 'jh-row-actions' }, [
        activePresetObj
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              title: '将该预设的画师串与固定正负向直接写入 NAI 生图通道',
              text: '⚡ 同步到 NAI 渠道',
              onClick: async () => {
                const res = await api.characterStudio.applyPromptPreset({ id: activePresetObj.id, channel: 'novel' });
                if (res?.ok) toast(`已将「${activePresetObj.name}」写入 NovelAI 渠道配置`);
              },
            })
          : null,
        activePresetObj && !activePresetObj.builtIn
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-warn',
              text: '删除预设',
              onClick: async () => {
                const res = await api.characterStudio.deletePromptPreset({ id: activePresetObj.id });
                if (res?.ok) {
                  uiState.promptPresetId = '';
                  uiState.promptDirty = false;
                  toast(`已删除自定义预设「${activePresetObj.name}」`);
                  onRefresh?.();
                }
              },
            })
          : null,
      ]),
    ]),
    activePresetObj?.artistPrompt
      ? el('div', { className: 'jh-muted jh-char-preset-preview', text: `画师串：${activePresetObj.artistPrompt}` })
      : null,
  ]);

  // 折叠新增自定义画师串预设
  const newPresetDetails = el('details', { className: 'jh-char-subdetails' });
  newPresetDetails.appendChild(el('summary', { text: '＋ 新建 / 保存自定义画师串预设' }));
  const npName = el('input', { className: 'jh-input', type: 'text', placeholder: '预设名称（如：我的古风细闪预设）' });
  const npArtist = el('input', { className: 'jh-input', type: 'text', placeholder: '画师串（如：artist:xxx, artist:yyy）' });
  const npPos = el('input', { className: 'jh-input', type: 'text', placeholder: '固定正向质量词（如：masterpiece, best quality）' });
  const npNeg = el('input', { className: 'jh-input', type: 'text', placeholder: '固定负向词（如：lowres, bad hands, watermark）' });
  newPresetDetails.appendChild(
    el('div', { className: 'jh-stack-sm' }, [
      el('div', { className: 'jh-form-grid' }, [
        el('label', { className: 'jh-field' }, [el('span', { text: '预设名称' }), npName]),
        el('label', { className: 'jh-field' }, [el('span', { text: '画师串' }), npArtist]),
      ]),
      el('div', { className: 'jh-form-grid' }, [
        el('label', { className: 'jh-field' }, [el('span', { text: '固定正向词' }), npPos]),
        el('label', { className: 'jh-field' }, [el('span', { text: '固定负向词' }), npNeg]),
      ]),
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary jh-btn-xs',
          text: '💾 保存并启用该预设',
          onClick: async () => {
            const name = npName.value.trim();
            if (!name) {
              toast('请先填写预设名称', 'error');
              return;
            }
            const res = await api.characterStudio.savePromptPreset({
              name,
              artistPrompt: npArtist.value.trim(),
              positivePrompt: npPos.value.trim(),
              negativePrompt: npNeg.value.trim(),
            });
            if (res?.ok && res.data?.preset) {
              uiState.promptPresetId = res.data.preset.id;
              await api.characterStudio.applyPromptPreset({ id: res.data.preset.id });
              uiState.promptDirty = false;
              toast(`已保存并切换预设「${name}」`);
              onRefresh?.();
            } else {
              toast(res?.error?.message || '保存预设失败', 'error');
            }
          },
        }),
      ]),
    ]),
  );
  presetBar.appendChild(newPresetDetails);
  genCard.appendChild(presetBar);

  genCard.appendChild(el('label', { className: 'jh-field' }, [el('span', { text: '本张补充细节' }), extraInput]));
  genCard.appendChild(
    el('div', { className: 'jh-row-actions' }, [
      el('label', { className: 'jh-check-inline' }, [includeProtagCheck, el('span', { text: '包含主角（第二人最少出镜/不露脸，默认关闭）' })]),
      el('label', { className: 'jh-check-inline' }, [allowNsfwCheck, el('span', { text: '允许亲密/NSFW 主题（默认关闭）' })]),
    ]),
  );

  // 可展开查看与微调提示词
  const promptDetails = el('details', { className: 'jh-char-prompt-details' });
  promptDetails.appendChild(el('summary', { className: 'jh-muted', text: '展开查看或微调最终生图提示词' }));
  const posArea = el('textarea', { className: 'jh-textarea', rows: 3, value: uiState.customPrompt });
  posArea.addEventListener('input', () => {
    uiState.customPrompt = posArea.value;
    uiState.promptDirty = true;
  });
  const negArea = el('textarea', { className: 'jh-textarea', rows: 2, value: uiState.customNegative });
  negArea.addEventListener('input', () => {
    uiState.customNegative = negArea.value;
    uiState.promptDirty = true;
  });
  promptDetails.appendChild(
    el('div', { className: 'jh-stack-sm' }, [
      el('label', { className: 'jh-field' }, [el('span', { text: '正向提示词' }), posArea]),
      el('label', { className: 'jh-field' }, [el('span', { text: '负向提示词' }), negArea]),
    ]),
  );
  genCard.appendChild(promptDetails);
  if (hasDna && !fanMode && active.useCharTags !== false) {
    genCard.appendChild(el('div', { className: 'jh-muted', text: '手动改词或重绘时会自动补齐固定 DNA。可在「档案与 DNA」中关闭并保存。' }));
  }

  const genBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-primary',
    disabled: uiState.busy,
    text: uiState.busy ? '绘卷生成中…' : `🎨 为「${active.name}」生成这张立绘`,
    onClick: async () => {
      if (uiState.busy) return;
      if (avatarBusy) return toast('请等待参考图或头像保存完成', 'error');
      uiState.busy = true;
      genBtn.disabled = true;
      genBtn.textContent = '绘卷生成中…';
      try {
        const res = await api.characterStudio.generatePortrait({
          cardId,
          actorKey: active.actorKey,
          name: active.name,
          preset: uiState.preset,
          theme: uiState.theme,
          emotion: uiState.emotion,
          styleId: uiState.styleId,
          promptPresetId: uiState.promptPresetId,
          includeProtagonist: uiState.includeProtagonist,
          allowNsfwTheme: uiState.allowNsfwTheme,
          extraPrompt: uiState.extraPrompt,
          customPrompt: uiState.promptDirty ? uiState.customPrompt : '',
          customNegative: uiState.promptDirty ? uiState.customNegative : '',
          regenerateKey: `portrait_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        });
        if (res?.ok) {
          if (res.data?.portrait?.gen?.prompt && uiState.promptScope === promptScope && uiState.selectedActorKey === active.actorKey) {
            uiState.customPrompt = res.data.portrait.gen.prompt;
          }
          toast('已为「' + active.name + '」生成并收录新立绘' + (res.data?.usedReference ? ' · 已发送参考图' : ''));
          onRefresh?.();
        } else {
          toast(res?.error?.message || '生图未成功，请先检查生图渠道或酒馆 /sd 配置', 'error');
        }
      } finally {
        uiState.busy = false;
        genBtn.disabled = false;
        genBtn.textContent = `🎨 为「${active.name}」生成这张立绘`;
      }
    },
  });
  genCard.appendChild(
    el('div', { className: 'jh-row-actions' }, [
      genBtn,
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        text: '↻ 重算提示词',
        onClick: () => {
          uiState.promptDirty = false;
          onRefresh?.();
        },
      }),
    ]),
  );
  if (uiState.activeSubTab === 'generate') wrap.appendChild(genCard);

  // ── 5. 单角色多图库（主立绘 / 随机池 / 同参重绘 / 多选批量 ZIP 导出 / 删除） ──
  const galleryCard = el('div', { className: 'jh-card' });
  const validIds = new Set(active.portraits.map((p) => p.id));
  for (const id of [...uiState.selectedPortraitIds]) {
    if (!validIds.has(id)) uiState.selectedPortraitIds.delete(id);
  }
  const selCount = uiState.selectedPortraitIds.size;

  const uploadInput = el('input', {
    type: 'file',
    accept: 'image/png,image/jpeg,image/webp,image/gif,image/avif',
    multiple: true,
    style: 'display:none;',
  });
  uploadInput.addEventListener('change', async () => {
    const files = [...(uploadInput.files || [])].slice(0, 12);
    uploadInput.value = '';
    if (!files.length) return;
    let okCount = 0;
    let failCount = 0;
    for (let i = 0; i < files.length; i += 1) {
      try {
        const { dataUrl, aspect } = await compressUploadedPortrait(files[i]);
        const res = await api.characterStudio.uploadPortrait({
          cardId,
          actorKey: active.actorKey,
          name: active.name,
          imageUrl: dataUrl,
          aspect,
          styleName: files[i].name ? `本机·${files[i].name.slice(0, 20)}` : '本机上传',
          setAsCurrent: i === 0,
        });
        if (res?.ok) okCount += 1;
        else failCount += 1;
      } catch {
        failCount += 1;
      }
    }
    if (okCount > 0) {
      toast(`已上传 ${okCount} 张本机图片到「${active.name}」图库并设为当前主立绘${failCount > 0 ? `（${failCount} 张失败）` : ''}`);
      onRefresh?.();
    } else {
      toast('本机图片上传失败，请确认选择的是常见图片格式', 'error');
    }
  });
  const uploadBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-primary',
    text: '📤 本机上传立绘',
    title: '从电脑或手机选择 1 张或多张图片直接加入该人物图库',
    onClick: () => uploadInput.click(),
  });

  galleryCard.appendChild(
    el('div', { className: 'jh-row-between' }, [
      el('div', { className: 'jh-card-title', text: `${active.name} · 专属多形态图库（${active.portraits.length} 张）` }),
      el('div', { className: 'jh-row-actions' }, [
        uploadInput,
        uploadBtn,
        ...(active.portraits.length > 0
          ? [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                text: selCount === active.portraits.length ? '取消全选' : '全选',
                onClick: () => {
                  if (uiState.selectedPortraitIds.size === active.portraits.length) {
                    uiState.selectedPortraitIds.clear();
                  } else {
                    for (const p of active.portraits) uiState.selectedPortraitIds.add(p.id);
                  }
                  onRefresh?.();
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                disabled: uiState.zipBusy,
                text: uiState.zipBusy
                  ? '正在打包…'
                  : selCount > 0
                    ? `📦 批量导出 ZIP（已选 ${selCount} 张）`
                    : `📦 全部导出 ZIP（${active.portraits.length} 张）`,
                onClick: async () => {
                  if (uiState.zipBusy) return;
                  uiState.zipBusy = true;
                  onRefresh?.();
                  try {
                    const ids = selCount > 0 ? [...uiState.selectedPortraitIds] : null;
                    const res = await api.characterStudio.exportPortraitsZip({
                      cardId,
                      actorKey: active.actorKey,
                      portraitIds: ids,
                    });
                    if (!res?.ok || !res.data?.zipBytes) {
                      toast(res?.error?.message || '批量打包失败', 'error');
                      return;
                    }
                    const blob = new Blob([res.data.zipBytes], { type: 'application/zip' });
                    const url = URL.createObjectURL(blob);
                    const a = el('a', { href: url, download: res.data.fileName || 'portraits.zip' });
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 4000);
                    const failTip = res.data.failedCount > 0 ? `（另有 ${res.data.failedCount} 张读取失败，已记入 manifest.json）` : '';
                    toast(`已打包导出 ${res.data.exportedCount} 张立绘${failTip}`);
                  } finally {
                    uiState.zipBusy = false;
                    onRefresh?.();
                  }
                },
              }),
            ]
          : []),
      ]),
    ]),
  );
  if (active.portraits.length === 0) {
    galleryCard.appendChild(el('div', { className: 'jh-muted', text: '还没有专属图库图片。可以点右上角「📤 本机上传立绘」直接导入本地照片，或在「生成立绘」页生图自动收录到这里。' }));
  } else {
    const grid = el(
      'div',
      { className: 'jh-char-portrait-grid' },
      active.portraits.map((p, idx) => {
        const isCurrent = !active.packAvatarUrl && active.currentPortraitId === p.id;
        const inPool = active.randomPoolIds.includes(p.id);
        const isSelected = uiState.selectedPortraitIds.has(p.id);
        const pLabel = PORTRAIT_PRESETS.find((x) => x.id === p.preset)?.label || p.preset;
        const tLabel = PORTRAIT_THEMES.find((x) => x.id === p.theme)?.label || p.theme;
        const eLabel = PORTRAIT_EMOTIONS.find((x) => x.id === p.emotion)?.label || '';
        const selBox = el('input', {
          type: 'checkbox',
          checked: isSelected,
          'aria-label': `选中 ${pLabel} 用于批量导出`,
        });
        selBox.addEventListener('change', () => {
          if (selBox.checked) uiState.selectedPortraitIds.add(p.id);
          else uiState.selectedPortraitIds.delete(p.id);
          onRefresh?.();
        });
        const img = enhanceImageEl(
          el('img', {
            src: p.imageUrl,
            alt: `${active.name} ${pLabel}`,
            className: 'jh-gallery-thumb',
            onClick: () => {
              openImageLightbox({
                items: active.portraits.map((x, i) => ({
                  floorId: i + 1,
                  imageUrl: x.imageUrl,
                  caption: `${active.name} · ${PORTRAIT_PRESETS.find((m) => m.id === x.preset)?.label || x.preset}`,
                })),
                startIndex: idx,
                onToast: toast,
              });
            },
          }),
          { fallbackText: `${pLabel}加载失败` },
        );
        return el('div', { className: `jh-mini-card${isCurrent ? ' is-current-portrait' : ''}${isSelected ? ' is-selected-portrait' : ''}` }, [
          el('div', { className: 'jh-row-between jh-char-card-top' }, [
            el('label', { className: 'jh-check-inline' }, [selBox, el('span', { text: '勾选导出' })]),
            el('span', { className: 'jh-muted', text: `#${idx + 1}` }),
          ]),
          img,
          el('div', { className: 'jh-mini-title', text: `${pLabel} · ${tLabel}${eLabel && eLabel !== '自动' ? ` · ${eLabel}` : ''}` }),
          el('div', { className: 'jh-char-badges' }, [
            isCurrent ? el('span', { className: 'jh-status-pill is-ok', text: '当前主立绘' }) : null,
            inPool ? el('span', { className: 'jh-status-pill is-ok', text: '随机池中' }) : null,
            activeOutfitObj && activeOutfitObj.previewImageId === p.id
              ? el('span', { className: 'jh-status-pill is-ok', text: `衣柜定妆 · ${activeOutfitObj.name}` })
              : null,
            p.includeProtagonist ? el('span', { className: 'jh-status-pill', text: '含主角' }) : null,
          ]),
          el('div', { className: 'jh-row-actions' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              disabled: isCurrent,
              text: isCurrent ? '★ 主立绘' : '设为主立绘',
              onClick: async () => {
                await api.characterStudio.setCurrentPortrait({ cardId, actorKey: active.actorKey, portraitId: p.id });
                toast('已切换当前主立绘');
                onRefresh?.();
              },
            }),
            refButton(p.imageUrl, '人物图库 · ' + pLabel, 'portrait:' + p.id),
            activeOutfitObj && !activeOutfitObj.builtIn && api.characterStudio.bindOutfitPreview
              ? el('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs',
                  disabled: activeOutfitObj.previewImageId === p.id,
                  text: activeOutfitObj.previewImageId === p.id ? '👗 已绑定定妆' : '👗 设为穿搭定妆',
                  onClick: async () => {
                    const res = await api.characterStudio.bindOutfitPreview({
                      cardId,
                      actorKey: active.actorKey,
                      outfitId: activeOutfitObj.id,
                      imageId: p.id,
                    });
                    if (res?.ok) {
                      toast(`已将此立绘设为「${activeOutfitObj.name}」的衣柜定妆照`);
                      onRefresh?.();
                    }
                  },
                })
              : null,
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: inPool ? '移出随机池' : '🎲 加入随机池',
              onClick: async () => {
                await api.characterStudio.toggleRandomPool({ cardId, actorKey: active.actorKey, portraitId: p.id });
                toast(inPool ? '已移出随机立绘池' : '已加入随机立绘池');
                onRefresh?.();
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: '↻ 同参微调',
              onClick: () => {
                uiState.preset = p.preset;
                uiState.theme = p.nsfw && !uiState.allowNsfwTheme ? 'default' : p.theme;
                uiState.emotion = p.emotion || 'auto';
                uiState.includeProtagonist = Boolean(p.includeProtagonist);
                if (p.gen?.prompt) {
                  uiState.customPrompt = p.gen.prompt;
                  uiState.customNegative = p.gen.negativePrompt || uiState.customNegative;
                  uiState.promptDirty = true;
                }
                uiState.activeSubTab = 'generate';
                toast('已回填参数并切回「生成立绘」页');
                onRefresh?.();
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-warn',
              text: '删除',
              onClick: async () => {
                await api.characterStudio.deletePortrait({ cardId, actorKey: active.actorKey, portraitId: p.id });
                uiState.selectedPortraitIds.delete(p.id);
                toast('已删除该张立绘');
                onRefresh?.();
              },
            }),
          ]),
        ]);
      }),
    );
    galleryCard.appendChild(grid);
  }
  if (uiState.activeSubTab === 'gallery') {
    wrap.appendChild(galleryCard);
    if (api.media?.listGallery) {
      const album = await api.media.listGallery({ cardId: rawCardId, subjectName: active.name });
      const photos = (album?.data || []).filter(g => g.mode === 'character' && g.subjectName === active.name && g.imageUrl);
      if (photos.length) {
        wrap.appendChild(el('div', { className: 'jh-card' }, [
          el('div', { className: 'jh-card-title', text: '本卡立绘库 · ' + active.name }),
          el('div', { className: 'jh-grid' }, photos.slice(0, 24).map(g =>
            el('div', { className: 'jh-mini-card' }, [
              el('img', { className: 'jh-gallery-thumb', src: g.imageUrl, loading: 'lazy', alt: active.name,
                onClick: () => openImageLightbox({ items: [g] }) }),
              refButton(g.imageUrl, '本卡立绘库', 'album:' + g.id),
            ]))),
        ]));
      }
    }

    // ── 5.5 外部云端图包画廊（读取 api.media.listPacks / queryPack） ──
    if (api.media?.listPacks && api.media?.queryPack) {
      const packCard = el('div', { className: 'jh-card' });
      const packsRes = api.media.listPacks({});
      const packs = packsRes?.ok ? packsRes.data || [] : [];
      const totalPackImgs = packs.reduce((acc, pk) => acc + (pk.counts?.total || 0), 0);

      packCard.appendChild(
        el('div', {
          className: 'jh-card-title',
          text: `✨ 内置与云端立绘图包（已自动就绪 ${packs.length} 组 · 共 ${totalPackImgs} 张，无需手动加载）`,
        }),
      );

      const urlInput = el('input', {
        type: 'text',
        className: 'jh-input',
        placeholder: '可选：粘贴其他外部图包 manifest.json 网址（如 https://.../manifest.json）',
        value: uiState.packUrlInput,
        onInput: (e) => { uiState.packUrlInput = e.target.value; },
      });
      const loadBtn = el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        disabled: uiState.packLoading,
        text: uiState.packLoading ? '加载中…' : '导入自定义图包',
        onClick: async () => {
          const u = String(uiState.packUrlInput || '').trim();
          if (!u) return toast('请先粘贴 manifest.json 地址', 'warn');
          uiState.packLoading = true;
          onRefresh?.();
          try {
            const res = await api.media.registerPack(u);
            if (!res?.ok) toast(res?.error?.message || '图包加载失败', 'error');
            else toast(`已加载图包「${res.data.title}」（${res.data.counts?.total || 0} 张）`);
          } finally {
            uiState.packLoading = false;
            onRefresh?.();
          }
        },
      });
      const customPackBox = el('details', { style: 'margin-bottom:8px;' }, [
        el('summary', { className: 'jh-muted', style: 'cursor:pointer;font-size:12px;', text: '➕ 导入其他自定义外部图包（可选，默认已内置无需操作）' }),
        el('div', { className: 'jh-row', style: 'gap:6px;margin-top:6px;' }, [urlInput, loadBtn]),
      ]);
      packCard.appendChild(customPackBox);

      if (packs.length > 0) {
        const allForCharRes = api.media.queryPack({
          character: active.name,
          limit: 500,
        });
        const allForChar = allForCharRes?.ok ? allForCharRes.data || [] : [];

        // 自动聚合当前角色的分类标签与张数，生成一键切换标签栏
        const tagCounts = new Map();
        for (const it of allForChar) {
          for (const t of it.tags || []) {
            if (!t || t === active.name) continue;
            tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
          }
        }
        const sortedTags = [...tagCounts.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 24);

        const tagBar = el('div', {
          style: 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;',
        }, [
          el('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs${!uiState.packTagFilter ? ' is-active' : ''}`,
            style: !uiState.packTagFilter ? 'background:#9e2a2b;color:#fff;border-color:#9e2a2b;' : '',
            text: `全部 (${allForChar.length})`,
            onClick: () => {
              uiState.packTagFilter = '';
              onRefresh?.();
            },
          }),
          ...sortedTags.map(([tag, cnt]) => {
            const activeTag = uiState.packTagFilter === tag;
            return el('button', {
              type: 'button',
              className: `jh-btn jh-btn-xs${activeTag ? ' is-active' : ''}`,
              style: activeTag ? 'background:#9e2a2b;color:#fff;border-color:#9e2a2b;' : '',
              text: `${tag} (${cnt})`,
              onClick: () => {
                uiState.packTagFilter = activeTag ? '' : tag;
                onRefresh?.();
              },
            });
          }),
        ]);
        packCard.appendChild(tagBar);

        const tagInput = el('input', {
          type: 'text',
          className: 'jh-input',
          placeholder: `或输入关键词筛选「${active.name}」（如：护士服、旗袍、POV…）`,
          value: uiState.packTagFilter,
          onInput: (e) => {
            uiState.packTagFilter = e.target.value;
          },
          onKeydown: (e) => {
            if (e.key === 'Enter') onRefresh?.();
          },
        });
        const filterBtn = el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '筛选',
          onClick: () => onRefresh?.(),
        });
        packCard.appendChild(el('div', { className: 'jh-row', style: 'gap:6px;margin-bottom:8px;' }, [tagInput, filterBtn]));

        const qRes = api.media.queryPack({
          character: active.name,
          tags: uiState.packTagFilter,
          limit: 200,
        });
        const matched = qRes?.ok ? qRes.data || [] : [];

        if (!matched.length) {
          packCard.appendChild(el('div', { className: 'jh-muted', text: `当前图包中未找到「${active.name}」的匹配图片。` }));
        } else {
          packCard.appendChild(el('div', { className: 'jh-muted', style: 'margin-bottom:8px;', text: `共匹配到「${active.name}」${matched.length} 张云端图（点击看高清大图）` }));
          // 缩略图与灯箱共用本次筛选顺序，翻页时只加载正在查看的大图。
          const slides = matched.map(item => ({
            imageUrl: item.url,
            title: `${active.name} · ${item.title}`,
          }));
          const pGrid = el(
            'div',
            {
              style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:10px;align-items:start;',
            },
            matched.map((item, idx) => {
              const imgEl = el('img', {
                src: item.url,
                alt: item.title,
                loading: 'lazy',
                style: 'width:100%;aspect-ratio:2/3;object-fit:contain;background:rgba(0,0,0,0.06);border-radius:8px;cursor:pointer;display:block;',
                onClick: () => openImageLightbox({
                  items: slides, startIndex: idx, avatarUrl: active.packAvatarUrl,
                  onSetAvatar: (slide) => setPackAvatar(slide.imageUrl, true),
                  onAvatarChanged: () => { if (wrap.isConnected !== false) onRefresh?.(); },
                }),
              });
              enhanceImageEl(imgEl, { fallbackText: item.title });
              return el('div', { style: 'display:flex;flex-direction:column;gap:4px;' }, [
                imgEl,
                el('div', {
                  className: 'jh-muted',
                  style: 'font-size:11px;line-height:1.3;text-align:center;word-break:break-all;',
                  text: item.title,
                }),
                el('button', {
                  type: 'button', className: 'jh-btn jh-btn-xs',
                  text: active.packAvatarUrl === item.url ? '当前头像' : '设为头像',
                  disabled: active.packAvatarUrl === item.url,
                  onClick: () => setPackAvatar(item.url),
                }),
                refButton(item.url, '图包 · ' + item.title, ('pack:' + item.url).slice(-256)),
              ]);
            }),
          );
          packCard.appendChild(pGrid);
        }
      }
      wrap.appendChild(packCard);
    }
  }

  // ── 6. 轻量 6 组人物视觉档案（归入「档案与 DNA」页默认展开） ──
  const vfDetails = el('details', { className: 'jh-card jh-char-details', open: true });
  const filledCount = Object.values(active.visualFields || {}).reduce((acc, g) => acc + Object.keys(g || {}).length, 0);
  vfDetails.appendChild(
    el('summary', { className: 'jh-card-title', text: `人物视觉档案（6 组细项 · 已记 ${filledCount} 项，固定特征与当前穿搭分离）` }),
  );

  const diffBar = el('div', { className: 'jh-char-diff-bar' }, [
    el('div', { className: 'jh-row-actions' }, [
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        disabled: uiState.diffBusy,
        text: uiState.diffBusy ? '正在扫描近几楼正文…' : '🔎 从近几楼提炼外貌/穿搭变化',
        onClick: async () => {
          if (uiState.diffBusy) return;
          uiState.diffBusy = true;
          onRefresh?.();
          try {
            const res = await api.characterStudio.extractVisualDiff({
              cardId,
              actorKey: active.actorKey,
              name: active.name,
              maxFloors: 6,
            });
            if (res?.ok && res.data) {
              uiState.diffMode = res.data.mode || '';
              uiState.diffReason = res.data.reason || '';
              uiState.diffCandidates = res.data.candidates || [];
              uiState.diffChecked = new Set(uiState.diffCandidates.map((c) => c.id));
              if (uiState.diffCandidates.length === 0) {
                toast('近几楼正文中未发现新的外貌或穿搭变化');
              } else {
                const modeLabel = uiState.diffMode === 'scribe' ? '文房副手提炼' : '本地关键词初筛兜底';
                toast(`${modeLabel}发现 ${uiState.diffCandidates.length} 项变化，请核对原文引文后勾选写入`);
              }
            } else {
              toast(res?.error?.message || '提炼失败', 'error');
            }
          } finally {
            uiState.diffBusy = false;
            onRefresh?.();
          }
        },
      }),
      el('span', {
        className: 'jh-muted',
        text: '优先调用文房副手，未配置时自动改用本地关键词兜底，写入前需人工核对原文引文。',
      }),
    ]),
  ]);
  vfDetails.appendChild(diffBar);

  // 原文逐字引文对比卡片
  if (uiState.diffCandidates.length > 0) {
    const diffCard = el('div', { className: 'jh-char-diff-card' });
    const badgeText = uiState.diffMode === 'scribe' ? '文房副手提炼' : '本地关键词兜底（未配置副手）';
    diffCard.appendChild(
      el('div', { className: 'jh-row-between' }, [
        el('strong', { text: `待核对变化（共 ${uiState.diffCandidates.length} 项）` }),
        el('span', { className: `jh-status-pill${uiState.diffMode === 'scribe' ? ' is-ok' : ''}`, text: badgeText }),
      ]),
    );
    for (const c of uiState.diffCandidates) {
      const chk = el('input', { type: 'checkbox', checked: uiState.diffChecked.has(c.id) });
      chk.addEventListener('change', () => {
        if (chk.checked) uiState.diffChecked.add(c.id);
        else uiState.diffChecked.delete(c.id);
        onRefresh?.();
      });
      diffCard.appendChild(
        el('div', { className: 'jh-char-diff-row' }, [
          el('label', { className: 'jh-check-inline' }, [
            chk,
            el('strong', { text: `${c.groupLabel} · ${c.field}` }),
            el('span', { className: 'jh-status-pill', text: c.scope === 'fixed' ? '固定' : '当前' }),
          ]),
          el('div', { className: 'jh-char-diff-vals' }, [
            el('span', { className: 'jh-char-diff-old', text: c.oldValue ? `旧：${c.oldValue}` : '旧：（空）' }),
            el('span', { className: 'jh-muted', text: ' → ' }),
            el('span', { className: 'jh-char-diff-new', text: `新：${c.newValue}` }),
          ]),
          el('div', {
            className: 'jh-char-diff-quote',
            text: `原文引文${c.floor >= 0 ? `（第 ${c.floor} 楼）` : ''}：「${c.evidence}」${c.evidenceVerified ? ' ✓已核对原文' : ''}`,
          }),
        ]),
      );
    }
    const checkedItems = uiState.diffCandidates.filter((c) => uiState.diffChecked.has(c.id));
    diffCard.appendChild(
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary jh-btn-xs',
          disabled: checkedItems.length === 0,
          text: `✅ 写入已勾选的 ${checkedItems.length} 项`,
          onClick: async () => {
            const res = await api.characterStudio.applyVisualDiff({
              cardId,
              actorKey: active.actorKey,
              changes: checkedItems,
            });
            if (res?.ok) {
              uiState.diffCandidates = [];
              uiState.diffChecked.clear();
              uiState.promptDirty = false;
              toast(`已写入 ${res.data?.appliedCount || checkedItems.length} 项外貌/穿搭变化`);
              onRefresh?.();
            }
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '放弃本次提炼',
          onClick: () => {
            uiState.diffCandidates = [];
            uiState.diffChecked.clear();
            onRefresh?.();
          },
        }),
      ]),
    );
    vfDetails.appendChild(diffCard);
  }
  const vfInputs = new Map();
  const vfBody = el('div', { className: 'jh-stack-sm' });
  for (const [groupKey, groupMeta] of Object.entries(CHARACTER_VISUAL_GROUPS)) {
    const gBox = el('details', { className: 'jh-char-subdetails' });
    const gFilled = Object.keys(active.visualFields?.[groupKey] || {}).length;
    gBox.appendChild(el('summary', { text: `${groupMeta.label}（${gFilled} / ${groupMeta.fields.length}）` }));
    const gGrid = el('div', { className: 'jh-form-grid' });
    for (const f of groupMeta.fields) {
      const curVal = active.visualFields?.[groupKey]?.[f.key]?.value || '';
      const inp = el('input', {
        className: 'jh-input',
        type: 'text',
        placeholder: f.scope === 'fixed' ? '固定特征（长期不变）' : '当前状态（可随时换装更新）',
        value: curVal,
      });
      vfInputs.set(`${groupKey}::${f.key}`, inp);
      gGrid.appendChild(
        el('label', { className: 'jh-field' }, [
          el('span', { text: `${f.key} · ${f.scope === 'fixed' ? '固定' : '当前'}` }),
          inp,
        ]),
      );
    }
    gBox.appendChild(gGrid);
    vfBody.appendChild(gBox);
  }
  vfBody.appendChild(
    el('div', { className: 'jh-row-actions' }, [
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-primary jh-btn-xs',
        text: '💾 保存视觉档案',
        onClick: async () => {
          const nextVf = {};
          for (const [k, inp] of vfInputs.entries()) {
            const [gKey, fKey] = k.split('::');
            const v = inp.value.trim();
            if (!v) continue;
            nextVf[gKey] = nextVf[gKey] || {};
            nextVf[gKey][fKey] = { value: v, source: 'manual', evidence: '', floor: sess?.currentFloor ?? -1 };
          }
          const res = await api.characterStudio.saveProfile({
            cardId,
            actorKey: active.actorKey,
            patch: { visualFields: nextVf },
          });
          if (res?.ok) {
            uiState.promptDirty = false;
            toast(`已保存「${active.name}」的视觉档案`);
            onRefresh?.();
          }
        },
      }),
    ]),
  );
  vfDetails.appendChild(vfBody);
  if (uiState.activeSubTab === 'profile') wrap.appendChild(vfDetails);

  container.appendChild(wrap);
}
