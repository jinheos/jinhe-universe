/**
 * 金河宇宙 OS · 「🕯 暗室私访」可拖拽绯夜私密互动浮窗（纯 DOM，零 innerHTML，不锁屏）
 *
 * 特点：
 * - 游离主线之外的闭门独处互动，绝不污染正式剧情与 MVU；
 * - 按住顶部标题条满屏自由拖移，支持折起、放大、拉动缩放；
 * - 支持三档尺度、快捷私密话引、自由输入追问、多轮连续演戏与一键「★ 封存此夜」入手账。
 */

import { listVisitTheaters, resolveVisitSetting, VISIT_SPICE_LEVELS } from '../core/private_visit_engine.js';
import { getPrivateVisitBackdropUrl } from '../core/county_scene_pool.js';
import { bindFloatingDrag, bindFloatingResize } from './floating_drag.js';
import { openImageLightbox } from './image_lightbox.js';
import { captureFocusTrigger, enhanceImageEl, focusContainer, restoreFocus } from './modal_a11y.js';
import { fillActiveComposer } from './composer_bridge.js';

const VISIT_POS_KEY = 'jinhe-visit-window-pos-v1';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v !== null && v !== undefined && v !== false) {
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

let activeVisitWin = null;
let activeUnbindDrag = null;
let activeUnbindResize = null;
let activeFocusTrigger = null;

export function isPrivateVisitModalOpen() {
  return Boolean(activeVisitWin && activeVisitWin.parentNode);
}

export function closePrivateVisitModal() {
  if (typeof activeUnbindDrag === 'function') activeUnbindDrag();
  activeUnbindDrag = null;
  if (typeof activeUnbindResize === 'function') activeUnbindResize();
  activeUnbindResize = null;
  if (activeVisitWin && activeVisitWin.parentNode) {
    activeVisitWin.parentNode.removeChild(activeVisitWin);
  }
  activeVisitWin = null;
  const prev = activeFocusTrigger;
  activeFocusTrigger = null;
  restoreFocus(prev);
}

let visitOpenSeq = 0;

export async function openPrivateVisitModal({ api, actor, actors = null, era = 'ancient', onToast } = {}) {
  const mySeq = ++visitOpenSeq;
  const trigger = captureFocusTrigger();
  closePrivateVisitModal();
  activeFocusTrigger = trigger;
  const actorName = actor?.name || '她';
  const actorId = actor?.actorId || actorName;
  const profile = actor?.profile || {};
  let candidateActors = Array.isArray(actors) ? actors : [];
  if (candidateActors.length === 0 && api?.wanxiang?.buildSnapshot) {
    try {
      const snapRes = await api.wanxiang.buildSnapshot();
      if (snapRes?.ok) {
        candidateActors = Array.isArray(snapRes.data?.actors)
          ? snapRes.data.actors
          : [...(snapRes.data?.cast || []), ...(snapRes.data?.offStageCast || [])];
      }
    } catch {
      candidateActors = [];
    }
  }
  if (mySeq !== visitOpenSeq) return;
  const partnerOptions = candidateActors.filter((a) => {
    const nm = String(a?.name || '').trim();
    const aid = String(a?.actorId || nm).trim();
    return nm && nm !== actorName && aid !== actorId;
  });

  const theaters = listVisitTheaters(era);
  let theaterId = theaters[0]?.id || 'candle_room';
  let customScene = '';
  let partnerActor = null;
  let setting = resolveVisitSetting(era, theaterId, customScene);
  let portraitUrl = '';
  try {
    const pRes = await api?.characterStudio?.getDisplayedPortrait?.({ actorKey: actorId, name: actorName });
    if (pRes?.ok && pRes.data?.imageUrl) portraitUrl = pRes.data.imageUrl;
  } catch {
    portraitUrl = '';
  }
  if (mySeq !== visitOpenSeq) return;

  let spiceLevel = 'intimate';
  let turns = [];
  let busy = false;
  let isExpanded = false;
  let isFolded = false;
  let loadSeq = 0;

  function castLabel() {
    return partnerActor?.name ? `${actorName} × ${partnerActor.name}` : actorName;
  }

  async function loadSessionTurns() {
    const seq = ++loadSeq;
    const loaded = await api?.wanxiang?.listPrivateVisits?.({
      actorId,
      actorName,
      partnerId: partnerActor?.actorId || '',
      partnerName: partnerActor?.name || '',
      theaterId,
      era,
    });
    if (seq !== loadSeq) return;
    turns = loaded?.ok && Array.isArray(loaded.data?.turns) ? loaded.data.turns : [];
    renderTurns();
  }

  const streamHost = el('div', { className: 'jh-visit-stream' });
  const inputEl = el('input', {
    type: 'text',
    className: 'jh-visit-input',
    placeholder: `贴近${actorName}耳畔低语一句，或点上方话引开撩…`,
    'aria-label': '输入私访对白',
  });

  const spiceSelect = el(
    'select',
    {
      className: 'jh-visit-select',
      'aria-label': '切换私访尺度',
      onChange: () => {
        spiceLevel = spiceSelect.value || 'intimate';
      },
    },
    VISIT_SPICE_LEVELS.map((s) => {
      const opt = el('option', { value: s.id, text: s.label });
      if (s.id === spiceLevel) opt.selected = true;
      return opt;
    }),
  );

  const partnerSelect = partnerOptions.length > 0
    ? el(
        'select',
        {
          className: 'jh-visit-select jh-visit-partner-select',
          'aria-label': '选择双人小剧场搭档',
          onChange: () => {
            if (busy) return;
            const pickedKey = partnerSelect.value;
            partnerActor = partnerOptions.find((a) => (a.actorId || a.name) === pickedKey) || null;
            refreshTheaterView();
            loadSessionTurns();
          },
        },
        [
          el('option', { value: '', text: '单人独处' }),
          ...partnerOptions.map((a) =>
            el('option', { value: a.actorId || a.name, text: `双人 · ${a.name}` }),
          ),
        ],
      )
    : null;

  const sendBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-primary',
    text: '发送追问',
    onClick: () => submitLine(inputEl.value),
  });

  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitLine(inputEl.value);
    }
  });

  const expandBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-ghost',
    text: '⤢ 放大',
    onClick: () => {
      isExpanded = !isExpanded;
      isFolded = false;
      win.classList.toggle('is-expanded', isExpanded);
      win.classList.remove('is-folded');
      expandBtn.textContent = isExpanded ? '⤡ 还原' : '⤢ 放大';
      foldBtn.textContent = '— 折起';
    },
  });

  const foldBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-ghost',
    text: '— 折起',
    onClick: () => {
      isFolded = !isFolded;
      win.classList.toggle('is-folded', isFolded);
      foldBtn.textContent = isFolded ? '展开' : '— 折起';
    },
  });

  const titleNode = el('strong', { className: 'jh-visit-title', text: `🎭 ${castLabel()} · ${setting.title}` });
  const dragBar = el('div', {
    className: 'jh-visit-dragbar',
    title: '按住拖动暗室小剧场浮窗（不遮主屏）',
  }, [
    el('div', { className: 'jh-visit-drag-left' }, [
      el('span', { className: 'jh-iv-drag-grip', text: '⋮⋮' }),
      titleNode,
    ]),
    el('div', { className: 'jh-visit-drag-right' }, [
      foldBtn,
      expandBtn,
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-ghost',
        text: '×',
        'aria-label': '关闭暗室私访',
        onClick: () => closePrivateVisitModal(),
      }),
    ]),
  ]);

  const toolsBar = el('div', { className: 'jh-visit-tools' }, [
    el('div', { className: 'jh-visit-tools-left' }, [
      spiceSelect,
      partnerSelect,
      el('span', { className: 'jh-visit-badge', text: '分场独立 · 不改存档' }),
    ]),
    el('div', { className: 'jh-visit-tools-right' }, [
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        text: '🔗 带回主线',
        title: '将刚才暗室里发生的私密经过精炼成一段衔接动作填入主线输入框，让主线剧情承接这段秘密记忆',
        onClick: () => {
          const speeches = turns.filter((t) => t.kind === 'speech' || t.kind === 'whisper' || t.kind === 'action');
          const recentClip = speeches.slice(-2).map((t) => String(t.text || '').trim()).filter(Boolean).join(' ').slice(0, 140);
          const carryText = recentClip
            ? `（刚才在${setting.title}与${castLabel()}私下独处时的余温未散——${recentClip}……）我若无其事地回到眼前，却趁人不备递过去一个只有我们俩懂的眼神。`
            : `（刚才在${setting.title}与${castLabel()}私下独处过一阵。）我趁着旁人不注意，轻轻碰了碰${actorName}的手背，低声提起刚才那点隐秘约定。`;
          if (fillActiveComposer(carryText, { append: true, focus: true })) {
            onToast?.(`已将「${setting.title}」的暗室经历带回主线输入框`);
          } else {
            onToast?.('未找到主线输入框，请回到舞台后重试');
          }
        },
      }),
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        text: '★ 封存此夜',
        onClick: async () => {
          const speeches = turns.filter((t) => t.kind === 'speech' || t.kind === 'whisper');
          const last = speeches[speeches.length - 1];
          if (!last) {
            if (typeof onToast === 'function') onToast('先聊上一句再封存此夜吧');
            return;
          }
          const who = castLabel();
          const res = await api?.journal?.addMoment?.({
            title: `${who} · ${setting.title}`,
            quote: last.text.slice(0, 220),
            actorName: who,
            tags: ['暗室私访', setting.title, ...(partnerActor ? ['双人小剧场'] : [])],
          });
          if (res?.ok && typeof onToast === 'function') {
            onToast(`已将「${who}」此夜私语封存入手账`);
          }
        },
      }),
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        text: '🗂 收入记忆表',
        title: '将本场暗室进展记入结构化记忆表（自动按在场人物做耳目司隔离，外人不知情）',
        onClick: async () => {
          const recentTurns = turns.filter((t) => t.kind === 'speech' || t.kind === 'whisper' || t.kind === 'user' || t.kind === 'player').slice(-4);
          if (recentTurns.length === 0) {
            if (typeof onToast === 'function') onToast('先聊上一句再收入记忆表吧');
            return;
          }
          const witnesses = [actorName, partnerActor?.name].filter(Boolean);
          const summary = recentTurns
            .map((t) => `${t.kind === 'user' || t.kind === 'player' ? '主角' : t.speaker || actorName}：${String(t.text || '').slice(0, 70)}`)
            .join(' / ')
            .slice(0, 240);
          const res = await api?.memoryVault?.upsertItem?.({
            table: 'threads',
            item: {
              title: `暗室私约 · ${castLabel()}（${setting.tag || setting.title}）`,
              detail: summary,
              parties: ['主角', ...witnesses],
              witnesses,
              status: 'active',
              source: 'manual',
            },
          });
          if (res?.ok && typeof onToast === 'function') {
            onToast(`已收入「伏笔与约定」表（耳目司隔离：仅 ${witnesses.join('、')} 知情）`);
          } else if (typeof onToast === 'function') {
            onToast(res?.error?.message || '收入记忆表失败', 'error');
          }
        },
      }),
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-ghost',
        text: '重开本场',
        onClick: async () => {
          await api?.wanxiang?.clearPrivateVisit?.({
            actorId,
            actorName,
            partnerId: partnerActor?.actorId || '',
            partnerName: partnerActor?.name || '',
            theaterId,
            era,
          });
          turns = [];
          renderTurns();
          if (typeof onToast === 'function') onToast(`已清空「${setting.tag || setting.title}」本场记录`);
        },
      }),
    ]),
  ]);

  const ambientTextNode = el('span', { text: setting.ambient });
  const promptsRow = el('div', { className: 'jh-visit-prompts' });
  const customInput = el('input', {
    type: 'text',
    className: 'jh-visit-custom-input',
    placeholder: '写一句自定义小剧场场景（如：下雪天困在茶楼阁楼，只有一炉炭火…）',
    'aria-label': '自定义小剧场场景',
    onInput: () => {
      customScene = customInput.value;
      setting = resolveVisitSetting(era, theaterId, customScene);
      titleNode.textContent = `🎭 ${castLabel()} · ${setting.title}`;
      ambientTextNode.textContent = setting.ambient;
    },
  });
  const customBox = el('div', { className: 'jh-visit-custom-box', hidden: true }, [customInput]);
  const theaterRow = el('div', { className: 'jh-visit-theaters', role: 'tablist', 'aria-label': '选择小剧场类型' });

  function refreshTheaterView() {
    setting = resolveVisitSetting(era, theaterId, customScene);
    const who = castLabel();
    titleNode.textContent = `🎭 ${who} · ${setting.title}`;
    ambientTextNode.textContent = setting.ambient;
    inputEl.placeholder = partnerActor
      ? `同时向${actorName}与${partnerActor.name}抛出一句话，看她们怎么接招…`
      : `贴近${actorName}耳畔低语一句，或点上方话引开撩…`;
    customBox.hidden = theaterId !== 'custom';
    theaterRow.textContent = '';
    for (const th of theaters) {
      theaterRow.appendChild(
        el('button', {
          type: 'button',
          className: `jh-visit-theater-chip${th.id === theaterId ? ' is-active' : ''}`,
          text: th.tag || th.title,
          title: th.title,
          'aria-selected': String(th.id === theaterId),
          onClick: () => {
            if (busy || th.id === theaterId) return;
            theaterId = th.id;
            refreshTheaterView();
            loadSessionTurns();
          },
        }),
      );
    }
    promptsRow.textContent = '';
    for (const line of setting.prompts) {
      promptsRow.appendChild(
        el('button', {
          type: 'button',
          className: 'jh-visit-prompt-chip',
          text: line,
          onClick: () => submitLine(line),
        }),
      );
    }
  }
  refreshTheaterView();

  const composer = el('div', { className: 'jh-visit-composer' }, [inputEl, sendBtn]);

  const visitBgUrl = (era === 'modern' || era === 'carnation') ? getPrivateVisitBackdropUrl() : '';
  const visitBanner = visitBgUrl
    ? el('div', { className: 'jh-visit-scene-banner', style: 'position:relative;height:112px;border-radius:10px;overflow:hidden;margin:6px 10px 2px;border:1px solid rgba(255,155,198,0.28);' }, [
        el('img', {
          src: visitBgUrl,
          alt: setting.title,
          style: 'width:100%;height:100%;object-fit:cover;object-position:center 28%;display:block;cursor:zoom-in;',
          onClick: () => openImageLightbox({ items: [{ floorId: 1, imageUrl: visitBgUrl, caption: `${castLabel()} · ${setting.title}` }], startIndex: 0 }),
        }),
        el('span', {
          style: 'position:absolute;left:8px;bottom:6px;padding:2px 8px;border-radius:999px;background:rgba(12,10,20,0.72);color:#ffd6e8;font-size:11px;pointer-events:none;',
          text: `🕯 ${setting.title} · 实景氛围`,
        }),
      ])
    : null;

  const win = el('div', {
    id: 'jinhe-visit-overlay',
    className: 'jh-visit-window',
    role: 'dialog',
    'aria-modal': 'false',
    'aria-label': `${actorName} 暗室小剧场`,
  }, [
    dragBar,
    toolsBar,
    theaterRow,
    customBox,
    visitBanner,
    el('div', { className: 'jh-visit-ambient' }, [
      portraitUrl
        ? el(
            'button',
            {
              type: 'button',
              className: 'jh-visit-avatar-btn',
              title: '点击查看大图',
              onClick: () => {
                openImageLightbox({
                  items: [{ floorId: 1, imageUrl: portraitUrl, caption: `${actorName} · 小剧场` }],
                  startIndex: 0,
                });
              },
            },
            [
              enhanceImageEl(el('img', { src: portraitUrl, alt: actorName, className: 'jh-visit-avatar-img' }), {
                fallbackText: actorName.slice(0, 1),
              }),
            ],
          )
        : null,
      ambientTextNode,
    ]),
    promptsRow,
    streamHost,
    composer,
  ]);

  // 关键固定定位兜底，防旧版 CSS 缓存导致错位
  win.style.position = 'fixed';
  win.style.zIndex = '10012';
  if ((Number(globalThis.innerWidth) || 1280) >= 768) {
    win.style.top = '72px';
    win.style.left = '48px';
  }

  activeVisitWin = win;
  document.body.appendChild(win);
  focusContainer(win);
  activeUnbindDrag = bindFloatingDrag(
    dragBar,
    win,
    VISIT_POS_KEY,
    () => win.offsetWidth || 480,
    () => win.offsetHeight || 540,
    {
      onDragStart: () => win.classList.add('is-dragging'),
      onDragEnd: () => win.classList.remove('is-dragging'),
    },
  );
  activeUnbindResize = bindFloatingResize(win, 'jinhe-visit-window-size-v1', {
    minWidth: 320,
    minHeight: 320,
    pad: 8,
    centered: false,
    posKey: VISIT_POS_KEY,
  });

  function renderTurns() {
    streamHost.textContent = '';
    if (turns.length === 0 && !busy) {
      streamHost.appendChild(
        el('div', {
          className: 'jh-visit-empty',
          text: partnerActor
            ? `双人小剧场「${setting.title}」已备好。点上方话引或输入一句话，看${actorName}与${partnerActor.name}如何交锋。`
            : `「${setting.title}」门已轻轻掩上。点上方话引或输入想对${actorName}说的话，开启本场小剧场。`,
        }),
      );
      return;
    }

    for (const item of turns) {
      if (item.kind === 'user') {
        streamHost.appendChild(
          el('div', { className: 'jh-visit-bubble is-user' }, [
            el('div', { className: 'jh-visit-spk', text: '你' }),
            el('div', { className: 'jh-visit-txt', text: item.text }),
          ]),
        );
      } else if (item.kind === 'action' || item.kind === 'scene') {
        streamHost.appendChild(el('div', { className: 'jh-visit-action', text: item.text }));
      } else if (item.kind === 'whisper') {
        const who = item.speaker ? `${item.speaker} · ` : '';
        streamHost.appendChild(el('div', { className: 'jh-visit-whisper', text: `✦ ${who}${item.text}` }));
      } else {
        const spk = item.speaker || actorName;
        const isPartnerSpk = Boolean(partnerActor?.name && spk === partnerActor.name);
        const cgBtn = el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          style: 'margin-top:6px;',
          text: item.cgUrl ? '🔄 重画此幕 CG' : '🎨 画下这一幕 CG',
          onClick: async () => {
            cgBtn.disabled = true;
            cgBtn.textContent = '正在绘制现场 CG…';
            try {
              const cgRes = await api?.wanxiang?.generateMomentCg?.({
                actorKey: isPartnerSpk && partnerActor?.actorId ? partnerActor.actorId : actorId,
                actorName: spk,
                scenePrompt: `${setting.title}, ${String(item.text || '').slice(0, 180)}`,
                theme: spiceLevel === 'intimate' ? 'allure' : 'cinematic',
                aspect: 'landscape',
                allowNsfwTheme: spiceLevel === 'intimate',
              });
              const url = cgRes?.ok ? cgRes.data?.portrait?.imageUrl || cgRes.data?.imageUrl || '' : '';
              if (url) {
                item.cgUrl = url;
                onToast?.(`已为「${spk}」画出本幕现场 CG（已存入本地专属图库）`);
                renderTurns();
              } else {
                onToast?.(cgRes?.error?.message || '请先在「系统与工坊 → 媒体渠道」配置生图渠道后即可一键出 CG');
              }
            } finally {
              cgBtn.disabled = false;
              cgBtn.textContent = item.cgUrl ? '🔄 重画此幕 CG' : '🎨 画下这一幕 CG';
            }
          },
        });
        streamHost.appendChild(
          el('div', { className: `jh-visit-bubble is-actor${isPartnerSpk ? ' is-partner' : ''}` }, [
            el('div', { className: 'jh-visit-spk', text: spk }),
            el('div', { className: 'jh-visit-txt', text: item.text }),
            item.cgUrl
              ? el('img', {
                  src: item.cgUrl,
                  alt: `${spk} 现场 CG`,
                  style: 'display:block;width:100%;max-height:220px;object-fit:cover;border-radius:8px;margin-top:8px;cursor:zoom-in;border:1px solid rgba(255,160,200,0.3);',
                  onClick: () => openImageLightbox({ items: [{ floorId: 1, imageUrl: item.cgUrl, caption: `${spk} · ${setting.title} 现场 CG` }], startIndex: 0 }),
                })
              : null,
            cgBtn,
          ]),
        );
      }
    }

    if (busy) {
      streamHost.appendChild(
        el('div', {
          className: 'jh-visit-action',
          text: partnerActor
            ? `${actorName}与${partnerActor.name}眼神微微交错，正准备接话…`
            : `${actorName}正微微垂眸贴近，呼吸轻颤…`,
        }),
      );
    }
    try {
      streamHost.scrollTop = streamHost.scrollHeight;
    } catch {
      // ignore in mock DOM
    }
  }

  async function submitLine(rawLine) {
    const clean = String(rawLine || '').trim() || setting.prompts[0];
    if (busy) return;
    busy = true;
    inputEl.value = '';
    sendBtn.disabled = true;
    renderTurns();
    try {
      const resp = await api?.wanxiang?.privateVisit?.({
        actorName,
        actorId,
        actorProfile: profile,
        partnerName: partnerActor?.name || '',
        partnerId: partnerActor?.actorId || '',
        partnerProfile: partnerActor?.profile || {},
        era,
        spiceLevel,
        theaterId,
        customScene,
        userLine: clean,
      });
      if (resp?.ok && resp.data) {
        turns = resp.data.turns || turns;
        api?.sound?.play?.('page');
      } else {
        if (!inputEl.value) inputEl.value = clean;
        if (resp?.error?.message && typeof onToast === 'function') onToast(resp.error.message);
      }
    } finally {
      busy = false;
      sendBtn.disabled = false;
      renderTurns();
    }
  }

  await loadSessionTurns();

  return { close: closePrivateVisitModal };
}
