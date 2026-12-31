/**
 * 金河宇宙 OS 8.3 · 沉浸拟真智能手机桌面、锁屏、快捷控制中心、应用搜索与文件夹管理（纯 DOM，零 innerHTML）
 *
 * 严格遵循设计规范：
 * - 100% 复用真实插件数据与能力过滤（零虚构人物、时间、地点、天气或待办）
 * - 纯 Canvas + SVG 矢量图标（零内置壁纸图片、零 Base64、每个图标严格 1 个显示节点）
 * - 桌面 4 列分页（首屏 8 应用 + 4 常驻去重 Dock），支持左右滑动、分页指示、长按/菜单编辑排序与文件夹
 * - 电脑端保留精致机身、拖拽与缩放；手机端禁用重复假机框/假灵动岛/假状态栏，使用系统安全区
 */

import {
  OS83_SVG_GLYPHS,
  OS83_THEMES,
  createOs83AppIconNode,
  createSvgGlyph,
  getAppIconColors,
} from '../core/phone_art_themes.js';
import {
  PHONE_THEME_PRESETS,
  applyPresetToThemeConfig,
  loadPhoneThemeConfig,
  loadPhoneWindowConfig,
  savePhoneThemeConfig,
  savePhoneWindowConfig,
} from '../core/phone_theme.js';
import {
  loadPhoneWallpaperConfig,
  resolvePhoneWallpaperStyle,
  savePhoneWallpaperConfig,
} from '../core/phone_wallpaper.js';
import { appAllowed } from '../core/chat_scope.js';
import { storyInbox } from '../core/universal_links.js';
import { runOneTapAllSocialRefresh } from './phone_universal_social.js';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'disabled' || k === 'hidden' || k === 'checked') {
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

const WEEKDAYS_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
const WEEKDAYS_EN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function getRealDesktopClock(uctx, clockStyle) {
  const sel = uctx?.enabled?.includes('reading') ? (uctx.fields?.selected || {}) : {};
  const rawTime = String(sel.time?.[0]?.value || '').trim();
  const rawDate = String(sel.date?.[0]?.value || '').trim();
  const rawWeek = String(sel.week?.[0]?.value || '').trim();
  const rawPlace = String(sel.place?.[0]?.value || '').trim();
  const rawWeather = String(sel.weather?.[0]?.value || '').trim();
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');

  const timeMatch = rawTime.match(/\b(\d{1,2}:\d{2})\b/);
  const displayTime = timeMatch ? timeMatch[1].padStart(5, '0') : (rawTime && rawTime.length <= 8 ? rawTime : `${hh}:${mm}`);

  const month = now.getMonth() + 1;
  const day = now.getDate();
  let displayDate = rawDate;
  if (!displayDate) {
    if (clockStyle === 'editorial_bold') {
      displayDate = `${WEEKDAYS_EN[now.getDay()]}  /  ${String(month).padStart(2, '0')}.${String(day).padStart(2, '0')}`;
    } else {
      displayDate = `${month}月${day}日  ${rawWeek || WEEKDAYS_ZH[now.getDay()]}`;
    }
  } else if (rawWeek && !displayDate.includes(rawWeek)) {
    displayDate = `${displayDate}  ${rawWeek}`;
  }

  return {
    time: displayTime,
    date: displayDate,
    week: rawWeek || WEEKDAYS_ZH[now.getDay()],
    place: rawPlace, // 缺失时保持空字符串，绝不伪造地点
    weather: rawWeather, // 缺失时保持空字符串，绝不伪造天气
  };
}

function getRealLatestTodo(uctx) {
  const local = uctx?.local || {};
  const plans = Array.isArray(local.plans) ? local.plans.filter((p) => p && !p.done && String(p.title || p.text || '').trim()) : [];
  if (plans.length > 0) {
    const p = plans[0];
    return String(p.title || p.text || '').trim().slice(0, 26);
  }
  const quests = uctx?.fields?.selected?.quests?.[0]?.entries || [];
  if (quests.length > 0) {
    return String(quests[0]?.name || '').trim().slice(0, 26);
  }
  return '';
}

function getRealUnreadInfo(uctx, model) {
  const hidden = uctx?.local?.hiddenLetters || [];
  const incoming = storyInbox(uctx?.messages || [], 100, hidden, Boolean(uctx?.generating));
  const readIds = new Set(Array.isArray(uctx?.local?.readLetterIds) ? uctx.local.readLetterIds : []);
  const unreadIncoming = incoming.filter((r) => !readIds.has(r.id));
  const inboxUnread = Number(model?.inbox?.unreadTotal || 0);
  const count = Math.max(unreadIncoming.length, inboxUnread);
  const latest = unreadIncoming[unreadIncoming.length - 1] || null;
  return { count, latest };
}

export function buildImmersiveAppCatalog(uctx) {
  const g = uctx?.genre || 'neutral';
  const ch = uctx?.meta?.channel || '微信';
  const enabled = uctx?.enabled || [];
  const allow = (id) => !enabled.length || appAllowed(id, enabled);

  // 严格去重：底栏 4 个常驻应用（微信 / 地图 / 手记 / 设置）绝不重复出现在桌面网格！
  const dockIds = new Set(['u8_chat', 'u8_places', 'u8_notes', 'u8_settings']);
  const dockApps = [
    { id: 'u8_chat', title: g === 'modern' ? '微信' : ch },
    { id: 'u8_places', title: '地图' },
    { id: 'u8_notes', title: '手记' },
    { id: 'u8_settings', title: '设置' },
  ].filter((a) => allow(a.id));

  // 桌面网格默认顺序：第 1 页 8 个高频生活与酒馆核心 App（含「查 TA 手机」），按 8 大题材自然本地化称谓
  const genreLabels = {
    ancient: { peek: '偷看锦匣', weibo: '热榜', xhs: '风物志', shop: '集市', forum: '茶肆', wardrobe: '衣箱', home: '宅邸' },
    wuxia: { peek: '探密囊', weibo: '百晓榜', xhs: '见闻录', shop: '市集', forum: '酒肆', wardrobe: '行装', home: '客栈' },
    xianxia: { peek: '窥玉简', weibo: '玉简榜', xhs: '灵风录', shop: '坊市', forum: '茶话', wardrobe: '法衣', home: '洞府' },
    fantasy: { peek: '窥手札', weibo: '公会闻', xhs: '风物志', shop: '集市', forum: '酒馆', wardrobe: '行装', home: '居所' },
    scifi: { peek: '潜入终端', weibo: '星网', xhs: '全息志', shop: '速递', forum: '节点', wardrobe: '换装', home: '舱室' },
    waste: { peek: '翻终端', weibo: '广播', xhs: '拾荒记', shop: '黑市', forum: '黑板', wardrobe: '装备', home: '据点' },
  }[g] || {};
  const defaultGridApps = [
    { id: 'u8_peek', title: genreLabels.peek || '查TA手机' },
    { id: 'u8_weibo', title: genreLabels.weibo || '微博' },
    { id: 'u8_xhs', title: genreLabels.xhs || '小红书' },
    { id: 'u8_shop', title: genreLabels.shop || '美团' },
    { id: 'u8_portrait', title: '相册' },
    { id: 'u8_wardrobe', title: genreLabels.wardrobe || '衣橱' },
    { id: 'u8_scout', title: '星探' },
    { id: 'u8_forum', title: genreLabels.forum || '论坛' },
    { id: 'theme_studio', title: '主题' },
    { id: 'u8_status', title: '状态' },
    { id: 'u8_bag', title: '背包' },
    { id: 'u8_home', title: genreLabels.home || '居所' },
    { id: 'u8_assistant', title: '管家' },
    { id: 'u8_workshop', title: '工坊' },
    { id: 'u8_copy', title: '副本' },
    { id: '__control__', title: '自由掌控', virtual: true },
    { id: '__beginner__', title: '新手设置', virtual: true },
  ].filter((a) => !dockIds.has(a.id) && (a.virtual || allow(a.id)));

  // 应用本档自定义顺序（若有）
  const savedOrder = Array.isArray(uctx?.local?.desktopOrder) ? uctx.local.desktopOrder : [];
  let gridApps = defaultGridApps;
  if (savedOrder.length > 0) {
    const byId = new Map(defaultGridApps.map((a) => [a.id, a]));
    const ordered = [];
    for (const id of savedOrder) {
      if (byId.has(id)) {
        ordered.push(byId.get(id));
        byId.delete(id);
      }
    }
    for (const rest of byId.values()) ordered.push(rest);
    gridApps = ordered;
  }

  // 用户自建文件夹
  const folders = Array.isArray(uctx?.local?.desktopFolders)
    ? uctx.local.desktopFolders.filter((f) => f && f.id && f.name && Array.isArray(f.appIds))
    : [];
  const inFolderIds = new Set(folders.flatMap((f) => f.appIds));
  const topLevelApps = gridApps.filter((a) => !inFolderIds.has(a.id));
  const folderTiles = folders.map((f) => ({
    id: `folder:${f.id}`,
    folderId: f.id,
    title: f.name,
    isFolder: true,
    children: f.appIds.map((aid) => gridApps.find((a) => a.id === aid)).filter(Boolean),
  })).filter((f) => f.children.length > 0);

  return {
    dockApps,
    gridItems: [...topLevelApps, ...folderTiles],
    allApps: [...gridApps, ...dockApps],
    folders,
  };
}

export function renderAppIconTile(app, tcfg, { onClick, badgeCount = 0, isDock = false, editMode = false, onMove = null, tileIndex = 0 } = {}) {
  const ov = tcfg.appOverrides?.[app.id] || null;
  const label = ov?.label || app.title;
  const colors = getAppIconColors(app.id);
  const iconBox = el('span', { className: 'jh-os83-icon', 'aria-hidden': 'true' });

  if (app.isFolder) {
    iconBox.classList.add('is-folder');
    const miniGrid = el('span', { className: 'jh-os83-folder-mini' });
    for (const ch of (app.children || []).slice(0, 4)) {
      const cCol = getAppIconColors(ch.id);
      miniGrid.appendChild(el('span', { className: 'jh-os83-folder-dot', style: `background:linear-gradient(155deg,${cCol.a},${cCol.b});` }));
    }
    iconBox.appendChild(miniGrid);
  } else if (ov?.iconUrl) {
    const img = el('img', { src: ov.iconUrl, alt: '', draggable: 'false', className: 'jh-os83-icon-img' });
    img.addEventListener('error', () => img.replaceWith(createOs83AppIconNode(app.id, { iconStyle: tcfg.iconStyle, label })), { once: true });
    iconBox.appendChild(img);
  } else if (!ov?.icon && /^(market|custom):/.test(app.id) && app.icon) {
    iconBox.appendChild(el('span', { className: 'jh-os83-icon-char', text: app.icon }));
  } else if (ov?.icon) {
    iconBox.appendChild(el('span', { className: 'jh-os83-icon-char', text: ov.icon }));
  } else {
    const glyphNode = createOs83AppIconNode(app.id, { iconStyle: tcfg.iconStyle, label });
    if (glyphNode.dataset?.whiteBg === '1') iconBox.dataset.whiteBg = '1';
    if (glyphNode.dataset?.ink) iconBox.style.color = glyphNode.dataset.ink;
    iconBox.appendChild(glyphNode);
  }

  iconBox.style.setProperty('--a', ov?.bg || colors.a);
  iconBox.style.setProperty('--b', ov?.bg || colors.b);
  iconBox.dataset.tileIndex = String(tileIndex);
  iconBox.dataset.tileMod3 = String(tileIndex % 3);
  iconBox.dataset.tileMod4 = String(tileIndex % 4);
  if (isDock && tileIndex === 0) iconBox.dataset.dockPrimary = '1';

  const btn = el('button', {
    type: 'button',
    className: `jh-os83-tile${isDock ? ' is-dock' : ''}${editMode ? ' is-editing' : ''}`,
    dataset: { phoneApp: app.id },
    'aria-label': label,
    onClick: () => {
      if (editMode) return;
      onClick?.(app);
    },
  }, [
    iconBox,
    !isDock ? el('em', { className: 'jh-os83-tile-lbl', text: label }) : null,
    badgeCount > 0 ? el('strong', { className: 'jh-os83-badge', text: String(Math.min(99, badgeCount)) }) : null,
  ]);

  if (editMode && !isDock && typeof onMove === 'function') {
    const moveBar = el('div', { className: 'jh-os83-edit-bar' }, [
      el('button', { type: 'button', className: 'jh-os83-edit-mini', text: '‹', 'aria-label': '前移', onClick: (e) => { e.stopPropagation(); onMove(-1); } }),
      el('button', { type: 'button', className: 'jh-os83-edit-mini', text: '›', 'aria-label': '后移', onClick: (e) => { e.stopPropagation(); onMove(1); } }),
    ]);
    btn.appendChild(moveBar);
  }

  return btn;
}

const desktopStateMap = new Map();
function getDesktopState(scopeKey) {
  let st = desktopStateMap.get(scopeKey);
  if (!st) {
    if (desktopStateMap.size > 20) desktopStateMap.clear();
    st = {
      page: 0,
      editMode: false,
      quickPanelOpen: false,
      searchOpen: false,
      searchQuery: '',
      openFolderId: '',
      lockShowPreview: false,
    };
    desktopStateMap.set(scopeKey, st);
  }
  return st;
}

export function renderImmersiveDesktop(model, uctx, {
  cardThemeScope = '',
  narrow = false,
  onOpenApp,
  onOpenTheme,
  onLock,
  onOpenNotifications,
  onClosePhone,
  onRerender,
  toast = () => {},
} = {}) {
  const tcfg = loadPhoneThemeConfig(cardThemeScope);
  const wpCfg = loadPhoneWallpaperConfig(cardThemeScope);
  const wpStyle = resolvePhoneWallpaperStyle(wpCfg);
  const st = getDesktopState(uctx.viewKey);
  const presetObj = PHONE_THEME_PRESETS.find((p) => p.id === tcfg.presetId);
  const effectiveClock = tcfg.clockStyle && tcfg.clockStyle !== 'auto'
    ? tcfg.clockStyle
    : (presetObj?.clockStyle || 'modern_left');

  const clock = getRealDesktopClock(uctx, effectiveClock);
  const todoText = getRealLatestTodo(uctx);
  const unread = getRealUnreadInfo(uctx, model);
  const catalog = buildImmersiveAppCatalog(uctx);
  const perPage = Math.max(4, (tcfg.gridCols || 4) * 2);
  const pageCount = Math.max(1, Math.ceil(catalog.gridItems.length / perPage));
  if (st.page >= pageCount) st.page = pageCount - 1;
  if (st.page < 0) st.page = 0;

  const openEntry = (app) => {
    if (app.isFolder) {
      st.openFolderId = app.folderId;
      onRerender?.();
      return;
    }
    if (app.id === 'theme_studio') {
      onOpenTheme?.();
      return;
    }
    if (app.id === '__control__') {
      globalThis.JinheUniverse?.extensions?.v1?.openControl?.('edit');
      return;
    }
    if (app.id === '__beginner__') {
      globalThis.JinheUniverse?.api?.openBeginnerSetup?.() || globalThis.JinheUniverse?.openBeginnerSetup?.();
      return;
    }
    onOpenApp?.(app.id);
  };

  const root = el('div', {
    className: `jh-os83-home-wrap${narrow ? ' is-mobile-viewport' : ''}`,
    dataset: {
      clockStyle: effectiveClock,
      desktopDark: wpStyle.desktopDark ? '1' : '0',
      universalDesktop: '1',
      flatDesktop: '1',
    },
  });

  // 1. 顶部轻量栏（电脑端显示拟真时间/信号条+快捷入口，手机端不画重复假状态栏只保留轻巧浮动按钮）
  const topUtility = el('div', { className: `jh-os83-topbar${narrow ? ' is-mobile-clean' : ''}` }, [
    !narrow
      ? el('button', {
          type: 'button',
          className: 'jh-os83-status-time',
          text: clock.time,
          title: '点击锁屏；按住可拖动手机位置',
          onClick: () => onLock?.(),
        })
      : el('span', { className: 'jh-os83-mobile-tag', text: tcfg.brandText || uctx.deviceTitle }),
    el('div', { className: 'jh-os83-top-actions' }, [
      el('button', {
        type: 'button',
        className: 'jh-os83-top-pill',
        text: '搜',
        title: '搜索应用与全部功能',
        'aria-label': '搜索应用',
        onClick: () => { st.searchOpen = !st.searchOpen; st.quickPanelOpen = false; onRerender?.(); },
      }),
      el('button', {
        type: 'button',
        className: `jh-os83-top-pill${unread.count > 0 ? ' has-dot' : ''}`,
        text: unread.count > 0 ? `信 ${unread.count}` : '信',
        title: '通知中心',
        'aria-label': '通知中心',
        onClick: () => onOpenNotifications?.(),
      }),
      el('button', {
        type: 'button',
        className: 'jh-os83-top-pill',
        text: '控',
        title: '快捷控制中心（换主题、刷全网、改数值、编辑桌面）',
        'aria-label': '快捷控制中心',
        onClick: () => { st.quickPanelOpen = !st.quickPanelOpen; st.searchOpen = false; onRerender?.(); },
      }),
      el('button', {
        type: 'button',
        className: 'jh-os83-top-pill is-close',
        text: '✕',
        title: '收起随身手机',
        'aria-label': '收起手机',
        onClick: () => onClosePhone?.(),
      }),
      !narrow ? el('span', { className: 'jh-os83-signal', 'aria-hidden': 'true' }, [createSvgGlyph(OS83_SVG_GLYPHS.signal, '0 0 72 19')]) : null,
    ]),
  ]);
  root.appendChild(topUtility);

  // 2. 顶部大号时钟 / 天气 / 地点 / 待办组件区（严格仅展示真实数据，缺失字段留白绝不造假）
  const widgets = tcfg.widgets || { clock: true, weather: true, todo: true };
  const heroArea = el('div', {
    className: `jh-os83-hero is-clock-${effectiveClock}`,
    role: 'button',
    tabindex: '0',
    'aria-label': '点击查看锁屏，长按空白处编辑桌面',
    onClick: () => {
      if (st.editMode) return;
      onLock?.();
    },
    onKeydown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onLock?.();
      }
    },
  });

  if (widgets.clock !== false) {
    const clockNode = el('div', { className: 'jh-os83-clock', text: clock.time });
    const dateNode = el('div', { className: 'jh-os83-date', text: clock.date });
    if (effectiveClock === 'modern_left') {
      heroArea.appendChild(clockNode);
      heroArea.appendChild(dateNode);
      if (widgets.weather !== false && clock.place) {
        heroArea.appendChild(el('div', { className: 'jh-os83-place', text: clock.place }));
      }
      if (widgets.weather !== false && clock.weather) {
        const wBox = el('div', { className: 'jh-os83-weather' }, [
          createSvgGlyph(wpStyle.desktopDark ? OS83_SVG_GLYPHS.moon : OS83_SVG_GLYPHS.sun),
          el('span', { text: clock.weather }),
        ]);
        heroArea.appendChild(wBox);
      }
    } else if (effectiveClock === 'classic_center') {
      heroArea.appendChild(dateNode);
      heroArea.appendChild(clockNode);
      if (widgets.weather !== false && (clock.place || clock.weather)) {
        heroArea.appendChild(el('div', { className: 'jh-os83-place', text: [clock.place, clock.weather].filter(Boolean).join(' · ') }));
      }
    } else if (effectiveClock === 'twilight_todo') {
      heroArea.appendChild(dateNode);
      heroArea.appendChild(clockNode);
      if (widgets.todo !== false && todoText) {
        heroArea.appendChild(
          el('button', {
            type: 'button',
            className: 'jh-os83-todo-pill',
            onClick: (e) => { e.stopPropagation(); onOpenApp?.('u8_notes'); },
          }, [
            el('i', { text: '✓' }),
            el('span', { text: todoText }),
          ]),
        );
      }
    } else {
      // editorial_bold (日落留白)
      const topRow = el('div', { className: 'jh-os83-date is-split' }, [
        el('span', { text: clock.date }),
        widgets.weather !== false && (clock.place || clock.weather)
          ? el('span', { text: [clock.place, clock.weather].filter(Boolean).join(' ') })
          : null,
      ]);
      heroArea.appendChild(topRow);
      heroArea.appendChild(clockNode);
      const subRow = el('div', { className: 'jh-os83-place is-ruled' }, [
        el('span', { text: clock.week }),
        widgets.weather !== false && clock.weather ? el('span', { text: clock.weather }) : el('span', { text: uctx.cardName.slice(0, 10) }),
      ]);
      heroArea.appendChild(subRow);
    }
  }
  root.appendChild(heroArea);

  // 编辑模式提示条
  if (st.editMode) {
    root.appendChild(
      el('div', { className: 'jh-os83-edit-banner' }, [
        el('span', { text: '桌面编辑中：点 ‹ › 调序' }),
        el('div', { style: 'display:flex;gap:6px;' }, [
          el('button', {
            type: 'button',
            className: 'jh-os83-edit-btn',
            text: '＋ 文件夹',
            onClick: async () => {
              const firstTwo = catalog.gridItems.filter((x) => !x.isFolder && !x.virtual).slice(0, 2);
              if (firstTwo.length < 2) return toast('至少需要两个桌面应用才能建文件夹', 'info');
              uctx.local.desktopFolders ??= [];
              uctx.local.desktopFolders.push({ id: `f_${Date.now().toString(36)}`, name: '常用合集', appIds: firstTwo.map((x) => x.id) });
              await uctx.saveChat(uctx.local);
              toast('已新建文件夹「常用合集」', 'info');
              onRerender?.();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-os83-edit-btn',
            text: '恢复默认',
            onClick: async () => {
              delete uctx.local.desktopOrder;
              delete uctx.local.desktopFolders;
              await uctx.saveChat(uctx.local);
              toast('已恢复默认桌面排列', 'info');
              onRerender?.();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-os83-edit-btn is-done',
            text: '完成',
            onClick: () => { st.editMode = false; onRerender?.(); },
          }),
        ]),
      ]),
    );
  }

  // 3. 四列多页应用网格
  const pageSlice = catalog.gridItems.slice(st.page * perPage, (st.page + 1) * perPage);
  const grid = el('div', {
    className: `jh-os83-grid${st.page > 0 ? ' is-secondary-page' : ''}`,
    dataset: { desktopPage: String(st.page) },
  });
  pageSlice.forEach((app, idx) => {
    const absIndex = st.page * perPage + idx;
    grid.appendChild(
      renderAppIconTile(app, tcfg, {
        onClick: openEntry,
        editMode: st.editMode,
        tileIndex: absIndex,
        onMove: async (delta) => {
          const order = catalog.gridItems.filter((x) => !x.isFolder).map((x) => x.id);
          const pos = order.indexOf(app.id);
          const target = pos + delta;
          if (pos < 0 || target < 0 || target >= order.length) return;
          const tmp = order[pos];
          order[pos] = order[target];
          order[target] = tmp;
          uctx.local.desktopOrder = order;
          await uctx.saveChat(uctx.local);
          onRerender?.();
        },
      }),
    );
  });
  root.appendChild(grid);

  // 4. 分页指示点（点按切换，且整屏支持左右滑动翻页）
  const dots = el('button', {
    type: 'button',
    className: 'jh-os83-dots',
    'aria-label': st.page + 1 < pageCount ? '下一页应用' : '回到首页应用',
    onClick: () => {
      st.page = (st.page + 1) % pageCount;
      onRerender?.();
    },
  }, Array.from({ length: pageCount }, (_, i) => el('i', { className: i === st.page ? 'on' : '' })));
  root.appendChild(dots);

  // 5. 四常驻毛玻璃 Dock（与网格严格去重）
  const dock = el('div', {
    className: 'jh-os83-dock',
    dataset: { phoneDock: '1', universalDock: '1' },
  }, catalog.dockApps.map((app, idx) =>
    renderAppIconTile(app, tcfg, {
      onClick: openEntry,
      badgeCount: app.id === 'u8_chat' ? unread.count : 0,
      isDock: true,
      tileIndex: idx,
    }),
  ));
  root.appendChild(dock);

  // 绑定左右滑屏翻页 + 长按空白区进入编辑模式
  let px = 0;
  let py = 0;
  let longPressTimer = 0;
  root.addEventListener('pointerdown', (e) => {
    px = e.clientX;
    py = e.clientY;
    if (!e.target?.closest?.('button, input')) {
      longPressTimer = setTimeout(() => {
        st.editMode = true;
        onRerender?.();
      }, 550);
    }
  });
  const clearLong = () => { if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = 0; } };
  root.addEventListener('pointermove', (e) => {
    if (Math.hypot(e.clientX - px, e.clientY - py) > 12) clearLong();
  });
  root.addEventListener('pointercancel', clearLong);
  root.addEventListener('pointerup', (e) => {
    clearLong();
    if (st.quickPanelOpen || st.searchOpen || st.openFolderId) return;
    const dx = e.clientX - px;
    const dy = Math.abs(e.clientY - py);
    if (pageCount > 1 && Math.abs(dx) >= 42 && Math.abs(dx) > dy * 1.4) {
      st.page = dx < 0 ? (st.page + 1) % pageCount : (st.page - 1 + pageCount) % pageCount;
      onRerender?.();
    }
  });

  // 6. 文件夹展开弹层
  if (st.openFolderId) {
    const folder = catalog.gridItems.find((x) => x.isFolder && x.folderId === st.openFolderId);
    if (folder) {
      const sheet = el('div', { className: 'jh-os83-overlay-sheet', onClick: () => { st.openFolderId = ''; onRerender?.(); } }, [
        el('div', { className: 'jh-os83-folder-modal', onClick: (e) => e.stopPropagation() }, [
          el('div', { className: 'jh-u8-wx-top' }, [
            el('strong', { text: folder.title }),
            el('button', {
              type: 'button',
              className: 'jh-gp-pill',
              text: '解散文件夹',
              onClick: async () => {
                uctx.local.desktopFolders = (uctx.local.desktopFolders || []).filter((f) => f.id !== folder.folderId);
                st.openFolderId = '';
                await uctx.saveChat(uctx.local);
                onRerender?.();
              },
            }),
          ]),
          el('div', { className: 'jh-os83-grid' }, folder.children.map((ch, ci) =>
            renderAppIconTile(ch, tcfg, { onClick: (a) => { st.openFolderId = ''; openEntry(a); }, tileIndex: ci }),
          )),
        ]),
      ]);
      root.appendChild(sheet);
    } else {
      st.openFolderId = '';
    }
  }

  // 7. 快捷控制中心抽屉（收纳旧桌面杂乱管理入口）
  if (st.quickPanelOpen) {
    const winCfg = loadPhoneWindowConfig();
    const cc = el('div', { className: 'jh-os83-overlay-sheet', onClick: () => { st.quickPanelOpen = false; onRerender?.(); } }, [
      el('div', { className: 'jh-os83-cc-card', dataset: { quickControlCenter: '1' }, onClick: (e) => e.stopPropagation() }, [
        el('div', { className: 'jh-u8-wx-top' }, [
          el('strong', { text: '快捷控制中心' }),
          el('button', { type: 'button', className: 'jh-gp-pill', text: '关闭', onClick: () => { st.quickPanelOpen = false; onRerender?.(); } }),
        ]),
        el('div', { className: 'jh-os83-cc-label', text: '一键切换整机主题' }),
        el('div', { className: 'jh-os83-cc-themes' }, OS83_THEMES.map((th) =>
          el('button', {
            type: 'button',
            className: `jh-gp-pill${tcfg.presetId === th.id ? ' is-active' : ''}`,
            text: th.name,
            onClick: () => {
              savePhoneThemeConfig(applyPresetToThemeConfig(tcfg, th.id), cardThemeScope);
              savePhoneWallpaperConfig({ ...wpCfg, presetId: th.id, dim: 'none' }, cardThemeScope);
              toast(`已切换主题：${th.name}`, 'info');
              onRerender?.();
            },
          }),
        )),
        el('div', { className: 'jh-os83-cc-label', text: '小手机联动模式' }),
        (() => {
          const isSync = uctx?.local?.phoneSyncMode === 'story_sync';
          return el('div', { className: 'jh-os83-cc-themes', dataset: { phoneSyncToggle: '1' } }, [
            el('button', {
              type: 'button',
              className: `jh-gp-pill${!isSync ? ' is-active' : ''}`,
              text: '🫧 独立番外',
              title: '默认模式：手机里的聊天与翻看记录只存本档，不自动注入主线剧情',
              onClick: async () => {
                uctx.local.phoneSyncMode = 'standalone';
                await uctx.saveChat(uctx.local);
                toast('已切换为「独立番外」模式（不打扰主线剧情）', 'info');
                onRerender?.();
              },
            }),
            el('button', {
              type: 'button',
              className: `jh-gp-pill${isSync ? ' is-active' : ''}`,
              text: '🔗 剧情同步',
              title: '开启后：下一轮主线正文会自然知晓你在手机里刚聊过或翻到的精简内容',
              onClick: async () => {
                uctx.local.phoneSyncMode = 'story_sync';
                await uctx.saveChat(uctx.local);
                toast('已开启「剧情同步」：下一轮正文将自然知晓手机最新互动', 'info');
                onRerender?.();
              },
            }),
          ]);
        })(),
        el('div', { className: 'jh-os83-cc-label', text: '快捷工具与外观' }),
        el('div', { className: 'jh-os83-cc-grid' }, [
          el('button', {
            type: 'button',
            className: 'jh-os83-cc-tile',
            text: '✨ 1次AI刷全网',
            onClick: async (e) => {
              const b = e.currentTarget;
              if (b.disabled) return;
              b.disabled = true;
              b.textContent = '刷新中…';
              try {
                await runOneTapAllSocialRefresh(uctx, { api: globalThis.JinheUniverse, toast });
              } finally {
                b.disabled = false;
                b.textContent = '✨ 1次AI刷全网';
              }
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-os83-cc-tile',
            text: '✏️ 自由改数值',
            onClick: () => { st.quickPanelOpen = false; globalThis.JinheUniverse?.extensions?.v1?.openControl?.('edit'); },
          }),
          el('button', {
            type: 'button',
            className: 'jh-os83-cc-tile',
            text: '✨ 小白设置 / 繁简',
            onClick: () => { st.quickPanelOpen = false; globalThis.JinheUniverse?.api?.openBeginnerSetup?.() || globalThis.JinheUniverse?.openBeginnerSetup?.(); },
          }),
          el('button', {
            type: 'button',
            className: 'jh-os83-cc-tile',
            text: tcfg.isLight ? '🌙 切深色内页' : '☀️ 切浅色内页',
            onClick: () => {
              const nl = !tcfg.isLight;
              savePhoneThemeConfig({
                ...tcfg,
                presetId: 'custom',
                isLight: nl,
                paperBg: nl ? '#f4f5f8' : '#1b1628',
                tileBg: nl ? '#ffffff' : '#2c243d',
                textColor: nl ? '#142531' : '#f8f4ff',
                subTextColor: nl ? '#536271' : '#c4b6d4',
              }, cardThemeScope);
              onRerender?.();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-os83-cc-tile',
            text: '✎ 编辑桌面排序',
            onClick: () => { st.quickPanelOpen = false; st.editMode = true; onRerender?.(); },
          }),
          el('button', {
            type: 'button',
            className: 'jh-os83-cc-tile',
            text: narrow ? (winCfg.mobileMode === 'sheet' ? '📱 切全屏' : '📱 切半屏') : (winCfg.passThrough ? '🪟 退出悬浮' : '🪟 悬浮穿透'),
            onClick: () => {
              if (narrow) {
                const nm = winCfg.mobileMode === 'sheet' ? 'full' : 'sheet';
                savePhoneWindowConfig({ ...winCfg, mobileMode: nm, prevMobileMode: nm });
              } else {
                savePhoneWindowConfig({ ...winCfg, passThrough: !winCfg.passThrough });
              }
              st.quickPanelOpen = false;
              onRerender?.();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-os83-cc-tile',
            text: '🔒 锁定屏幕',
            onClick: () => { st.quickPanelOpen = false; onLock?.(); },
          }),
          el('button', {
            type: 'button',
            className: 'jh-os83-cc-tile',
            text: '↩ 切回经典布局',
            onClick: () => {
              savePhoneThemeConfig({ ...tcfg, desktopLayout: 'classic' }, cardThemeScope);
              st.quickPanelOpen = false;
              toast('已切换为经典 8.2 桌面布局（可在主题工坊随时切回沉浸桌面）', 'info');
              onRerender?.();
            },
          }),
        ]),
      ]),
    ]);
    root.appendChild(cc);
  }

  // 8. 应用搜索与全部应用抽屉（100% 本地检索，0 Token）
  if (st.searchOpen) {
    const qInp = el('input', {
      type: 'search',
      className: 'jh-phone-input jh-os83-search-input',
      placeholder: '搜应用名（如 微信、衣橱、状态、主题）',
      value: st.searchQuery,
    });
    const listWrap = el('div', { className: 'jh-os83-grid' });
    const renderMatches = () => {
      listWrap.textContent = '';
      const q = st.searchQuery.trim().toLowerCase();
      const hits = catalog.allApps.filter((a) => !q || a.title.toLowerCase().includes(q) || a.id.toLowerCase().includes(q));
      if (!hits.length) {
        listWrap.appendChild(el('div', { className: 'jh-phone-empty', style: 'grid-column:1/-1;', text: '没有找到匹配的应用' }));
        return;
      }
      hits.forEach((a, i) => {
        listWrap.appendChild(renderAppIconTile(a, tcfg, { onClick: (app) => { st.searchOpen = false; openEntry(app); }, tileIndex: i }));
      });
    };
    qInp.addEventListener('input', () => {
      st.searchQuery = qInp.value;
      renderMatches();
    });
    renderMatches();

    const searchSheet = el('div', { className: 'jh-os83-overlay-sheet', onClick: () => { st.searchOpen = false; onRerender?.(); } }, [
      el('div', { className: 'jh-os83-cc-card', dataset: { appSearchDrawer: '1' }, onClick: (e) => e.stopPropagation() }, [
        el('div', { className: 'jh-u8-wx-top' }, [
          el('strong', { text: '全部应用与搜索' }),
          el('button', { type: 'button', className: 'jh-gp-pill', text: '关闭', onClick: () => { st.searchOpen = false; onRerender?.(); } }),
        ]),
        qInp,
        listWrap,
      ]),
    ]);
    root.appendChild(searchSheet);
    setTimeout(() => qInp.focus?.(), 30);
  }

  return root;
}

export function renderImmersiveLockscreen(model, uctx, {
  cardThemeScope = '',
  narrow = false,
  onUnlock,
  onRerender,
} = {}) {
  const tcfg = loadPhoneThemeConfig(cardThemeScope);
  const wpCfg = loadPhoneWallpaperConfig(cardThemeScope);
  const wpStyle = resolvePhoneWallpaperStyle(wpCfg);
  const st = getDesktopState(uctx.viewKey);
  const presetObj = PHONE_THEME_PRESETS.find((p) => p.id === tcfg.presetId);
  const effectiveClock = tcfg.clockStyle && tcfg.clockStyle !== 'auto'
    ? tcfg.clockStyle
    : (presetObj?.clockStyle || 'modern_left');

  const clock = getRealDesktopClock(uctx, effectiveClock);
  const unread = getRealUnreadInfo(uctx, model);

  const lock = el('div', {
    className: `jh-os83-lock is-clock-${effectiveClock}${narrow ? ' is-mobile-viewport' : ''}`,
    dataset: { phoneSurface: 'lockscreen', desktopDark: wpStyle.desktopDark ? '1' : '0' },
    role: 'button',
    tabindex: '0',
    'aria-label': '轻点解锁进入桌面',
    onClick: () => onUnlock?.(),
  }, [
    el('div', { className: 'jh-os83-date', text: clock.date }),
    el('div', { className: 'jh-os83-clock', text: clock.time }),
    unread.count > 0
      ? el('div', {
          className: 'jh-os83-lock-notice',
          onClick: (e) => {
            e.stopPropagation();
            st.lockShowPreview = !st.lockShowPreview;
            onRerender?.();
          },
        }, [
          el('span', { className: 'jh-os83-lock-ico' }, [createOs83AppIconNode('u8_chat', { iconStyle: tcfg.iconStyle })]),
          el('div', { className: 'jh-os83-lock-copy' }, [
            el('strong', { text: `${uctx?.meta?.channel || '微信'} · ${unread.count} 条新消息` }),
            el('span', {
              text: st.lockShowPreview && unread.latest
                ? `${unread.latest.sender}：${String(unread.latest.text || '').slice(0, 32)}`
                : '私信内容已隐藏（轻点此卡预览，轻点空白解锁）',
            }),
          ]),
        ])
      : null,
    el('small', { className: 'jh-os83-lock-hint', text: '轻点解锁' }),
  ]);

  return lock;
}
