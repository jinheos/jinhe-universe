import { captureChatScope, readUniversalState } from '../core/chat_scope.js';
import { createScopedWriter } from '../core/universal_store.js';
import { ensureStyleSheet } from '../core/style_loader.js';
import { readZhConfig, setZhScriptMode } from '../core/zh_convert.js';
import { el, button } from './universal.js';

const ALL_CORE_FEATURES = ['reading', 'actors', 'portrait', 'notes', 'device', 'places', 'home', 'apps'];
const QUIET_READ_FEATURES = ['reading', 'actors', 'portrait', 'places', 'notes'];

export function openBeginnerSetup({ host, session, api }) {
  ensureStyleSheet('control_apps').catch(() => {});
  document.getElementById('jh82-beginner')?.close();
  const s = session?.();
  const ctx = host?.();
  const d = el('dialog');
  d.id = 'jh82-beginner';
  d.className = 'jh82-dialog';
  d.setAttribute('aria-label', '小白一键设置');

  const origin = document.activeElement;
  const head = el('header');
  const status = el('output');
  const main = el('section');
  d.append(head, status, main);
  document.body.append(d);
  d.showModal();

  const close = () => d.close();
  const vv = globalThis.visualViewport;
  const syncViewport = () => {
    if (!d.open) return;
    if ((globalThis.innerWidth || 1280) <= 640 && vv) {
      d.style.height = Math.max(260, Math.round(vv.height)) + 'px';
      d.style.top = Math.max(0, Math.round(vv.offsetTop)) + 'px';
    } else {
      d.style.height = '';
      d.style.top = '';
    }
  };
  syncViewport();
  vv?.addEventListener?.('resize', syncViewport);
  vv?.addEventListener?.('scroll', syncViewport);
  globalThis.addEventListener?.('resize', syncViewport);
  d.onclose = () => {
    vv?.removeEventListener?.('resize', syncViewport);
    vv?.removeEventListener?.('scroll', syncViewport);
    globalThis.removeEventListener?.('resize', syncViewport);
    d.remove();
    if (origin?.isConnected) origin.focus();
  };

  head.append(el('strong', '小白一键设置 · ' + (s?.cardName || '当前角色卡')), button('返回故事', close));
  const say = (msg) => { status.textContent = msg; };

  if (!s?.instanceId || !s.rawChatId || ctx?.groupId) {
    main.append(el('p', '请先打开一张单人角色卡的聊天，再点开「小白一键设置」。'));
    return d;
  }

  const isJinheCard = Boolean(s.cardId);
  const guard = captureChatScope(s);
  const integrity = ctx?.chatMetadata?.integrity || '';
  const state = !isJinheCard ? readUniversalState(s, integrity) : null;
  const valid = () => d.open && d.isConnected && guard.isCurrent(session()) && (host()?.chatMetadata?.integrity || '') === integrity;
  const writer = state?.keys ? createScopedWriter({ keys: state.keys, prefs: state.prefs, local: state.local, valid }) : null;

  const persistCard = async (nextFeatures, enabled, note) => {
    if (!state || !writer) {
      say(note);
      render();
      return true;
    }
    state.prefs.enabled = Boolean(enabled);
    if (Array.isArray(nextFeatures)) {
      state.prefs.features = [...new Set(nextFeatures)];
    }
    await writer('card');
    try {
      window.dispatchEvent(new CustomEvent('jinhe:universal-prefs-changed'));
    } catch {}
    say(note);
    render();
    return true;
  };

  const ensureFeatureAndGo = async (featureList, jumpFn) => {
    if (!isJinheCard && state && writer) {
      const cur = new Set(Array.isArray(state.prefs.features) ? state.prefs.features : []);
      let changed = state.prefs.enabled !== true;
      for (const f of featureList) {
        if (!cur.has(f)) { cur.add(f); changed = true; }
      }
      if (changed) {
        await persistCard([...cur], true, '已自动开启并为你打开对应页面');
      }
    }
    close();
    await jumpFn();
  };

  const openControlRoute = (route) => api?.extensions?.v1?.openControl?.(route);
  const openPhoneApp = (appId) => {
    if (typeof api?.openUniversalApp === 'function') return api.openUniversalApp(appId);
    return api?.enterImmersive?.('stage');
  };

  function render() {
    main.replaceChildren();
    const curSet = new Set(
      isJinheCard
        ? ALL_CORE_FEATURES
        : (state?.prefs?.enabled === false ? [] : (state?.prefs?.features || ['reading', 'actors', 'notes', 'device', 'apps'])),
    );
    const enabled = isJinheCard ? true : state?.prefs?.enabled !== false;

    // 第一步：3 个懒人方案
    const presetBox = el('div', '', 'jh82-guide');
    presetBox.append(
      el('strong', '第一步：选一套懒人玩法（点一下立刻生效，平时 0 耗 AI 额度）'),
      (() => {
        const grid = el('div', '', 'jh82-guide-grid');
        const makePreset = (title, desc, fn, active = false) => {
          const b = button('', fn, 'jh82-guide-card' + (active ? ' active' : ''));
          b.replaceChildren(el('span', title), el('small', desc));
          return b;
        };
        if (!isJinheCard) {
          grid.append(
            makePreset(
              '✨ 省心全开（推荐）',
              '开启小手机、大地图/生成地图、人物立绘、星探与自由改数值',
              () => persistCard(ALL_CORE_FEATURES, true, '已开启「省心全开」：小手机、大地图、立绘与常用玩法都已就绪！'),
              enabled && curSet.has('device') && curSet.has('places') && curSet.has('portrait'),
            ),
            makePreset(
              '📖 安静纯阅读',
              '只看状态、大地图和人物立绘，不开小手机不打扰',
              () => persistCard(QUIET_READ_FEATURES, true, '已切到「安静纯阅读」：保留状态、地图与立绘，已隐藏小手机。'),
              enabled && !curSet.has('device') && curSet.has('places'),
            ),
            makePreset(
              '🔕 恢复原汁原味',
              '关闭本卡全部附加浮窗和界面，只保留原版酒馆',
              () => persistCard([], false, '已关闭本卡附加功能，随时可再点回来开启。'),
              !enabled,
            ),
          );
        } else {
          grid.append(
            makePreset('📱 直接打开随身机', '进入本卡专属手机 / 锦匣', () => { close(); openPhoneApp('home'); }, true),
            makePreset('🗺️ 打开大地图', '查看地图、地点与探索', () => { close(); api?.openDrawer?.('atlas'); }),
            makePreset('✏️ 改数值 / 记大事', '打开自由掌控面板', () => { close(); openControlRoute('edit'); }),
          );
        }
        return grid;
      })(),
    );
    main.append(presetBox);

    // 第二步：6 个大白话开关 + 右侧一步直达（彻底解决不知道去哪找）
    main.append(
      el('h3', '第二步：想要哪个功能就开哪个，点右边直接去用'),
      el('small', '不用背菜单路径——点每行右边的按钮，就会直接带你到对应界面。'),
    );

    const rows = [
      {
        title: '📱 随身小手机',
        desc: '聊消息、刷动态、看角色状态和背包，随时点开随时关。',
        feats: ['device', 'reading', 'apps'],
        jumpText: '打开小手机 ›',
        jump: () => openPhoneApp('home'),
      },
      {
        title: '🗺️ 大地图与地点生成',
        desc: '自动整理地点、切换 8 套免费手绘/本地地图、点图新增地点，或点按钮让 AI 画专属地图。',
        feats: ['places', 'device'],
        jumpText: '去大地图 / 生成地图 ›',
        jump: () => (isJinheCard ? api?.openDrawer?.('atlas') : openPhoneApp('u8_places')),
      },
      {
        title: '🖼️ 人物立绘相册',
        desc: '自动识别卡内全部人物立绘，点任意角色即可查看全套差分图。',
        feats: ['portrait', 'device'],
        jumpText: '看全部立绘 ›',
        jump: () => (isJinheCard ? api?.openDrawer?.('media') : openPhoneApp('u8_portrait')),
      },
      {
        title: '🔎 星探与人物关系',
        desc: '在手机屏内直接看全卡人物立绘档案、拉好感/信任条、记大事与同步世界书。',
        feats: ['actors', 'device'],
        jumpText: '打开星探 App ›',
        jump: () => openPhoneApp('u8_scout'),
      },
      {
        title: '👗 时尚衣橱与 AI 穿搭生图',
        desc: '给任意角色自由搭 7 槽穿搭或一键换风格套装，还能调生图接口现画穿搭效果图。',
        feats: ['device'],
        jumpText: '打开时尚衣橱 ›',
        jump: () => openPhoneApp('u8_wardrobe'),
      },
      {
        title: '✏️ 自由改数值与撤回',
        desc: '自由修改当前体力/金钱等数值（改错随时撤销），给纯文字卡加背包与玩法模块。',
        feats: ['reading', 'notes'],
        jumpText: '去改数值 / 玩法 ›',
        jump: () => openControlRoute('edit'),
      },
      {
        title: '🎨 外观主题与护眼阅读',
        desc: '切换深色/浅色手机皮肤、换壁纸，或调护眼阅读底色。',
        feats: ['device'],
        jumpText: '去换外观 ›',
        jump: () => openPhoneApp('theme_studio'),
      },
    ];

    for (const item of rows) {
      const card = el('article');
      const isOn = isJinheCard ? true : (enabled && item.feats.every((f) => curSet.has(f)));
      const headRow = el('div', '', 'jh82-row');
      headRow.append(el('strong', item.title));
      if (!isJinheCard) {
        headRow.append(
          button(isOn ? '已开启（点此关闭）' : '未开启（点此开启）', async () => {
            const next = new Set(curSet);
            if (isOn) {
              next.delete(item.feats[0]);
            } else {
              for (const f of item.feats) next.add(f);
            }
            await persistCard([...next], true, `${item.title} 已${isOn ? '关闭' : '开启'}`);
          }, isOn ? 'active' : ''),
        );
      }
      headRow.append(
        button(item.jumpText, () => ensureFeatureAndGo(item.feats, item.jump), isJinheCard ? 'active' : ''),
      );
      card.append(headRow, el('small', item.desc));
      main.append(card);
    }

    // 繁简体切换卡片（界面 + 聊天正文展示层，0 耗离线即时生效）
    const zhCfg = readZhConfig();
    const applyZh = (mode, scope, msg) => {
      setZhScriptMode(mode, scope);
      if (msg) say(msg);
      render();
      if (mode !== 'off') setZhScriptMode(mode, scope);
    };
    const zhCard = el('article');
    zhCard.dataset.jhNoZh = '1';
    const zhRow = el('div', '', 'jh82-row');
    zhRow.append(
      el('strong', '🌐 繁简体切换（仅显示层，绝不改存档）'),
      button('保持原样', () => applyZh('off', zhCfg.scope, '已恢复原文繁简显示'), zhCfg.mode === 'off' ? 'active' : ''),
      button('统一简体', () => applyZh('t2s', zhCfg.scope, '已切换为「统一简体」（纯展示层，随时可还原）'), zhCfg.mode === 't2s' ? 'active' : ''),
      button('統一繁體', () => applyZh('s2t', zhCfg.scope, '已切換為「統一繁體」（純展示層，隨時可還原）'), zhCfg.mode === 's2t' ? 'active' : ''),
    );
    const uiCb = el('input'); uiCb.type = 'checkbox'; uiCb.checked = zhCfg.scope.ui;
    uiCb.onchange = () => applyZh(zhCfg.mode, { ...zhCfg.scope, ui: uiCb.checked });
    const uiLab = el('label'); uiLab.append(uiCb, el('span', '转换插件界面（随身机 / 自由掌控 / 菜单）'));
    const chatCb = el('input'); chatCb.type = 'checkbox'; chatCb.checked = zhCfg.scope.chat;
    chatCb.onchange = () => applyZh(zhCfg.mode, { ...zhCfg.scope, chat: chatCb.checked });
    const chatLab = el('label'); chatLab.append(chatCb, el('span', '转换聊天正文展示层（自动跳过代码块与输入框）'));
    const zhScopeRow = el('div', '', 'jh82-row');
    zhScopeRow.append(uiLab, chatLab);
    zhCard.append(zhRow, zhScopeRow, el('small', '纯本地即时转换，0 联网、0 AI 额度消耗；点「保持原样」立刻逐字还原。'));
    main.append(zhCard);

    // 底部折叠栏：老手专业设置（默认收起，不吓跑普通玩家）
    const adv = el('details');
    adv.append(
      el('summary', '老手专业设置（副 API / 生图接口 / 高级适配工坊，普通玩家不用点）'),
      el('small', '只有想配置独立副模型、ComfyUI/NovelAI 生图后端、或制作适配包与增强副本时才需要点开下面按钮。'),
      (() => {
        const row = el('div', '', 'jh82-row');
        row.append(
          button('打开老手向导（副 API / 生图 / 方言）', () => {
            close();
            api?.openExpertQuickSetup?.();
          }),
          button('本卡高级适配与增强副本', () => {
            close();
            api?.extensions?.v1?.open?.();
          }),
          button('打开全部应用目录与七槽衣柜', () => {
            close();
            openControlRoute('catalog');
          }),
        );
        return row;
      })(),
    );
    main.append(adv);
  }

  render();
  return d;
}
