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
import { resolveCountyBuiltinPortrait } from '../core/county_portrait_pool.js';
import { resolveAncientBuiltinPortrait, isBuiltinCard } from '../core/card_profiles.js';
import { getDiaryBackdropUrl } from '../core/county_scene_pool.js';
import {
  PHYSIOLOGY_VISUAL_SLOTS,
  buildPhysiologyDynamicSvg,
  buildPhysiologyImagePrompt,
  loadPhysiologyCloudUrls,
  resolveActorPhysiologyVisuals,
  saveActorPhysiologyUrl,
  savePhysiologyCloudUrls,
} from '../core/physiology_visuals.js';
import { renderDecoupledShellHeader, renderMilestoneCard } from './wanxiang_shells.js';
import { closeDossierModal, isDossierModalOpen, openDossierModal } from './dossier_modal.js';
import { closePrivateVisitModal, isPrivateVisitModalOpen, openPrivateVisitModal } from './private_visit_modal.js';
import { closeRelationGraphModal, isRelationGraphModalOpen, openRelationGraphModal } from './relation_graph_modal.js';
import { openImageLightbox } from './image_lightbox.js';
import { fillActiveComposer } from './composer_bridge.js';
import { enhanceImageEl } from './modal_a11y.js';
import { buildUniversalPhoneContext } from './phone_universal_apps.js';
import { discoverCardPortraits } from '../core/universal_portrait_discoverer.js';
import { domains as UNIVERSAL_DOMAINS } from '../core/universal_var_bridge.js';

function closeAllCharacterFloats() {
  closeDossierModal();
  closePrivateVisitModal();
  closeRelationGraphModal();
}

let activeActorId = '';
let activeDrawerTab = 'contrast'; // 'contrast' | 'emotion' | 'interact'
let beyondMode = false;
let activeDiaryMode = 'realistic'; // 'realistic' | 'unleashed'
const thoughtCache = new Map();
const diaryCache = new Map();
const heroStyleCursor = new Map();
const heroOverrideUrl = new Map();

async function compressSlotUpload(blob) {
  if (!blob || !blob.size) throw new Error('图片为空');
  const img = new Image();
  const url = URL.createObjectURL(blob);
  try {
    img.src = url;
    try { await img.decode(); } catch { throw new Error('图片无法解码'); }
    const maxEdge = 960;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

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
    else if (k === 'dataset' && v && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) {
        if (dv !== null && dv !== undefined) node.dataset[dk] = String(dv);
      }
    } else if (k.startsWith('on') && typeof v === 'function') {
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

function resolvePortraitUrlFromGallery(actor, gallery = [], studioPortraitMap = null, cardId = '') {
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
  if (hit?.imageUrl || hit?.dataUrl || hit?.url) return hit.imageUrl || hit.dataUrl || hit.url;
  if (cardId === 'jinhe.modern.county' && actor?.name) {
    const builtinUrl = resolveCountyBuiltinPortrait(actor.name);
    if (builtinUrl) return builtinUrl;
  } else if (cardId === 'jinhe.ancient.family' && actor?.name) {
    const ancientUrl = resolveAncientBuiltinPortrait(actor.name);
    if (ancientUrl) return ancientUrl;
  }
  return '';
}

function draftPromptIntoHostInput(promptText, onToast, toastMsg) {
  return fillActiveComposer(promptText, {
    append: true,
    focus: true,
    onToast,
    toastMsg: toastMsg || '已拟入酒馆输入框',
  });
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
  const diaryActorKey = `${snap.meta.cardId}:${snap.meta.chatKey || ''}:${snap.meta.branchKey || ''}:${actor.actorId}`;
  const cachedDiary = diaryCache.get(diaryActorKey) || null;
  const basePortraitUrl = resolvePortraitUrlFromGallery(actor, gallery, studioPortraitMap, snap?.meta?.cardId);
  const portraitUrl = heroOverrideUrl.get(diaryActorKey) || basePortraitUrl;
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
      const mUrl = resolvePortraitUrlFromGallery(member, gallery, studioPortraitMap, snap?.meta?.cardId);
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
      className: 'jh-hero-tool-chip',
      text: '🎲 换造型',
      title: '从该角色的图包与本地图库中切换不同造型立绘',
      onClick: () => {
        const packRes = api?.media?.queryPack?.({ character: actor.name, limit: 80 });
        const packUrls = packRes?.ok && Array.isArray(packRes.data)
          ? packRes.data.map((it) => it?.url).filter(Boolean)
          : [];
        const galUrls = (Array.isArray(gallery) ? gallery : [])
          .filter((g) => g?.subjectName === actor.name && g?.imageUrl)
          .map((g) => g.imageUrl);
        const pool = [...new Set([basePortraitUrl, ...galUrls, ...packUrls].filter(Boolean))];
        if (pool.length <= 1) {
          onToast?.('该角色当前仅有 1 张立绘，可点「🎨 立绘」上传或生成更多造型');
          return;
        }
        const curIdx = (heroStyleCursor.get(diaryActorKey) || 0) + 1;
        heroStyleCursor.set(diaryActorKey, curIdx);
        heroOverrideUrl.set(diaryActorKey, pool[curIdx % pool.length]);
        onToast?.(`已为「${actor.name}」切换造型（${(curIdx % pool.length) + 1} / ${pool.length}）`);
        if (typeof onLocalRefresh === 'function') onLocalRefresh();
      },
    }),
  );
  const livePaintBtn = el('button', {
    type: 'button',
    className: 'jh-hero-tool-chip',
    text: '✨ 现画此刻',
    title: '结合角色固定 DNA、当前地点与眼下情绪现场生成一张新立绘（自动存本地图库）',
    onClick: async () => {
      livePaintBtn.disabled = true;
      livePaintBtn.textContent = '绘制中…';
      try {
        const sceneDesc = [
          snap?.meta?.placeName ? `location: ${snap.meta.placeName}` : '',
          p.outfit ? `wearing: ${p.outfit}` : '',
          p.emotion ? `expression: ${p.emotion}` : '',
          p.currentStatus ? `action: ${p.currentStatus}` : '',
        ].filter(Boolean).join(', ');
        const res = await api?.wanxiang?.generateMomentCg?.({
          actorKey: actor.actorId,
          actorName: actor.name,
          scenePrompt: sceneDesc,
          theme: 'allure',
          aspect: 'portrait',
        });
        const newUrl = res?.ok ? res.data?.portrait?.imageUrl || res.data?.imageUrl || '' : '';
        if (newUrl) {
          heroOverrideUrl.set(diaryActorKey, newUrl);
          onToast?.(`已为「${actor.name}」现画此刻立绘并存入本地图库`);
          if (typeof onLocalRefresh === 'function') onLocalRefresh();
        } else {
          onToast?.(res?.error?.message || '请先在「典藏 → 系统与工坊」配置生图渠道后即可一键现画');
        }
      } finally {
        livePaintBtn.disabled = false;
        livePaintBtn.textContent = '✨ 现画此刻';
      }
    },
  });
  switcherBubbles.push(livePaintBtn);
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

  // 私记按钮（直接翻开/新写 300-500 字持久化私密日记）
  async function writeNewDiary(btnRef) {
    if (btnRef) {
      btnRef.disabled = true;
      btnRef.textContent = '写日记中…';
    }
    try {
      const prevEntries = Array.isArray(cachedDiary?.entries) ? cachedDiary.entries : [];
      const nextVar = prevEntries.length + 1;
      const resp = await api?.wanxiang?.probeActorInner?.({
        actorName: actor.name,
        actorId: actor.actorId,
        mode: 'diary',
        diaryMode: activeDiaryMode,
        identity: p.identity || '',
        currentStatus: p.currentStatus || '',
        relationLabel: emotionStatusText,
        era: snap.meta.era,
        variant: nextVar,
      });
      if (resp?.ok && resp.data) {
        const entries = Array.isArray(resp.data.entries) && resp.data.entries.length > 0
          ? resp.data.entries
          : [{ ...resp.data, id: resp.data.id || `diary_${Date.now()}` }, ...prevEntries];
        diaryCache.set(diaryActorKey, { entries, selectedIndex: 0, loaded: true });
        activeDrawerTab = 'emotion';
        api?.sound?.play?.('page');
        if (typeof onToast === 'function') {
          onToast(`已写下「${actor.name}」的第 ${entries.length} 篇${labels.diary}（${String(resp.data.diary || '').length} 字 · 已永久保存）`);
        }
        if (typeof onLocalRefresh === 'function') onLocalRefresh();
      }
    } finally {
      if (btnRef) {
        btnRef.disabled = false;
        btnRef.textContent = `📓 ${labels.diary}`;
      }
    }
  }

  const diaryBtn = el('button', {
    type: 'button',
    className: 'jh-hero-act-btn',
    text: `📓 ${labels.diary}`,
    onClick: () => writeNewDiary(diaryBtn),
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
      ? el('img', { className: 'jh-hero-bg-blur', src: portraitUrl, alt: '', 'aria-hidden': 'true', loading: 'lazy' })
      : null,
    portraitUrl
      ? enhanceImageEl(el('img', {
          className: 'jh-hero-bg-img',
          src: portraitUrl,
          alt: actor.name,
          loading: 'lazy',
          title: '点击查看大图',
          onClick: () => {
            openImageLightbox({
              items: [{ floorId: 1, imageUrl: portraitUrl, caption: `${actor.name} · 人物立绘` }],
              startIndex: 0,
            });
          },
        }), { fallbackText: `${actor.name}立绘加载失败` })
      : el('div', { className: 'jh-hero-silhouette' }, [
          el('span', { className: 'jh-hero-sigil', text: String(actor.name || '?').slice(0, 1) }),
          el('button', {
            type: 'button',
            className: 'jh-hero-gen-cta',
            text: '🎨 点此生成或上传立绘',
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

  // ── 4. 三合一深度交互切换卡：衣下反差 | 午夜私密日记本 | 换装与送礼私约 ──
  const diaryCount = Array.isArray(cachedDiary?.entries) ? cachedDiary.entries.length : 0;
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
      text: `🔒 ${labels.diary}${diaryCount > 0 ? `（${diaryCount}篇）` : ''}`,
      onClick: () => {
        activeDrawerTab = 'emotion';
        if (typeof onLocalRefresh === 'function') onLocalRefresh();
      },
    }),
    el('button', {
      type: 'button',
      className: `jh-contrast-tab ${activeDrawerTab === 'interact' ? 'is-active' : ''}`,
      text: '👗 换装 · 🎁 送礼私约',
      onClick: () => {
        activeDrawerTab = 'interact';
        if (typeof onLocalRefresh === 'function') onLocalRefresh();
      },
    }),
  ]);

  const drawerBody = el('div', { className: 'jh-contrast-body' });
  if (activeDrawerTab === 'contrast') {
    drawerBody.appendChild(
      el('div', { className: 'jh-contrast-grid' }, [
        el('div', { className: 'jh-contrast-pane' }, [
          el('div', { className: 'jh-contrast-tag', text: p.styleName ? `示人衣容 · ${p.styleName}` : '示人衣容' }),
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
              const postureLine = p.physiology?.posture ? `\n此刻姿势：${p.physiology.posture}` : '';
              return p.bodyState ? `${baseInner}${postureLine}\n此刻体感：${p.bodyState}` : `${baseInner}${postureLine}`;
            })(),
          }),
        ]),
      ]),
    );
    // 6.1 细化档案（方言、日常作息、身材纹身、敏感带/性癖XP、性格反差与互动风格——有值即显）
    const profileRows = [];
    const baseTags = [
      p.dialectLabel ? `方言：${p.dialectLabel}` : '',
      p.archetype ? `人设：${p.archetype}` : '',
      p.bodyProfile?.figureSummary || p.bodyProfile?.figure || '',
    ].filter(Boolean);
    if (baseTags.length) profileRows.push(['底色', baseTags.join(' · ')]);
    if (p.dailyLife) {
      const workBits = [
        p.dailyLife.work,
        p.dailyLife.income ? `收入 ${p.dailyLife.income}` : '',
        p.dailyLife.routine,
        p.dailyLife.availability ? `常出没：${p.dailyLife.availability}` : '',
      ].filter(Boolean);
      if (workBits.length) profileRows.push(['日常', workBits.join(' · ')]);
    }
    if (p.bodyProfile) {
      const bpBits = [
        p.bodyProfile.tattooPiercing ? `纹身/穿孔：${p.bodyProfile.tattooPiercing}` : '',
        p.bodyProfile.sexExp ? `经历：${p.bodyProfile.sexExp}` : '',
        p.bodyProfile.fertilityState ? `体质：${p.bodyProfile.fertilityState}` : '',
      ].filter(Boolean);
      if (bpBits.length) profileRows.push(['体貌', bpBits.join(' · ')]);
    }
    if (Array.isArray(p.bodyTags) && p.bodyTags.length) {
      profileRows.push(['标签', p.bodyTags.join(' / ')]);
    }
    if (p.personalityContrast) profileRows.push(['反差', p.personalityContrast]);
    if (p.interactionStyle) profileRows.push(['互动', p.interactionStyle]);
    if (p.physiology?.sensitivityTags?.length) {
      profileRows.push(['敏感带', p.physiology.sensitivityTags.join('、')]);
    }
    if (p.physiology?.fetishXp) profileRows.push(['性癖XP', p.physiology.fetishXp]);
    if (profileRows.length > 0) {
      drawerBody.appendChild(
        el(
          'div',
          { className: 'jh-wx-v61-dossier', style: 'margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.035);border:1px solid rgba(255,255,255,0.08);display:flex;flex-direction:column;gap:4px;' },
          profileRows.map(([k, v]) =>
            el('div', { className: 'jh-fact-line' }, [
              el('span', { className: 'jh-fact-k', text: k }),
              el('span', { className: 'jh-fact-v', text: v }),
            ]),
          ),
        ),
      );
    }
  } else if (activeDrawerTab === 'interact') {
    // ── 换装预设直达 + 县城送礼与私约互动栏 ──
    const quickOutfits = [
      { id: 'outfit_daily', label: '日常常服', tag: '日常', desc: '清爽合体的日常便装' },
      { id: 'outfit_spicy', label: '夜店辣妹', tag: '夜店辣妹', desc: '紧身辣妹装配黑丝高跟' },
      { id: 'outfit_lounge', label: '纯欲居家睡衣', tag: '居家', desc: '软糯轻薄的吊带居家睡衣' },
      { id: 'outfit_jk', label: 'JK / 百褶裙', tag: 'JK', desc: '短款上衣配百褶超短裙与丝袜' },
      { id: 'outfit_ol', label: 'OL 秘书风', tag: 'OL', desc: '修身白衬衫配包臀裙与黑丝' },
    ];
    drawerBody.appendChild(
      el('div', { className: 'jh-wx-interact-box' }, [
        el('div', { className: 'jh-wx-interact-head', text: `👗 快捷换装互动（点击直接拟入换装行动，或匹配「${actor.name}」对应造型图）` }),
        el(
          'div',
          { className: 'jh-row-actions' },
          quickOutfits.map((of) =>
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: of.label,
              onClick: () => {
                const packHit = api?.media?.pickPortrait?.({ character: actor.name, tags: [of.tag], kind: 'sfw' });
                if (packHit?.ok && packHit.data?.url) {
                  heroOverrideUrl.set(diaryActorKey, packHit.data.url);
                }
                draftPromptIntoHostInput(
                  `我挑了一套「${of.label}」（${of.desc}）递给${actor.name}，笑着凑近耳边说想看她单独换上给我瞧瞧。`,
                  onToast,
                  `已切「${of.label}」造型并拟入换装互动到输入框`,
                );
                if (typeof onLocalRefresh === 'function') onLocalRefresh();
              },
            }),
          ),
        ),
        el('div', { className: 'jh-wx-interact-head', style: 'margin-top:10px;', text: '🎁 送礼与私约（直连本局真实剧情，点击填入输入框）' }),
        el('div', { className: 'jh-row-actions' }, [
          ...[
            { label: '🧋 递冰杨枝甘露 ¥28', text: `我顺手买了杯冰镇杨枝甘露插好吸管递给${actor.name}，指尖擦过她手背：“看你忙半天了，润润嗓子。”` },
            { label: '💄 送大牌口红 ¥260', text: `我从兜里摸出刚买的专柜热门色号口红塞进${actor.name}掌心：“路过专柜觉得这颜色衬你，收着，不许跟我客气。”` },
            { label: '🧦 暗纹黑丝礼盒 ¥188', text: `我压低声音把一个包装精致的暗纹黑丝礼盒塞到${actor.name}手里，眼神从她腿线扫过：“今晚回家试试，专门给你挑的。”` },
            { label: '🎱 约去二楼静谧包厢', text: `我轻轻碰了碰${actor.name}的手腕，低声约她：“这儿人太杂，跟我上二楼安静包厢待会儿，我有私话想单独跟你说。”` },
            { label: '🌃 邀去云顶江景夜约', text: `我凑近${actor.name}耳畔压低嗓音：“今晚下班别回那破合租屋了，我订了云顶江景套房，带你吹吹江风喝两杯。”` },
          ].map((act) =>
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: act.label,
              onClick: () => draftPromptIntoHostInput(act.text, onToast, `已将「${act.label}」拟入输入框`),
            }),
          ),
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

    const diaryEntries = Array.isArray(cachedDiary?.entries) ? cachedDiary.entries : [];
    const selDiaryIdx = Math.max(0, Math.min(diaryEntries.length - 1, Number(cachedDiary?.selectedIndex) || 0));
    const curDiary = diaryEntries[selDiaryIdx] || null;

    // 顶部日记控制条（双模式 + 期数目录 + 写新篇）
    const diaryModeSel = el('select', {
      className: 'jh-select',
      style: 'max-width:150px;min-height:28px;font-size:12px;',
      'aria-label': '选择午夜日记模式',
      onChange: () => {
        activeDiaryMode = diaryModeSel.value || 'realistic';
      },
    }, [
      el('option', { value: 'realistic', text: '📖 写实倾诉模式', selected: activeDiaryMode === 'realistic' }),
      el('option', { value: 'unleashed', text: '🔥 深夜放飞模式', selected: activeDiaryMode === 'unleashed' }),
    ]);

    const diaryPicker = diaryEntries.length > 0
      ? el('select', {
          className: 'jh-select',
          style: 'max-width:185px;min-height:28px;font-size:12px;',
          'aria-label': '翻阅往期日记',
          onChange: () => {
            const nextIdx = Math.max(0, Number(diaryPicker.value) || 0);
            diaryCache.set(diaryActorKey, { entries: diaryEntries, selectedIndex: nextIdx, loaded: true });
            if (typeof onLocalRefresh === 'function') onLocalRefresh();
          },
        }, diaryEntries.map((d, i) =>
          el('option', {
            value: String(i),
            text: `第 ${diaryEntries.length - i} 篇 · ${(d.dateLabel || d.title || '深夜').slice(0, 14)}`,
            selected: i === selDiaryIdx,
          }),
        ))
      : null;

    const writeDiaryInlineBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-primary',
      text: '✍ 写一篇新日记',
      onClick: () => writeNewDiary(writeDiaryInlineBtn),
    });

    drawerBody.appendChild(
      el('div', { className: 'jh-row-actions', style: 'margin: 6px 0 8px;' }, [
        diaryModeSel,
        diaryPicker,
        writeDiaryInlineBtn,
      ]),
    );

    if (curDiary?.diary) {
      const charCount = String(curDiary.diary).replace(/\s+/g, '').length;
      const paragraphs = String(curDiary.diary).split(/\n+/).map((s) => s.trim()).filter(Boolean);
      const diaryPhotoUrl = curDiary.imageUrl || getDiaryBackdropUrl();
      const paintDiaryBtn = el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        text: curDiary.imageUrl ? '🔄 重画日记配图' : '🎨 为这篇日记现画配图',
        onClick: async () => {
          paintDiaryBtn.disabled = true;
          paintDiaryBtn.textContent = '绘制配图中…';
          try {
            const cgRes = await api?.wanxiang?.generateMomentCg?.({
              actorKey: actor.actorId,
              actorName: actor.name,
              scenePrompt: `late night cozy bedroom lamp light, private diary mood, ${String(curDiary.diary).slice(0, 160)}`,
              theme: 'allure',
              aspect: 'landscape',
              allowNsfwTheme: curDiary.diaryMode === 'unleashed',
            });
            const url = cgRes?.ok ? cgRes.data?.portrait?.imageUrl || cgRes.data?.imageUrl || '' : '';
            if (url) {
              const up = await api?.wanxiang?.attachDiaryImage?.({
                actorId: actor.actorId,
                actorName: actor.name,
                diaryId: curDiary.id,
                imageUrl: url,
              });
              const updatedEntries = up?.ok && Array.isArray(up.data?.entries) ? up.data.entries : diaryEntries;
              diaryCache.set(diaryActorKey, { entries: updatedEntries, selectedIndex: selDiaryIdx, loaded: true });
              onToast?.('已为这篇日记生成专属私房配图并永久保存');
              if (typeof onLocalRefresh === 'function') onLocalRefresh();
            } else {
              onToast?.(cgRes?.error?.message || '请先在「系统与工坊」配置生图渠道后即可一键画日记配图');
            }
          } finally {
            paintDiaryBtn.disabled = false;
            paintDiaryBtn.textContent = curDiary.imageUrl ? '🔄 重画日记配图' : '🎨 为这篇日记现画配图';
          }
        },
      });
      drawerBody.appendChild(
        el('article', { className: 'jh-diary-card jh-diary-book' }, [
          el('div', { className: 'jh-row-between' }, [
            el('div', {
              className: 'jh-diary-title',
              text: `🔒 ${curDiary.title || `${actor.name}的${labels.diary}`} · ${curDiary.dateLabel || ''}`,
            }),
            el('div', { className: 'jh-row-actions' }, [
              el('span', {
                className: 'jh-muted',
                text: `${charCount} 字 · ${curDiary.diaryMode === 'unleashed' ? '放飞版' : '写实版'}`,
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn-inline-fav',
                text: '★ 珍藏',
                onClick: async () => {
                  const res = await api?.journal?.addMoment?.({
                    title: curDiary.title || `${actor.name} · ${labels.diary}`,
                    quote: String(curDiary.diary).slice(0, 520),
                    actorName: actor.name,
                    tags: ['午夜私记', snap.meta.placeName || '金河'],
                  });
                  if (res?.ok && typeof onToast === 'function') {
                    onToast(`已将「${actor.name}」的私密日记收入留痕手账`);
                  }
                },
              }),
              curDiary.id
                ? el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs',
                    text: '🗑',
                    title: '删除这篇日记',
                    onClick: async () => {
                      const del = await api?.wanxiang?.deleteActorDiary?.({
                        actorId: actor.actorId,
                        actorName: actor.name,
                        diaryId: curDiary.id,
                      });
                      const nextEntries = del?.ok && Array.isArray(del.data?.entries) ? del.data.entries : [];
                      diaryCache.set(diaryActorKey, { entries: nextEntries, selectedIndex: 0, loaded: true });
                      onToast?.('已删除该篇日记');
                      if (typeof onLocalRefresh === 'function') onLocalRefresh();
                    },
                  })
                : null,
            ]),
          ]),
          diaryPhotoUrl
            ? el('div', { className: 'jh-diary-polaroid' }, [
                el('img', {
                  src: diaryPhotoUrl,
                  alt: `${actor.name} 午夜日记配图`,
                  className: 'jh-diary-polaroid-img',
                  onClick: () => openImageLightbox({ items: [{ floorId: 1, imageUrl: diaryPhotoUrl, caption: `${actor.name} · ${curDiary.title || labels.diary}` }], startIndex: 0 }),
                }),
              ])
            : null,
          el(
            'div',
            { className: 'jh-diary-text' },
            paragraphs.map((para) => el('p', { style: 'margin: 0 0 10px; line-height: 1.88; text-indent: 2em;', text: para })),
          ),
          curDiary.vibe
            ? el('div', { className: 'jh-muted', style: 'margin-top: 6px; font-style: italic;', text: `✦ 落笔神态：${curDiary.vibe}` })
            : null,
          el('div', { className: 'jh-row-actions', style: 'margin-top: 10px;' }, [
            paintDiaryBtn,
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: '💬 拿这篇心事去试探她',
              onClick: () => {
                const snippet = String(curDiary.diary).replace(/\s+/g, ' ').slice(0, 48);
                draftPromptIntoHostInput(
                  `我状似无意地凑近${actor.name}，嘴角勾着一点玩味的笑，低声试探她藏在心底的那点真实念头（“你昨晚锁门之后，脑子里是不是一直在回味刚才那回事？”）——眼神牢牢锁住她瞬间的表情变化。`,
                  onToast,
                  `已将试探话术拟入主线输入框（呼应：${snippet.slice(0, 18)}…）`,
                );
              },
            }),
          ]),
        ]),
      );
    } else {
      drawerBody.appendChild(
        el('div', { className: 'jh-muted', text: `点上方「✍ 写一篇新日记」或「📓 ${labels.diary}」，翻开 TA 深夜锁门写给自己看的 300~500 字绝密日记（自动永久保存）。` }),
      );
    }
  }

  // 名器 / 胸型 / 宫腔代谢视觉三连卡（支持 R2/Cloud 图床 + 本机上传 + 一键现画 + 贴身互动指令）
  let physPanel = null;
  if (p.physiology && typeof p.physiology === 'object') {
    const pv = resolveActorPhysiologyVisuals(actor);
    const actorPhysKey = String(actor.actorId || actor.name || '').trim();
    const makeVisualCard = (kind, item, extraLine = '') => {
      const fill = el('span', { className: 'jh-phys-bar-fill' });
      if (fill.style) fill.style.width = `${Math.max(0, Math.min(100, Number(item.percent ?? item.fillRate ?? 0) || 0))}%`;
      if (kind === 'bust' || item.textOnly) {
        return el('div', { className: `jh-phys-tile is-${item.tone || 'default'} is-text-only` }, [
          el('div', { className: 'jh-phys-tile-head' }, [
            el('span', { className: 'jh-phys-tile-title', text: item.title }),
            el('span', { className: 'jh-phys-tile-slot', text: '纯文档案' }),
          ]),
          el('div', { className: 'jh-phys-tile-val', text: item.label }),
          el('div', { className: 'jh-phys-bar' }, [fill]),
          item.figureSummary
            ? el('div', { className: 'jh-phys-tile-sub', text: item.figureSummary })
            : extraLine
              ? el('div', { className: 'jh-phys-tile-sub', text: extraLine })
              : null,
        ]);
      }
      const dynamicSvg = !item.imageUrl && !item.hiddenByUser ? buildPhysiologyDynamicSvg(kind, item) : null;
      const imgWrap = item.imageUrl
        ? el('div', { className: 'jh-phys-img-wrap' }, [
            el('img', {
              className: 'jh-phys-img',
              src: item.imageUrl,
              alt: item.label,
              loading: 'lazy',
              decoding: 'async',
              style: 'cursor:zoom-in;',
              onClick: () => openImageLightbox({ items: [{ floorId: 1, imageUrl: item.imageUrl, caption: `${actor.name} · ${item.title} · ${item.label}` }], startIndex: 0 }),
              onError: (ev) => {
                if (ev?.target?.parentNode) ev.target.parentNode.hidden = true;
              },
            }),
          ])
        : dynamicSvg
          ? el('div', { className: 'jh-phys-img-wrap is-svg' }, [dynamicSvg])
          : el('div', {
              className: 'jh-phys-img-wrap is-empty',
              style: 'display:flex;align-items:center;justify-content:center;min-height:92px;color:rgba(255,255,255,0.55);font-size:12px;',
              text: '已清空图片（可点下方「现画」或「传图」）',
            });

      const slotFileInput = el('input', {
        type: 'file',
        accept: 'image/png,image/jpeg,image/webp,image/gif,image/avif',
        style: 'display:none;',
      });
      slotFileInput.addEventListener('change', async () => {
        const f = slotFileInput.files?.[0];
        slotFileInput.value = '';
        if (!f) return;
        try {
          const dataUrl = await compressSlotUpload(f);
          saveActorPhysiologyUrl(actorPhysKey, item.slotKey, dataUrl);
          onToast?.(`已将本机图片绑定给「${actor.name} · ${item.title}」（独立存本地，不与其他角色串图）`);
          if (typeof onLocalRefresh === 'function') onLocalRefresh();
        } catch (err) {
          onToast?.(err?.message || '上传失败');
        }
      });

      const customPromptBox = el('div', {
        className: 'jh-phys-custom-prompt',
        hidden: true,
        style: 'margin-top:6px;display:flex;flex-direction:column;gap:5px;',
      });
      const promptInput = el('textarea', {
        className: 'jh-input',
        rows: '2',
        placeholder: '输入你想生成的画面描述（支持中英文）…',
        style: 'font-size:11.5px;width:100%;box-sizing:border-box;',
      });
      promptInput.value = buildPhysiologyImagePrompt(actor, kind, item);

      const runGenerate = async (triggerBtn, scenePromptText) => {
        triggerBtn.disabled = true;
        const oldTxt = triggerBtn.textContent;
        triggerBtn.textContent = '绘制中…';
        try {
          const res = await api?.wanxiang?.generateMomentCg?.({
            actorKey: actor.actorId,
            actorName: actor.name,
            scenePrompt: String(scenePromptText || '').trim() || buildPhysiologyImagePrompt(actor, kind, item),
            theme: kind === 'bust' ? 'allure' : 'nsfw',
            aspect: 'landscape',
            allowNsfwTheme: kind !== 'bust',
          });
          const url = res?.ok ? res.data?.portrait?.imageUrl || res.data?.imageUrl || '' : '';
          if (url) {
            saveActorPhysiologyUrl(actorPhysKey, item.slotKey, url);
            customPromptBox.hidden = true;
            onToast?.(`已为「${actor.name} · ${item.title}」专属生成新图并保存`);
            if (typeof onLocalRefresh === 'function') onLocalRefresh();
          } else {
            onToast?.(res?.error?.message || '请先在「系统与工坊」配置生图渠道，或点「传图」直接上传本地图');
          }
        } finally {
          triggerBtn.disabled = false;
          triggerBtn.textContent = oldTxt;
        }
      };

      const runCustomGenBtn = el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-primary',
        text: '按此词生成',
        onClick: () => runGenerate(runCustomGenBtn, promptInput.value),
      });
      customPromptBox.appendChild(promptInput);
      customPromptBox.appendChild(
        el('div', { className: 'jh-row-actions' }, [
          runCustomGenBtn,
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '收起',
            onClick: () => { customPromptBox.hidden = true; },
          }),
        ]),
      );

      const genSlotBtn = el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        text: '现画',
        title: `调用你已配置的生图渠道为「${actor.name} · ${item.title}」专属生成图片`,
        onClick: () => runGenerate(genSlotBtn, buildPhysiologyImagePrompt(actor, kind, item)),
      });

      const badgeText = item.hiddenByUser
        ? '已清空'
        : item.isActorCustom
          ? '角色专属'
          : item.imageUrl
            ? (item.isBuiltinVisual ? '精绘插画' : '自定义图')
            : '待配图';

      return el('div', { className: `jh-phys-tile is-${item.tone || 'default'}` }, [
        el('div', { className: 'jh-phys-tile-head' }, [
          el('span', { className: 'jh-phys-tile-title', text: item.title }),
          el('span', { className: 'jh-phys-tile-slot', text: badgeText }),
        ]),
        imgWrap,
        el('div', { className: 'jh-phys-tile-val', text: item.label }),
        el('div', { className: 'jh-phys-bar' }, [fill]),
        extraLine ? el('div', { className: 'jh-phys-tile-sub', text: extraLine }) : null,
        el('div', { className: 'jh-row-actions', style: 'margin-top:6px;' }, [
          slotFileInput,
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '传图',
            onClick: () => slotFileInput.click(),
          }),
          genSlotBtn,
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '改词画',
            title: '自定义生图提示词，按你的想法现画这张状态图',
            onClick: () => { customPromptBox.hidden = !customPromptBox.hidden; },
          }),
          item.isActorCustom
            ? el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                text: '恢复默认',
                onClick: () => {
                  saveActorPhysiologyUrl(actorPhysKey, item.slotKey, '');
                  onToast?.(`已恢复「${actor.name} · ${item.title}」默认精绘插画`);
                  if (typeof onLocalRefresh === 'function') onLocalRefresh();
                },
              })
            : el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                text: '去图',
                title: '隐藏这张默认图，只保留数值与自定义生成',
                onClick: () => {
                  saveActorPhysiologyUrl(actorPhysKey, item.slotKey, '__NONE__');
                  onToast?.(`已清空「${actor.name} · ${item.title}」显示图`);
                  if (typeof onLocalRefresh === 'function') onLocalRefresh();
                },
              }),
        ]),
        customPromptBox,
      ]);
    };

    const cloudEditor = el('div', { className: 'jh-phys-cloud-editor', hidden: true });
    const renderCloudEditor = () => {
      const curMap = loadPhysiologyCloudUrls();
      cloudEditor.textContent = '';
      cloudEditor.appendChild(
        el('div', {
          className: 'jh-muted',
          text: '将你上传到 Cloud 图床的 HTTPS 图片链接粘贴到对应槽位并保存，角色档案会按实时状态自动切换图片（留空则使用内置视觉刻度）。',
        }),
      );
      const inputs = new Map();
      for (const slot of PHYSIOLOGY_VISUAL_SLOTS) {
        const inp = el('input', {
          type: 'url',
          className: 'jh-input jh-phys-url-input',
          value: curMap[slot.key] || '',
          placeholder: `https://... （${slot.desc}）`,
        });
        inputs.set(slot.key, inp);
        cloudEditor.appendChild(
          el('label', { className: 'jh-phys-slot-row' }, [
            el('span', { className: 'jh-phys-slot-lbl', text: `${slot.group} · ${slot.label}` }),
            inp,
          ]),
        );
      }
      cloudEditor.appendChild(
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '保存 Cloud 图床映射',
            onClick: () => {
              const next = {};
              for (const [k, inp] of inputs.entries()) {
                if (inp.value && inp.value.trim()) next[k] = inp.value.trim();
              }
              savePhysiologyCloudUrls(next);
              cloudEditor.hidden = true;
              toast?.('已保存名器/胸型/宫腔 Cloud 图床链接，下次展开自动生效');
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '收起',
            onClick: () => {
              cloudEditor.hidden = true;
            },
          }),
        ]),
      );
    };

    const wombExtra = `${pv.womb.cycleStage}${pv.womb.conceptionChance > 0 ? ` · 受孕 ${pv.womb.conceptionChance}%` : ''}${pv.womb.digestionHours > 0 ? ` · 约 ${pv.womb.digestionHours}h 代谢清空` : ''}`;
    physPanel = el('div', { className: 'jh-phys-panel' }, [
      el('div', { className: 'jh-phys-head' }, [
        el('span', { className: 'jh-phys-head-title', text: '生理与体态实时视图（本地脚本自动代谢）' }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: 'Cloud 图床槽位',
          onClick: () => {
            if (cloudEditor.hidden) renderCloudEditor();
            cloudEditor.hidden = !cloudEditor.hidden;
          },
        }),
      ]),
      el('div', { className: 'jh-phys-grid' }, [
        makeVisualCard('meiki', pv.meiki),
        makeVisualCard('womb', pv.womb, wombExtra),
        makeVisualCard('bust', pv.bust),
      ]),
      (() => {
        const ph = p.physiology || {};
        const detailLines = [];
        const titleBits = [
          ph.meikiName ? `名器：${ph.meikiName}` : '',
          ph.meikiGrade ? `品级：${ph.meikiGrade}` : '',
          ph.tightness !== null && ph.tightness !== undefined ? `紧致 ${ph.tightness}` : '',
          ph.suction !== null && ph.suction !== undefined ? `吸附 ${ph.suction}` : '',
          ph.wetness > 0 ? `湿润 ${ph.wetness}%` : '',
        ].filter(Boolean);
        if (titleBits.length) detailLines.push(['名器参数', titleBits.join(' · ')]);
        const traitBits = [
          ph.outerShape ? `外形：${ph.outerShape}` : '',
          ph.innerTexture ? `内壁：${ph.innerTexture}` : '',
          ph.climaxReflex ? `高潮反应：${ph.climaxReflex}` : '',
          ph.cervixTrait ? `宫口：${ph.cervixTrait}` : '',
        ].filter(Boolean);
        if (traitBits.length) detailLines.push(['构造特质', traitBits.join(' ｜ ')]);
        if (Array.isArray(ph.perkTags) && ph.perkTags.length) {
          detailLines.push(['名器词条', ph.perkTags.join(' · ')]);
        }
        const wombBits = [
          ph.wombTemp ? `宫温 ${ph.wombTemp}` : '',
          ph.pregnancyState ? `孕态：${ph.pregnancyState}` : '',
          ph.orgasmCount > 0 ? `累计高潮 ${ph.orgasmCount} 次` : '',
          ph.creampieCount > 0 ? `累计内射 ${ph.creampieCount} 次` : '',
        ].filter(Boolean);
        if (wombBits.length) detailLines.push(['宫腔记录', wombBits.join(' · ')]);
        if (!detailLines.length) return null;
        return el(
          'div',
          { className: 'jh-phys-v61-details', style: 'margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);display:flex;flex-direction:column;gap:4px;' },
          detailLines.map(([k, v]) =>
            el('div', { className: 'jh-fact-line' }, [
              el('span', { className: 'jh-fact-k', text: k }),
              el('span', { className: 'jh-fact-v', text: v }),
            ]),
          ),
        );
      })(),
      pv.womb.react ? el('div', { className: 'jh-phys-react', text: `宫腔实时体感：${pv.womb.react}` }) : null,
      el('div', { className: 'jh-row-actions', style: 'margin-top:8px;' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '🚿 带去冲洗清理',
          onClick: () =>
            draftPromptIntoHostInput(
              `我轻抚过${actor.name}微烫的腰侧，柔声带她去浴室用温水慢慢冲洗清理干净，免得她腿软站不稳。`,
              onToast,
              '已将「冲洗清理」动作拟入输入框（执行后将触发本地代谢清排）',
            ),
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '💋 贴耳追问此刻体感',
          onClick: () =>
            draftPromptIntoHostInput(
              `我把掌心轻轻贴在${actor.name}小腹与腰窝上，贴着她发烫的耳垂低声问她此刻身体里到底是什么感觉。`,
              onToast,
              '已将「追问体感」动作拟入输入框',
            ),
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '🔍 检查衣下状态',
          onClick: () =>
            draftPromptIntoHostInput(
              `趁着四下没人注意，我指尖顺着${actor.name}的衣摆边沿轻轻一勾，不动声色地确认她此刻衣下的真实状态。`,
              onToast,
              '已将「检查衣下」动作拟入输入框',
            ),
        }),
      ]),
      cloudEditor,
    ]);
  }

  return el('section', { className: 'jh-hero-shell' }, [
    heroBanner,
    emotionCard,
    thoughtCard,
    physPanel,
    switcherBar,
    drawerBody,
  ]);
}

function renderUniversalNowView(container, { api, sess, onOpenPhone, onToast } = {}) {
  const uctx = buildUniversalPhoneContext({ session: sess });
  if (!uctx.enabled.includes('actors')) return;
  const sel = uctx.fields.selected || {};
  const knownActors = (sel.actors?.[0]?.entries || []).map((a) => ({ key: a.key || a.name, name: a.name }));
  const discovered = !uctx.enabled.includes('portrait') ? { items: [], byName: new Map(), stats: {total:0} } : discoverCardPortraits({
    cardData: uctx.cardData,
    cardName: uctx.cardName,
    avatar: uctx.avatar,
    messages: uctx.messages,
    manualImages: uctx.local.images || {},
    hiddenUrls: uctx.local.hiddenPortraits || [],
    knownActors,
    allowAutoDiscover: uctx.prefs.autoDiscoverPortrait !== false,
    allowCoverFallback: uctx.prefs.allowCoverFallback !== false,
  });

  // 合并「已核实人物」与「卡内自动识别到明确人名的图鉴人物」
  const actorNames = [];
  const seenNames = new Set();
  const pushName = (nm) => {
    const s = String(nm || '').trim();
    if (!s || seenNames.has(s)) return;
    seenNames.add(s);
    actorNames.push(s);
  };
  for (const a of knownActors) pushName(a.name);
  for (const it of discovered.items) {
    if (it.explicitName && !it.isCover) pushName(it.name);
  }
  if (actorNames.length === 0) pushName(uctx.cardName);

  let selectedActor = actorNames.includes(activeActorId) ? activeActorId : actorNames[0];
  activeActorId = selectedActor;
  let portraitIdx = 0;

  import('../core/style_loader.js').then(({ ensureStyleSheet }) => ensureStyleSheet('control_apps')).catch(() => {});

  const root = el('section', { className: 'jh-u8-now-shell jh-dossier-v2' });

  const renderInner = () => {
    root.textContent = '';
    const charPortraits = discovered.byName.get(selectedActor) || discovered.items;
    const totalP = charPortraits.length;
    if (portraitIdx >= totalP) portraitIdx = 0;
    if (portraitIdx < 0) portraitIdx = Math.max(0, totalP - 1);
    const heroItem = charPortraits[portraitIdx] || discovered.coverItem || null;
    const sourceBadge = uctx.floorSnap.hasStructured
      ? '变量实时同步'
      : uctx.floorSnap.hasTextFacts
        ? '状态栏实时同步'
        : '纯文字模式';

    // 1. 电影感立绘主画幅（毛玻璃氛围底图 + 顶部对齐完整立绘 + 行内切换差分 + 浮层人物铭牌）
    const heroStage = el('div', { className: 'jh-dos-hero-card' });
    if (heroItem) {
      const stageBox = el('div', { className: 'jh-dos-stage' });
      const bgImg = el('img', { src: heroItem.url, alt: '', className: 'jh-dos-stage-bg', 'aria-hidden': 'true' });
      const fgImg = el('img', {
        src: heroItem.url,
        alt: `${selectedActor} · ${heroItem.sourceLabel}`,
        className: 'jh-dos-stage-img',
        onClick: () => openImageLightbox(heroItem.url, `${selectedActor} · ${heroItem.sourceLabel}`),
      });
      enhanceImageEl(fgImg, { fallbackText: `${selectedActor}立绘加载中` });

      const topBar = el('div', { className: 'jh-dos-stage-top' }, [
        el('span', { className: 'jh-dos-pill', text: `${uctx.meta.title} · ${sourceBadge}` }),
        el('span', { className: 'jh-dos-pill is-accent', text: totalP > 1 ? `${portraitIdx + 1} / ${totalP} 张差分` : `共 ${discovered.stats.total} 张立绘` }),
      ]);

      const navBtns = [];
      if (totalP > 1) {
        navBtns.push(
          el('button', {
            type: 'button',
            className: 'jh-dos-arrow is-prev',
            text: '‹',
            title: '上一张差分',
            onClick: (e) => { e.stopPropagation(); portraitIdx = (portraitIdx - 1 + totalP) % totalP; renderInner(); },
          }),
          el('button', {
            type: 'button',
            className: 'jh-dos-arrow is-next',
            text: '›',
            title: '下一张差分',
            onClick: (e) => { e.stopPropagation(); portraitIdx = (portraitIdx + 1) % totalP; renderInner(); },
          }),
        );
      }

      const bottomScrim = el('div', { className: 'jh-dos-stage-foot' }, [
        el('div', { className: 'jh-dos-name-block' }, [
          el('div', { className: 'jh-dos-name', text: selectedActor }),
          el('div', { className: 'jh-dos-sub', text: `${uctx.cardName} · ${heroItem.sourceLabel}` }),
        ]),
        el('div', { className: 'jh-dos-stage-btns' }, [
          el('button', {
            type: 'button',
            className: 'jh-dos-chip-btn',
            text: '查看大图',
            onClick: () => openImageLightbox(heroItem.url, `${selectedActor} · ${heroItem.sourceLabel}`),
          }),
          uctx.enabled.includes('portrait') && typeof onOpenPhone === 'function'
            ? el('button', {
                type: 'button',
                className: 'jh-dos-chip-btn is-hot',
                text: `相册 (${discovered.stats.total})`,
                onClick: () => onOpenPhone('u8_portrait'),
              })
            : null,
        ]),
      ]);

      stageBox.append(bgImg, fgImg, topBar, ...navBtns, bottomScrim);
      heroStage.appendChild(stageBox);
    } else {
      heroStage.appendChild(
        el('div', { className: 'jh-dos-head-plain' }, [
          el('div', { className: 'jh-dos-name', text: selectedActor }),
          el('div', { className: 'jh-dos-sub', text: `${uctx.deviceTitle} · ${sourceBadge}` }),
        ]),
      );
    }

    // 人物头像切换条（带真实立绘小头像，一眼认人）
    if (actorNames.length > 1) {
      heroStage.appendChild(
        el(
          'div',
          { className: 'jh-dos-actor-strip' },
          actorNames.slice(0, 16).map((nm) => {
            const thumb = discovered.byName.get(nm)?.[0]?.url || '';
            return el(
              'button',
              {
                type: 'button',
                className: `jh-dos-actor-pill${nm === selectedActor ? ' is-active' : ''}`,
                onClick: () => {
                  selectedActor = nm;
                  activeActorId = nm;
                  portraitIdx = 0;
                  renderInner();
                },
              },
              [
                thumb
                  ? el('img', { src: thumb, alt: '', className: 'jh-dos-actor-ava', loading: 'lazy' })
                  : el('span', { className: 'jh-dos-actor-init', text: nm.slice(0, 1) }),
                el('span', { text: nm }),
              ],
            );
          }),
        ),
      );
    }
    root.appendChild(heroStage);

    // 2. 杂志级「此刻实时状态仪」（地点/时间横幅 + 金币/精力视觉大卡 + 其余属性精致卡片）
    const kpiRows = [];
    const domainIcon = {
      place: '📍', date: '📅', week: '🗓️', day: '🌅', period: '🌗', time: '🕒',
      weather: '🌤️', season: '🍃', money: '💰', relations: '💗', stats: '⚡',
      equipment: '🎒', quests: '📌', inventory: '📦',
    };
    for (const d of ['place', 'date', 'week', 'day', 'period', 'time', 'weather', 'season', 'money', 'relations', 'stats', 'equipment', 'quests', 'inventory']) {
      for (const r of (sel[d] || []).slice(0, 4)) {
        const lbl = ['money', 'stats', 'relations', 'equipment', 'quests', 'inventory'].includes(d)
          ? (r.label || UNIVERSAL_DOMAINS[d] || d)
          : (UNIVERSAL_DOMAINS[d] || r.label || d);
        const val = r.unit ? `${r.value} ${r.unit}` : String(r.value);
        kpiRows.push({ domain: d, icon: domainIcon[d] || '✦', label: lbl, value: val, raw: r.value, path: r.path.join('.') });
      }
    }

    const statusCard = el('div', { className: 'jh-dos-status-card' });
    statusCard.appendChild(
      el('div', { className: 'jh-dos-status-hdr' }, [
        el('div', { className: 'jh-card-title', text: '此刻状态栏（实时同步）', style: 'margin:0;' }),
        el('span', { className: 'jh-dos-sync-dot', text: '● 实时' }),
      ]),
    );

    if (kpiRows.length > 0) {
      const placeRow = kpiRows.find((r) => r.domain === 'place');
      const timeRows = kpiRows.filter((r) => ['date', 'time', 'day', 'week', 'period', 'weather'].includes(r.domain));
      const restRows = kpiRows.filter((r) => r !== placeRow && !timeRows.includes(r));

      if (placeRow || timeRows.length) {
        statusCard.appendChild(
          el('div', { className: 'jh-dos-scene-banner' }, [
            placeRow
              ? el('div', { className: 'jh-dos-place-line' }, [
                  el('span', { className: 'jh-dos-scene-ico', text: '📍' }),
                  el('div', {}, [
                    el('div', { className: 'jh-dos-mini-lbl', text: placeRow.label }),
                    el('div', { className: 'jh-dos-place-val', text: placeRow.value }),
                  ]),
                ])
              : null,
            timeRows.length
              ? el('div', { className: 'jh-dos-time-chips' }, timeRows.map((tr) =>
                  el('span', { className: 'jh-dos-time-chip', text: `${tr.icon} ${tr.label}：${tr.value}` }),
                ))
              : null,
          ]),
        );
      }

      if (restRows.length > 0) {
        const grid = el('div', { className: 'jh-dos-kpi-grid' });
        for (const row of restRows) {
          const isMoney = row.domain === 'money';
          const numMatch = String(row.raw ?? '').match(/^(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?$/);
          const pct = !isMoney && numMatch
            ? Math.max(4, Math.min(100, Math.round((Number(numMatch[1]) / (Number(numMatch[2]) || (Number(numMatch[1]) <= 10 ? 10 : 100))) * 100)))
            : null;
          const tile = el('div', {
            className: `jh-dos-kpi${isMoney ? ' is-gold' : pct !== null ? ' is-gauge' : ''}`,
            title: `来源：${row.path}`,
          }, [
            el('div', { className: 'jh-dos-kpi-top' }, [
              el('span', { className: 'jh-dos-kpi-lbl', text: `${row.icon} ${row.label}` }),
            ]),
            el('div', { className: 'jh-dos-kpi-val', text: row.value }),
          ]);
          if (pct !== null) {
            const bar = el('div', { className: 'jh-dos-bar-fill' });
            bar.style.width = `${pct}%`;
            tile.appendChild(el('div', { className: 'jh-dos-bar' }, [bar]));
          }
          grid.appendChild(tile);
        }
        statusCard.appendChild(grid);
      }

      statusCard.appendChild(
        el('details', { className: 'jh-dos-src-fold' }, [
          el('summary', { text: '查看状态数据来源' }),
          el(
            'div',
            { className: 'jh-dos-src-list' },
            kpiRows.map((row) => el('div', { text: `${row.label} ← ${row.path}` })),
          ),
        ]),
      );
    } else {
      statusCard.appendChild(
        el('div', {
          className: 'jh-muted',
          text: '当前楼层为纯叙事文本（未检测到显式状态栏或变量），随剧情输出时间/地点/状态栏后将自动实时同步。',
        }),
      );
    }
    root.appendChild(statusCard);

    // 3. 底部快捷直达栏（无缝打开手机内微信 / 立绘 / 星探 / 衣橱）
    if (uctx.enabled.includes('device') && typeof onOpenPhone === 'function') {
      root.appendChild(
        el('div', { className: 'jh-dos-action-bar' }, [
          el('button', {
            type: 'button',
            className: 'jh-dos-act-btn is-primary',
            text: `📱 打开${uctx.deviceTitle}`,
            onClick: () => onOpenPhone('home'),
          }),
          uctx.enabled.includes('portrait') ? el('button', {
            type: 'button',
            className: 'jh-dos-act-btn',
            text: `🖼️ 立绘相册 (${discovered.stats.total})`,
            onClick: () => onOpenPhone('u8_portrait'),
          }) : null,
          el('button', {
            type: 'button',
            className: 'jh-dos-act-btn',
            text: '🔎 星探档案',
            onClick: () => onOpenPhone('u8_scout'),
          }),
          el('button', {
            type: 'button',
            className: 'jh-dos-act-btn',
            text: '👗 时尚衣橱',
            onClick: () => onOpenPhone('u8_wardrobe'),
          }),
        ]),
      );
    }
  };

  renderInner();
  container.appendChild(root);
}

export async function renderWanxiangView(
  container,
  { api, compact = false, getSession, onNavigate, onOpenMediaForActor, onOpenPhone, onBeforeOpenDossier, onToast } = {},
) {
  const res = api?.wanxiang?.buildSnapshot ? api.wanxiang.buildSnapshot() : null;
  const snap = res?.ok ? res.data : null;

  const liveSess = typeof getSession === 'function' ? getSession() : null;
  const effectiveCardId = String(liveSess?.cardId || snap?.meta?.cardId || '').trim();
  const isOfficialJinhe = Boolean(effectiveCardId && isBuiltinCard(effectiveCardId));

  if (!isOfficialJinhe) {
    const stCtx = globalThis.SillyTavern?.getContext?.() || null;
    const activeChar = Array.isArray(stCtx?.characters) ? stCtx.characters[stCtx.characterId] : null;
    const thirdPartySess = liveSess?.cardName || liveSess?.avatar
      ? { ...liveSess, cardId: '' }
      : activeChar
        ? {
            cardId: '',
            cardName: activeChar.name || '',
            avatar: activeChar.avatar || '',
            rawChatId: stCtx?.getCurrentChatId?.() || '',
            instanceId: activeChar.avatar || activeChar.name || '',
          }
        : null;
    if (thirdPartySess) {
      renderUniversalNowView(container, { api, sess: thirdPartySess, onOpenPhone, onToast });
      return;
    }
    container.appendChild(
      el('div', { className: 'jh-card jh-empty-card' }, [
        el('div', { className: 'jh-card-title', text: '挑一张角色卡，开启此间光景' }),
        el('div', {
          className: 'jh-muted',
          text: '进入任意角色卡后，这里会实时同步人物立绘、此刻状态栏与本轮动态。',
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
      api?.media?.ensureCardPacks?.({ cardId: snap.meta.cardId })?.catch?.(() => null),
    ]);
    if (gRes?.ok && Array.isArray(gRes.data)) gallery = gRes.data;
    if (sRes?.ok && sRes.data) studioPortraitMap = sRes.data;
  } catch {
    gallery = [];
    studioPortraitMap = null;
  }

  // 1. 沉浸弹窗内去掉重复的时间/现金/地点，只保留清爽的人物切换栏；独立大中枢保留完整时代壳头
  const castList = Array.isArray(snap.cast) ? snap.cast : [];
  if (!activeActorId || !castList.some((a) => a.actorId === activeActorId)) {
    activeActorId = castList[0]?.actorId || '';
  }

  let actorStripHost = null;
  function renderCompactActorStrip() {
    if (!actorStripHost) return;
    actorStripHost.textContent = '';
    actorStripHost.appendChild(el('span', { className: 'jh-wx-actor-strip-lbl', text: `在场人物（${castList.length}）` }));
    for (const member of castList) {
      const mUrl = resolvePortraitUrlFromGallery(member, gallery, studioPortraitMap, snap.meta.cardId);
      const isCur = !beyondMode && member.actorId === activeActorId;
      actorStripHost.appendChild(
        el('button', {
          type: 'button',
          className: `jh-wx-actor-pill${isCur ? ' is-active' : ''}`,
          onClick: () => {
            activeActorId = member.actorId;
            beyondMode = false;
            renderCompactActorStrip();
            rerenderCastHost();
          },
        }, [
          el('span', { className: 'jh-wx-actor-pill-avatar' }, [
            mUrl
              ? el('img', { src: mUrl, alt: member.name, loading: 'lazy' })
              : el('span', { text: String(member.name || '?').slice(0, 1) }),
          ]),
          el('span', { text: member.name }),
        ]),
      );
    }
    actorStripHost.appendChild(
      el('button', {
        type: 'button',
        className: `jh-wx-actor-pill${beyondMode ? ' is-active' : ''}`,
        text: `🧭 ${labels.beyondShort}寻踪`,
        onClick: () => {
          beyondMode = !beyondMode;
          renderCompactActorStrip();
          rerenderCastHost();
        },
      }),
    );
    if (snap?.meta?.cardId === 'jinhe.modern.county' && api?.countyControl?.getDialogueLanguage && api?.countyControl?.setDialogueLanguage) {
      const dMode = api.countyControl.getDialogueLanguage()?.data?.mode || 'bilingual';
      const dLabels = { mandarin: '语:全员普通话', bilingual: '语:方言双语', dialect: '语:纯方言' };
      actorStripHost.appendChild(
        el('button', {
          type: 'button',
          className: `jh-wx-actor-pill${dMode === 'mandarin' ? ' is-active' : ''}`,
          dataset: { wxDialectToggle: '1' },
          text: dLabels[dMode] || '语:方言双语',
          title: '点击切换：方言+意译 / 全员说普通话 / 纯方言原声',
          onClick: async () => {
            const order = ['bilingual', 'mandarin', 'dialect'];
            const next = order[(order.indexOf(dMode) + 1) % order.length];
            const res = await api.countyControl.setDialogueLanguage({ mode: next });
            if (res?.ok) {
              onToast?.(`已切换对白口吻：${res.data?.label || next}`);
              renderCompactActorStrip();
            }
          },
        }),
      );
    }
  }

  if (compact) {
    actorStripHost = el('div', { className: 'jh-wx-actor-strip', role: 'tablist', 'aria-label': '切换在场人物' });
    container.appendChild(actorStripHost);
    if (snap.meta.stamina !== null && snap.meta.stamina !== undefined || snap.meta.vibeNote) {
      const vibeBits = [];
      if (snap.meta.stamina !== null && snap.meta.stamina !== undefined) vibeBits.push(`精力 ${snap.meta.stamina}/100`);
      if (snap.meta.vibeNote) vibeBits.push(`此刻氛围：${snap.meta.vibeNote}`);
      container.appendChild(
        el('div', {
          className: 'jh-wx-vibe-strip',
          style: 'margin:0 0 8px;padding:6px 10px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);font-size:12px;color:var(--jh-ink-soft,#d4c8d0);',
          text: vibeBits.join('  ·  '),
        }),
      );
    }
  } else {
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
  }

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
  const castHost = el('div', { className: 'jh-cast-host' });
  if (compact) renderCompactActorStrip();

  // 预拉取当前在场角色的持久化午夜日记（刷新不丢失）
  if (api?.wanxiang?.listActorDiaries && castList.length > 0) {
    try {
      await Promise.all(
        castList.slice(0, 6).map(async (member) => {
          const dKey = `${snap.meta.cardId}:${snap.meta.chatKey || ''}:${snap.meta.branchKey || ''}:${member.actorId}`;
          if (diaryCache.get(dKey)?.loaded) return;
          const r = await api.wanxiang.listActorDiaries({ actorId: member.actorId, actorName: member.name });
          if (r?.ok && Array.isArray(r.data?.entries)) {
            diaryCache.set(dKey, { entries: r.data.entries, selectedIndex: 0, loaded: true });
          }
        }),
      );
    } catch {}
  }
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
          renderCompactActorStrip();
          rerenderCastHost();
        },
        onOpenBeyond: () => {
          beyondMode = true;
          renderCompactActorStrip();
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
