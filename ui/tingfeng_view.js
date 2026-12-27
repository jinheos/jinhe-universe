/**
 * 金河宇宙 OS · 「听风」世间回响视图（纯 DOM，零 innerHTML）
 *
 * 玩家体验导向重构：
 * 1. 顶部醒目「听听眼下风声」一键触发：直接提取最新正文里的公开动静生成时代回响，不再永远空着；
 * 2. 按时代载体差异化排版（茶楼折子 / 现代吃瓜群 / 校园表白墙 / 废土 93.7 电台 / 酒会耳语）；
 * 3. 模式开关与预算参数收进折叠齿轮，正面保持清爽沉浸、无工程免责废话。
 */

import { SOURCES } from '../core/session_memory.js';

const MODE_LABELS = Object.freeze({
  local: '本地 0 耗（默认）',
  on_demand: '点击调副模型',
  active: '自动调副模型',
  silent: '暂不听风',
});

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

function stripNoiseForFact(rawText) {
  return String(rawText || '')
    .replace(/<thinking>[\s\S]*?<\/thinking>/gi, ' ')
    .replace(/<UpdateVariable>[\s\S]*?<\/UpdateVariable>/gi, ' ')
    .replace(/<JSONPatch>[\s\S]*?<\/JSONPatch>/gi, ' ')
    .replace(/<JH>[\s\S]*?<\/JH>/gi, ' ')
    .replace(/<StatusPlaceHolderImpl\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractRecentFactForGossip(sess, snap) {
  const msgs = Array.isArray(sess?.messages) ? sess.messages : [];
  for (let i = msgs.length - 1; i >= Math.max(0, msgs.length - 3); i -= 1) {
    const m = msgs[i];
    if (!m || m.role === 'system' || m.is_user === true) continue;
    const clean = stripNoiseForFact(m.mes);
    if (!clean) continue;
    const parts = clean
      .split(/[。！？!?\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 10 && s.length <= 52);
    if (parts.length > 0) return parts[0];
    return clean.slice(0, 40);
  }
  const actors = (snap?.cast || []).map((a) => a.name).filter(Boolean).slice(0, 2);
  if (actors.length > 0) return `${actors.join('与')}在${snap?.meta?.placeName || '城中'}现身，引来众人侧目`;
  return `${snap?.meta?.placeName || '金河地界'}刚刚传出新动静`;
}

function detectCarrierStyleClass(carrierId) {
  if (carrierId === 'teahouse_xihe') return 'jh-echo-teahouse';
  if (carrierId === 'rust_radio_937') return 'jh-echo-radio';
  if (carrierId === 'salon_whisper') return 'jh-echo-salon';
  return 'jh-echo-chat';
}

function resolveSafeFloorIndex(sess, snap) {
  const msgs = Array.isArray(sess?.messages) ? sess.messages : [];
  const raw = Number(sess?.currentFloor ?? snap?.meta?.floorIndex ?? (msgs.length > 0 ? msgs.length - 1 : 0));
  const safe = Number.isFinite(raw) ? raw : 0;
  if (msgs.length > 0) {
    return Math.max(0, Math.min(safe, msgs.length - 1));
  }
  return Math.max(0, safe);
}

function buildLiveSessionFromSess(sess) {
  if (!sess || typeof sess !== 'object') return null;
  const isGroup = Boolean(sess.isGroup || sess.mode === 'disabled');
  if (isGroup || (!sess.cardId && !sess.chatKey)) {
    return {
      blocked: true,
      isGroup,
      cardId: null,
      chatKey: null,
      branchKey: sess.branchKey || 'b.main',
      maxFloorIndex: -1,
      floorSwipeMap: {},
    };
  }
  const hasMsgs = Array.isArray(sess.messages);
  const msgs = hasMsgs ? sess.messages : [];
  const floorSwipeMap = {};
  for (let i = 0; i < msgs.length; i += 1) {
    if (msgs[i] && msgs[i].swipe_id !== undefined) {
      floorSwipeMap[i] = Number(msgs[i].swipe_id) || 0;
    }
  }
  return {
    blocked: false,
    isGroup: false,
    cardId: sess.cardId || null,
    chatKey: sess.chatKey || null,
    branchKey: sess.branchKey || 'b.main',
    maxFloorIndex: hasMsgs ? msgs.length - 1 : undefined,
    floorSwipeMap,
  };
}

export async function renderTingfengView(container, { api, compact = false, getSession = null, onRefresh, onToast } = {}) {
  const cfg = api?.tingfeng?.getConfig?.()?.data || { mode: 'local', cooldownRounds: 5, dailyBudget: 12, dailyUsed: 0 };
  const carrier = api?.tingfeng?.resolveCarrier?.() || { id: 'teahouse_xihe', title: '市井风声' };
  const sess = typeof getSession === 'function' ? getSession() : null;
  const liveSession = buildLiveSessionFromSess(sess);
  const echoes = api?.tingfeng?.listEchoes?.(liveSession)?.data || [];
  const carrierCls = detectCarrierStyleClass(carrier.id);

  const memory = await api.sessionMemory.collect(sess);
  const pref = await api.sessionMemory.get(sess || undefined);
  const source = el('select',{ className:'jh-input', 'aria-label':'本局记忆来源' },
    Object.entries(SOURCES).map(([value,text])=>el('option',{value,text})));
  source.value = pref.source;
  source.disabled = Boolean(pref.disabled);
  const allow = el('input',{type:'checkbox'});
  allow.checked = pref.share;
  const status = el('div', {className:'jh-muted', role:'status', text:memory.status});
  async function changeSource() {
    if (await api.sessionMemory.configure(sess,source.value,allow.checked)) onRefresh?.();
    else status.textContent = '请在当前金河单人聊天中选择。';
  }
  source.addEventListener('change',()=>{ allow.checked=false; changeSource(); });
  allow.addEventListener('change',changeSource);
  const seen = new Set(echoes.map(e=>e.eventId));
  const next = memory.items.find(i=>!seen.has(i.eventId));
  const summary = next ? '待打听 · '+next.tag+' · '+next.label+' #'+next.floor+'\n'+next.fact
    : memory.items.length ? '这些消息已听过了，下方可回看。' : '暂时没有公开事件。私聊和心声不会传到街面。';
  const report = message => {status.textContent=message; onToast?.(message);};

  const listenBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-primary',
    text: '听听眼下风声',
    onClick: async () => {
      if (cfg.mode === 'silent') return report('听风已暂停，请先在下方偏好中选择模式。');
      listenBtn.disabled = true;
      listenBtn.textContent = '侧耳打听中…';
      try {
        const res = await api.tingfeng.listen(sess);
        if (res?.data?.skipped || !res?.ok) {
          report(res?.data?.reason === 'EVENT_ALREADY_GENERATED' ? '这件事已经听过了，等下一条公开消息。'
            : '没有新的公开消息。'+(res?.data?.status || ''));
        } else {
          api?.sound?.play?.('page');
          onRefresh?.();
        }
      } catch {
        report('读取暂时中断，请重新打开听风。');
      } finally {
        listenBtn.disabled = false;
        listenBtn.textContent = '听听眼下风声';
      }
    },
  });

  const circleBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs',
    text: '圈内反响',
    onClick: async () => {
      const snap = api?.wanxiang?.buildSnapshot?.()?.data;
      const fact = memory.same?.() && memory.items[0]?.fact;
      if (!fact) {
        if (typeof onToast === 'function') onToast('此段属私密或非公开内容，圈内人并不知情');
        return;
      }
      const floorIndex = resolveSafeFloorIndex(sess, snap);
      const swipeId = Number(sess?.messages?.[floorIndex]?.swipe_id ?? 0);
      const res = await api?.tingfeng?.generateCircleReaction?.({
        floorIndex,
        swipeId,
        eventId: `circle_${floorIndex}_${Date.now().toString(36)}`,
        scope: 'circle',
        circleId: carrier.id || 'circle',
        fact,
      });
      if (res?.ok && !res.data?.skipped) {
        if (typeof onToast === 'function') onToast('已收到一条熟人圈内反响');
        if (typeof onRefresh === 'function') onRefresh();
      } else if (typeof onToast === 'function') {
        onToast('圈内眼下风平浪静，暂未议论此事');
      }
    },
  });

  const partingBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs',
    text: '人散之后',
    onClick: async () => {
      if (!cfg.afterPartingEnabled) {
        if (typeof onToast === 'function') onToast('请先在下方「听风偏好」中开启「人散之后」侧记');
        return;
      }
      const snap = api?.wanxiang?.buildSnapshot?.()?.data;
      const actor = snap?.cast?.[0] || null;
      if (!actor) {
        if (typeof onToast === 'function') onToast('当前场景暂无已解锁的在场人物');
        return;
      }
      const floorIndex = resolveSafeFloorIndex(sess, snap);
      const swipeId = Number(sess?.messages?.[floorIndex]?.swipe_id ?? 0);
      const fact = extractRecentFactForGossip(sess, snap);
      const res = await api?.tingfeng?.generateAfterParting?.({
        floorIndex,
        swipeId,
        eventId: `parting_${floorIndex}_${Date.now().toString(36)}`,
        actorId: actor.actorId,
        actorName: actor.name,
        actorPresent: true,
        actorUnlocked: true,
        voiceSamples: [actor.blocks?.identity || `${actor.name}神色微敛，轻声叹了口气。`],
        sceneFact: fact,
        userInitiated: true,
      });
      if (res?.ok && !res.data?.skipped) {
        if (typeof onToast === 'function') onToast(`已记下「${actor.name}」人散之后的一段侧记`);
        if (typeof onRefresh === 'function') onRefresh();
      } else if (typeof onToast === 'function') {
        onToast('眼下尚无人散之后的侧记可录');
      }
    },
  });

  const yearsBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs',
    text: '多年之后',
    onClick: async () => {
      const snap = api?.wanxiang?.buildSnapshot?.()?.data;
      const fact = memory.same?.() && memory.items[0]?.fact;
      if (!fact) {
        if (typeof onToast === 'function') onToast('此段属私密或非公开内容，不足以写入后世史传');
        return;
      }
      const floorIndex = resolveSafeFloorIndex(sess, snap);
      const swipeId = Number(sess?.messages?.[floorIndex]?.swipe_id ?? 0);
      const res = await api?.tingfeng?.generateYearsLaterEcho?.({
        floorIndex,
        swipeId,
        eventId: `years_${floorIndex}_${Date.now().toString(36)}`,
        scope: 'history',
        targetEra: snap?.meta?.era || 'modern',
        landmarkName: sess?.placeName || snap?.meta?.placeName || '金河旧址',
        fact,
      });
      if (res?.ok && !res.data?.skipped) {
        if (typeof onToast === 'function') onToast('已推演一条「多年之后」的跨世回响');
        if (typeof onRefresh === 'function') onRefresh();
      } else if (typeof onToast === 'function') {
        onToast('当前尚无足以流传后世的历史事件');
      }
    },
  });

  container.appendChild(
    el('div', { className: `jh-card jh-tf-hero ${carrierCls}` }, [
      el('div', { className: 'jh-tf-hero-top' }, [
        el('div', {}, [
          el('div', { className: 'jh-card-title', text: carrier.title }),
          el('div', { className: 'jh-muted', text: '从本局公开事件里挑选尚未听过的消息' }),
        ]),
        listenBtn,
      ]),
      el('div',{className:'jh-news-preview',text:summary}),
      el('div', { className: 'jh-row-actions' }, [circleBtn, partingBtn, yearsBtn]),
    ]),
  );

  container.appendChild(el('div',{className:'jh-card jh-news-source'},[
    el('label',{},[el('strong',{text:'本局记忆来源'}),source]),status,
    el('div',{className:'jh-muted',text:'只读选中的摘要和本局正文，供听风和细察使用，不改外部记忆。'}),
    pref.source === 'recent' ? null : el('label',{},[allow,' 允许把筛选出的公开摘要交给文房副手']),
  ]));

  // 2. 风声卡片流（按时代载体差异化视觉呈现）
  if (echoes.length === 0) {
    container.appendChild(
      el('div', { className: 'jh-card jh-empty-card' }, [
        el('div', { className: 'jh-muted', text: '点「听听眼下风声」后，传闻会留在这里。' }),
      ]),
    );
  } else {
    const feed = el('div', { className: 'jh-tf-feed' });
    for (const item of echoes) {
      const isSideNote = item.layer === 'after_parting';
      const itemCls = isSideNote ? 'jh-echo-sidenote' : detectCarrierStyleClass(item.carrierId || carrier.id);
      feed.appendChild(
        el('div', { className: `jh-echo-card ${itemCls}` }, [
          el('div', { className: 'jh-echo-head' }, [
            el('strong', { className: 'jh-echo-source', text: item.carrierTitle || carrier.title }),
            el('span', { className: 'jh-echo-tag', text: isSideNote ? '人散之后' : item.source === 'sub_model' ? '鲜活风声' : '市井传闻' }),
          ]),
          item.evidence ? el('small',{text:item.evidence.label+' #'+item.sourceFloorIndex+' · '+item.evidence.tag+(item.evidence.prior?' · 前情 '+item.evidence.prior:'')}) : null,
          el('div', { className: `jh-echo-body ${isSideNote ? 'is-italic' : ''}`, text: item.text }),
        ]),
      );
    }
    container.appendChild(feed);
  }

  // 3. 偏好设置收进低调折叠区，不打扰日常浏览
  const modeBtns = Object.entries(MODE_LABELS).map(([modeId, label]) =>
    el('button', {
      type: 'button',
      className: `jh-btn jh-btn-xs ${cfg.mode === modeId ? 'jh-btn-primary' : ''}`,
      text: label,
      onClick: () => {
        api.tingfeng.configure({ mode: modeId });
        if (typeof onToast === 'function') onToast(`听风模式已切为：${label}`);
        if (typeof onRefresh === 'function') onRefresh();
      },
    }),
  );

  container.appendChild(
    el('details', { className: 'jh-fold-tools' }, [
      el('summary', { className: 'jh-fold-summary', text: `听风偏好 · ${MODE_LABELS[cfg.mode] || '本地 0 耗'}` }),
      el('div', { className: 'jh-fold-body' }, [
        el('div', { className: 'jh-row-actions' }, modeBtns),
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs ${cfg.afterPartingEnabled ? 'jh-btn-primary' : ''}`,
            text: cfg.afterPartingEnabled ? '人散之后：已开启' : '人散之后：已关闭',
            onClick: () => {
              const next = !cfg.afterPartingEnabled;
              api.tingfeng.configure({ afterPartingEnabled: next });
              if (typeof onToast === 'function') onToast(next ? '已开启「人散之后」侧记' : '已关闭「人散之后」');
              if (typeof onRefresh === 'function') onRefresh();
            },
          }),
          !compact
            ? el('span', {
                className: 'jh-muted',
                text: `冷却 ${cfg.cooldownRounds} 轮 · 今日副模型 ${cfg.dailyUsed}/${cfg.dailyBudget}`,
              })
            : null,
        ]),
      ]),
    ]),
  );
}
