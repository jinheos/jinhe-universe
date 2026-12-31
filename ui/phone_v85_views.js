/**
 * 金河宇宙 OS 8.5 · 随身机纯 DOM 正式界面层（懒加载，零 innerHTML / eval）
 *
 * 严格遵循「大中枢管理游戏 / 沉浸舞台扮演主角 / 随身机过生活」边界：
 * 1. 九号机三屏生活桌面（底栏 4 格 + 第一屏 12 格日常 + 第二屏 12 格社交娱乐 + 第三屏我的应用）；
 * 2. 私人备忘录（默认绝不进 AI，仅经二次确认手工「收藏到太史令」）；
 * 3. 生活日历（约会/生日/活动提醒，过滤隐藏人物、锁屏脱敏）；
 * 4. 全机系统搜索（双字中文倒排、先权限复验再计数、锁屏只搜应用）；
 * 5. 壳内高德式导航地图（留在手机壳内不关闭手机跳万世舆图，复用大地图底座）；
 * 6. 精简 12 项手机设置 + 动态功能连接状态与大中枢跳转回返。
 */

import {
  COUNTY_LIFE_DESKTOP_SPEC,
  PHONE_SETTINGS_SECTIONS,
  CONTACT_VS_ACTOR_BOUNDARY,
  buildCountyLifeDesktopModel,
  buildFeatureConnectionStatus,
  createHubShortcutRouter,
} from '../core/phone_v85_runtime.js';
import {
  createPrivateNotesManager,
  buildLifeCalendarModel,
  createUnifiedSearchIndex,
} from '../core/phone_v85_history.js';
import {
  PHONE_MAP_SHELL_SPEC,
  handleMapPlaceAction,
} from '../core/phone_v85_trip.js';
import {
  PHONE_APP_STORE_SPEC,
  createPhoneCameraAction,
  createUndercoverGame,
} from '../core/phone_v85_life.js';
import { MOMENTS_EIGHT_TOPICS } from '../core/phone_v85_buzz.js';
import { PEEK_KNOWLEDGE_BOUNDARY } from '../core/phone_v85_peek.js';

const NOTES_STORAGE_PREFIX = 'jinhe_os85_private_notes_v1:';
const CALENDAR_STORAGE_PREFIX = 'jinhe_os85_life_calendar_v1:';
const PINNED_HUB_PREFIX = 'jinhe_os85_pinned_hub_v1:';

const APP_META_CATALOG = Object.freeze({
  chat: { label: '微信', icon: '💬' },
  phone_dialer: { label: '电话', icon: '📞' },
  app_camera: { label: '相机', icon: '📷' },
  album: { label: '相册', icon: '🖼️' },
  moments: { label: '朋友圈', icon: '⭕' },
  map: { label: '地图', icon: '🗺️' },
  wallet: { label: '钱包', icon: '💰' },
  app_calendar: { label: '日历', icon: '📅' },
  county_local: { label: '同城', icon: '🏙️' },
  app_meituan: { label: '美团', icon: '🛵' },
  app_taohuo: { label: '淘货', icon: '🛍️' },
  app_store: { label: '应用商店', icon: '🧩' },
  app_tieba: { label: '贴吧', icon: '📌' },
  app_douyin: { label: '抖音', icon: '🎵' },
  app_xhs: { label: '小红书', icon: '📕' },
  settings: { label: '设置', icon: '⚙️' },
  app_weibo: { label: '微博', icon: '🔥' },
  app_instagram: { label: 'Instagram', icon: '📸' },
  app_x: { label: 'X', icon: '✖️' },
  app_video: { label: '视频平台', icon: '🎬' },
  app_music: { label: '音乐', icon: '🎧' },
  app_games: { label: '游戏中心', icon: '🎮' },
  app_jianghu: { label: '金河江湖', icon: '🏮' },
  county_browser: { label: '浏览器', icon: '🌐' },
  app_notes: { label: '备忘录', icon: '📝' },
  app_sms: { label: '短信', icon: '✉️' },
  app_mail: { label: '邮件', icon: '📧' },
  app_entertainment: { label: '其他娱乐', icon: '🎲' },
});

function safeReadJson(storageKey, fallback) {
  if (!storageKey) return fallback;
  try {
    const raw = globalThis.localStorage?.getItem?.(storageKey);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(storageKey, value) {
  if (!storageKey) return false;
  try {
    globalThis.localStorage?.setItem?.(storageKey, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadPinnedHubShortcuts(scopeKey = '') {
  if (!scopeKey) return [];
  const arr = safeReadJson(`${PINNED_HUB_PREFIX}${scopeKey}`, []);
  return Array.isArray(arr) ? arr.filter((x) => x && x.id) : [];
}

export function savePinnedHubShortcuts(scopeKey = '', list = []) {
  if (!scopeKey) return false;
  return safeWriteJson(`${PINNED_HUB_PREFIX}${scopeKey}`, Array.isArray(list) ? list : []);
}

const sharedHubRouter = createHubShortcutRouter();
export function getSharedHubShortcutRouter() {
  return sharedHubRouter;
}

/**
 * 1. 九号机全新三屏「生活」桌面视图
 */
export function renderV85LifeDesktopView({
  el,
  model = {},
  scopeKey = '',
  locked = false,
  installedApps = [],
  onOpenApp = () => {},
  onOpenSearch = () => {},
  onSwitchClassic = null,
  toast = () => {},
} = {}) {
  let activePage = 0; // 0: 日常生活 | 1: 社交娱乐 | 2: 我的应用
  let balanceMasked = false;
  const pinnedHubShortcuts = loadPinnedHubShortcuts(scopeKey);

  const root = el('div', { className: 'jh-v85-desktop', dataset: { v85Desktop: '1' } });

  const renderInner = () => {
    while (root.firstChild) root.removeChild(root.firstChild);
    const cashVal = typeof model?.countyPhone?.money === 'number'
      ? model.countyPhone.money
      : (typeof model?.statusBar?.cash === 'number' ? model.statusBar.cash : null);
    const desktop = buildCountyLifeDesktopModel({
      gameTime: model?.statusBar?.timeText || model?.statusBar?.gameTime || '',
      placeName: model?.statusBar?.placeName || '',
      weather: model?.statusBar?.weather || '',
      balanceYuan: cashVal,
      balanceMasked,
      locked,
      installedApps,
      pinnedHubShortcuts,
      layout: 'life',
    });

    // 顶部时间、地点与生活小组件
    const hero = el('section', { className: 'jh-v85-life-hero' }, [
      el('div', { className: 'jh-v85-hero-top' }, [
        el('div', { className: 'jh-v85-hero-time', text: desktop.header.gameTime || '金河县' }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-ghost',
          text: '🔍 搜全机',
          onClick: () => onOpenSearch(),
        }),
      ]),
      el('div', { className: 'jh-v85-hero-meta' }, [
        el('button', {
          type: 'button',
          className: 'jh-v85-chip-btn',
          text: `📍 ${desktop.header.placeName || '查看地图'}`,
          onClick: () => onOpenApp('map'),
        }),
        desktop.header.weather
          ? el('span', { className: 'jh-v85-chip-static', text: desktop.header.weather })
          : null,
        desktop.lifeWidget.hasBalance
          ? el('button', {
              type: 'button',
              className: 'jh-v85-chip-btn',
              text: desktop.lifeWidget.balanceDisplay,
              title: '点击切换余额显示/遮挡',
              onClick: () => { balanceMasked = !balanceMasked; renderInner(); },
            })
          : null,
      ]),
      desktop.todayLead
        ? el('button', {
            type: 'button',
            className: 'jh-v85-lead-bar',
            text: desktop.todayLead.title,
            onClick: () => onOpenApp(desktop.todayLead.route),
          })
        : null,
    ]);
    root.appendChild(hero);

    // 三屏分页切换条
    const pageNames = ['我的日常生活', '社交与娱乐', '我的应用'];
    const pager = el('div', { className: 'jh-v85-pager', role: 'tablist' }, pageNames.map((label, idx) => (
      el('button', {
        type: 'button',
        className: `jh-v85-page-tab${activePage === idx ? ' is-active' : ''}`,
        text: label,
        onClick: () => { activePage = idx; renderInner(); },
      })
    )));
    root.appendChild(pager);

    // 图标网格
    const pageLists = [desktop.page1, desktop.page2, desktop.page3];
    const currentList = pageLists[activePage] || [];
    const grid = el('div', { className: 'jh-v85-grid', dataset: { v85Page: String(activePage + 1) } });
    if (currentList.length === 0 && activePage === 2) {
      grid.appendChild(el('div', {
        className: 'jh-phone-empty',
        text: '这里收纳你从应用商店安装的应用，以及你在设置里主动固定的大中枢快捷方式。',
      }));
    } else {
      for (const appId of currentList) {
        const meta = APP_META_CATALOG[appId] || { label: String(appId).replace(/^hub:|^market:/, ''), icon: '📱' };
        grid.appendChild(el('button', {
          type: 'button',
          className: 'jh-v85-tile',
          dataset: { phoneApp: appId },
          onClick: () => {
            if (appId === 'app_camera') {
              const cam = createPhoneCameraAction({ imageServiceReady: Boolean(model?.mediaReady) });
              if (!cam.ok) {
                toast(`${cam.message} 可前往设置连接，或从相册选择。`, 'info');
              }
            }
            onOpenApp(appId);
          },
        }, [
          el('span', { className: 'jh-v85-tile-icon', text: meta.icon }),
          el('span', { className: 'jh-v85-tile-label', text: meta.label }),
        ]));
      }
    }
    root.appendChild(grid);

    // 固定底栏（4 格：微信、电话、相机、相册）
    const dock = el('div', { className: 'jh-v85-dock', dataset: { v85Dock: '1' } }, desktop.dock.map((appId) => {
      const meta = APP_META_CATALOG[appId] || { label: appId, icon: '📱' };
      return el('button', {
        type: 'button',
        className: 'jh-v85-dock-btn',
        dataset: { phoneApp: appId },
        onClick: () => onOpenApp(appId),
      }, [
        el('span', { className: 'jh-v85-tile-icon', text: meta.icon }),
        el('span', { className: 'jh-v85-tile-label', text: meta.label }),
      ]);
    }));
    root.appendChild(dock);

    if (typeof onSwitchClassic === 'function') {
      root.appendChild(el('div', { className: 'jh-v85-footer-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-ghost',
          text: '切回经典桌面布局',
          onClick: () => onSwitchClassic(),
        }),
      ]));
    }
  };

  renderInner();
  return root;
}

/**
 * 2. 私人备忘录视图（默认绝不进 AI，仅经二次确认才「收藏到太史令」）
 */
export function renderV85PrivateNotesView({
  el,
  scopeKey = '',
  onHandoffToTaishiling = null,
  toast = () => {},
} = {}) {
  const storageKey = scopeKey ? `${NOTES_STORAGE_PREFIX}${scopeKey}` : '';
  const initial = safeReadJson(storageKey, []);
  const mgr = createPrivateNotesManager(Array.isArray(initial) ? initial : []);
  let pendingConfirm = null;

  const persist = () => {
    if (!storageKey) return;
    safeWriteJson(storageKey, mgr.list());
  };

  const root = el('div', { className: 'jh-phone-body jh-v85-notes', dataset: { v85Notes: '1' } });

  const renderInner = () => {
    while (root.firstChild) root.removeChild(root.firstChild);

    root.appendChild(el('div', { className: 'jh-v85-privacy-banner' }, [
      el('strong', { text: '本机私人备忘录' }),
      el('span', {
        text: scopeKey
          ? '默认完全私密，绝不进入 AI 上下文，不与太史令自动互通。如需归档剧情，请手动点单条「收藏到太史令」。'
          : '当前缺少稳定存档作用域，仅支持临时查看，不写入共享存储。',
      }),
    ]));

    // 新建表单
    const titleInput = el('input', { type: 'text', className: 'jh-input', placeholder: '标题（可选）' });
    const bodyInput = el('textarea', { className: 'jh-input', rows: 2, placeholder: '写下私人便签、购物清单或想法…' });
    const addBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-primary',
      text: '保存私人备忘',
      disabled: !scopeKey,
      onClick: () => {
        const body = String(bodyInput.value || '').trim();
        const title = String(titleInput.value || '').trim();
        if (!body && !title) return toast('请先输入备忘内容', 'info');
        mgr.upsert({ title: title || '随手记', body });
        persist();
        renderInner();
      },
    });
    root.appendChild(el('div', { className: 'jh-v85-note-composer' }, [titleInput, bodyInput, addBtn]));

    // 二次确认面板（收藏到太史令）
    if (pendingConfirm) {
      root.appendChild(el('div', { className: 'jh-v85-confirm-card', dataset: { taishilingConfirm: '1' } }, [
        el('strong', { text: '确认收藏到大中枢「金河太史令」？' }),
        el('p', { text: `标题：${pendingConfirm.preview.title}｜正文：${pendingConfirm.preview.body || '（空）'}` }),
        el('div', { className: 'jh-v85-btn-row' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '确认收藏到太史令',
            onClick: () => {
              const res = mgr.confirmCollectToTaishiling(pendingConfirm.confirmToken, { confirmed: true, scopeKey });
              pendingConfirm = null;
              if (res.ok) {
                persist();
                if (typeof onHandoffToTaishiling === 'function') onHandoffToTaishiling(res.handoff);
                toast('已收藏至大中枢「金河太史令」', 'success');
              }
              renderInner();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '取消',
            onClick: () => {
              mgr.confirmCollectToTaishiling(pendingConfirm.confirmToken, { confirmed: false });
              pendingConfirm = null;
              renderInner();
            },
          }),
        ]),
      ]));
    }

    // 备忘列表
    const list = mgr.list();
    if (list.length === 0) {
      root.appendChild(el('div', { className: 'jh-phone-empty', text: '还没有私人备忘录。' }));
    } else {
      for (const n of list) {
        root.appendChild(el('article', { className: 'jh-v85-note-card', dataset: { noteId: n.id } }, [
          el('div', { className: 'jh-v85-note-head' }, [
            el('strong', { text: `${n.pinned ? '📌 ' : ''}${n.title || '随手记'}` }),
            el('span', { className: 'jh-v85-tag', text: n.syncedToTaishiling ? '已手动收藏到太史令' : '仅本机私密' }),
          ]),
          n.body ? el('p', { className: 'jh-v85-note-body', text: n.body }) : null,
          el('div', { className: 'jh-v85-btn-row' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: n.pinned ? '取消置顶' : '置顶',
              onClick: () => { mgr.upsert({ id: n.id, pinned: !n.pinned }); persist(); renderInner(); },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: '收藏到太史令',
              onClick: () => {
                const req = mgr.requestCollectToTaishiling(n.id);
                if (req.ok) { pendingConfirm = req; renderInner(); }
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: '删除',
              onClick: () => { mgr.remove(n.id); persist(); renderInner(); },
            }),
          ]),
        ]));
      }
    }
  };

  renderInner();
  return root;
}

/**
 * 3. 生活日历视图（约会、生日、活动提醒；过滤隐藏人物、锁屏脱敏）
 */
export function renderV85LifeCalendarView({
  el,
  model = {},
  scopeKey = '',
  locked = false,
  onOpenMap = () => {},
  toast = () => {},
} = {}) {
  const storageKey = scopeKey ? `${CALENDAR_STORAGE_PREFIX}${scopeKey}` : '';
  const reminders = safeReadJson(storageKey, []);
  const root = el('div', { className: 'jh-phone-body jh-v85-calendar', dataset: { v85Calendar: '1' } });

  const renderInner = () => {
    while (root.firstChild) root.removeChild(root.firstChild);
    const cal = buildLifeCalendarModel({
      appointments: Array.isArray(model?.appointments) ? model.appointments : [],
      birthdays: Array.isArray(model?.birthdays) ? model.birthdays : [],
      reminders: Array.isArray(reminders) ? reminders : [],
      hiddenActorIds: Array.isArray(model?.hiddenActorIds) ? model.hiddenActorIds : [],
      locked,
    });

    const titleIn = el('input', { type: 'text', className: 'jh-input', placeholder: '添加生活提醒（如：买花 / 约饭）' });
    const dateIn = el('input', { type: 'text', className: 'jh-input', placeholder: '日期（如：今天 / 周五）' });
    root.appendChild(el('div', { className: 'jh-v85-cal-add' }, [
      titleIn,
      dateIn,
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-primary',
        text: '加入日历',
        disabled: !scopeKey,
        onClick: () => {
          const title = String(titleIn.value || '').trim();
          if (!title) return toast('请输入提醒内容', 'info');
          reminders.push({
            id: `rem_${Date.now()}`,
            dateKey: String(dateIn.value || '今天').trim() || '今天',
            timeText: '全天',
            title,
          });
          safeWriteJson(storageKey, reminders);
          renderInner();
        },
      }),
    ]));

    if (cal.entries.length === 0) {
      root.appendChild(el('div', { className: 'jh-phone-empty', text: '近期暂无约会、生日或提醒。' }));
    } else {
      for (const [dateKey, list] of Object.entries(cal.byDate)) {
        const sec = el('section', { className: 'jh-v85-cal-day' }, [
          el('h4', { text: dateKey }),
        ]);
        for (const item of list) {
          sec.appendChild(el('div', { className: 'jh-v85-cal-row' }, [
            el('div', {}, [
              el('strong', { text: item.title }),
              el('small', { text: [item.timeText, item.placeName].filter(Boolean).join(' · ') }),
            ]),
            item.placeName && !locked
              ? el('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-ghost',
                  text: '看地图',
                  onClick: () => onOpenMap(item.placeName),
                })
              : null,
          ]));
        }
        root.appendChild(sec);
      }
    }
  };

  renderInner();
  return root;
}

/**
 * 4. 全机系统搜索视图（双字中文倒排，先权限复验再计数，锁屏只搜应用）
 */
export function renderV85UnifiedSearchView({
  el,
  model = {},
  scopeKey = '',
  locked = false,
  onOpenRoute = () => {},
} = {}) {
  const idx = createUnifiedSearchIndex();
  for (const [id, meta] of Object.entries(APP_META_CATALOG)) {
    idx.upsert({ id: `app:${id}`, group: 'app', title: meta.label, targetRoute: id, snippet: '本机应用' });
  }
  const savedNotes = scopeKey ? safeReadJson(`${NOTES_STORAGE_PREFIX}${scopeKey}`, []) : [];
  for (const n of (Array.isArray(savedNotes) ? savedNotes : [])) {
    idx.upsert({ id: `note:${n.id}`, group: 'note', title: n.title || '备忘录', snippet: n.body || '', targetRoute: 'app_notes' });
  }
  const savedCal = scopeKey ? safeReadJson(`${CALENDAR_STORAGE_PREFIX}${scopeKey}`, []) : [];
  for (const c of (Array.isArray(savedCal) ? savedCal : [])) {
    idx.upsert({ id: `cal:${c.id}`, group: 'calendar', title: c.title || '提醒', snippet: c.dateKey || '', targetRoute: 'app_calendar' });
  }
  if (model?.statusBar?.placeName) {
    idx.upsert({ id: 'place:current', group: 'place', title: model.statusBar.placeName, snippet: '当前所在地点', targetRoute: 'map' });
  }

  const root = el('div', { className: 'jh-phone-body jh-v85-search', dataset: { v85Search: '1' } });
  const input = el('input', { type: 'search', className: 'jh-input', placeholder: locked ? '锁屏状态下仅可搜索应用…' : '搜索应用、聊天、地点、备忘录、日历…' });
  const resultsBox = el('div', { className: 'jh-v85-search-results' });

  const renderHits = (q) => {
    while (resultsBox.firstChild) resultsBox.removeChild(resultsBox.firstChild);
    const res = idx.search(q, { locked });
    if (!q.trim()) {
      resultsBox.appendChild(el('div', { className: 'jh-phone-empty', text: '输入关键词实时搜索本档有权访问的内容（本地检索，零模型调用）。' }));
      return;
    }
    if (res.totalAuthorizedHits === 0) {
      resultsBox.appendChild(el('div', { className: 'jh-phone-empty', text: `没有找到与「${q}」相关的本档内容。` }));
      return;
    }
    for (const [group, data] of Object.entries(res.groups)) {
      const sec = el('section', { className: 'jh-v85-search-group' }, [
        el('h4', { text: `${group}（${data.total}）` }),
      ]);
      for (const hit of data.items) {
        sec.appendChild(el('button', {
          type: 'button',
          className: 'jh-v85-search-item',
          onClick: () => onOpenRoute(hit.targetRoute),
        }, [
          el('strong', { text: hit.title }),
          el('small', { text: hit.snippet }),
        ]));
      }
      resultsBox.appendChild(sec);
    }
  };

  input.addEventListener('input', () => renderHits(input.value));
  root.appendChild(input);
  root.appendChild(resultsBox);
  renderHits('');
  return root;
}

/**
 * 5. 壳内高德式导航地图视图（始终留在手机壳内，不关闭手机跳万世舆图）
 */
export function renderV85InShellMapView({
  el,
  model = {},
  onShareToWechat = null,
  onDraftToStory = null,
  onOpenWorldMap = null,
  toast = () => {},
} = {}) {
  const currentPlace = model?.statusBar?.placeName || '解放路夜市';
  const places = Array.isArray(model?.places) && model.places.length > 0
    ? model.places
    : [
        { id: 'pl_curr', name: currentPlace, category: '当前位置', summary: '你目前所在的位置' },
        { id: 'pl_bridge', name: '西河桥头', category: '附近地标', summary: '夜市口常约见面的桥头' },
        { id: 'pl_bbq', name: '老街烧烤摊', category: '附近美食', summary: '晚上热闹的夜宵摊' },
        { id: 'pl_shop', name: '金河便利店', category: '附近店铺', summary: '日常补给与零食饮料' },
      ];

  let keyword = '';
  let selected = places[0] || null;
  const root = el('div', {
    className: 'jh-phone-body jh-v85-map',
    dataset: { v85MapShell: '1', staysInsidePhone: String(PHONE_MAP_SHELL_SPEC.staysInsidePhoneShell) },
  });

  const renderInner = () => {
    while (root.firstChild) root.removeChild(root.firstChild);

    const searchIn = el('input', {
      type: 'search',
      className: 'jh-input',
      value: keyword,
      placeholder: '搜地点、附近美食或店铺…',
    });
    searchIn.addEventListener('input', () => { keyword = searchIn.value; renderInner(); });

    root.appendChild(el('div', { className: 'jh-v85-map-bar' }, [
      el('strong', { text: `📍 当前定位：${currentPlace}` }),
      searchIn,
    ]));

    const filtered = places.filter((p) => !keyword.trim() || `${p.name} ${p.category || ''} ${p.summary || ''}`.includes(keyword.trim()));
    const listWrap = el('div', { className: 'jh-v85-place-list' });
    for (const p of filtered) {
      listWrap.appendChild(el('button', {
        type: 'button',
        className: `jh-v85-place-row${selected?.id === p.id ? ' is-selected' : ''}`,
        onClick: () => { selected = p; renderInner(); },
      }, [
        el('strong', { text: p.name }),
        el('small', { text: [p.category, p.summary].filter(Boolean).join(' · ') }),
      ]));
    }
    root.appendChild(listWrap);

    if (selected) {
      root.appendChild(el('section', { className: 'jh-v85-place-sheet', dataset: { placeCard: selected.id } }, [
        el('strong', { text: selected.name }),
        el('p', { text: selected.summary || '复用万世舆图底座地点信息。' }),
        el('div', { className: 'jh-v85-btn-row' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '微信分享位置',
            onClick: () => {
              const res = handleMapPlaceAction({ mode: 'sharePlace', recipientId: 'active_peer', place: selected });
              if (res.ok) {
                if (typeof onShareToWechat === 'function') onShareToWechat(res.summary);
                toast(`已准备位置描述：${selected.name}（不移动当前位置）`, 'info');
              }
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '准备出发草稿',
            onClick: () => {
              const res = handleMapPlaceAction({ mode: 'goThere', place: selected, travelApiReady: false });
              if (res.ok && res.draftText) {
                if (typeof onDraftToStory === 'function') onDraftToStory(res.draftText);
                toast(res.draftText, 'info');
              }
            },
          }),
        ]),
      ]));
    }

    if (typeof onOpenWorldMap === 'function') {
      root.appendChild(el('div', { className: 'jh-v85-map-more' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-ghost',
          text: '前往大中枢 · 万世舆图（世界地理管理）',
          onClick: () => onOpenWorldMap(),
        }),
      ]));
    }
  };

  renderInner();
  return root;
}

/**
 * 6. 精简 12 项手机设置 + 动态「功能连接状态」与大中枢跳转回返视图
 */
export function renderV85SettingsPanel({
  el,
  model = {},
  scopeKey = '',
  onJumpToHub = null,
  onOpenWallpaper = null,
  onOpenSetting = null,
  toast = () => {},
} = {}) {
  const root = el('section', { className: 'jh-v85-settings-panel', dataset: { v85Settings: '1' } });
  const statuses = buildFeatureConnectionStatus({
    stConnected: Boolean(model?.stConnected ?? true),
    socialReady: true,
    ttsReady: Boolean(model?.ttsReady),
    imageGenReady: Boolean(model?.mediaReady),
    videoCallLive: false,
    cardEconomyConnected: Boolean(model?.countyPhone?.money || model?.countyPhone?.pay),
  });

  // 功能连接状态卡
  const statusCard = el('div', { className: 'jh-v85-card' }, [
    el('strong', { text: '功能连接状态（动态检测）' }),
    ...statuses.map((item) => el('div', { className: 'jh-v85-status-row', dataset: { connId: item.id } }, [
      el('span', { text: item.label }),
      el('span', { text: `${item.status === 'ready' ? '🟢' : '🟡'} ${item.statusText}` }),
      item.status !== 'ready'
        ? el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '去大中枢配置',
            onClick: () => {
              const jump = sharedHubRouter.jumpToHub({ hubTarget: item.hubTarget, returnTo: item.returnTo, reason: item.label });
              if (typeof onJumpToHub === 'function') onJumpToHub(jump);
              else toast(`已定位至大中枢设置项（${item.hubTarget}），配置完成后可返回`, 'info');
            },
          })
        : null,
    ])),
  ]);
  root.appendChild(statusCard);

  // 12 项精简手机设置目录
  const listCard = el('div', { className: 'jh-v85-card' }, [
    el('strong', { text: '本机设置（12 项）' }),
    el('div', { className: 'jh-v85-settings-grid' }, PHONE_SETTINGS_SECTIONS.map((sec) => el('button', {
      type: 'button',
      className: 'jh-v85-setting-row',
      dataset: { settingId: sec.id },
      text: sec.label,
      onClick: () => {
        if (sec.id === 'wallpaper_theme' && typeof onOpenWallpaper === 'function') {
          onOpenWallpaper();
        } else if (typeof onOpenSetting === 'function') {
          onOpenSetting(sec);
        } else {
          toast(`${sec.label}：仅管理本机生活体验；AI 模型/生图/变量修改请前往大中枢`, 'info');
        }
      },
    }))),
  ]);
  root.appendChild(listCard);

  // 玩家自主固定大中枢工具到第三屏（默认不占前两屏）
  if (scopeKey) {
    const pinned = loadPinnedHubShortcuts(scopeKey);
    const hasVarPin = pinned.some((p) => p.id === 'hub:var_console');
    root.appendChild(el('div', { className: 'jh-v85-card' }, [
      el('strong', { text: '第三屏快捷方式（可选）' }),
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-ghost',
        text: hasVarPin ? '从第三屏移除「大中枢变量台」快捷方式' : '固定「大中枢变量台」到第三屏',
        onClick: () => {
          const next = hasVarPin
            ? pinned.filter((p) => p.id !== 'hub:var_console')
            : [...pinned, { id: 'hub:var_console', label: '大中枢变量台' }];
          savePinnedHubShortcuts(scopeKey, next);
          toast(hasVarPin ? '已从第三屏移除快捷方式' : '已固定到第三屏「我的应用」', 'info');
        },
      }),
    ]));
  }

  return root;
}

/**
 * 7. 应用商店四栏导航头（原「应用工坊」正式改名「应用商店」）
 */
export function renderV85AppStoreBar({ el, activeTab = 'recommended', onSelectTab = () => {} } = {}) {
  return el('div', { className: 'jh-v85-store-bar', dataset: { appStoreBar: '1' } }, PHONE_APP_STORE_SPEC.tabs.map((tab) => (
    el('button', {
      type: 'button',
      className: `jh-v85-page-tab${activeTab === tab.id ? ' is-active' : ''}`,
      text: tab.label,
      onClick: () => onSelectTab(tab.id),
    })
  )));
}

/**
 * 8. 朋友圈 / 同城八类选题筛选条（复用 core/phone_v85_buzz.js）
 */
export function renderV85BuzzTopicBar({ el, activeTopic = '全部', onSelectTopic = () => {} } = {}) {
  const topics = ['全部', ...MOMENTS_EIGHT_TOPICS];
  return el('div', { className: 'jh-v85-buzz-bar', dataset: { v85BuzzTopics: '1' } }, [
    el('div', { className: 'jh-v85-topic-pills' }, topics.map((topic) => (
      el('button', {
        type: 'button',
        className: `jh-gp-pill${activeTopic === topic ? ' is-active' : ''}`,
        text: topic,
        onClick: () => onSelectTopic(topic),
      })
    ))),
  ]);
}

const UNDERCOVER_WORD_PAIRS = Object.freeze([
  ['奶茶', '咖啡'],
  ['烧烤', '火锅'],
  ['电动车', '摩托车'],
  ['夜市', '步行街'],
  ['电影院', 'KTV'],
]);

/**
 * 9. 谁是卧底纯本地规则引擎可玩视图（复用 core/phone_v85_life.js，零泄牌）
 */
export function renderV85UndercoverView({
  el,
  model = {},
  toast = () => {},
} = {}) {
  const rawPeople = (model?.countyPhone?.people || []).filter((p) => p && !p.hidden && p.name).slice(0, 3);
  const npcNames = [
    rawPeople[0]?.name || '林小满',
    rawPeople[1]?.name || '周晓雅',
    rawPeople[2]?.name || '陈思琪',
  ];
  const seats = [
    { id: 'player', name: '我' },
    { id: 'npc_1', name: npcNames[0] },
    { id: 'npc_2', name: npcNames[1] },
    { id: 'npc_3', name: npcNames[2] },
  ];

  let pairIdx = Math.floor(Date.now() / 1000) % UNDERCOVER_WORD_PAIRS.length;
  let game = null;
  let lastOutcome = null;
  let wordHidden = true;

  const startNewGame = () => {
    const [civ, uc] = UNDERCOVER_WORD_PAIRS[pairIdx % UNDERCOVER_WORD_PAIRS.length];
    pairIdx += 1;
    const ucIdx = Math.floor(Math.random() * 4);
    game = createUndercoverGame({ seats, civilianWord: civ, undercoverWord: uc, undercoverIndex: ucIdx });
    lastOutcome = null;
    wordHidden = true;
  };
  startNewGame();

  const root = el('div', { className: 'jh-phone-body jh-v85-undercover', dataset: { v85Undercover: '1' } });

  const renderInner = () => {
    while (root.firstChild) root.removeChild(root.firstChild);
    const view = game.getPlayerView('player');
    if (!view) return;

    root.appendChild(el('div', { className: 'jh-v85-card' }, [
      el('strong', { text: `🎭 谁是卧底 · 第 ${view.round} 轮（${view.phase === 'speaking' ? '发言阶段' : view.phase === 'voting' ? '投票阶段' : '已结束'}）` }),
      el('div', { className: 'jh-v85-row-between' }, [
        el('span', { className: 'jh-v85-sub', text: wordHidden ? '你的底牌：••••（点击查看，他人不可见）' : `你的底牌：「${view.myWord}」` }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-ghost',
          text: wordHidden ? '偷看底牌' : '收起底牌',
          onClick: () => { wordHidden = !wordHidden; renderInner(); },
        }),
      ]),
      el('div', { className: 'jh-v85-sub', text: `存活座位：${view.aliveSeats.map((s) => s.name).join('、')}` }),
    ]));

    if (view.publicSpeeches.length > 0) {
      root.appendChild(el('div', { className: 'jh-v85-card' }, [
        el('strong', { text: '本局发言记录' }),
        ...view.publicSpeeches.map((sp) => el('div', { className: 'jh-v85-sub', text: `第${sp.round}轮 · ${sp.name}：${sp.text}` })),
      ]));
    }

    if (view.phase === 'speaking' && view.alive) {
      const speechInput = el('input', { type: 'text', className: 'jh-input', placeholder: '用一句话描述你的词，别直接说出词本身…' });
      root.appendChild(el('div', { className: 'jh-v85-card' }, [
        speechInput,
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-primary',
          text: '提交本轮发言',
          onClick: () => {
            const txt = String(speechInput.value || '').trim() || '夜市附近很常见，晚上常会碰到。';
            game.submitSpeech('player', txt);
            const clues = ['平时下班顺路经常能买到。', '和朋友聚会的时候挺常见的。', '味道或者体验都蛮有特色。'];
            for (let i = 1; i < seats.length; i += 1) {
              const sv = game.getPlayerView(seats[i].id);
              if (sv?.alive) game.submitSpeech(seats[i].id, clues[(view.round + i) % clues.length]);
            }
            renderInner();
          },
        }),
      ]));
    } else if (view.phase === 'speaking' && !view.alive) {
      root.appendChild(el('div', { className: 'jh-v85-card', dataset: { undercoverSpectator: '1' } }, [
        el('strong', { text: '你已被投出局 · 观战模式' }),
        el('div', { className: 'jh-v85-btn-row' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '推进本轮 NPC 发言',
            onClick: () => {
              const clues = ['感觉刚刚那位说得有点可疑。', '我还是觉得这东西晚上更常见。', '大家仔细回想一下上一轮描述。'];
              for (let i = 1; i < seats.length; i += 1) {
                const sv = game.getPlayerView(seats[i].id);
                if (sv?.alive) game.submitSpeech(seats[i].id, clues[(view.round + i) % clues.length]);
              }
              renderInner();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '重新开一局',
            onClick: () => { startNewGame(); renderInner(); },
          }),
        ]),
      ]));
    } else if (view.phase === 'voting') {
      const candidates = view.aliveSeats.filter((s) => s.seatId !== 'player');
      root.appendChild(el('div', { className: 'jh-v85-card' }, [
        el('strong', { text: '投票选出最像卧底的人' }),
        el('div', { className: 'jh-v85-btn-row' }, candidates.map((c) => el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-primary',
          text: `投给 ${c.name}`,
          onClick: () => {
            if (view.alive) game.submitVote('player', c.seatId);
            for (const s of view.aliveSeats) {
              if (s.seatId === 'player') continue;
              const pick = candidates.find((x) => x.seatId !== s.seatId) || c;
              game.submitVote(s.seatId, pick.seatId);
            }
            lastOutcome = game.tallyVotes();
            if (lastOutcome?.tie) toast('平票无人出局，进入下一轮', 'info');
            else if (lastOutcome?.eliminated) toast(`${lastOutcome.eliminated.name} 被投出局`, 'info');
            renderInner();
          },
        }))),
      ]));
    } else if (view.phase === 'finished') {
      root.appendChild(el('div', { className: 'jh-v85-card', dataset: { undercoverFinished: '1' } }, [
        el('strong', { text: lastOutcome?.winner === 'civilian' ? '🎉 平民阵营获胜！' : '🕵️ 卧底阵营获胜！' }),
        ...(lastOutcome?.reveal || []).map((r) => el('div', {
          className: 'jh-v85-sub',
          text: `${r.name} · ${r.role === 'undercover' ? '卧底' : '平民'} · 词：「${r.word}」`,
        })),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-primary',
          text: '再来一局',
          onClick: () => { startNewGame(); renderInner(); },
        }),
      ]));
    }
  };

  renderInner();
  return root;
}

export { CONTACT_VS_ACTOR_BOUNDARY, PEEK_KNOWLEDGE_BOUNDARY };
