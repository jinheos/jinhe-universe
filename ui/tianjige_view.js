/**
 * 金河宇宙 OS 7.0 · S5d 天机阁纯 DOM 视图组件（按需懒加载）
 *
 * 硬红线：
 * 1. 严禁 innerHTML / outerHTML / insertAdjacentHTML / eval / new Function。
 * 2. 宽屏三栏：左十二宫环形方盘、中出生依据与版本、右「看命／看事／限年／依据」四页签。
 * 3. 窄屏：先读概览，支持「十二宫列表」与「可放大方盘」互切，点击展开同一份证据。
 * 4. 点选任意一宫高亮本宫、两侧三合宫（+4/+8）与对宫（+6），同时用颜色、线型与文字标记区分。
 * 5. 未知时辰、争议输入、旧版盘与损坏记录均输出单独提示条。
 */

const TABS = Object.freeze([
  { id: 'ming', label: '看命' },
  { id: 'shi', label: '看事' },
  { id: 'xian', label: '限年' },
  { id: 'yiju', label: '依据' },
]);

function el(doc, tag, attrs = {}, text = '') {
  const node = doc.createElement(tag);
  if (attrs && typeof attrs === 'object') {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null) continue;
      if (k === 'className') {
        node.className = String(v);
      } else {
        node.setAttribute(k, String(v));
      }
    }
  }
  if (text !== undefined && text !== null && text !== '') {
    node.textContent = String(text);
  }
  return node;
}

function clearNode(node) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

/**
 * 计算点选地支宫位后的高亮关系映射（本宫/三合/对宫 + 线型 + 文字标签）
 */
export function computePalaceHighlightMap(selectedBranchIndex) {
  const idx = ((Number(selectedBranchIndex) % 12) + 12) % 12;
  const sanheA = (idx + 4) % 12;
  const sanheB = (idx + 8) % 12;
  const opposite = (idx + 6) % 12;

  const map = {};
  map[idx] = { role: 'self', lineStyle: 'solid', badgeText: '本宫' };
  map[sanheA] = { role: 'sanhe', lineStyle: 'dashed', badgeText: '三合' };
  map[sanheB] = { role: 'sanhe', lineStyle: 'dashed', badgeText: '三合' };
  map[opposite] = { role: 'opposite', lineStyle: 'dotted', badgeText: '对宫' };
  return Object.freeze(map);
}

/**
 * 构建天机阁提示条列表（未知时辰 / 争议输入 / 旧版盘 / 损坏记录 / 只读试算）
 */
export function buildTianjigeBanners(viewState = {}) {
  const banners = [];
  if (viewState.mode === 'trial') {
    banners.push({
      kind: 'trial',
      text: '当前为只读试算，不写入存档，也不改写人物档案。',
    });
  }
  if (viewState.status === 'needs_shichen_candidates') {
    banners.push({
      kind: 'unknown_shichen',
      text: '出生时辰未确：仅展示十二时辰差异候选，不生成唯一判词。',
    });
  }
  if (viewState.disputedInput) {
    banners.push({
      kind: 'disputed_input',
      text: `存在争议输入：${String(viewState.disputedInput)}`,
    });
  }
  if (viewState.recordStatus === 'legacy_preserved') {
    banners.push({
      kind: 'legacy_version',
      text: '当前展示旧版规则结论，未静默覆盖；可手动选择按新版另算。',
    });
  }
  if (viewState.recordStatus === 'corrupted_fallback') {
    const missing = Array.isArray(viewState.missingVersions) && viewState.missingVersions.length
      ? viewState.missingVersions.join('、')
      : '校验损坏';
    banners.push({
      kind: 'corrupted_record',
      text: `记录损坏或缺失版本（${missing}），已保留原始存文。`,
    });
  }
  return Object.freeze(banners);
}

/**
 * 创建纯 DOM 天机阁视图实例（兼容真实浏览器 DOM 与离线模拟 DOM）
 */
export function mountTianjigeView(container, initialState = {}, callbacks = {}) {
  const doc = container?.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!container || !doc) {
    throw new Error('MISSING_DOM_CONTAINER: mountTianjigeView 需要有效的容器节点');
  }

  const state = {
    viewport: initialState.viewport === 'narrow' ? 'narrow' : 'wide',
    narrowMode: initialState.narrowMode === 'chart' ? 'chart' : 'list',
    activeTab: initialState.activeTab || 'ming',
    styleMode: initialState.styleMode === 'classical' ? 'classical' : 'vernacular',
    showEvidence: initialState.showEvidence !== false,
    selectedBranchIndex: Number.isInteger(initialState.selectedBranchIndex)
      ? initialState.selectedBranchIndex
      : (initialState.chart?.core?.mingBranch ?? 0),
    mode: initialState.mode || 'trial',
    status: initialState.status || 'ok',
    recordStatus: initialState.recordStatus || 'current',
    missingVersions: initialState.missingVersions || [],
    storedOriginalText: initialState.storedOriginalText || '',
    disputedInput: initialState.disputedInput || '',
    entrySource: initialState.entrySource || 'tools',
    actorId: initialState.actorId || null,
    displayName: initialState.displayName || '',
    chart: initialState.chart || null,
    luckLayer: initialState.luckLayer || null,
    interpretation: initialState.interpretation || null,
    versionStamp: initialState.versionStamp || null,
    diffPrompt: initialState.diffPrompt || null,
  };

  const root = el(doc, 'section', {
    className: 'jh-tianjige-root',
    'data-viewport': state.viewport,
    'data-entry-source': state.entrySource,
    'data-mode': state.mode,
  });

  function renderPalaceCells(parent, layoutKind) {
    const grid = el(doc, 'div', {
      className: layoutKind === 'list' ? 'jh-tjg-palace-list' : 'jh-tjg-square-ring',
      'data-layout': layoutKind === 'list' ? 'palace-list' : 'square-ring',
    });

    const palaces = Array.isArray(state.chart?.palacesByBranch) ? state.chart.palacesByBranch : [];
    const highlights = computePalaceHighlightMap(state.selectedBranchIndex);

    for (let i = 0; i < palaces.length; i += 1) {
      const p = palaces[i];
      const bIdx = Number.isInteger(p.branchIndex) ? p.branchIndex : i;
      const hl = highlights[bIdx] || null;
      const cell = el(doc, 'button', {
        type: 'button',
        className: 'jh-tjg-palace-cell',
        'data-branch-index': bIdx,
        'data-palace-name': p.palaceName || '',
        'data-is-ming': p.palaceName === '命宫' ? 'true' : 'false',
        'data-is-shen': p.isShenPalace ? 'true' : 'false',
        'data-highlight': hl ? hl.role : 'none',
        'data-line-style': hl ? hl.lineStyle : 'none',
      });

      const header = el(
        doc,
        'div',
        { className: 'jh-tjg-palace-head' },
        `${p.palaceName || ''}${p.isShenPalace ? '·身' : ''}（${p.ganZhi || `${p.stem || ''}${p.branch || ''}`}）`,
      );
      cell.appendChild(header);

      if (hl) {
        const badge = el(doc, 'span', {
          className: 'jh-tjg-hl-badge',
          'data-role': hl.role,
          'data-line-style': hl.lineStyle,
        }, `${hl.badgeText}·${hl.lineStyle}`);
        cell.appendChild(badge);
      }

      const majorNames = Array.isArray(p.majorStars) ? p.majorStars.map((s) => (typeof s === 'string' ? s : s.name)) : [];
      const borrowedNames = Array.isArray(p.borrowedOppositeStars)
        ? p.borrowedOppositeStars.map((s) => (typeof s === 'string' ? s : s.name))
        : [];
      const majorText = majorNames.length > 0
        ? majorNames.join('、')
        : (borrowedNames.length > 0 ? `空宫（借看：${borrowedNames.join('、')}）` : '空宫');
      cell.appendChild(el(doc, 'div', { className: 'jh-tjg-palace-stars' }, majorText));

      if (typeof cell.addEventListener === 'function') {
        cell.addEventListener('click', () => {
          state.selectedBranchIndex = bIdx;
          if (typeof callbacks.onSelectPalace === 'function') {
            callbacks.onSelectPalace(bIdx, p);
          }
          render();
        });
      }
      grid.appendChild(cell);
    }

    parent.appendChild(grid);
  }

  function renderMetaColumn(parent) {
    const col = el(doc, 'div', {
      className: 'jh-tjg-meta-col',
      'data-section': 'birth-and-version',
    });

    const title = state.displayName
      ? `天机阁 · ${state.displayName}`
      : '天机阁 · 独立试算';
    col.appendChild(el(doc, 'h3', { className: 'jh-tjg-title' }, title));

    const banners = buildTianjigeBanners(state);
    if (banners.length > 0) {
      const bannerBox = el(doc, 'div', { className: 'jh-tjg-banners', 'data-role': 'banners' });
      for (const b of banners) {
        bannerBox.appendChild(el(doc, 'div', {
          className: 'jh-tjg-banner',
          'data-banner-kind': b.kind,
        }, b.text));
      }
      col.appendChild(bannerBox);
    }

    if (state.recordStatus === 'corrupted_fallback') {
      col.appendChild(el(doc, 'div', {
        className: 'jh-tjg-corrupted-text',
        'data-role': 'stored-original-text',
      }, state.storedOriginalText || '（无已存原文）'));
    }

    const bf = state.chart?.birthFact;
    const birthSummary = bf
      ? `基准农历：${bf.yearGanZhi}年 ${bf.isLeapMonth ? '闰' : ''}${bf.rawLunarMonth}月${bf.lunarDay}日 · ${state.chart.core?.wuxingJu?.juLabel || ''}`
      : '暂无完整排盘结果';
    col.appendChild(el(doc, 'p', { className: 'jh-tjg-birth-summary' }, birthSummary));

    const verText = state.versionStamp
      ? `规则：${state.versionStamp.schoolRuleVersion} / 解释：${state.versionStamp.interpreterVersion}`
      : '';
    if (verText) {
      col.appendChild(el(doc, 'p', { className: 'jh-tjg-version-stamp' }, verText));
    }

    const actionBar = el(doc, 'div', { className: 'jh-tjg-actions', 'data-role': 'actions' });
    const actions = [
      { id: 'bind', label: '绑定人物' },
      { id: 'change', label: '分支变更' },
      { id: 'export', label: '脱敏导出' },
      { id: 'undo', label: '撤销变更' },
    ];
    if (state.actorId) {
      actions.push({ id: 'jump_actor_profile', label: '前往人物档案' });
    }
    for (const act of actions) {
      const btn = el(doc, 'button', {
        type: 'button',
        className: 'jh-tjg-action-btn',
        'data-action': act.id,
      }, act.label);
      if (typeof btn.addEventListener === 'function') {
        btn.addEventListener('click', () => {
          if (typeof callbacks.onAction === 'function') {
            callbacks.onAction(act.id, { actorId: state.actorId });
          }
        });
      }
      actionBar.appendChild(btn);
    }
    col.appendChild(actionBar);

    if (state.diffPrompt) {
      const diffBox = el(doc, 'div', {
        className: 'jh-tjg-diff-prompt',
        'data-role': 'diff-prompt',
        'data-diff-action': state.diffPrompt.action || '',
      });
      diffBox.appendChild(el(doc, 'div', { className: 'jh-tjg-diff-summary' }, state.diffPrompt.summaryText || ''));
      col.appendChild(diffBox);
    }

    parent.appendChild(col);
  }

  function renderReadingColumn(parent) {
    const col = el(doc, 'div', {
      className: 'jh-tjg-reading-col',
      'data-section': 'reading-tabs',
    });

    const tabBar = el(doc, 'div', { className: 'jh-tjg-tabs', 'data-role': 'tab-bar' });
    for (const t of TABS) {
      const btn = el(doc, 'button', {
        type: 'button',
        className: 'jh-tjg-tab-btn',
        'data-tab': t.id,
        'data-active': state.activeTab === t.id ? 'true' : 'false',
      }, t.label);
      if (typeof btn.addEventListener === 'function') {
        btn.addEventListener('click', () => {
          state.activeTab = t.id;
          render();
        });
      }
      tabBar.appendChild(btn);
    }
    col.appendChild(tabBar);

    const body = el(doc, 'div', {
      className: 'jh-tjg-tab-body',
      'data-active-tab': state.activeTab,
    });

    const interp = state.interpretation;
    if (!interp) {
      body.appendChild(el(doc, 'p', {}, '当前无可展示判词。'));
    } else if (state.activeTab === 'ming') {
      const text = state.styleMode === 'classical'
        ? interp.verdictText?.classical
        : interp.verdictText?.vernacular;
      body.appendChild(el(doc, 'p', { 'data-role': 'verdict-summary' }, text || ''));
    } else if (state.activeTab === 'shi') {
      const choices = Array.isArray(interp.sections?.actionableChoices)
        ? interp.sections.actionableChoices.join('；')
        : '';
      body.appendChild(el(doc, 'p', {}, choices || '暂无事务倾向说明。'));
    } else if (state.activeTab === 'xian') {
      const da = interp.sections?.decadalAndAnnual;
      const xianText = da?.available
        ? `当前观察层：${da.targetLunarYear}年（虚岁 ${da.nominalAge}，大限：${da.decadalStatus}，流年：${da.annualGanZhi || ''}）`
        : (da?.gapNote || '未指定限年观察目标。');
      body.appendChild(el(doc, 'p', {}, xianText));
    } else {
      const evidenceText = state.showEvidence
        ? `三方四正依据已开启（规则版本：${interp.interpreterVersion || ''}）`
        : '依据展示已收起。';
      body.appendChild(el(doc, 'p', { 'data-role': 'evidence-panel' }, evidenceText));
    }

    col.appendChild(body);
    parent.appendChild(col);
  }

  function render() {
    clearNode(root);
    root.setAttribute('data-viewport', state.viewport);
    root.setAttribute('data-narrow-mode', state.narrowMode);
    root.setAttribute('data-selected-branch', String(state.selectedBranchIndex));

    if (state.viewport === 'narrow') {
      renderMetaColumn(root);
      const toggleBtn = el(doc, 'button', {
        type: 'button',
        className: 'jh-tjg-narrow-toggle',
        'data-action': 'toggle-narrow-mode',
      }, state.narrowMode === 'list' ? '切换可放大方盘' : '切换十二宫列表');
      if (typeof toggleBtn.addEventListener === 'function') {
        toggleBtn.addEventListener('click', () => {
          state.narrowMode = state.narrowMode === 'list' ? 'chart' : 'list';
          render();
        });
      }
      root.appendChild(toggleBtn);
      renderPalaceCells(root, state.narrowMode === 'list' ? 'list' : 'chart');
      renderReadingColumn(root);
    } else {
      renderPalaceCells(root, 'chart');
      renderMetaColumn(root);
      renderReadingColumn(root);
    }
  }

  clearNode(container);
  container.appendChild(root);
  render();

  return Object.freeze({
    root,
    getState: () => Object.freeze({ ...state }),
    selectPalace(branchIndex) {
      state.selectedBranchIndex = ((Number(branchIndex) % 12) + 12) % 12;
      render();
    },
    setViewport(viewport) {
      state.viewport = viewport === 'narrow' ? 'narrow' : 'wide';
      render();
    },
    toggleNarrowMode() {
      state.narrowMode = state.narrowMode === 'list' ? 'chart' : 'list';
      render();
    },
    setTab(tabId) {
      if (TABS.some((t) => t.id === tabId)) {
        state.activeTab = tabId;
        render();
      }
    },
    update(patch = {}) {
      Object.assign(state, patch);
      render();
    },
    unmount() {
      clearNode(container);
    },
  });
}
