import { exploredScopeKey } from '../core/store.js';
/**
 * 金河宇宙 OS 7.0 · 第 4 阶段「典藏与活态世界」视觉 RPG 典藏馆（纯 DOM，零 innerHTML）
 *
 * 四大子殿免切屏直达：
 * 1. 🖼️ CG 与回忆画廊：真实聚合本局剧情绘卷、午夜日记拍立得、本机收藏立绘、2K 电影实景与 90° 俯视物业图，支持全屏鉴赏与一键重温入戏；
 * 2. 🌐 活态世界 · 听风联动：活态世界自主演进开关与可视化状态面板 + 实时嵌入式「世间听风」吃瓜回响；
 * 3. 🏛️ 产业蓝图与留痕：汇总名下全部已盘下物业（星级/日收益/一键收租/直跳改造）+ 随身手账与史诗石碑；
 * 4. 🎬 剧本扩展与工坊：四层隔离 DLC 扩展开关 + 剧目存档 / 人物工坊 / 模型设置与 MVU 医生直达。
 */

import { openImageLightbox } from './image_lightbox.js';
import { renderTingfengView } from './tingfeng_view.js';
import { renderJournalView } from './journal_view.js';
import { COUNTY_FLOW_LIVE_POOLS } from '../core/county_scene_pool.js';
import { resolvePluginAssetUrl } from '../core/v3_contracts.js';

const SCENE_LABEL_MAP = Object.freeze({
  night_market: '解放路鬼火夜市',
  billiard_hall: '皇冠台球厅',
  paris_bar: '夜巴黎酒吧',
  longteng_spa: '龙腾足疗暖光包间',
  yunding_mansions: '云顶江景壹号套房',
  jinshui_resort: '金水湾半山江景',
  bridge_north: '桥北凌晨卧室',
});

function resolveRelSceneUrl(relPath) {
  return resolvePluginAssetUrl(relPath);
}
import {
  OFFICIAL_PURCHASABLE_PROPERTIES,
  formatYuanPrice,
  resolveBuildingTopdownFloorplan,
} from '../core/county_purchasable_properties.js';
import {
  computeInteriorMetrics,
  getBuildingInteriorState,
  confirmedCountyBuildings,
} from '../core/county_interior_engine.js';
import { listAllCountyInteractiveBuildings } from '../core/county_world_buildings.js';
import { setPendingCountyInteriorJump } from './county_aerial_map.js';
import { renderCountyControlConsole } from './county_var_console.js';
import {
  CORE_STAGES,
  ESTATE_PLOTS,
  resolvePlotImageUrl,
  computeEstateScaleTitle,
} from '../core/ancient_estate_engine.js';

let activeCollectionTab = 'gallery'; // 'gallery' | 'living' | 'assets' | 'dlc'
let activeGalleryCat = 'all'; // 'all' | 'cg' | 'scenes' | 'interiors'

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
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
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

import { fillActiveComposer } from './composer_bridge.js';

function draftPromptAndCloseModal(promptText, toast) {
  const text = String(promptText || '').trim();
  if (!text || typeof document === 'undefined') return false;
  const ok = fillActiveComposer(text, { append: true, focus: true });
  if (!ok) {
    toast?.('未找到酒馆输入框，请先打开一个角色对话', 'error');
    return false;
  }
  const closeBtn = document.querySelector('#jinhe-stage-sidepane .jh-stage-modal-close');
  if (closeBtn && typeof closeBtn.click === 'function') closeBtn.click();
  toast?.('已填入主输入框，直接点发送即可重温入戏', 'info');
  return true;
}

async function collectAllGalleryItems({ api, sess }) {
  const cardId = String(sess?.cardId || '');
  const isCountyCard = cardId === 'jinhe.modern.county';
  const isAncientCard = cardId === 'jinhe.ancient.family';
  const items = [];
  const seen = new Set();
  const push = (it) => {
    const u = String(it?.url || '').trim();
    if (!u || seen.has(u)) return;
    seen.add(u);
    items.push(it);
  };

  // 1. 剧情绘卷与私访 CG（真实读取 IndexedDB / journal 相册）
  try {
    const albRes = await api?.journal?.listAlbum?.({
      cardId: sess?.cardId || null,
      chatKey: sess?.chatKey || null,
      branchKey: sess?.branchKey || null,
    });
    const albumList = Array.isArray(albRes?.data?.items)
      ? albRes.data.items
      : Array.isArray(albRes?.data)
        ? albRes.data
        : [];
    for (const a of albumList) {
      push({
        cat: 'cg',
        title: a.title || a.caption || '剧情绘卷 CG',
        sub: a.actorName ? `人物：${a.actorName}` : '本局珍藏绘卷',
        url: a.imageUrl || a.url || a.dataUrl,
        prompt: `（回想起那一幕：${a.title || a.caption || '难忘片段'}）我忍不住笑着提起那次经历。`,
      });
    }
  } catch {}

  // 2. 午夜私密日记里的拍立得配图
  try {
    const dRes = await api?.wanxiang?.listDiaries?.({
      cardId: sess?.cardId || null,
      chatKey: sess?.chatKey || null,
      branchKey: sess?.branchKey || null,
    });
    const diaries = Array.isArray(dRes?.data?.entries) ? dRes.data.entries : [];
    for (const d of diaries) {
      if (d?.imageUrl) {
        push({
          cat: 'cg',
          title: `${d.actorName || '她'}的午夜私记 · ${d.title || '深夜私记'}`,
          sub: d.mood || '绝密日记配图',
          url: d.imageUrl,
          prompt: `我想起${d.actorName || '她'}在深夜日记里写下的心事「${d.title || ''}」，找了个机会温柔试探她。`,
        });
      }
    }
  } catch {}

  // 3. 人物工坊自定义上传与现画立绘收藏
  try {
    const studioRes = await api?.characterStudio?.getState?.();
    const actors = studioRes?.data?.actors || {};
    for (const [name, rec] of Object.entries(actors)) {
      for (const p of Array.isArray(rec?.portraits) ? rec.portraits : []) {
        if (p?.url) {
          push({
            cat: 'cg',
            title: `${name} · ${p.label || '珍藏立绘'}`,
            sub: p.source === 'upload' ? '本机珍藏立绘' : '现画角色立绘',
            url: p.url,
            prompt: isAncientCard
              ? `脑海里浮现出${name}「${p.label || '动人'}」的模样，我提笔修书约她一见。`
              : `脑海里浮现出${name}「${p.label || '动人'}」的模样，我约她今晚见一面。`,
          });
        }
      }
    }
  } catch {}

  // 4 & 5. 严格按当前角色卡隔离内置实景与建筑蓝图（绝不把精神小妹内容串到其他卡）
  if (isCountyCard) {
    for (const [k, relList] of Object.entries(COUNTY_FLOW_LIVE_POOLS || {})) {
      const label = SCENE_LABEL_MAP[k] || k;
      const urls = Array.isArray(relList) ? relList : [];
      urls.forEach((rel, idx) => {
        push({
          cat: 'scenes',
          title: `${label}${urls.length > 1 ? ` · 视角${idx + 1}` : ''}`,
          sub: '2K 电影实拍氛围景',
          url: resolveRelSceneUrl(rel),
          prompt: `夜风微凉，我动身前往「${label}」，融入眼前的烟火霓虹之中。`,
        });
      });
    }
    for (const prop of OFFICIAL_PURCHASABLE_PROPERTIES) {
      const plan = resolveBuildingTopdownFloorplan(prop.id);
      push({
        cat: 'interiors',
        title: `${prop.icon || '🏢'} ${prop.propertyName}`,
        sub: `90° 独享蓝图 · ${formatYuanPrice(prop.price)}`,
        url: plan.url,
        prompt: `我翻看起「${prop.propertyName}」的专属 90° 改造蓝图，盘算着盘下来后往里添置哪些设施。`,
      });
    }
  } else if (isAncientCard) {
    for (const st of CORE_STAGES) {
      push({
        cat: 'interiors',
        title: `祖宅主院 · ${st.title}`,
        sub: `90° 正俯视蓝图 · ${st.cost ? `${st.cost}文翻新` : '起家原点'}`,
        url: resolvePlotImageUrl('core', st.level),
        prompt: `我展开「${st.title}」的营造平面图，细细端详正堂与廊道的格局。`,
      });
    }
    for (const plot of ESTATE_PLOTS) {
      if (plot.id === 'core') continue;
      push({
        cat: 'interiors',
        title: `大府扩建 · ${plot.name}`,
        sub: `90° 九宫拼图 · ${plot.cost}文地契`,
        url: resolvePlotImageUrl(plot.id, 1),
        prompt: `我看着「${plot.name}」的营造蓝图，盘算着何时买地动工扩建这座院落。`,
      });
    }
  }

  return items;
}

export async function renderCollectionHallView(
  stage,
  { api, getSession, toast, openPanel, onOpenHub, syncSidePane, syncMobileSheet, isAlive = () => true } = {},
) {
  if (!stage) return;
  const sess = typeof getSession === 'function' ? getSession() : {};
  const cardId = String(sess?.cardId || '');
  const isCountyCard = cardId === 'jinhe.modern.county';
  const isAncientCard = cardId === 'jinhe.ancient.family';
  const scopeKey = exploredScopeKey(cardId || 'default', sess?.chatKey || 'default', sess?.branchKey);

  const rerender = () =>
    renderCollectionHallView(stage, { api, getSession, toast, openPanel, onOpenHub, syncSidePane, syncMobileSheet, isAlive });

  stage.textContent = '';

  // 顶部导航按当前角色卡严格分流（绝不给非精神小妹卡塞县城方言/现代变量台）
  const tabs = [
    { id: 'gallery', label: isAncientCard ? '画卷与府邸蓝图' : '🖼️ CG 与回忆画廊' },
    { id: 'living', label: '🌐 活态世界 · 听风' },
    { id: 'assets', label: isAncientCard ? '祖宅营造 · 成就 · 留痕' : isCountyCard ? '🏛️ 产业 · 成就 · 留痕' : '成就 · 石碑 · 留痕' },
    ...(isCountyCard ? [{ id: 'console', label: '🎛️ 方言与改变量' }] : []),
    ...(isAncientCard ? [{ id: 'console', label: '文风与祖宅总控' }] : []),
    { id: 'dlc', label: '🎬 剧本扩展与工坊' },
  ];
  if (!tabs.some((t) => t.id === activeCollectionTab)) activeCollectionTab = 'gallery';

  const navBar = el(
    'div',
    { className: 'jh-coll-nav', role: 'tablist' },
    tabs.map((t) =>
      el('button', {
        type: 'button',
        className: `jh-btn jh-btn-xs jh-coll-tab${activeCollectionTab === t.id ? ' jh-btn-primary is-active' : ''}`,
        dataset: { collTab: t.id },
        text: t.label,
        onClick: () => {
          activeCollectionTab = t.id;
          rerender();
        },
      }),
    ),
  );
  stage.appendChild(navBar);

  // === 子殿 1：🖼️ CG 与回忆画廊 ===
  if (activeCollectionTab === 'gallery') {
    const allItems = await collectAllGalleryItems({ api, sess });
    if (!isAlive()) return;

    const cgCount = allItems.filter((x) => x.cat === 'cg').length;
    const sceneCount = allItems.filter((x) => x.cat === 'scenes').length;
    const intCount = allItems.filter((x) => x.cat === 'interiors').length;

    const filterCats = [
      { id: 'all', label: `全部珍藏(${allItems.length})` },
      { id: 'cg', label: `✨ 剧情CG与立绘(${cgCount})` },
      ...(sceneCount > 0 ? [{ id: 'scenes', label: `🌃 2K电影实景(${sceneCount})` }] : []),
      ...(intCount > 0 ? [{ id: 'interiors', label: isAncientCard ? `祖宅九宫蓝图(${intCount})` : `🏗️ 90°建筑蓝图(${intCount})` }] : []),
    ];
    if (!filterCats.some((f) => f.id === activeGalleryCat)) activeGalleryCat = 'all';

    const filterRow = el('div', { className: 'jh-aerial-zone-row jh-coll-filter-row' }, [
      ...filterCats.map((f) =>
        el('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${activeGalleryCat === f.id ? ' jh-btn-primary' : ''}`,
          text: f.label,
          onClick: () => {
            activeGalleryCat = f.id;
            rerender();
          },
        }),
      ),
    ]);
    stage.appendChild(filterRow);

    const visible = activeGalleryCat === 'all' ? allItems : allItems.filter((x) => x.cat === activeGalleryCat);
    if (visible.length === 0) {
      stage.appendChild(
        el('div', { className: 'jh-card jh-coll-empty' }, [
          el('strong', { text: '暂无专属剧情 CG 珍藏' }),
          el('p', { className: 'jh-muted', text: '在「人物志 → 暗室私访 / 午夜私记」里点「现画 CG / 配图」，或上传本机立绘后，都会自动归档到这座回忆画廊。' }),
        ]),
      );
    } else {
      const grid = el('div', { className: 'jh-coll-gallery-grid' });
      for (const item of visible) {
        grid.appendChild(
          el('article', { className: 'jh-coll-card' }, [
            el('div', { className: 'jh-coll-thumb-wrap', onClick: () => openImageLightbox(item.url, `${item.title} · ${item.sub}`) }, [
              el('img', { src: item.url, alt: item.title, loading: 'lazy', className: 'jh-coll-thumb' }),
              el('span', { className: 'jh-coll-badge', text: item.sub }),
            ]),
            el('div', { className: 'jh-coll-card-body' }, [
              el('strong', { text: item.title }),
              el('div', { className: 'jh-row-actions' }, [
                el('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs',
                  text: '🔍 鉴赏',
                  onClick: () => openImageLightbox(item.url, `${item.title} · ${item.sub}`),
                }),
                el('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-primary',
                  text: '💬 重温入戏',
                  onClick: () => draftPromptAndCloseModal(item.prompt, toast),
                }),
              ]),
            ]),
          ]),
        );
      }
      stage.appendChild(grid);
    }
    return;
  }

  // === 子殿 2：🌐 活态世界 · 县城暗流与世间听风 ===
  if (activeCollectionTab === 'living') {
    const lwStatusRes = api?.livingWorld?.getStatus?.({
      cardId: sess?.cardId || null,
      chatKey: sess?.chatKey || null,
      branchKey: sess?.branchKey || null,
    });
    const lw = lwStatusRes?.ok ? lwStatusRes.data || {} : { enabled: false, currentDay: 1, activeCount: 0, momentsCount: 0 };

    stage.appendChild(
      el('section', { className: 'jh-card jh-stage-os-section', dataset: { osSection: 'living-world' } }, [
        el('div', { className: 'jh-stage-os-head' }, [
          el('strong', { text: '🌐 活态世界 · 人物离场自主演进' }),
          el('div', { className: 'jh-row-actions' }, [
            el('button', {
              type: 'button',
              className: `jh-btn jh-btn-xs ${lw.enabled ? 'jh-btn-primary' : 'jh-btn-ghost'}`,
              dataset: { livingWorldToggle: 'true' },
              text: lw.enabled ? '● 已开启演进' : '已关闭（0耗）',
              onClick: async () => {
                const next = !lw.enabled;
                const r = await api?.livingWorld?.setEnabled?.(next);
                if (r?.ok) {
                  toast?.(next ? '已开启活态世界推演，下一轮对话起按天数生效' : '已关闭活态世界推演，恢复 0 字符注入');
                  rerender();
                }
              },
            }),
            lw.enabled && typeof api?.livingWorld?.previewTurn === 'function'
              ? el('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs',
                  text: '⏩ 预演明日暗流',
                  onClick: () => {
                    try {
                      const prev = api.livingWorld.previewTurn({
                        cardId: sess?.cardId || null,
                        chatKey: sess?.chatKey || null,
                        branchKey: sess?.branchKey || null,
                        currentDay: Math.max(1, (lw.currentDay || 1) + 1),
                      });
                      const chg = prev?.data?.changedCount || 0;
                      const mom = prev?.data?.momentsAdded || 0;
                      toast?.(`活态预演（第 ${(lw.currentDay || 1) + 1} 天）：${chg} 条人物近况变动 · 新增 ${mom} 条暗流`, 'info');
                      rerender();
                    } catch {
                      toast?.('当前存档暂不支持手动预演活态天数', 'error');
                    }
                  },
                })
              : null,
          ]),
        ]),
        el('div', { className: 'jh-coll-stat-strip' }, [
          el('div', { className: 'jh-coll-stat-box' }, [el('strong', { text: `第 ${lw.currentDay || 1} 天` }), el('span', { text: '世界演进刻度' })]),
          el('div', { className: 'jh-coll-stat-box' }, [el('strong', { text: `${lw.activeCount || 0} 条` }), el('span', { text: '人物活跃人生线' })]),
          el('div', { className: 'jh-coll-stat-box' }, [el('strong', { text: `${lw.momentsCount || 0} 条` }), el('span', { text: '衍生同城暗流' })]),
        ]),
        el('p', {
          className: 'jh-stage-os-desc',
          text: lw.enabled
            ? '开启后，离场熟人会在后台按天数产生真实近况、去向与际遇，并自然回流到吃瓜群与偶遇中（静音会话自动停注）。'
            : '默认关闭且严格 0 Token 注入；点击右上角开启后，整座金河县城的人物将在你不在场时也继续过自己的日子。',
        }),
      ]),
    );

    // 直接内嵌「世间听风」吃瓜回响，免跳转！
    const windMount = el('div', { className: 'jh-coll-embed-wrap' });
    stage.appendChild(windMount);
    await renderTingfengView(windMount, {
      api,
      compact: true,
      getSession,
      onRefresh: () => rerender(),
      onToast: toast,
    });
    return;
  }

  // === 子殿 3：🏛️ 名下产业蓝图（按当前卡严格分流） + 108成就与跨世石碑 + 随身留痕 ===
  if (activeCollectionTab === 'assets') {
    const ownedList = isCountyCard
      ? (() => {
          const properties = api?.countyControl?.getMvuSnapshot?.()?.data?.properties || {};
          const allBuildings = listAllCountyInteractiveBuildings(scopeKey);
          return [...confirmedCountyBuildings(allBuildings, properties)]
            .map((id) => {
              const b = allBuildings.find((x) => x.id === id);
              if (!b) return null;
              const st = getBuildingInteriorState(scopeKey, b.id, b.preset || '');
              return { building: b, metrics: computeInteriorMetrics(st), interior: st };
            })
            .filter(Boolean);
        })()
      : [];
    const totalDaily = ownedList.reduce((acc, it) => acc + (it.metrics.dailyIncome || 0), 0);

    // 真实读取 108 成就与跨世太史令卷宗进度
    let achUnlocked = 0;
    let achTotal = 108;
    let chronicleCount = 0;
    try {
      const aRes = await api?.scroll?.achievements?.();
      if (aRes?.ok && aRes.data) {
        const list = Array.isArray(aRes.data.items) ? aRes.data.items : Array.isArray(aRes.data.achievements) ? aRes.data.achievements : [];
        achTotal = Number(aRes.data.total) || list.length || 108;
        achUnlocked = Number(aRes.data.unlockedCount ?? aRes.data.unlocked) || list.filter((x) => x.unlocked).length;
      }
    } catch {}
    try {
      const cRes = await api?.chronicle?.list?.({ cardId: sess?.cardId || null, chatKey: sess?.chatKey || null });
      if (cRes?.ok && Array.isArray(cRes.data?.items)) chronicleCount = cRes.data.items.length;
    } catch {}
    if (!isAlive()) return;
    const achPct = Math.min(100, Math.round((achUnlocked / Math.max(1, achTotal)) * 100));

    stage.appendChild(
      el('section', { className: 'jh-card jh-stage-os-section', dataset: { osSection: 'achievements-stele' } }, [
        el('div', { className: 'jh-stage-os-head' }, [
          el('strong', { text: `🏆 108 成就殿与跨世石碑（已解锁 ${achUnlocked}/${achTotal}）` }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '🪨 打开史诗与石碑全文',
            onClick: () => {
              api?.shell?.setMobileTab?.('story');
              onOpenHub?.('chronicle');
            },
          }),
        ]),
        el('div', { className: 'jh-coll-ach-bar' }, [
          (() => {
            const fill = el('span', { className: 'jh-coll-ach-fill' });
            fill.style.width = `${Math.max(4, achPct)}%`;
            return fill;
          })(),
        ]),
        el('div', { className: 'jh-muted', text: `当前存档已归档太史令卷宗 ${chronicleCount} 卷 · 成就完成度 ${achPct}%` }),
      ]),
    );

    if (isCountyCard) {
      stage.appendChild(
        el('section', { className: 'jh-card jh-stage-os-section' }, [
          el('div', { className: 'jh-stage-os-head' }, [
            el('strong', { text: `🏛️ 金河县产业版图（已拥 ${ownedList.length} / ${OFFICIAL_PURCHASABLE_PROPERTIES.length} 处）` }),
            el('div', { className: 'jh-row-actions' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '🗺 去大世界买楼改造',
                onClick: () => openPanel?.('atlas', false),
              }),
              ownedList.length > 0
                ? el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs',
                    text: `💰 一键巡店收租（¥${totalDaily}）`,
                    onClick: () =>
                      draftPromptAndCloseModal(
                        `（我挨个巡视了名下的${ownedList.map((x) => x.building.propertyName || x.building.name).join('、')}，一共收进今日营业分红 ¥${totalDaily}，顺手给看店的小妹们发了红包。）`,
                        toast,
                      ),
                  })
                : null,
            ]),
          ]),
          ownedList.length === 0
            ? el('p', {
                className: 'jh-muted',
                text: `全县共有 ${OFFICIAL_PURCHASABLE_PROPERTIES.length} 处官方可买断物业（最低 ${formatYuanPrice(68000)} 起），去「大世界 → 🏢 可买物业(53)」盘下第一处地盘后，就会在此汇算星级与每日营收。`,
              })
            : el(
                'div',
                { className: 'jh-coll-asset-grid' },
                ownedList.map(({ building, metrics, interior }) =>
                  el('div', { className: 'jh-coll-asset-card' }, [
                    el('strong', { text: `${building.icon || '🏢'} ${building.propertyName || building.name}` }),
                    el('span', { text: `★${metrics.starLevel}星 · 日收益 ¥${metrics.dailyIncome} · ${metrics.totalItems}件家具` }),
                    interior.residentGirls?.length
                      ? el('span', { className: 'jh-muted', text: `驻店：${interior.residentGirls.join('、')}` })
                      : null,
                    el('button', {
                      type: 'button',
                      className: 'jh-btn jh-btn-xs jh-btn-primary',
                      text: '🏗️ 直达 90° 改造工坊',
                      onClick: () => {
                        setPendingCountyInteriorJump(building.id);
                        openPanel?.('atlas', false);
                      },
                    }),
                  ]),
                ),
              ),
        ]),
      );
    } else if (isAncientCard) {
      const famSnap = api?.family?.kernel?.()?.getSnapshot?.() || null;
      const estate = famSnap?.estate || { 地块: ['core'], 核心阶: 1, 家具: [], 入住: [] };
      const plotCount = (estate.地块 || ['core']).length;
      const coreStage = Number(estate.核心阶 || 1);
      const scaleTitle = computeEstateScaleTitle(plotCount, coreStage);
      const assets = famSnap?.assets || null;
      stage.appendChild(
        el('section', { className: 'jh-card jh-stage-os-section' }, [
          el('div', { className: 'jh-stage-os-head' }, [
            el('strong', { text: `祖宅九宫大府 · ${scaleTitle}（${plotCount}/9 院 · 第${coreStage}阶）` }),
            el('div', { className: 'jh-row-actions' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '打开祖宅九宫大营造',
                onClick: () => {
                  import('./ancient_estate_studio.js')
                    .then(({ openAncientEstateStudio }) => {
                      openAncientEstateStudio({
                        api,
                        scopeKey,
                        toast,
                        compose: (t) => draftPromptAndCloseModal(t, toast),
                      });
                    })
                    .catch(() => toast?.('祖宅营造工坊加载失败', 'warn'));
                },
              }),
            ]),
          ]),
          el('p', {
            className: 'jh-muted',
            text: `已摆古风家具 ${(estate.家具 || []).length} 件 · 入住 ${(estate.入住 || []).length} 人` +
              (assets ? ` ｜ 公账 ${assets.ledgerOpened ? `${assets.publicCash}文` : '未立账'} ｜ 家底「${assets.wealthTier}」` : ''),
          }),
        ]),
      );
    }

    // 内嵌「随身留痕」（手账摘句 / 约定 / 岁时历）
    const journalMount = el('div', { className: 'jh-coll-embed-wrap' });
    stage.appendChild(journalMount);
    await renderJournalView(journalMount, {
      api,
      compact: true,
      getSession,
      onRefresh: () => rerender(),
      onToast: toast,
    });
    return;
  }

  // === 子殿 4：按当前卡隔离总控台 ===
  if (activeCollectionTab === 'console') {
    if (isCountyCard) {
      renderCountyControlConsole(stage, {
        api,
        scopeKey,
        toast,
        onChanged: () => syncMobileSheet?.(),
        compact: false,
      });
      return;
    }
    if (isAncientCard) {
      const mount = el('section', { className: 'jh-card jh-stage-os-section' }, [
        el('div', { className: 'jh-stage-os-head' }, [
          el('strong', { text: '古代文风与祖宅九宫总控' }),
        ]),
        el('p', { className: 'jh-muted', text: '仅作用于《祖宗在上》古代卷，绝不混入现代县城变量或方言规则。' }),
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '切为顺口古风白话',
            onClick: () => {
              import('../adapters/services/family_news.js')
                .then((m) => { m.applyAncientProseStyle('vernacular', { enabled: true }); toast?.('已切为「顺口古风白话」', 'info'); })
                .catch(() => {});
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '切为雅致半文言',
            onClick: () => {
              import('../adapters/services/family_news.js')
                .then((m) => { m.applyAncientProseStyle('semi_classical', { enabled: true }); toast?.('已切为「雅致半文言」', 'info'); })
                .catch(() => {});
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '打开祖宅九宫大营造',
            onClick: () => {
              import('./ancient_estate_studio.js')
                .then(({ openAncientEstateStudio }) => {
                  openAncientEstateStudio({ api, scopeKey, toast, compose: (t) => draftPromptAndCloseModal(t, toast) });
                })
                .catch(() => toast?.('祖宅营造工坊加载失败', 'warn'));
            },
          }),
        ]),
      ]);
      stage.appendChild(mount);
      return;
    }
  }

  // === 子殿 4：🎬 剧本扩展（DLC）与系统工坊 ===
  const shortcuts = [
    { tab: 'overview', title: '剧目与存档 · 世界启动器与时空树', desc: '管理平行宇宙、分支时间线、历史存档与开新人生' },
    { tab: 'media', title: '人物立绘与场景工坊', desc: '固定 DNA、多形态立绘、图包管理与生图渠道' },
    { tab: 'chronicle', title: '史诗与传承 · 太史令 / 岁月史书 / 石碑', desc: '5+1 结构化记忆、JH1 跨世石碑传承与 108 成就殿' },
    { tab: 'settings', title: '系统与工坊 · 模型路由 / MVU 医生 / 备份', desc: '副模型配置、变量体检与完整数据备份恢复' },
  ];
  const grid = el('div', { className: 'jh-stage-more-grid' });
  for (const sc of shortcuts) {
    grid.appendChild(
      el('button', {
        type: 'button',
        className: 'jh-stage-more-item',
        onClick: () => {
          api?.shell?.setMobileTab?.('story');
          onOpenHub?.(sc.tab);
        },
      }, [
        el('strong', { text: sc.title }),
        el('span', { text: sc.desc }),
      ]),
    );
  }
  stage.appendChild(grid);

  // 旗舰大型成人反差 RPG 资料片工作台（按需懒加载，仅在现代金河县卡显示，未启用时严格 0 注入）
  if (sess?.cardId === 'jinhe.modern.county' && api?.countyControl?.getDlcCampaignSnapshotAsync) {
    try {
      const { mountDlcCampaignStudio } = await import('./dlc_campaign_studio.js');
      const studioHost = el('div', { className: 'jh-dlc-campaign-host' });
      stage.appendChild(studioHost);
      await mountDlcCampaignStudio(studioHost, { api, onToast, scopeKey });
    } catch {}
  }

  // 完整保留 OS 7.0 四层分离 DLC 扩展治理面板
  const saveId = sess?.chatKey || 'standalone';
  const branchId = sess?.branchKey || 'b.main';
  let lcState = null;
  if (api?.os7Runtime?.getDlcLifecycleState) {
    try {
      const lcRes = await api.os7Runtime.getDlcLifecycleState();
      if (lcRes?.ok && lcRes.data?.lifecycleState) lcState = lcRes.data.lifecycleState;
    } catch {
      lcState = null;
    }
  }
  if (!isAlive()) return;
  const sessionEnabledIds =
    lcState && api?.dlc?.getSessionEnabled
      ? api.dlc.getSessionEnabled({ lifecycleState: lcState, cardId: sess?.cardId || null, saveId })?.data?.enabledIds || []
      : [];
  const dlcRes = api?.dlc?.getCatalog?.({
    cardId: sess?.cardId || null,
    enabledIds: lcState ? sessionEnabledIds : [],
  });
  if (dlcRes?.ok && Array.isArray(dlcRes.data?.items) && dlcRes.data.items.length > 0) {
    const cat = dlcRes.data;
    const dlcList = el('div', { className: 'jh-stage-dlc-list' });
    for (const item of cat.items) {
      const branchSnaps =
        lcState && api?.dlc?.getBranchConsequences
          ? api.dlc.getBranchConsequences({
              lifecycleState: lcState,
              cardId: sess?.cardId || null,
              saveId,
              branchId,
              dlcId: item.dlcId,
            })?.data?.consequences || []
          : [];
      const tokenNote = item.enabled
        ? `本局已开（约 ${item.estimatedTokensWhenOn || 0} tokens）`
        : '当前关闭（0 Token 不占上下文）';
      const snapNote = branchSnaps.length > 0 ? ` · 已保留历史 ${branchSnaps.length} 条` : '';
      const tagList = Array.isArray(item.tags) && item.tags.length > 0 ? item.tags.slice(0, 3) : [];
      const plainSummary = item.summary || '为当前世界补充专属支线剧情与场景氛围细节。';
      dlcList.appendChild(
        el('div', { className: `jh-stage-dlc-row${item.enabled ? ' is-enabled' : ''}`, dataset: { dlcId: item.dlcId } }, [
          el('div', { className: 'jh-stage-dlc-meta' }, [
            el('div', { className: 'jh-dlc-title-row' }, [
              el('strong', { text: item.title }),
              ...tagList.map((tg) => el('span', { className: 'jh-dlc-tag', text: String(tg) })),
            ]),
            el('p', { className: 'jh-dlc-summary', text: plainSummary }),
            el('span', { className: 'jh-dlc-status', text: `${tokenNote}${snapNote}` }),
          ]),
          el('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs ${item.enabled ? 'jh-btn-primary' : 'jh-btn-ghost'}`,
            dataset: { dlcToggle: item.dlcId },
            text: item.enabled ? '已开启 · 关闭' : '本局开启',
            onClick: async () => {
              const nextEnabled = !item.enabled;
              if (lcState && api?.dlc?.setSessionEnabled && api?.os7Runtime?.saveDlcLifecycleState) {
                const res = api.dlc.setSessionEnabled({
                  lifecycleState: lcState,
                  cardId: sess?.cardId || null,
                  saveId,
                  dlcId: item.dlcId,
                  enabled: nextEnabled,
                });
                if (!res?.ok) {
                  toast?.(res?.error?.message || '切换扩展路线失败', 'error');
                  return;
                }
                lcState = res.data.lifecycleState;
                await api.os7Runtime.saveDlcLifecycleState({ lifecycleState: lcState });
              } else {
                const res = api?.dlc?.setEnabled?.({
                  cardId: sess?.cardId || null,
                  dlcId: item.dlcId,
                  enabled: nextEnabled,
                });
                if (!res?.ok) {
                  toast?.(res?.error?.message || '切换扩展路线失败', 'error');
                  return;
                }
              }
              toast?.(nextEnabled ? `本局已开启「${item.title}」（仅作用于当前档）` : `本局已关闭「${item.title}」（0 Token，已确认历史保留）`);
              rerender();
              syncMobileSheet?.();
            },
          }),
        ]),
      );
    }
    stage.appendChild(
      el('section', { className: 'jh-stage-os-section', dataset: { osSection: 'dlc' } }, [
        el('div', { className: 'jh-stage-os-head' }, [
          el('strong', { text: `剧本扩展玩法（本局已开 ${cat.activeCount}/${cat.totalCompatible}）` }),
        ]),
        el('p', {
          className: 'jh-stage-os-desc jh-dlc-intro-box',
          text: '这是什么？给当前角色卡“加菜”的可选剧情包（如夜经济江湖、改装电摩、十年前旧案等）。关着完全 0 Token 不占上下文；开启后只影响你当前这一局存档，随时关掉也不会删掉已经发生过的剧情。',
        }),
        dlcList,
      ]),
    );
  }
}
