/**
 * 金河宇宙 OS · 「此刻」原创画屏人物卡（纯 DOM，零 innerHTML）
 *
 * 金河专属原创结构（彻底区别于传统列表/书签状态栏）：
 * 1. 沉浸式「暗绯画幅」英雄头图：直接展示本卡立绘（未生图时呈暗绯鎏金剪影 + 一键生图），
 *    多人物切换以圆形浮标叠在画幅右上角，并配一枚独立「幕外」角标；
 * 2. 画幅底部悬浮磨砂互动四连：「✨ 问心」「🔍 细察（可拖拽大调查浮窗）」「📓 私记」「🎨 立绘」；
 * 3. 「情感状态」六境星轨（初逢 → 试探 → 偏心 → 心动 → 失守 → 沉沦）+ 炽绯发光情愫刻度；
 * 4. 暗香感「耳畔心声」主卡（策略 B：优先调用文房副手真推演，未配平滑降级浓烈感官侧写）；
 * 5. 「衣下与体态」×「情感与私物」双格对照卡（外穿端庄 vs 衣下暗香反差一目了然）。
 */

import { FLOOR_VAR_STATES } from '../core/v3_contracts.js';
import { resolveActorMediaAsset } from '../core/media_hub.js';
import { renderDecoupledShellHeader, renderMilestoneCard } from './wanxiang_shells.js';
import { closeDossierModal, isDossierModalOpen, openDossierModal } from './dossier_modal.js';
import { closePrivateVisitModal, isPrivateVisitModalOpen, openPrivateVisitModal } from './private_visit_modal.js';
import { closeRelationGraphModal, isRelationGraphModalOpen, openRelationGraphModal } from './relation_graph_modal.js';
import { enhanceImageEl } from './modal_a11y.js';

function closeAllCharacterFloats() {
  closeDossierModal();
  closePrivateVisitModal();
  closeRelationGraphModal();
}

let activeActorId = '';
let activeDrawerTab = 'contrast'; // 'contrast' | 'emotion'
let beyondMode = false;
const thoughtCache = new Map();
const diaryCache = new Map();

const EMOTION_STAGES = Object.freeze([
  { min: 0, label: '初逢', hint: '表面克制 · 暗暗打量' },
  { min: 15, label: '试探', hint: '言语交锋 · 试探深浅' },
  { min: 35, label: '偏心', hint: '破例纵容 · 眸光渐软' },
  { min: 55, label: '心动', hint: '耳根微热 · 呼吸贴近' },
  { min: 75, label: '失守', hint: '衣带渐松 · 难掩渴念' },
  { min: 90, label: '沉沦', hint: '彻夜贪欢 · 身心相许' },
]);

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

const cardGuide = new Map(Object.entries({
  desk:'查看待办与抉择', estate:'查看家产和府中事务', genealogy:'查看世系与亲属关系',
  court:'查看门第与往来', marriage:'查看婚配与姻亲', ancestral:'查看家族规矩', blessing:'查看气运与请灵',
  wallet:'查看收支与余钱', supplies:'盘点口粮和水', fuel:'查看燃料与电力', order:'查看聚落秩序',
  morale:'查看营地士气', rad:'查看辐射风险', trade:'查看物资交易', blueprint:'查看工程进度',
  schedule:'查看课表与安排', club:'查看社团活动', clue:'查看当前线索',
}));

const sectionTargets = new Map([
    ['map','atlas'], ['world','atlas'], ['expedition','atlas'], ['chronicle','chronicle'],
    ['memory','stones'], ['legacy','stones'], ['archive','stones'], ['notes','journal'],
    ['radio','tingfeng'], ['wall','tingfeng'], ['moments','tingfeng'],
]);
function resolveSectionJumpTarget(section) {
  if (cardGuide.has(section.id)) return null;
  const target = sectionTargets.get(section.id);
  if (target) return target;
  const key = `${section?.id || ''} ${section?.label || ''}`;
  if (/map|atlas|舆图|地图|天下|疆域|探索/.test(key)) return 'atlas';
  if (/history|chronicle|春秋|史册|起居|日志|太史/.test(key)) return 'chronicle';
  if (/stone|heirloom|石碑|家法|祖训|传承/.test(key)) return 'stones';
  if (/collect|珍藏|收藏|图鉴|成就|列传|档案/.test(key)) return 'scroll';
  if (/event|news|wind|听风|动态|日报|情报|奇遇|传闻/.test(key)) return 'tingfeng';
  if (/journal|手账|名场面/.test(key)) return 'journal';
  return null;
}

function resolveEraLabels(era) {
  if (era === 'wasteland') {
    return {
      beyondShort: '盲区',
      beyondTitle: '盲区暗流 · 镇外动向',
      thought: '耳畔潜声',
      probe: '问心',
      inspect: '细察',
      diary: '加密私录',
      underOutfitFallback: '冷硬防护服之下贴身裹着炭黑紧身衬衣，拉链微微压着锁骨，体温偏烫、汗意暗藏。',
    };
  }
  if (era === 'modern' || era === 'carnation') {
    return {
      beyondShort: '圈外',
      beyondTitle: '圈外暗流 · 城中风声',
      thought: '耳畔私语',
      probe: '问心',
      inspect: '细察',
      diary: '午夜私记',
      underOutfitFallback: '利落外装底下藏着酒红蕾丝与轻薄真丝贴身内衣，领口微倾时透出细腻雪色与淡淡体香。',
    };
  }
  return {
    beyondShort: '幕外',
    beyondTitle: '幕外行迹 · 别处光景',
    thought: '耳畔心声',
    probe: '问心',
    inspect: '细察',
    diary: '闺房私记',
    underOutfitFallback: '端庄春衫之下系着一袭绯色真丝肚兜，细带轻勒过雪白肩颈与腰窝，衣领微敞间暗香浮动、反差撩人。',
  };
}

function defaultSensualThought(actor, snap) {
  const p = actor?.profile || {};
  if (p.innerThought) {
    return {
      thought: p.innerThought,
      vibe: p.bodyState || '',
      intention: p.intention || '',
      source: 'native',
      variant: 0,
    };
  }
  const status = p.currentStatus || actor?.blocks?.activity || '';
  const era = snap?.meta?.era || 'ancient';
  if (era === 'wasteland') {
    return {
      thought: `指尖还残留着刚才擦过你腕骨时的灼热……嘴上装得冷硬克制，可你一靠近，呼吸就忍不住发紧，真想把你按在墙边试试心跳。`,
      vibe: p.bodyState || '喉间微动，锁骨随呼吸轻颤，衣领下泛起一层克制不住的潮热',
      intention: p.intention || '借核对情报把距离压进半尺内，看你眼神会不会先失守',
      source: 'local',
      variant: 0,
    };
  }
  if (era === 'modern' || era === 'carnation') {
    return {
      thought: `面上还端着漫不经心的笑，大腿内侧与耳根却早就因为你刚才那道肆无忌惮的视线悄悄发烫——装什么正经，有本事再靠过来一寸啊。`,
      vibe: p.bodyState || '眸底水光微漾，指尖轻划过锁骨与领口边缘，呼吸比方才急了半拍',
      intention: p.intention || '故意俯身凑近你耳畔，试探你还能维持几分冷静',
      source: 'local',
      variant: 0,
    };
  }
  return {
    thought: status
      ? `袖中指尖早把帕子攥出湿痕，面子上还得端出大家闺秀的体面——偏偏你那目光像带钩子似的落在颈侧与衣襟，叫人心口酥麻发烫，倒要看看你敢不敢真的越雷池半步。`
      : `眉眼端着三分清冷，心口却早已因你方才那道炽热目光烧得微颤，连呼吸都悄悄染了几分潮热。`,
    vibe: p.bodyState || '眼尾染着一抹薄红，白玉簪轻晃，春衫领口随呼吸微微起伏，颈侧香汗隐现',
    intention: p.intention || '嘴上仍拿捏着分寸试探，暗地却留了半寸衣角等你伸手拉住',
    source: 'local',
    variant: 0,
  };
}

function computeEmotionLevel(actor) {
  const meters = Array.isArray(actor?.profile?.meters) ? actor.profile.meters : [];
  const romance = meters.find((m) => /爱意|好感|心动|亲密|欲/.test(m.label))?.value ?? 0;
  const trust = meters.find((m) => /信任|敬重|安心/.test(m.label))?.value ?? 0;
  const score = Math.max(0, Math.min(100, Math.round(romance * 0.72 + trust * 0.28)));
  let stageIdx = 0;
  EMOTION_STAGES.forEach((st, idx) => {
    if (score >= st.min) stageIdx = idx;
  });
  return { score, stageIdx, stage: EMOTION_STAGES[stageIdx] };
}

function resolveMeterToneClass(label) {
  const k = String(label || '');
  if (/爱意|亲密|好感|心动|欲/.test(k)) return 'is-romance';
  if (/信任|敬重|安心|忠/.test(k)) return 'is-trust';
  if (/委屈|戒备|嫉|醋|压力|羞耻/.test(k)) return 'is-tension';
  return 'is-neutral';
}

function resolvePortraitUrlFromGallery(actor, gallery = [], studioPortraitMap = null) {
  if (studioPortraitMap && actor) {
    const byKey = studioPortraitMap.byKey || {};
    const byName = studioPortraitMap.byName || {};
    const studioHit =
      (actor.actorId && byKey[actor.actorId]) ||
      (actor.name && byKey[`actor:${actor.name}`]) ||
      (actor.name && byName[actor.name]) ||
      null;
    if (studioHit?.imageUrl) return studioHit.imageUrl;
  }
  if (actor?.profile?.avatarUrl) return actor.profile.avatarUrl;
  const hit = resolveActorMediaAsset(actor, gallery, {
    ownerId: actor?.ownerId || 'local',
    stage: actor?.stage || '',
    selectedAssetId: actor?.selectedAssetId || '',
  });
  return hit?.imageUrl || hit?.dataUrl || hit?.url || '';
}

function draftPromptIntoHostInput(promptText, onToast, toastMsg) {
  try {
    const ta = typeof document !== 'undefined' ? document.getElementById('send_textarea') : null;
    if (ta) {
      if (!ta.value.includes(promptText)) ta.value += (ta.value ? '\n' : '') + promptText;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.focus?.();
      if (typeof onToast === 'function') onToast(toastMsg || '已拟入酒馆输入框');
      return true;
    }
  } catch {}
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(promptText).catch(() => {});
      if (typeof onToast === 'function') onToast(toastMsg || '已复制到剪贴板');
      return true;
    }
  } catch {}
  return false;
}

function buildBeyondStageCard(snap, labels, { api, onNavigate, onBack, onToast } = {}) {
  const offStage = Array.isArray(snap.offStageCast) ? snap.offStageCast : [];
  const placeDirectory = Array.isArray(snap.placeDirectory) ? snap.placeDirectory : [];
  const echoes = api?.tingfeng?.listEchoes?.()?.data || [];
  let viewMode = 'people'; // 'people' | 'places'
  let zoneFilter = 'all';

  const box = el('section', { className: 'jh-card jh-beyond-card' });
  const contentHost = el('div', { className: 'jh-beyond-body' });

  function renderBody() {
    contentHost.textContent = '';
    if (placeDirectory.length > 0) {
      const tabRow = el('div', { className: 'jh-row-actions jh-beyond-mode-row' }, [
        el('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${viewMode === 'people' ? ' jh-btn-primary' : ''}`,
          text: `按人寻踪（${offStage.length}）`,
          onClick: () => { viewMode = 'people'; renderBody(); },
        }),
        el('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${viewMode === 'places' ? ' jh-btn-primary' : ''}`,
          text: `按地逛设施（${placeDirectory.length}）`,
          onClick: () => { viewMode = 'places'; renderBody(); },
        }),
      ]);
      contentHost.appendChild(tabRow);
    }

    if (viewMode === 'places' && placeDirectory.length > 0) {
      const zones = Array.from(new Set(placeDirectory.map((p) => p.zone).filter(Boolean)));
      if (zones.length > 1) {
        contentHost.appendChild(
          el('div', { className: 'jh-beyond-pills' }, [
            el('button', {
              type: 'button',
              className: `jh-beyond-place-chip${zoneFilter === 'all' ? ' is-active' : ''}`,
              text: '全部区域',
              onClick: () => { zoneFilter = 'all'; renderBody(); },
            }),
            ...zones.map((z) =>
              el('button', {
                type: 'button',
                className: `jh-beyond-place-chip${zoneFilter === z ? ' is-active' : ''}`,
                text: z,
                onClick: () => { zoneFilter = z; renderBody(); },
              }),
            ),
          ]),
        );
      }
      const list = zoneFilter === 'all' ? placeDirectory : placeDirectory.filter((p) => p.zone === zoneFilter);
      for (const spot of list) {
        const actors = Array.isArray(spot.frequentActors) ? spot.frequentActors : [];
        contentHost.appendChild(
          el('div', { className: 'jh-beyond-item' }, [
            el('div', { className: 'jh-actor-mini-head' }, [
              el('strong', { text: spot.name }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                text: '去这里',
                title: `拟入前往「${spot.name}」到酒馆输入框`,
                onClick: () => {
                  draftPromptIntoHostInput(
                    `我动身前往「${spot.name}」，四下转转看看能撞见谁。`,
                    onToast,
                    `已拟入前往「${spot.name}」`,
                  );
                },
              }),
            ]),
            spot.desc ? el('div', { className: 'jh-muted', text: spot.desc }) : null,
            actors.length > 0
              ? el(
                  'div',
                  { className: 'jh-beyond-pills' },
                  actors.map((actorName) =>
                    el('button', {
                      type: 'button',
                      className: 'jh-beyond-place-chip',
                      text: actorName,
                      title: `拟入去「${spot.name}」找${actorName}`,
                      onClick: () => {
                        draftPromptIntoHostInput(
                          `我动身前往「${spot.name}」，顺道找${actorName}碰个面。`,
                          onToast,
                          `已拟入去「${spot.name}」找${actorName}`,
                        );
                      },
                    }),
                  ),
                )
              : null,
          ]),
        );
      }
    } else if (offStage.length > 0) {
      contentHost.appendChild(el('div', { className: 'jh-beyond-sec-title', text: `暂未在场（${offStage.length}人）` }));
      for (const actor of offStage) {
        const p = actor.profile || {};
        const freq = Array.isArray(p.frequentPlaces) ? p.frequentPlaces : [];
        const targetLoc = p.location || freq[0] || '';
        contentHost.appendChild(
          el('div', { className: 'jh-beyond-item' }, [
            el('div', { className: 'jh-actor-mini-head' }, [
              el('strong', { text: actor.name }),
              el('span', { className: 'jh-muted', text: targetLoc || p.relationLabel || '别处' }),
            ]),
            el('div', { className: 'jh-muted', text: p.currentStatus || p.identity || '正各自料理事务。' }),
            freq.length > 0
              ? el(
                  'div',
                  { className: 'jh-beyond-pills' },
                  freq.map((spotName) =>
                    el('button', {
                      type: 'button',
                      className: `jh-beyond-place-chip${spotName === targetLoc ? ' is-active' : ''}`,
                      text: `🗺 ${spotName}`,
                      title: `点击拟入前往「${spotName}」寻找${actor.name}`,
                      onClick: () => {
                        draftPromptIntoHostInput(
                          `我动身前往「${spotName}」，顺道看看${actor.name}在不在附近。`,
                          onToast,
                          `已拟入前往「${spotName}」找${actor.name}`,
                        );
                      },
                    }),
                  ),
                )
              : null,
          ]),
        );
      }
    }

    if (echoes.length > 0) {
      contentHost.appendChild(el('div', { className: 'jh-beyond-sec-title', text: '最新城中风声' }));
      for (const e of echoes.slice(0, 2)) {
        contentHost.appendChild(
          el('div', { className: 'jh-beyond-item' }, [
            el('div', { className: 'jh-muted', text: e.carrierTitle || '市井传闻' }),
            el('div', { className: 'jh-beyond-text', text: e.text }),
          ]),
        );
      }
    }

    if (offStage.length === 0 && placeDirectory.length === 0 && echoes.length === 0) {
      contentHost.appendChild(
        el('div', { className: 'jh-muted', text: '此刻幕外寂静无声，可切「听风」打探城中暗流。' }),
      );
    }
  }

  box.appendChild(
    el('div', { className: 'jh-card-head-row' }, [
      el('div', { className: 'jh-card-title', text: placeDirectory.length > 0 ? `${labels.beyondTitle} · 寻人速查` : labels.beyondTitle }),
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '返回人物画屏',
          onClick: () => {
            if (typeof onBack === 'function') onBack();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-primary',
          text: '去听风 →',
          onClick: () => {
            if (typeof onNavigate === 'function') onNavigate('tingfeng');
          },
        }),
      ]),
    ]),
  );
  box.appendChild(contentHost);
  renderBody();
  return box;
}

function buildJinheHeroCharacterCard(
  actor,
  castList,
  snap,
  labels,
  { api, gallery = [], studioPortraitMap = null, onNavigate, onOpenMediaForActor, onBeforeOpenDossier, onToast, onLocalRefresh, onSwitchActor, onOpenBeyond } = {},
) {
  const p = actor.profile || {};
  const cacheKey = `${snap.meta.cardId}:${snap.meta.chatKey || ''}:${snap.meta.branchKey || ''}:${actor.actorId}:${snap.meta.floorIndex}`;
  const cachedThought = thoughtCache.get(cacheKey);
  const thoughtData = cachedThought || defaultSensualThought(actor, snap);
  const cachedDiary = diaryCache.get(cacheKey) || null;
  const portraitUrl = resolvePortraitUrlFromGallery(actor, gallery, studioPortraitMap);
  const emo = computeEmotionLevel(actor);

  const emotionStatusText = [p.relationLabel, p.intimacyStage]
    .filter(Boolean)
    .map((s) => String(s).replace(/未越界/g, '初涉情愫').replace(/越界/g, '亲密升温'))
    .join(' · ') || emo.stage.hint;

  const metaBits = [
    p.age ? `${p.age}岁` : '',
    p.identity || actor.blocks?.identity || '',
    Array.isArray(p.frequentPlaces) && p.frequentPlaces.length > 0 ? `常出没：${p.frequentPlaces.slice(0, 2).join(' / ')}` : '',
  ].filter(Boolean).join(' · ');

  // ── 1. 金河原创「暗绯画幅」英雄立绘区 ──
  const switcherBubbles = [];
  if (castList.length > 1) {
    for (const member of castList) {
      const mUrl = resolvePortraitUrlFromGallery(member, gallery, studioPortraitMap);
      const isCur = member.actorId === actor.actorId;
      switcherBubbles.push(
        el(
          'button',
          {
            type: 'button',
            className: `jh-hero-avatar-orb ${isCur ? 'is-active' : ''}`,
            title: `切换到 ${member.name}`,
            onClick: (e) => {
              e.stopPropagation();
              if (typeof onSwitchActor === 'function') onSwitchActor(member.actorId);
            },
          },
          mUrl
            ? [enhanceImageEl(el('img', { src: mUrl, alt: member.name }), { fallbackText: member.name })]
            : [el('span', { text: String(member.name || '?').slice(0, 1) })],
        ),
      );
    }
  }
  switcherBubbles.push(
    el('button', {
      type: 'button',
      className: 'jh-hero-beyond-chip',
      text: labels.beyondShort,
      title: labels.beyondTitle,
      onClick: (e) => {
        e.stopPropagation();
        if (typeof onOpenBeyond === 'function') onOpenBeyond();
      },
    }),
  );

  // 问心按钮（策略 B）
  const probeBtn = el('button', {
    type: 'button',
    className: 'jh-hero-act-btn is-hot',
    text: `✨ ${labels.probe}`,
    title: '结合最新剧情实时窥探 TA 此刻最撩人的隐秘心声与欲念波动',
    onClick: async () => {
      probeBtn.disabled = true;
      probeBtn.textContent = '窥心中…';
      try {
        const nextVar = (cachedThought?.variant ?? 0) + 1;
        const resp = await api?.wanxiang?.probeActorInner?.({
          actorName: actor.name,
          actorId: actor.actorId,
          mode: 'thought',
          identity: p.identity || '',
          currentStatus: p.currentStatus || '',
          relationLabel: emotionStatusText,
          era: snap.meta.era,
          variant: nextVar,
        });
        if (resp?.ok && resp.data) {
          thoughtCache.set(cacheKey, {
            thought: resp.data.thought,
            vibe: resp.data.vibe || thoughtData.vibe,
            intention: resp.data.intention || thoughtData.intention,
            source: resp.data.source || 'local',
            variant: nextVar,
          });
          api?.sound?.play?.('page');
          if (typeof onToast === 'function') {
            onToast(
              resp.data.source === 'sub_model'
                ? `已窥得「${actor.name}」此刻隐秘心声`
                : `已刷新「${actor.name}」耳畔心声`,
            );
          }
          if (typeof onLocalRefresh === 'function') onLocalRefresh();
        }
      } finally {
        probeBtn.disabled = false;
        probeBtn.textContent = `✨ ${labels.probe}`;
      }
    },
  });

  // 细察按钮（打开/收起可拖拽大调查浮窗，与其他左浮窗自动互斥防重叠）
  const inspectBtn = el('button', {
    type: 'button',
    className: 'jh-hero-act-btn',
    text: `🔍 ${labels.inspect}`,
    title: `打开或收起「${actor.name}」的可拖拽细察密档浮窗`,
    onClick: () => {
      if (isDossierModalOpen()) {
        closeDossierModal();
        return;
      }
      closeAllCharacterFloats();
      if (typeof onBeforeOpenDossier === 'function') onBeforeOpenDossier();
      openDossierModal({
        api,
        actor,
        era: snap.meta.era,
        onToast,
      });
    },
  });

  // 暗室私访按钮（打开/收起可拖拽绯夜私密互动浮窗，与其他左浮窗自动互斥防重叠）
  const visitBtn = el('button', {
    type: 'button',
    className: 'jh-hero-act-btn',
    text: '🕯 私访',
    title: `打开或收起「${actor.name}」的暗室私访浮窗（游离主线、不改存档）`,
    onClick: () => {
      if (isPrivateVisitModalOpen()) {
        closePrivateVisitModal();
        return;
      }
      closeAllCharacterFloats();
      if (typeof onBeforeOpenDossier === 'function') onBeforeOpenDossier();
      openPrivateVisitModal({
        api,
        actor,
        actors: snap.actors || [...(snap.cast || []), ...(snap.offStageCast || [])],
        era: snap.meta.era,
        onToast,
      });
    },
  });

  // 私记按钮
  const diaryBtn = el('button', {
    type: 'button',
    className: 'jh-hero-act-btn',
    text: `📓 ${labels.diary}`,
    onClick: async () => {
      diaryBtn.disabled = true;
      diaryBtn.textContent = '翻阅中…';
      try {
        const nextVar = (cachedDiary?.variant ?? 0) + 1;
        const resp = await api?.wanxiang?.probeActorInner?.({
          actorName: actor.name,
          actorId: actor.actorId,
          mode: 'diary',
          identity: p.identity || '',
          currentStatus: p.currentStatus || '',
          relationLabel: emotionStatusText,
          era: snap.meta.era,
          variant: nextVar,
        });
        if (resp?.ok && resp.data) {
          diaryCache.set(cacheKey, {
            diary: resp.data.diary,
            vibe: resp.data.vibe || '',
            source: resp.data.source || 'local',
            variant: nextVar,
          });
          activeDrawerTab = 'emotion';
          api?.sound?.play?.('page');
          if (typeof onToast === 'function') onToast(`已翻开「${actor.name}」的${labels.diary}`);
          if (typeof onLocalRefresh === 'function') onLocalRefresh();
        }
      } finally {
        diaryBtn.disabled = false;
        diaryBtn.textContent = `📓 ${labels.diary}`;
      }
    },
  });

  const mediaBtn = el('button', {
    type: 'button',
    className: 'jh-hero-act-btn',
    text: '🎨 立绘',
    onClick: () => {
      closeAllCharacterFloats();
      if (typeof onOpenMediaForActor === 'function') onOpenMediaForActor(actor);
      else if (typeof onNavigate === 'function') onNavigate('media');
    },
  });

  const heroBanner = el('div', { className: `jh-hero-stage ${portraitUrl ? 'has-portrait' : 'no-portrait'}` }, [
    portraitUrl
      ? enhanceImageEl(el('img', {
          className: 'jh-hero-bg-img',
          src: portraitUrl,
          alt: actor.name,
          loading: 'lazy',
        }), { fallbackText: `${actor.name}立绘加载失败` })
      : el('div', { className: 'jh-hero-silhouette' }, [
          el('span', { className: 'jh-hero-sigil', text: String(actor.name || '?').slice(0, 1) }),
          el('button', {
            type: 'button',
            className: 'jh-hero-gen-cta',
            text: '🎨 点此生成立绘入画屏',
            onClick: () => {
              if (typeof onOpenMediaForActor === 'function') onOpenMediaForActor(actor);
              else if (typeof onNavigate === 'function') onNavigate('media');
            },
          }),
        ]),
    el('div', { className: 'jh-hero-top-overlay' }, [
      el('span', { className: 'jh-hero-mood-badge', text: p.emotion || emo.stage.label }),
      el('div', { className: 'jh-hero-switchers' }, switcherBubbles),
    ]),
    el('div', { className: 'jh-hero-bottom-overlay' }, [
      el('div', { className: 'jh-hero-identity' }, [
        el('strong', { className: 'jh-hero-name', text: actor.name }),
        metaBits ? el('div', { className: 'jh-hero-bio', text: metaBits }) : null,
      ]),
      el('div', { className: 'jh-hero-action-dock' }, [probeBtn, inspectBtn, visitBtn, diaryBtn, mediaBtn]),
    ]),
  ]);

  // ── 2. 「情感状态」六境星轨 + 炽绯发光刻度 ──
  const stageTrack = el(
    'div',
    { className: 'jh-emo-track' },
    EMOTION_STAGES.map((st, idx) =>
      el('div', {
        className: `jh-emo-node ${idx <= emo.stageIdx ? 'is-lit' : ''} ${idx === emo.stageIdx ? 'is-now' : ''}`,
        title: `${st.label}：${st.hint}`,
      }, [
        el('span', { className: 'jh-emo-gem' }),
        el('span', { className: 'jh-emo-lbl', text: st.label }),
      ]),
    ),
  );

  const meters = Array.isArray(p.meters) && p.meters.length > 0
    ? p.meters
    : [{ label: '心动', value: 15, max: 100 }, { label: '信任', value: 20, max: 100 }];

  const metersGrid = el(
    'div',
    { className: 'jh-velvet-meters' },
    meters.map((m) => {
      const pct = Math.max(0, Math.min(100, Math.round((Number(m.value) / (Number(m.max) || 100)) * 100)));
      const fill = el('div', { className: `jh-velvet-fill ${resolveMeterToneClass(m.label)}` });
      fill.style.width = `${Math.max(4, pct)}%`;
      return el('div', { className: 'jh-velvet-meter' }, [
        el('div', { className: 'jh-velvet-meter-top' }, [
          el('span', { className: 'jh-velvet-lbl', text: m.label }),
          el('span', { className: 'jh-velvet-num', text: String(m.value) }),
        ]),
        el('div', { className: 'jh-velvet-bar' }, [fill]),
      ]);
    }),
  );

  const emotionCard = el('div', { className: 'jh-emo-status-box' }, [
    el('div', { className: 'jh-emo-head' }, [
      el('span', { className: 'jh-emo-title', text: '情感状态' }),
      el('div', { className: 'jh-emo-head-right' }, [
        el('span', { className: 'jh-emo-pill', text: emotionStatusText }),
        el('button', {
          type: 'button',
          className: 'jh-emo-graph-btn',
          text: '🕸 图谱',
          title: '打开或收起确定性力导向人物羁绊星图',
          onClick: function showGraph() {
            if (isRelationGraphModalOpen()) {
              closeRelationGraphModal();
              return;
            }
            closeAllCharacterFloats();
            if (typeof onBeforeOpenDossier === 'function') onBeforeOpenDossier();
            openRelationGraphModal({
              snapshot: snap,
              onSelectActor: (a) => {
                if (typeof onSwitchActor === 'function' && a?.actorId) onSwitchActor(a.actorId);
              },
              onOpenDossier: (a) => {
                closeAllCharacterFloats();
                openDossierModal({ api, actor: a, era: snap.meta.era, onToast, onBack: showGraph });
              },
              onOpenVisit: (a) => {
                closeAllCharacterFloats();
                openPrivateVisitModal({
                  api,
                  actor: a,
                  actors: snap.actors || [...(snap.cast || []), ...(snap.offStageCast || [])],
                  era: snap.meta.era,
                  onToast,
                });
              },
            });
          },
        }),
      ]),
    ]),
    stageTrack,
    metersGrid,
  ]);

  // ── 3. 浓烈感官「耳畔心声」暗绯卡 ──
  const thoughtCard = el('blockquote', { className: 'jh-whisper-card' }, [
    el('div', { className: 'jh-whisper-head' }, [
      el('span', {
        className: 'jh-whisper-lbl',
        text: thoughtData.source === 'sub_model' ? `${labels.thought} · 副手窥心` : labels.thought,
      }),
      el('button', {
        type: 'button',
        className: 'jh-btn-inline-fav',
        text: '★ 珍藏',
        onClick: async () => {
          const res = await api?.journal?.addMoment?.({
            title: `${actor.name} · ${labels.thought}`,
            quote: thoughtData.thought,
            actorName: actor.name,
            tags: ['耳畔心声', snap.meta.placeName || '金河'],
          });
          if (res?.ok && typeof onToast === 'function') {
            onToast(`已将「${actor.name}」的耳畔心声收入手账`);
          }
        },
      }),
    ]),
    el('div', { className: 'jh-whisper-text', text: thoughtData.thought }),
    thoughtData.vibe
      ? el('div', { className: 'jh-whisper-vibe', text: `✦ 气息微澜：${thoughtData.vibe}` })
      : null,
  ]);

  // ── 4. 金河独创「衣下反差 × 情感与私物」双格切换卡 ──
  const switcherBar = el('div', { className: 'jh-contrast-tabs' }, [
    el('button', {
      type: 'button',
      className: `jh-contrast-tab ${activeDrawerTab === 'contrast' ? 'is-active' : ''}`,
      text: '衣下与体态反差',
      onClick: () => {
        activeDrawerTab = 'contrast';
        if (typeof onLocalRefresh === 'function') onLocalRefresh();
      },
    }),
    el('button', {
      type: 'button',
      className: `jh-contrast-tab ${activeDrawerTab === 'emotion' ? 'is-active' : ''}`,
      text: '动向 · 私记 · 随身物',
      onClick: () => {
        activeDrawerTab = 'emotion';
        if (typeof onLocalRefresh === 'function') onLocalRefresh();
      },
    }),
  ]);

  const drawerBody = el('div', { className: 'jh-contrast-body' });
  if (activeDrawerTab === 'contrast') {
    drawerBody.appendChild(
      el('div', { className: 'jh-contrast-grid' }, [
        el('div', { className: 'jh-contrast-pane' }, [
          el('div', { className: 'jh-contrast-tag', text: '示人衣容' }),
          el('div', {
            className: 'jh-contrast-text',
            text:
              (Array.isArray(p.outfitLayers) ? p.outfitLayers.find((l) => l?.label === '外衣')?.value : '') ||
              p.outfit ||
              actor.blocks?.appearance ||
              '端庄仪容，衣袂间自有风韵。',
          }),
        ]),
        el('div', { className: 'jh-contrast-pane is-sensual' }, [
          el('div', { className: 'jh-contrast-tag', text: '衣下暗香' }),
          el('div', {
            className: 'jh-contrast-text',
            text: (() => {
              const baseInner = p.innerWear || labels.underOutfitFallback;
              return p.bodyState ? `${baseInner}\n此刻体感：${p.bodyState}` : baseInner;
            })(),
          }),
        ]),
      ]),
    );
  } else {
    if (p.currentStatus) {
      drawerBody.appendChild(
        el('div', { className: 'jh-fact-line' }, [
          el('span', { className: 'jh-fact-k', text: '眼下' }),
          el('span', { className: 'jh-fact-v', text: p.currentStatus }),
        ]),
      );
    }
    if (thoughtData.intention) {
      drawerBody.appendChild(
        el('div', { className: 'jh-fact-line' }, [
          el('span', { className: 'jh-fact-k', text: '暗算' }),
          el('span', { className: 'jh-fact-v', text: thoughtData.intention }),
        ]),
      );
    }
    const assetText = p.assets || p.privateAsset;
    if (assetText) {
      drawerBody.appendChild(
        el('div', { className: 'jh-fact-line' }, [
          el('span', { className: 'jh-fact-k', text: '私物' }),
          el('span', { className: 'jh-fact-v', text: assetText }),
        ]),
      );
    }
    if (cachedDiary?.diary) {
      drawerBody.appendChild(
        el('div', { className: 'jh-diary-card' }, [
          el('div', {
            className: 'jh-diary-title',
            text: `${actor.name}的${labels.diary}${cachedDiary.source === 'sub_model' ? '（副手实录）' : '（侧写）'}`,
          }),
          el('div', { className: 'jh-diary-text', text: cachedDiary.diary }),
        ]),
      );
    } else {
      drawerBody.appendChild(
        el('div', { className: 'jh-muted', text: `点上方「📓 ${labels.diary}」，偷看 TA 深夜独处写给自己的隐秘心事。` }),
      );
    }
  }

  return el('section', { className: 'jh-hero-shell' }, [
    heroBanner,
    emotionCard,
    thoughtCard,
    switcherBar,
    drawerBody,
  ]);
}

export async function renderWanxiangView(
  container,
  { api, compact = false, onNavigate, onOpenMediaForActor, onBeforeOpenDossier, onToast } = {},
) {
  const res = api?.wanxiang?.buildSnapshot ? api.wanxiang.buildSnapshot() : null;
  const snap = res?.ok ? res.data : null;

  if (!snap || !snap.meta?.cardId) {
    container.appendChild(
      el('div', { className: 'jh-card jh-empty-card' }, [
        el('div', { className: 'jh-card-title', text: '挑一张金河卡带，开启此间光景' }),
        el('div', {
          className: 'jh-muted',
          text: '进入任意金河系列角色卡后，这里会呈现沉浸人物画屏、情感状态、耳畔心声与本轮动态。',
        }),
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary',
            text: '打开世界启动器',
            onClick: () => {
              if (typeof onNavigate === 'function') onNavigate('overview');
            },
          }),
        ]),
      ]),
    );
    return;
  }

  const labels = resolveEraLabels(snap.meta.era);
  let gallery = [];
  let studioPortraitMap = null;
  try {
    const [gRes, sRes] = await Promise.all([
      api?.media?.listGallery?.({ cardId: snap.meta.cardId }),
      api?.characterStudio?.resolveActorPortraitMap?.({ cardId: snap.meta.cardId }),
    ]);
    if (gRes?.ok && Array.isArray(gRes.data)) gallery = gRes.data;
    if (sRes?.ok && sRes.data) studioPortraitMap = sRes.data;
  } catch {
    gallery = [];
    studioPortraitMap = null;
  }

  // 1. 时代壳顶部概览
  container.appendChild(
    renderDecoupledShellHeader(snap, {
      onNavigate,
      onSelectActor: (actor) => {
        activeActorId = actor?.actorId || '';
        beyondMode = false;
        rerenderCastHost();
      },
    }),
  );

  // 仅在 MVU 真正报错（WARN）时亮出紧急提醒条
  if (snap.mvuHealth?.state === FLOOR_VAR_STATES.WARN) {
    container.appendChild(
      el('section', { className: 'jh-card jh-warn-strip' }, [
        el('div', { className: 'jh-card-title', text: `⚠ 变量异常：${snap.mvuHealth.reason || '本轮未正常落账'}` }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '打开诊断体检',
          onClick: () => {
            if (typeof onNavigate === 'function') onNavigate('doctor');
          },
        }),
      ]),
    );
  }

  // 2. 金河原创「画屏人物卡」主区
  const castList = Array.isArray(snap.cast) ? snap.cast : [];
  if (!activeActorId || !castList.some((a) => a.actorId === activeActorId)) {
    activeActorId = castList[0]?.actorId || '';
  }

  const castHost = el('div', { className: 'jh-cast-host' });
  function rerenderCastHost() {
    castHost.textContent = '';

    if (beyondMode) {
      castHost.appendChild(
        buildBeyondStageCard(snap, labels, {
          api,
          onNavigate,
          onToast,
          onBack: () => {
            beyondMode = false;
            rerenderCastHost();
          },
        }),
      );
      return;
    }

    const focused = castList.find((a) => a.actorId === activeActorId) || castList[0] || null;
    if (!focused) {
      castHost.appendChild(
        el('div', { className: 'jh-card' }, [
          el('div', { className: 'jh-muted', text: `此刻身旁无人。点此可查看${labels.beyondTitle}。` }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: `查看${labels.beyondShort}`,
            onClick: () => {
              beyondMode = true;
              rerenderCastHost();
            },
          }),
        ]),
      );
      return;
    }

    castHost.appendChild(
      buildJinheHeroCharacterCard(focused, castList, snap, labels, {
        api,
        gallery,
        studioPortraitMap,
        onNavigate,
        onOpenMediaForActor,
        onBeforeOpenDossier,
        onToast,
        onLocalRefresh: rerenderCastHost,
        onSwitchActor: (nextId) => {
          activeActorId = nextId;
          beyondMode = false;
          rerenderCastHost();
        },
        onOpenBeyond: () => {
          beyondMode = true;
          rerenderCastHost();
        },
      }),
    );
  }
  rerenderCastHost();
  container.appendChild(castHost);

  // 只显示公开通知。旧快照缺少通知时也不回退到原始差异或约定正文。
  const notices = Array.isArray(snap.notices) ? snap.notices : [];
  const deltaDetails = el('details', { className: 'jh-card jh-round-notices' }, [
    el('summary', {className: 'jh-card-title jh-summary-clickable'}, [
      el('span',{text:snap.theme.deltaTitle}),
      el('span',{className:'jh-round-count',text:notices.length ? notices.length+' 条' : '暂无新消息'}),
    ]),
  ]);
  if (!notices.length) {
    deltaDetails.appendChild(el('div', { className: 'jh-muted', text: snap.theme.emptyDeltaText }));
  } else {
    for (const notice of notices) {
      deltaDetails.appendChild(el('div', {className:'jh-delta-line'}, [
        el('strong',{text:notice.label}), el('span',{text:notice.text}),
      ]));
    }
  }
  container.appendChild(deltaDetails);

  // 4. 快捷栏目
  if (snap.sections.length > 0) {
    const topSection = container.firstElementChild;
    const destinations = {
      atlas:'万世舆图 · 查地点', chronicle:'金河太史令 · 查记事', stones:'石碑与胶囊 · 查传承',
      scroll:'成就与列传 · 查收藏', tingfeng:'世间听风 · 听传闻', journal:'随身手账 · 看摘录',
    };
    const grid = el(
      'div',
      { className: 'jh-wx-section-grid' },
      snap.sections.map((s) => {
        const label = el('strong',{text:s.label + (s.badge ? ` (${s.badge})` : '')});
        const link = (hint, onClick) => el('button', {
          type:'button', className:'jh-btn jh-btn-xs jh-wx-section-btn', onClick,
        }, [label, el('small',{text:'→ '+hint})]);
        if (['cast','girls','friends','crew'].includes(s.id))
          return link('回到本页人物画屏',()=>castHost.scrollIntoView?.({block:'start'}));
        if (s.id === 'deltas')
          return link('展开本轮动态',()=>{deltaDetails.open=true;deltaDetails.scrollIntoView?.({block:'start'});});
        if (['hud','campus','scene','now'].includes(s.id))
          return link('回到本页总览',()=>topSection?.scrollIntoView?.({block:'start'}));
        const jump = resolveSectionJumpTarget(s);
        if (jump && typeof onNavigate === 'function') return link(destinations[jump],()=>onNavigate(jump));
        return el('div',{className:'jh-wx-section-info'},[
          label, el('small',{text:'原卡 · '+(cardGuide.get(s.id) || '回到卡内操作')}),
        ]);
      }),
    );

    if (compact) {
      container.appendChild(
        el('details', { className: 'jh-fold-tools' }, [
          el('summary', { className: 'jh-fold-summary', text: `本卡栏目指南（${snap.sections.length} 项）` }),
          el('div', { className: 'jh-fold-body' }, [grid]),
        ]),
      );
    } else {
      container.appendChild(
        el('section', { className: 'jh-card' }, [
          el('div', { className: 'jh-card-title', text: '本卡栏目指南' }),
          el('p', { className: 'jh-muted', text: '带箭头的可以直接打开。标有“原卡”的玩法请回到聊天里的角色卡界面操作。' }),
          grid,
        ]),
      );
    }
  }

  // 5. 一次性里程碑演出卡
  if (Array.isArray(snap.milestones) && snap.milestones.length > 0) {
    for (const ms of snap.milestones) {
      container.appendChild(
        renderMilestoneCard(ms, {
          onTreasure: async (m) => {
            const r = await api?.journal?.addMoment?.({
              title: m.title,
              quote: m.summary || m.detail || m.subtitle || m.title,
              tags: ['里程碑'],
            });
            if (r?.ok && typeof onToast === 'function') onToast(`已珍藏里程碑「${m.title}」`);
          },
        }),
      );
    }
  }
}
