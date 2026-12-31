/**
 * 金河宇宙 OS · 「留痕」三合一日记中心（纯 DOM，零 innerHTML）
 *
 * 子页切换（绝不增加一级大页签）：
 * 1. 手账与画册：剧情绘卷画册（含默认关闭的楼层画印开关）+ 刚刚那段 1 秒摘句珍藏 + 我的手账流；
 * 2. 约定与灵感：自动嗅探未了约定 + 手动增删 + 卡剧情「讨 3 条灵感」（点一下一键填入酒馆输入框）；
 * 3. 岁时历：严格只读的时序日历（聚合当前日期/天气 + 约定 + 手账 + 绘卷，绝不接管各卡时间推进）。
 */

import { openImageLightbox } from './image_lightbox.js';
import { isFloorIllustEnabled, setFloorIllustEnabled } from './floor_illust_button.js';
import { enhanceImageEl } from './modal_a11y.js';
import {
  buildReadOnlyCalendarTimeline,
  detectDueCommitments,
  extractCommitmentCandidates,
  IDEA_STYLE_TAGS,
} from '../core/memo_goals_engine.js';

let activeJournalSubTab = 'moments'; // 'moments' | 'memo' | 'calendar'
let selectedIdeaStyles = ['romance', 'sensual'];
let cachedIdeas = [];
let cachedIdeasScopeKey = '';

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

function cleanMessageForQuotes(rawText) {
  return String(rawText || '')
    .replace(/<thinking>[\s\S]*?<\/thinking>/gi, '\n')
    .replace(/<UpdateVariable>[\s\S]*?<\/UpdateVariable>/gi, '\n')
    .replace(/<JSONPatch>[\s\S]*?<\/JSONPatch>/gi, '\n')
    .replace(/<JH>[\s\S]*?<\/JH>/gi, '\n')
    .replace(/<Jinhe[A-Za-z]+[\s\S]*?<\/Jinhe[A-Za-z]+>/gi, '\n')
    .replace(/<StatusPlaceHolderImpl\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[*_`#>]+/g, '')
    .trim();
}

function extractCandidateQuotes(messages = []) {
  if (!Array.isArray(messages) || messages.length === 0) return [];
  const results = [];
  const seen = new Set();

  for (let i = messages.length - 1; i >= Math.max(0, messages.length - 4); i -= 1) {
    const m = messages[i];
    if (!m || m.role === 'system' || m.is_user === true) continue;
    const text = cleanMessageForQuotes(m.mes);
    if (!text) continue;

    const dialogueRe = /[「“]([^」”]{10,88})[」”]/g;
    let dm;
    while ((dm = dialogueRe.exec(text)) !== null) {
      const q = dm[1].trim();
      if (q && !seen.has(q)) {
        seen.add(q);
        results.push({ quote: q, floorIndex: i, isDialogue: true });
      }
      if (results.length >= 4) return results;
    }

    const sentences = text
      .split(/[。！？!?\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 14 && s.length <= 76);
    for (const s of sentences) {
      if (!seen.has(s)) {
        seen.add(s);
        results.push({ quote: s, floorIndex: i, isDialogue: false });
      }
      if (results.length >= 4) return results;
    }
    if (results.length >= 2) break;
  }

  return results;
}

import { fillActiveComposer } from './composer_bridge.js';

function fillChatTextarea(text) {
  return fillActiveComposer(text, { append: false, focus: true });
}

export async function renderJournalView(
  container,
  {
    api,
    compact = false,
    getSession = null,
    onNavigate,
    onOpenMediaForMoment,
    onToggleFloorIllust,
    onRefresh,
    onToast,
  } = {},
) {
  if (typeof api?.journal?.ready === 'function') {
    await api.journal.ready();
  }
  const listRes = api?.journal?.list ? api.journal.list() : null;
  const items = listRes?.ok ? listRes.data || [] : [];
  const sess = typeof getSession === 'function' ? getSession() : null;
  const snap = api?.wanxiang?.buildSnapshot?.()?.data || null;
  const currentDate = snap?.meta?.timeText || sess?.statData?.scene?.日期 || '';

  const [illustRes, memoRes] = await Promise.all([
    api?.media?.listFloorIllustrations?.().catch(() => null),
    api?.memo?.listCommitments?.().catch(() => null),
  ]);
  if (typeof document === 'undefined') return;

  const floorIllusts = illustRes?.ok && Array.isArray(illustRes.data?.history) ? illustRes.data.history : [];
  const commitments = memoRes?.ok && Array.isArray(memoRes.data?.commitments) ? memoRes.data.commitments : [];
  const dueList = detectDueCommitments(commitments, currentDate);
  const showActionIdeas = Boolean(api?.shell?.getState?.()?.data?.showActionIdeas);
  const memoTabName = showActionIdeas ? '约定灵感' : '约定锦囊';

  // 顶部轻量三合一切换条（手账画册 | 约定锦囊/灵感 | 岁时历）
  const subBar = el('div', { className: 'jh-journal-subtabs', role: 'tablist' }, [
    { id: 'moments', label: `手账画册 (${items.length})` },
    { id: 'memo', label: dueList.length ? `${memoTabName} · ${dueList.length}待履` : `${memoTabName} (${commitments.filter((c) => !c.done).length})` },
    { id: 'calendar', label: '岁时历' },
  ].map((tab) =>
    el('button', {
      type: 'button',
      role: 'tab',
      className: `jh-journal-subtab ${activeJournalSubTab === tab.id ? 'is-active' : ''}`,
      text: tab.label,
      onClick: () => {
        activeJournalSubTab = tab.id;
        if (typeof onRefresh === 'function') onRefresh();
      },
    }),
  ));
  container.appendChild(subBar);

  // 到期约定暖金提醒条（任意子页均可见）
  if (dueList.length > 0) {
    container.appendChild(
      el('div', { className: 'jh-due-banner' }, [
        el('strong', { text: `✦ 今日约定提醒（${dueList.length}）` }),
        el('div', {
          className: 'jh-due-text',
          text: dueList.map((d) => `${d.actorName ? `${d.actorName}：` : ''}${d.text}`).join('；'),
        }),
      ]),
    );
  }

  // ══════════════════ 子页 2：约定与灵感 ══════════════════
  if (activeJournalSubTab === 'memo') {
    const promiseCands = extractCommitmentCandidates(sess?.messages || []);
    if (promiseCands.length > 0) {
      const candCard = el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '最近剧情里的潜在约定 · 1 秒记下' }),
      ]);
      for (const c of promiseCands) {
        candCard.appendChild(
          el('div', { className: 'jh-quote-pick-row' }, [
            el('div', { className: 'jh-quote-pick-text', text: c.text }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '＋ 记下',
              onClick: async () => {
                await api?.memo?.addCommitment?.({
                  text: c.text,
                  actorName: snap?.cast?.[0]?.name || '',
                  dueDate: '',
                  createdDate: currentDate,
                });
                if (typeof onToast === 'function') onToast('已收入约定锦囊');
                if (typeof onRefresh === 'function') onRefresh();
              },
            }),
          ]),
        );
      }
      container.appendChild(candCard);
    }

    // 未了约定列表 + 快捷新增
    const memoCard = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: `未了约定锦囊（${commitments.length}）` }),
    ]);

    const actorIn = el('input', { type: 'text', className: 'jh-input', placeholder: '相关人物（如 沈明珠）' });
    const dueIn = el('input', { type: 'text', className: 'jh-input', placeholder: '约定时间（如 三月初十）' });
    const textIn = el('input', { type: 'text', className: 'jh-input', placeholder: '约定内容（如 西河渡口核验九号船货单）' });
    const addBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-primary',
      text: '＋ 记入锦囊',
      onClick: async () => {
        const txt = textIn.value.trim();
        if (!txt) {
          if (typeof onToast === 'function') onToast('先写一句约定内容吧');
          return;
        }
        await api?.memo?.addCommitment?.({
          actorName: actorIn.value.trim(),
          dueDate: dueIn.value.trim(),
          text: txt,
          createdDate: currentDate,
        });
        actorIn.value = '';
        dueIn.value = '';
        textIn.value = '';
        if (typeof onToast === 'function') onToast('新约定已记入锦囊');
        if (typeof onRefresh === 'function') onRefresh();
      },
    });

    memoCard.appendChild(
      el('div', { className: 'jh-memo-form' }, [
        el('div', { className: 'jh-memo-form-row' }, [actorIn, dueIn]),
        el('div', { className: 'jh-memo-form-row' }, [textIn, addBtn]),
      ]),
    );

    if (commitments.length === 0) {
      memoCard.appendChild(el('div', { className: 'jh-muted', text: '暂未记下约定。和角色定下邀约后随手一记，届时自动轻提醒。' }));
    } else {
      for (const item of commitments) {
        memoCard.appendChild(
          el('div', { className: `jh-memo-item ${item.done ? 'is-done' : ''}` }, [
            el('div', { className: 'jh-memo-main' }, [
              el('strong', { text: `${item.actorName ? `【${item.actorName}】` : ''}${item.text}` }),
              el('div', { className: 'jh-journal-meta', text: item.dueDate ? `约定：${item.dueDate}` : `记于 ${item.createdDate || '本局'}` }),
            ]),
            el('div', { className: 'jh-row-actions' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                text: item.done ? '重开' : '✓ 履约',
                onClick: async () => {
                  await api?.memo?.toggleCommitmentDone?.(item.id);
                  if (typeof onRefresh === 'function') onRefresh();
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-ghost',
                text: '删',
                onClick: async () => {
                  await api?.memo?.deleteCommitment?.(item.id);
                  if (typeof onRefresh === 'function') onRefresh();
                },
              }),
            ]),
          ]),
        );
      }
    }
    container.appendChild(memoCard);

    if (!showActionIdeas) return;

    // 卡剧情行动灵感规划器（仅在设置中开启「行动灵感」后显示）
    const ideaCard = el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-card-head-row' }, [
        el('div', { className: 'jh-card-title', text: '💡 卡剧情？讨 3 条下一步灵感' }),
      ]),
    ]);

    const chipsRow = el(
      'div',
      { className: 'jh-idea-chips' },
      IDEA_STYLE_TAGS.map((tag) =>
        el('button', {
          type: 'button',
          className: `jh-idea-chip ${selectedIdeaStyles.includes(tag.id) ? 'is-active' : ''}`,
          text: tag.label,
          title: tag.hint,
          onClick: () => {
            if (selectedIdeaStyles.includes(tag.id)) {
              selectedIdeaStyles = selectedIdeaStyles.filter((x) => x !== tag.id);
            } else {
              selectedIdeaStyles = [...selectedIdeaStyles, tag.id];
            }
            if (typeof onRefresh === 'function') onRefresh();
          },
        }),
      ),
    );

    const genBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-primary',
      text: '✨ 生成 3 条行动灵感',
      onClick: async () => {
        genBtn.disabled = true;
        genBtn.textContent = '构思中…';
        try {
          const res = await api?.memo?.generateActionIdeas?.({
            selectedStyles: selectedIdeaStyles,
          });
          if (res?.ok && Array.isArray(res.data?.ideas)) {
            cachedIdeas = res.data.ideas;
            cachedIdeasScopeKey = `${cardId || ''}::${chatKey || ''}::${branchKey || ''}`;
            if (typeof onToast === 'function') {
              onToast(res.data.source === 'sub_model' ? '已由文房副手为你拟定 3 条新灵感' : '已生成 3 条本地剧情灵感');
            }
            if (typeof onRefresh === 'function') onRefresh();
          }
        } finally {
          genBtn.disabled = false;
          genBtn.textContent = '✨ 生成 3 条行动灵感';
        }
      },
    });

    ideaCard.appendChild(chipsRow);
    ideaCard.appendChild(el('div', { className: 'jh-row-actions' }, [genBtn]));

    const curScopeKey = `${cardId || ''}::${chatKey || ''}::${branchKey || ''}`;
    const visibleIdeas = cachedIdeasScopeKey === curScopeKey ? cachedIdeas : [];
    for (const idea of visibleIdeas) {
      ideaCard.appendChild(
        el('div', { className: 'jh-idea-item' }, [
          el('div', { className: 'jh-idea-head' }, [
            el('span', { className: 'jh-idea-tag', text: idea.kind }),
            el('strong', { text: idea.title }),
          ]),
          el('div', { className: 'jh-idea-prompt', text: idea.prompt }),
          el('div', { className: 'jh-row-actions' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '填入酒馆输入框',
              onClick: () => {
                const ok = fillChatTextarea(idea.prompt);
                if (typeof onToast === 'function') {
                  onToast(ok ? '已填入底部输入框（不会自动发送，可先微调）' : '未找到输入框，请手动复制');
                }
              },
            }),
          ]),
        ]),
      );
    }
    container.appendChild(ideaCard);
    return;
  }

  // ══════════════════ 子页 3：轻量只读岁时历 ══════════════════
  if (activeJournalSubTab === 'calendar') {
    const cal = buildReadOnlyCalendarTimeline({
      currentDate,
      timeSlot: sess?.statData?.scene?.时段 || '',
      weather: sess?.statData?.scene?.天气 || '',
      commitments,
      moments: items,
      illustrations: floorIllusts,
    });

    container.appendChild(
      el('div', { className: 'jh-card jh-cal-hero' }, [
        el('div', { className: 'jh-card-title', text: `🗓 ${cal.header.date}` }),
        el('div', {
          className: 'jh-muted',
          text: [cal.header.timeSlot, cal.header.weather, '只读历法视图 · 绝不干涉原卡时间推进'].filter(Boolean).join(' · '),
        }),
      ]),
    );

    if (cal.days.length === 0) {
      container.appendChild(
        el('div', { className: 'jh-card' }, [
          el('div', { className: 'jh-muted', text: '岁时历尚空。你在手账珍藏的名场面、记下的约定与绘卷，都会按时日自动汇入这里。' }),
        ]),
      );
    } else {
      for (const day of cal.days) {
        const dayCard = el('div', { className: 'jh-card jh-cal-day' }, [
          el('div', { className: 'jh-cal-date', text: day.date }),
        ]);
        for (const entry of day.entries) {
          dayCard.appendChild(
            el('div', { className: `jh-cal-entry is-${entry.kind}` }, [
              el('span', { className: 'jh-cal-badge', text: entry.badge }),
              el('span', { className: 'jh-cal-title', text: entry.title }),
            ]),
          );
        }
        container.appendChild(dayCard);
      }
    }
    return;
  }

  // ══════════════════ 子页 1：手账与剧情画册（默认） ══════════════════
  const candidates = extractCandidateQuotes(sess?.messages || []);
  const savedQuotes = new Set(items.map((it) => it.quote));
  const floorEnabled = isFloorIllustEnabled();

  const galleryCard = el('div', { className: 'jh-card jh-illust-bar-card' }, [
    el('div', { className: 'jh-card-head-row' }, [
      el('div', { className: 'jh-card-title', text: `🖼 剧情绘卷画册（${floorIllusts.length} 幅）` }),
      el('button', {
        type: 'button',
        className: `jh-btn jh-btn-xs ${floorEnabled ? 'jh-btn-primary' : ''}`,
        text: floorEnabled ? '楼层画印：已开' : '楼层画印：已关',
        title: '默认关闭。开启后在每条 AI 楼层旁显示半透明「🖼」按钮，仅手动点击才生图',
        onClick: () => {
          const next = !isFloorIllustEnabled();
          if (typeof onToggleFloorIllust === 'function') onToggleFloorIllust(next);
          else setFloorIllustEnabled(next);
          if (typeof onToast === 'function') {
            onToast(next ? '已开启楼层旁「🖼 绘此一幕」画印（仅手动点击才生图）' : '已关闭楼层旁画印按钮');
          }
          if (typeof onRefresh === 'function') onRefresh();
        },
      }),
    ]),
  ]);

  if (floorIllusts.length > 0) {
    const strip = el(
      'div',
      { className: 'jh-illust-thumb-strip' },
      floorIllusts.slice(0, 8).map((it, idx) =>
        el('button', {
          type: 'button',
          className: 'jh-illust-thumb-btn',
          title: `第 ${it.floorId} 楼绘卷 · 点击大图灯箱`,
          onClick: () =>
            openImageLightbox({
              items: floorIllusts,
              startIndex: idx,
              onCollect: async (cur) => {
                await api?.journal?.addMoment?.({
                  title: `第 ${cur.floorId} 楼绘卷`,
                  quote: cur.caption || '绘卷留痕',
                  tags: ['剧情绘卷'],
                });
              },
              onToast,
            }),
        }, [
          enhanceImageEl(el('img', { src: it.imageUrl, alt: `第 ${it.floorId} 楼` }), { fallbackText: `第 ${it.floorId} 楼绘卷加载失败` }),
          el('span', { className: 'jh-illust-thumb-tag', text: `#${it.floorId}` }),
        ]),
      ),
    );
    galleryCard.appendChild(strip);
  } else {
    galleryCard.appendChild(
      el('div', {
        className: 'jh-muted',
        text: floorEnabled
          ? '已开启楼层画印：在任意 AI 正文楼层点「🖼」即可绘卷并收入此画册。'
          : '楼层旁画印默认关闭，零干扰；需要看文配图时点右上按钮即可一键开启。',
      }),
    );
  }
  container.appendChild(galleryCard);

  if (candidates.length > 0) {
    const pickCard = el('div', { className: 'jh-card jh-pick-card' }, [
      el('div', { className: 'jh-card-title', text: '刚刚那段 · 点一句 1 秒珍藏' }),
    ]);
    for (const cand of candidates) {
      const already = savedQuotes.has(cand.quote);
      pickCard.appendChild(
        el('div', { className: 'jh-quote-pick-row' }, [
          el('div', { className: 'jh-quote-pick-text', text: cand.isDialogue ? `「${cand.quote}」` : cand.quote }),
          el('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs ${already ? '' : 'jh-btn-primary'}`,
            disabled: already,
            text: already ? '已珍藏' : '★ 珍藏',
            onClick: () => {
              const res = api?.journal?.capture?.({
                quote: cand.quote,
                title: cand.isDialogue ? '动人台词' : '难忘一幕',
                placeName: snap?.meta?.placeName || sess?.placeName || '',
                actorName: snap?.cast?.[0]?.name || '',
                floorIndex: cand.floorIndex,
              });
              if (res?.ok && typeof onToast === 'function') onToast('已 1 秒珍藏进随身手账');
              if (typeof onRefresh === 'function') onRefresh();
            },
          }),
        ]),
      );
    }
    container.appendChild(pickCard);
  }

  const listCard = el('div', { className: 'jh-card' }, [
    el('div', { className: 'jh-card-title', text: `我的留痕手账（${items.length}）` }),
  ]);

  if (items.length === 0) {
    listCard.appendChild(el('div', { className: 'jh-muted', text: '点上面任意一句台词，就能立刻收进你的金河手账。' }));
  } else {
    for (const item of items.slice(0, compact ? 15 : 40)) {
      listCard.appendChild(
        el('div', { className: 'jh-journal-card' }, [
          el('div', { className: 'jh-echo-head' }, [
            el('strong', { text: item.title || '名场面定格' }),
            el('span', { className: 'jh-journal-meta', text: [item.placeName, item.actorName].filter(Boolean).join(' · ') || '留痕' }),
          ]),
          el('div', { className: 'jh-echo-body', text: `「${item.quote}」` }),
          item.note ? el('div', { className: 'jh-muted', text: `批注：${item.note}` }) : null,
          el('div', { className: 'jh-row-actions' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: '画一张此刻图',
              onClick: () => {
                if (typeof onOpenMediaForMoment === 'function') onOpenMediaForMoment(item);
                else if (typeof onNavigate === 'function') onNavigate('media');
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: '移除',
              onClick: () => {
                api?.journal?.remove?.(item.id);
                if (typeof onRefresh === 'function') onRefresh();
              },
            }),
          ]),
        ]),
      );
    }
  }

  const manualTitle = el('input', { type: 'text', className: 'jh-input', placeholder: '标题（可选）' });
  const manualQuote = el('textarea', { className: 'jh-textarea', rows: '2', placeholder: '贴入你想永久珍藏的句子或感悟…' });
  const manualDetails = el('details', { className: 'jh-fold-tools' }, [
    el('summary', { className: 'jh-fold-summary', text: '自己手写一条批注' }),
    el('div', { className: 'jh-fold-body' }, [
      manualTitle,
      manualQuote,
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-primary',
        text: '收入手账',
        onClick: () => {
          const q = manualQuote.value.trim();
          if (!q) {
            if (typeof onToast === 'function') onToast('请先写一句想珍藏的内容');
            return;
          }
          const res = api?.journal?.capture?.({
            title: manualTitle.value.trim() || '手写留痕',
            quote: q,
            placeName: snap?.meta?.placeName || sess?.placeName || '',
            actorName: snap?.cast?.[0]?.name || '',
          });
          if (res?.ok) {
            manualTitle.value = '';
            manualQuote.value = '';
            if (typeof onToast === 'function') onToast('已收入随身手账');
            if (typeof onRefresh === 'function') onRefresh();
          }
        },
      }),
    ]),
  ]);

  listCard.appendChild(manualDetails);
  container.appendChild(listCard);
}
