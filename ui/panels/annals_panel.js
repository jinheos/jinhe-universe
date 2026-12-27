/**
 * 金河宇宙 OS v5.0「万世流芳」· 《岁月史书》面板（100% 纯 DOM 构造）
 *
 * 视觉体系：宣纸墨韵 / 玄墨鎏金双皮肤自适应，线装书签四步仪轨、八志篆印书格、
 * 推演方向卡片墙、百年流变竖向时间轴、正史/野史对照卷轴、蓝绿灯状态仪轨。
 *
 * 硬红线：100% 纯 DOM 构造，严禁动态 HTML 注入、动态代码求值或 Node 模块依赖。
 */

import {
  ANNALS_CATEGORIES,
  publicSealSummary,
  ANNALS_MAX_TOKEN_PRESETS,
  DEFAULT_ANNALS_MAX_TOKENS,
  DIRECTION_PRESETS,
  FORBIDDEN_SEAL_CARDS,
  VISIBILITY_MODES,
} from '../../core/annals_schema.js';
import { WORLDBOOK_FREQUENCIES, WORLDBOOK_FREQUENCY_IDS, WORLDBOOK_LENGTH_MODES } from '../../core/worldbook_compiler.js';

const ERA_LABELS = Object.freeze({
  ancient: '古代',
  modern: '现代',
  wasteland: '废土',
});

const CAT_SIGILS = Object.freeze({
  clans: '世',
  figures: '人',
  places: '山',
  relics: '器',
  businesses: '业',
  customs: '俗',
  events: '事',
  slices: '浮',
});

const VIS_LABELS = Object.freeze({
  public: '公开传世',
  sealed: '密封线索',
  excluded: '永久排除',
});

const MODE_LABELS = Object.freeze({
  standalone_a: '模式 A · 独立聊天世界书',
  append_b1: '模式 B1 · 无损追加原聊天书',
  builtin_b2: '模式 B2 · 内置蓝绿灯引擎',
  off: '已暂停（静默）',
});

function triggerJsonDownload(filename, jsonText) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return false;
  }
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || '金河史志.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

function insertTextIntoChatComposer(text) {
  const clean = String(text || '').trim();
  if (!clean || typeof document === 'undefined') return false;
  const ta = document.getElementById('send_textarea');
  if (ta && 'value' in ta) {
    ta.value = ta.value ? `${ta.value}\n${clean}` : clean;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.focus?.();
    return true;
  }
  return false;
}

function svgEl(tag, attrs = {}, text = null) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (text !== null && text !== undefined) {
    node.textContent = String(text);
  }
  return node;
}

const panelState = {
  subView: 'seal', // seal | browse | evolve | worldbook | lineage
  draftSeal: null,
  activeCategory: 'clans',
  expandedSealId: '',
  browseQuery: '',
  browseEra: 'all',
  browseCat: 'all',
  browseOnlySealed: false,
  browsePage: 1,
  unsealTarget: null,
  selectedSealId: '',
  targetEra: 'modern',
  directionPreset: 'auto',
  authorNote: '',
  previewCanon: null,
  previewWarnings: [],
  conflictInfo: null,
  showCustomDirEditor: false,
  newDirLabel: '',
  newDirDesc: '',
  newDirGuidance: '',
  newDirBasePreset: 'auto',
  showPromptEditor: false,
  promptDraft: null,
  selectedCanonKey: '',
  selectedFreq: '',
  selectedLengthMode: '',
  rootSeekType: 'auto',
  rootSeekResult: null,
  lineageMode: 'tree', // tree | relics | chronicle
  lineageUniverse: '',
  selectedLineageNodeId: '',
  panelEpoch: 0,
  busy: false,
};

export function resetAnnalsPanelTransientState() {
  panelState.panelEpoch = (panelState.panelEpoch || 0) + 1;
  panelState.draftSeal = null;
  panelState.previewCanon = null;
  panelState.previewWarnings = [];
  panelState.conflictInfo = null;
  panelState.promptDraft = null;
  panelState.unsealTarget = null;
  panelState.rootSeekResult = null;
  panelState.selectedCanonKey = '';
  panelState.selectedFreq = 'natural';
  panelState.busy = false;
}

function renderCanonScrollPreview({ el, canon, warnings = [], onCommit = null, busy = false }) {
  const scroll = el('div', { className: 'jh-annals-scroll' });
  scroll.appendChild(el('div', { className: 'jh-annals-scroll-rod' }));

  // 卷轴题头：族名 + 朱砂结局印章
  const head = el('div', { className: 'jh-annals-scroll-head' });
  const left = el('div');
  left.appendChild(el('div', {
    className: 'jh-annals-scroll-clan',
    text: `${canon.familyFate?.clanName || '旧族'} · ${ERA_LABELS[canon.targetEra] || canon.targetEra}定史`,
  }));
  left.appendChild(el('div', {
    className: 'jh-annals-sec-hint',
    text: `推演来源：${canon.generatedBy === 'model' ? `副模型 (${canon.modelLabel || 'submodel'})` : '本地确定性史官规则'}${canon.locked ? ' · 已锁盘正史' : ' · 预览草卷'}`,
  }));
  head.appendChild(left);
  head.appendChild(el('div', {
    className: 'jh-annals-outcome-seal',
    text: canon.familyFate?.outcomeLabel || '沧桑流变',
  }));
  scroll.appendChild(head);

  if (warnings.length > 0) {
    scroll.appendChild(el('div', {
      className: 'jh-annals-conflict',
      text: `史官安全复核提示：${warnings.join('；')}`,
    }));
  }

  // 蓝灯时代底色（支持直接编辑扩写）
  const backdropBox = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } });
  backdropBox.appendChild(el('div', { className: 'jh-annals-sec-hint', text: '蓝灯时代底色（常驻世界背景，不限字数，可直接润色扩写）：' }));
  backdropBox.appendChild(el('textarea', {
    className: 'jh-input',
    rows: 3,
    value: canon.familyFate?.worldBackdrop || '',
    onInput: (e) => {
      if (!canon.familyFate) canon.familyFate = {};
      canon.familyFate.worldBackdrop = e.target.value;
    },
  }));
  if (canon.familyFate?.presentStatus) {
    backdropBox.appendChild(el('div', {
      className: 'jh-annals-subcard-body',
      text: `家族现状：${canon.familyFate.presentStatus}`,
    }));
  }
  scroll.appendChild(backdropBox);

  // 百年流变时间轴
  const tl = Array.isArray(canon.timelineSummary) ? canon.timelineSummary : [];
  if (tl.length > 0) {
    scroll.appendChild(el('div', { className: 'jh-annals-sec-title', text: '百年流变纪年' }));
    const tlWrap = el('div', { className: 'jh-annals-timeline' });
    for (const node of tl) {
      const row = el('div', { className: 'jh-annals-tl-node' });
      row.appendChild(el('div', { className: 'jh-annals-tl-period', text: node.period || '后世流变' }));
      row.appendChild(el('div', { className: 'jh-annals-tl-text', text: node.summary || '' }));
      tlWrap.appendChild(row);
    }
    scroll.appendChild(tlWrap);
  }

  // 后世独立人物谱
  const descs = Array.isArray(canon.descendants) ? canon.descendants : [];
  if (descs.length > 0) {
    scroll.appendChild(el('div', { className: 'jh-annals-sec-title', text: `后世人物谱（${descs.length} 位独立后人）` }));
    const grid = el('div', { className: 'jh-annals-subgrid' });
    for (const d of descs) {
      const card = el('div', { className: 'jh-annals-subcard' });
      const top = el('div', { className: 'jh-annals-dir-head' });
      top.appendChild(el('div', {
        className: 'jh-annals-subcard-title',
        text: `${d.name}${d.gender || d.ageHint ? `（${[d.gender, d.ageHint].filter(Boolean).join(' · ')}）` : ''}`,
      }));
      top.appendChild(el('span', { className: 'jh-annals-dir-badge', text: d.awarenessLabel || '略有耳闻' }));
      card.appendChild(top);
      if (d.occupation) card.appendChild(el('div', { className: 'jh-annals-sec-hint', text: `身份：${d.occupation}` }));
      if (d.personaHook) card.appendChild(el('div', { className: 'jh-annals-subcard-body', text: d.personaHook }));
      if (Array.isArray(d.encounterPlaces) && d.encounterPlaces.length > 0) {
        card.appendChild(el('div', { className: 'jh-annals-sec-hint', text: `常出没：${d.encounterPlaces.join(' / ')}` }));
      }
      grid.appendChild(card);
    }
    scroll.appendChild(grid);
  }

  // 山河地标 & 器物浮生残迹
  const places = Array.isArray(canon.placeEvolutions) ? canon.placeEvolutions : [];
  const relics = Array.isArray(canon.relicEvolutions) ? canon.relicEvolutions : [];
  if (places.length > 0 || relics.length > 0) {
    scroll.appendChild(el('div', {
      className: 'jh-annals-sec-title',
      text: `山河旧迹与遗物残篇（地标 ${places.length} · 遗物/浮生 ${relics.length}）`,
    }));
    const grid = el('div', { className: 'jh-annals-subgrid' });
    for (const p of places) {
      const card = el('div', { className: 'jh-annals-subcard' });
      card.appendChild(el('div', { className: 'jh-annals-subcard-title', text: `地标 · ${p.modernName}` }));
      if (p.description) card.appendChild(el('div', { className: 'jh-annals-subcard-body', text: p.description }));
      grid.appendChild(card);
    }
    for (const r of relics) {
      const card = el('div', { className: 'jh-annals-subcard' });
      const top = el('div', { className: 'jh-annals-dir-head' });
      top.appendChild(el('div', { className: 'jh-annals-subcard-title', text: `旧物 · ${r.name}` }));
      if (r.visibility === 'sealed') {
        top.appendChild(el('span', { className: 'jh-annals-dir-badge', text: '火漆密封' }));
      }
      card.appendChild(top);
      if (r.weatheringNote) card.appendChild(el('div', { className: 'jh-annals-subcard-body', text: r.weatheringNote }));
      if (r.visibility !== 'sealed' && r.discoveryHook) card.appendChild(el('div', { className: 'jh-annals-sec-hint', text: `线索：${r.discoveryHook}` }));
      grid.appendChild(card);
    }
    scroll.appendChild(grid);
  }

  // 正史 vs 民间野史对照
  const folks = Array.isArray(canon.folkloreAndDisputes) ? canon.folkloreAndDisputes : [];
  if (folks.length > 0) {
    scroll.appendChild(el('div', { className: 'jh-annals-sec-title', text: '正史与野史对照' }));
    for (const f of folks) {
      const wrap = el('div', { className: 'jh-annals-subcard' });
      wrap.appendChild(el('div', { className: 'jh-annals-subcard-title', text: f.title }));
      const cols = el('div', { className: 'jh-annals-dispute' });
      cols.appendChild(el('div', {
        className: 'jh-annals-dispute-col is-official',
        text: `【官修旧志】${f.officialVersion || '记载简略'}`,
      }));
      cols.appendChild(el('div', {
        className: 'jh-annals-dispute-col is-popular',
        text: `【民间传闻】${f.popularVersion || '口耳相传各异'}`,
      }));
      wrap.appendChild(cols);
      scroll.appendChild(wrap);
    }
  }

  // 市井风声
  const gossips = Array.isArray(canon.gossipHooks) ? canon.gossipHooks : [];
  if (gossips.length > 0) {
    const gBox = el('div', { className: 'jh-annals-subcard' });
    gBox.appendChild(el('div', { className: 'jh-annals-subcard-title', text: '后世市井风声' }));
    for (const g of gossips) {
      gBox.appendChild(el('div', { className: 'jh-annals-subcard-body', text: `「${g.text}」` }));
    }
    scroll.appendChild(gBox);
  }

  if (onCommit) {
    scroll.appendChild(el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '8px', marginTop: '4px' } }, [
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-primary',
        disabled: busy,
        text: '落印锁盘 · 定为正史并前往挂卷',
        onClick: onCommit,
      }),
    ]));
  }

  scroll.appendChild(el('div', { className: 'jh-annals-scroll-rod' }));
  return scroll;
}

export async function renderAnnalsPanel({
  container,
  api,
  getSession,
  el,
  toast,
  onRenderRequested,
}) {
  const sess = getSession ? getSession() : {};
  const cardId = sess?.cardId || '';
  const isForbiddenSeal = FORBIDDEN_SEAL_CARDS.includes(cardId);

  const [sealsRes, canonsRes, bindRes, dirRes, promptRes] = await Promise.all([
    api.annals.listSeals(),
    api.annals.listCanons(),
    api.annals.getBindingStatus(),
    api.annals.listDirections ? api.annals.listDirections() : Promise.resolve(null),
    api.annals.getPromptConfig ? api.annals.getPromptConfig() : Promise.resolve(null),
  ]);
  const seals = sealsRes?.ok ? sealsRes.data?.seals || [] : [];
  const canons = canonsRes?.ok ? canonsRes.data?.canons || [] : [];
  const bindStatus = bindRes?.ok ? bindRes.data || {} : {};
  const activeBinding = bindStatus.binding || null;
  const builtInDirections = dirRes?.ok ? dirRes.data?.builtIn || Object.values(DIRECTION_PRESETS) : Object.values(DIRECTION_PRESETS);
  const customDirections = dirRes?.ok ? dirRes.data?.custom || [] : [];
  const allDirections = [...builtInDirections, ...customDirections];
  const promptConfig = promptRes?.ok ? promptRes.data?.config || {} : {};
  const promptDefaults = promptRes?.ok ? promptRes.data?.defaults || {} : {};
  const maxTokenPresets = promptDefaults.maxTokenPresets || ANNALS_MAX_TOKEN_PRESETS;

  if (!panelState.selectedSealId && seals.length > 0) {
    panelState.selectedSealId = seals[0].sealId;
  }

  const root = el('div', { className: 'jh-annals-root' });

  // ==================== 卷首题签与仪态总览 ====================
  const hero = el('div', { className: 'jh-annals-hero' });
  const heroTop = el('div', { className: 'jh-annals-hero-top' });
  heroTop.appendChild(el('div', { className: 'jh-annals-seal-stamp', text: '岁月\n史书' }));
  const titleWrap = el('div', { className: 'jh-annals-hero-title-wrap' });
  titleWrap.appendChild(el('div', { className: 'jh-annals-hero-title', text: '金河岁月史书 · 万世流芳' }));
  titleWrap.appendChild(el('div', {
    className: 'jh-annals-hero-sub',
    text: '封存前世八志与浮生烟火，跨世推演家族兴衰、山河变迁与废土残迹',
  }));
  heroTop.appendChild(titleWrap);
  hero.appendChild(heroTop);

  const stats = el('div', { className: 'jh-annals-stats' }, [
    el('div', { className: 'jh-annals-stat' }, [
      el('div', { className: 'jh-annals-stat-k', text: '史馆藏卷' }),
      el('div', { className: 'jh-annals-stat-v', text: `${seals.length} 卷` }),
    ]),
    el('div', { className: 'jh-annals-stat' }, [
      el('div', { className: 'jh-annals-stat-k', text: '锁盘定史' }),
      el('div', { className: 'jh-annals-stat-v', text: `${canons.length} 纪` }),
    ]),
    el('div', { className: 'jh-annals-stat' }, [
      el('div', { className: 'jh-annals-stat-k', text: '当前聊天挂卷' }),
      el('div', {
        className: 'jh-annals-stat-v',
        text: activeBinding
          ? `${WORLDBOOK_FREQUENCIES[activeBinding.frequency]?.label || activeBinding.frequency}`
          : '尚未挂卷',
      }),
    ]),
  ]);
  hero.appendChild(stats);
  root.appendChild(hero);

  // ==================== 五步线装书签导航 ====================
  const navBar = el('div', { className: 'jh-annals-nav' }, [
    ['seal', '壹 · 采录', '封存此生'],
    ['browse', '贰 · 藏卷', `八大史志 (${seals.length})`],
    ['evolve', '叁 · 推演', `岁月定史 (${canons.length})`],
    ['worldbook', '肆 · 挂卷', '蓝绿灯书'],
    ['lineage', '伍 · 脉络', '兴衰星图'],
  ].map(([id, step, label]) =>
    el('button', {
      type: 'button',
      className: panelState.subView === id ? 'jh-annals-tab is-active' : 'jh-annals-tab',
      onClick: () => {
        panelState.subView = id;
        onRenderRequested?.();
      },
    }, [
      el('span', { className: 'jh-annals-tab-step', text: step }),
      el('span', { className: 'jh-annals-tab-name', text: label }),
    ]),
  ));
  root.appendChild(navBar);

  // ==================== 5. 岁月脉络可视化（Phase 3：家族兴衰树 / 器物三世链 / 文明年表） ====================
  if (panelState.subView === 'lineage') {
    const lSheet = el('div', { className: 'jh-annals-sheet' });
    lSheet.appendChild(el('div', { className: 'jh-annals-sec-head' }, [
      el('div', { className: 'jh-annals-sec-title', text: '岁月脉络 · 跨世家族兴衰树与器物三世链' }),
      el('div', { className: 'jh-annals-sec-hint', text: '纯 DOM/SVG 实时绘制，自动受乱红防剧透总闸保护' }),
    ]));

    const gRes = api.annals.getLineageGraph
      ? await api.annals.getLineageGraph({ universeId: panelState.lineageUniverse })
      : null;
    const graph = gRes?.ok ? gRes.data?.graph : null;

    if (!graph || (graph.stats.sealCount === 0 && graph.stats.canonCount === 0)) {
      lSheet.appendChild(el('div', {
        className: 'jh-muted',
        text: '史馆尚无可供绘制的脉络数据，请先在「壹 · 封存此生」封存一卷史志并在「叁 · 岁月定史」完成推演。',
      }));
      root.appendChild(lSheet);
      container.appendChild(root);
      return;
    }

    // 宇宙筛选 + 三视图切换
    lSheet.appendChild(el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '8px', justifyContent: 'space-between' } }, [
      el('select', {
        className: 'jh-input',
        style: { width: 'auto', minWidth: '150px' },
        onChange: (e) => {
          panelState.lineageUniverse = e.target.value;
          panelState.selectedLineageNodeId = '';
          onRenderRequested?.();
        },
      }, [
        el('option', { value: '', selected: !panelState.lineageUniverse, text: `全部宇宙 (${graph.universes.length})` }),
        ...graph.universes.map((u) => el('option', {
          value: u,
          selected: panelState.lineageUniverse === u,
          text: `宇宙：${u}`,
        })),
      ]),
      el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '6px' } }, [
        ['tree', `家族兴衰树 (${graph.stats.lineageNodeCount})`],
        ['relics', `器物三世链 (${graph.stats.relicChainCount})`],
        ['chronicle', `跨世文明年表 (${graph.stats.chronicleCount})`],
      ].map(([modeId, modeLabel]) => el('button', {
        type: 'button',
        className: panelState.lineageMode === modeId ? 'jh-btn jh-btn-primary' : 'jh-btn',
        text: modeLabel,
        onClick: () => {
          panelState.lineageMode = modeId;
          onRenderRequested?.();
        },
      }))),
    ]));

    // 视图 A：跨时代家族兴衰树（纯 SVG createElementNS）
    if (panelState.lineageMode === 'tree') {
      const ft = graph.familyTree;
      if (typeof document !== 'undefined' && ft.nodes.length > 0) {
        const svgWrap = el('div', { className: 'jh-annals-svg-wrap' });
        const svg = svgEl('svg', {
          class: 'jh-annals-svg',
          viewBox: `0 0 ${ft.viewBoxWidth} ${ft.viewBoxHeight}`,
          role: 'img',
          'aria-label': '跨时代家族兴衰树',
        });

        // 三时代背景立柱
        for (const col of ft.columns) {
          svg.appendChild(svgEl('rect', {
            x: col.x - 102,
            y: 12,
            width: 204,
            height: ft.viewBoxHeight - 24,
            rx: 10,
            fill: 'currentColor',
            'fill-opacity': '0.035',
            stroke: 'currentColor',
            'stroke-opacity': '0.14',
            'stroke-dasharray': '4 4',
          }));
          svg.appendChild(svgEl('text', {
            x: col.x,
            y: 34,
            'text-anchor': 'middle',
            'font-size': '13',
            'font-weight': '700',
            fill: 'currentColor',
            'fill-opacity': '0.78',
          }, col.label));
        }

        const nodeById = new Map(ft.nodes.map((n) => [n.id, n]));
        // 贝塞尔连线
        for (const edge of ft.edges) {
          const from = nodeById.get(edge.from);
          const to = nodeById.get(edge.to);
          if (!from || !to) continue;
          const sameCol = from.x === to.x;
          const dPath = sameCol
            ? `M ${from.x + 88} ${from.y} C ${from.x + 124} ${from.y}, ${to.x + 124} ${to.y}, ${to.x + 88} ${to.y}`
            : `M ${from.x + 88} ${from.y} C ${(from.x + to.x) / 2} ${from.y}, ${(from.x + to.x) / 2} ${to.y}, ${to.x - 88} ${to.y}`;
          svg.appendChild(svgEl('path', {
            d: dPath,
            fill: 'none',
            stroke: edge.tone === 'gold' ? '#b8862d' : edge.tone === 'muted' ? '#7c746c' : '#b52626',
            'stroke-width': '2',
            'stroke-opacity': '0.68',
          }));
          if (edge.label && !sameCol) {
            svg.appendChild(svgEl('text', {
              x: (from.x + to.x) / 2,
              y: (from.y + to.y) / 2 - 5,
              'text-anchor': 'middle',
              'font-size': '10.5',
              fill: 'currentColor',
              'fill-opacity': '0.72',
            }, edge.label.slice(0, 12)));
          }
        }

        // 节点卡片
        for (const n of ft.nodes) {
          const isSel = panelState.selectedLineageNodeId === n.id;
          const strokeCol = isSel
            ? '#b52626'
            : n.era === 'ancient'
              ? '#9d2420'
              : n.era === 'modern'
                ? '#27538e'
                : '#245c44';
          const g = svgEl('g', { style: 'cursor:pointer' });
          g.addEventListener('click', () => {
            panelState.selectedLineageNodeId = n.id;
            onRenderRequested?.();
          });
          g.appendChild(svgEl('rect', {
            x: n.x - 88,
            y: n.y - 28,
            width: 176,
            height: 56,
            rx: 8,
            fill: isSel ? 'rgba(181,38,38,0.14)' : 'rgba(255,253,249,0.08)',
            stroke: strokeCol,
            'stroke-width': isSel ? '2.4' : '1.4',
          }));
          g.appendChild(svgEl('text', {
            x: n.x,
            y: n.y - 6,
            'text-anchor': 'middle',
            'font-size': '12.5',
            'font-weight': '700',
            fill: 'currentColor',
          }, n.title.slice(0, 13)));
          g.appendChild(svgEl('text', {
            x: n.x,
            y: n.y + 14,
            'text-anchor': 'middle',
            'font-size': '10.5',
            fill: 'currentColor',
            'fill-opacity': '0.72',
          }, (n.badge || n.subtitle || n.eraLabel).slice(0, 16)));
          svg.appendChild(g);
        }

        svgWrap.appendChild(svg);
        lSheet.appendChild(svgWrap);

        const activeNode = ft.nodes.find((n) => n.id === panelState.selectedLineageNodeId) || ft.nodes[0];
        if (activeNode) {
          const detailCard = el('div', { className: 'jh-annals-subcard', style: { padding: '12px', gap: '5px' } });
          detailCard.appendChild(el('div', { className: 'jh-annals-dir-head' }, [
            el('div', { className: 'jh-annals-subcard-title', text: `${activeNode.title}${activeNode.subtitle ? ` · ${activeNode.subtitle}` : ''}` }),
            el('span', { className: `jh-annals-era-pill era-${activeNode.era}`, text: activeNode.eraLabel }),
          ]));
          if (activeNode.badge) {
            detailCard.appendChild(el('div', { className: 'jh-annals-sec-hint', text: `脉络标签：${activeNode.badge}` }));
          }
          if (activeNode.detail) {
            detailCard.appendChild(el('div', { className: 'jh-annals-subcard-body', text: activeNode.detail }));
          }
          lSheet.appendChild(detailCard);
        }
      } else {
        lSheet.appendChild(el('div', { className: 'jh-muted', text: '暂无可绘制的家族节点。' }));
      }
    }

    // 视图 B：器物三世流转链
    if (panelState.lineageMode === 'relics') {
      if (graph.relicChains.length === 0) {
        lSheet.appendChild(el('div', { className: 'jh-muted', text: '暂未采录器物志或浮生录遗物，封存旧物后即可在此追踪三世流转。' }));
      } else {
        for (const rc of graph.relicChains) {
          const card = el('div', { className: 'jh-annals-subcard', style: { padding: '10px 12px', gap: '8px' } });
          card.appendChild(el('div', { className: 'jh-annals-dir-head' }, [
            el('div', { className: 'jh-annals-subcard-title', text: `${rc.kind === 'slice' ? '浮生旧物' : '传世器物'} · ${rc.name}` }),
            el('span', { className: 'jh-annals-dir-badge', text: `跨越 ${rc.stageCount} 世` }),
          ]));
          card.appendChild(el('div', { className: 'jh-annals-relic-chain' }, ['ancient', 'modern', 'wasteland'].map((eraId) => {
            const st = rc.stages[eraId];
            const box = el('div', { className: st ? 'jh-annals-relic-stage' : 'jh-annals-relic-stage is-empty' });
            box.appendChild(el('div', { className: 'jh-annals-dir-head' }, [
              el('span', { className: `jh-annals-era-pill era-${eraId}`, text: ERA_LABELS[eraId] }),
              ...(st?.visibility === 'sealed' ? [el('span', { className: 'jh-annals-dir-badge', text: '火漆密封' })] : []),
              ...(st?.unsealedAt ? [el('span', { className: 'jh-annals-dir-badge', text: '已启封' })] : []),
            ]));
            if (st) {
              box.appendChild(el('div', { className: 'jh-annals-subcard-title', text: st.title }));
              box.appendChild(el('div', { className: 'jh-annals-subcard-body', text: st.note }));
            } else {
              box.appendChild(el('div', { className: 'jh-annals-sec-hint', text: '此时代尚无流转记录' }));
            }
            return box;
          })));
          lSheet.appendChild(card);
        }
      }
    }

    // 视图 C：跨世文明年表
    if (panelState.lineageMode === 'chronicle') {
      if (graph.civilizationChronicle.length === 0) {
        lSheet.appendChild(el('div', { className: 'jh-muted', text: '暂无文明年表节点。' }));
      } else {
        const tlWrap = el('div', { className: 'jh-annals-timeline' });
        for (const item of graph.civilizationChronicle) {
          const row = el('div', { className: 'jh-annals-tl-node' });
          row.appendChild(el('div', { className: 'jh-row', style: { gap: '6px', flexWrap: 'wrap' } }, [
            el('span', { className: `jh-annals-era-pill era-${item.era}`, text: item.eraLabel }),
            el('span', { className: 'jh-annals-tl-period', text: `${item.period} · ${item.clanName}` }),
          ]));
          row.appendChild(el('div', { className: 'jh-annals-tl-text', text: item.text }));
          tlWrap.appendChild(row);
        }
        lSheet.appendChild(tlWrap);
      }
    }

    root.appendChild(lSheet);
    container.appendChild(root);
    return;
  }

  // ==================== 1. 封存此生向导 ====================
  if (panelState.subView === 'seal') {
    const sheet = el('div', { className: 'jh-annals-sheet' });
    const head = el('div', { className: 'jh-annals-sec-head' }, [
      el('div', { className: 'jh-annals-sec-title', text: '案头修史 · 封存此生八志' }),
      el('div', { className: 'jh-annals-sec-hint', text: '只读采录，原存档毫发无伤，私密记录自动排除' }),
    ]);
    sheet.appendChild(head);

    if (isForbiddenSeal) {
      sheet.appendChild(el('div', {
        className: 'jh-annals-conflict',
        text: '当前处于隐私隔离作品（康乃馨俱乐部），按金河红线禁止将本局私密关系封存进公开史志；您仍可在「岁月定史」与「蓝绿灯书」中接收来自古代的公开历史背景。',
      }));
      root.appendChild(sheet);
      container.appendChild(root);
      return;
    }

    sheet.appendChild(el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '6px' } }, [
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-primary',
        disabled: panelState.busy,
        text: panelState.draftSeal ? '重新采集本局候选' : '采集本局史志候选（零消耗）',
        onClick: async () => {
          const myEpoch = panelState.panelEpoch;
          panelState.busy = true;
          onRenderRequested?.();
          try {
            const res = await api.annals.collectSealDraft({ useModel: false });
            if (panelState.panelEpoch !== myEpoch) return;
            if (res?.ok) {
              panelState.draftSeal = res.data.draft;
              toast?.('已从太史令、手账与当前状态采集候选史志（私密记录已自动排除）', 'ok');
            } else {
              toast?.(res?.error?.message || '采集失败', 'error');
            }
          } finally {
            if (panelState.panelEpoch === myEpoch) {
              panelState.busy = false;
              onRenderRequested?.();
            }
          }
        },
      }),
      el('button', {
        type: 'button',
        className: 'jh-btn',
        disabled: panelState.busy,
        text: '副模型润色采集（可选）',
        onClick: async () => {
          const myEpoch = panelState.panelEpoch;
          panelState.busy = true;
          onRenderRequested?.();
          try {
            const res = await api.annals.collectSealDraft({ useModel: true });
            if (panelState.panelEpoch !== myEpoch) return;
            if (res?.ok) {
              panelState.draftSeal = res.data.draft;
              toast?.(res.data.usedModel ? '副模型润色完成，请勾选可见性后落盘' : '未配置副模型或已退回本地采集', 'ok');
            } else {
              toast?.(res?.error?.message || '副模型润色未完成，可改用本地采集', 'error');
            }
          } finally {
            if (panelState.panelEpoch === myEpoch) {
              panelState.busy = false;
              onRenderRequested?.();
            }
          }
        },
      }),
    ]));

    if (panelState.draftSeal) {
      const draft = panelState.draftSeal;
      sheet.appendChild(el('div', { className: 'jh-annals-sec-hint', text: '本局史志总览（可自由扩写润色，不限字数）：' }));
      sheet.appendChild(el('textarea', {
        className: 'jh-input',
        rows: 3,
        value: draft.summary || '',
        placeholder: '记述此生风华、家业兴衰或难忘旧事……',
        onInput: (e) => { draft.summary = e.target.value; },
      }));

      // 八大分类篆印书格
      const catGrid = el('div', { className: 'jh-annals-cat-grid' },
        ANNALS_CATEGORIES.map((c) => {
          const count = (draft.annals?.[c.key] || []).length;
          return el('button', {
            type: 'button',
            className: panelState.activeCategory === c.key ? 'jh-annals-cat-btn is-active' : 'jh-annals-cat-btn',
            onClick: () => {
              panelState.activeCategory = c.key;
              onRenderRequested?.();
            },
          }, [
            el('span', { className: 'jh-annals-cat-sigil', text: CAT_SIGILS[c.key] || '志' }),
            el('span', { text: c.label.replace(/[《》]/g, '') }),
            el('span', { className: 'jh-annals-cat-count', text: String(count) }),
          ]);
        }),
      );
      sheet.appendChild(catGrid);

      const activeCatMeta = ANNALS_CATEGORIES.find((c) => c.key === panelState.activeCategory);
      if (activeCatMeta) {
        sheet.appendChild(el('div', { className: 'jh-annals-sec-hint', text: `${activeCatMeta.label}：${activeCatMeta.desc}` }));
      }

      const catItems = draft.annals?.[panelState.activeCategory] || [];
      if (catItems.length === 0) {
        sheet.appendChild(el('div', { className: 'jh-muted', text: '该志暂未采录到条目，可点击下方按钮亲笔补录一条。' }));
      } else {
        for (const item of catItems) {
          const vis = item.visibility || 'public';
          const row = el('div', {
            className: `jh-annals-item-card${vis === 'sealed' ? ' is-sealed' : vis === 'excluded' ? ' is-excluded' : ''}`,
          });
          const titleKey = Object.prototype.hasOwnProperty.call(item, 'name') ? 'name' : 'title';
          const bodyKey = Object.prototype.hasOwnProperty.call(item, 'excerpt')
            ? 'excerpt'
            : Object.prototype.hasOwnProperty.call(item, 'text')
              ? 'text'
              : Object.prototype.hasOwnProperty.call(item, 'inscription')
                ? 'inscription'
                : 'note';

          row.appendChild(el('input', {
            className: 'jh-input',
            value: item[titleKey] || '',
            placeholder: '条目标题/名称',
            onInput: (e) => { item[titleKey] = e.target.value; },
          }));
          row.appendChild(el('textarea', {
            className: 'jh-input',
            rows: 2,
            value: item[bodyKey] || '',
            placeholder: '条目详述（不限字数）',
            onInput: (e) => { item[bodyKey] = e.target.value; },
          }));
          if (vis === 'sealed') {
            row.appendChild(el('input', {
              className: 'jh-input',
              value: item.unlockHint || '',
              placeholder: '火漆启封线索提示（未启封前仅向后世展示外观与此线索）',
              onInput: (e) => { item.unlockHint = e.target.value; },
            }));
          }

          const visBar = el('div', { className: 'jh-annals-vis-bar' },
            VISIBILITY_MODES.map((m) => el('button', {
              type: 'button',
              className: `jh-annals-vis-pill v-${m}${vis === m ? ' is-active' : ''}`,
              text: VIS_LABELS[m] || m,
              onClick: () => {
                item.visibility = m;
                onRenderRequested?.();
              },
            })),
          );
          row.appendChild(visBar);
          sheet.appendChild(row);
        }
      }

      sheet.appendChild(el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '8px', marginTop: '4px' } }, [
        el('button', {
          type: 'button',
          className: 'jh-btn',
          text: '＋ 亲笔补录一条',
          onClick: () => {
            if (!draft.annals[panelState.activeCategory]) draft.annals[panelState.activeCategory] = [];
            const id = `manual_${Date.now().toString(36)}`;
            const cat = panelState.activeCategory;
            if (cat === 'slices') {
              draft.annals[cat].push({ id, mediaType: 'note', title: '手记片段', excerpt: '在此记下一段想留给后世的生活瞬间。', placeHint: '', visibility: 'public', unlockHint: '' });
            } else if (cat === 'events') {
              draft.annals[cat].push({ id, title: '新增记事', time: '', text: '记述本局重要事件。', visibility: 'public', unlockHint: '' });
            } else if (cat === 'customs') {
              draft.annals[cat].push({ id, title: '新增家风', note: '记述本局家训或地方风俗。', visibility: 'public', unlockHint: '' });
            } else if (cat === 'relics') {
              draft.annals[cat].push({ id, name: '新增器物', owner: '', storageCondition: '', inscription: '补充器物铭文或来历。', state: 'kept', visibility: 'public', unlockHint: '' });
            } else {
              draft.annals[cat].push({ id, name: '新增条目', note: '补充描述信息', visibility: 'public', unlockHint: '' });
            }
            onRenderRequested?.();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary',
          disabled: panelState.busy,
          text: '朱印封存 · 录入史馆',
          onClick: async () => {
            panelState.busy = true;
            onRenderRequested?.();
            try {
              const res = await api.annals.commitSeal({ draft });
              if (res?.ok) {
                panelState.selectedSealId = res.data.seal.sealId;
                panelState.draftSeal = null;
                panelState.subView = 'browse';
                toast?.('史志封存成功，原存档完好不受影响', 'ok');
              } else {
                toast?.(res?.error?.message || '封存失败', 'error');
              }
            } finally {
              panelState.busy = false;
              onRenderRequested?.();
            }
          },
        }),
      ]));
    }
    root.appendChild(sheet);
    container.appendChild(root);
    return;
  }

  // ==================== 2. 八大史志藏卷阁（Phase 2 深化：分页检索 + 密封项条件启封） ====================
  if (panelState.subView === 'browse') {
    const sheet = el('div', { className: 'jh-annals-sheet' });
    sheet.appendChild(el('div', { className: 'jh-annals-sec-head' }, [
      el('div', { className: 'jh-annals-sec-title', text: '史馆藏卷 · 八大史志检索与启封' }),
      el('div', { className: 'jh-annals-sec-hint', text: '支持按关键词、时代、志类与火漆密封筛选，展卷可对密封项条件启封' }),
    ]));

    // 检索与筛选条（输入仅局部重绘列表容器，绝不销毁输入框焦点或中断中文输入法）
    let browseComposing = false;
    const browseResultsHost = el('div', { className: 'jh-annals-browse-results' });
    let renderBrowseResults = () => {};
    const searchInput = el('input', {
      className: 'jh-input',
      style: { flex: '1 1 160px', minWidth: '140px' },
      value: panelState.browseQuery,
      placeholder: '检索族名、人名、地标、遗物或摘要关键词……',
      onCompositionstart: () => { browseComposing = true; },
      onCompositionend: (e) => {
        browseComposing = false;
        panelState.browseQuery = e.target.value;
        panelState.browsePage = 1;
        renderBrowseResults();
      },
      onInput: (e) => {
        panelState.browseQuery = e.target.value;
        if (browseComposing || e.isComposing) return;
        panelState.browsePage = 1;
        renderBrowseResults();
      },
    });
    const filterBar = el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '6px' } }, [
      searchInput,
      el('select', {
        className: 'jh-input',
        style: { width: 'auto', minWidth: '96px' },
        onChange: (e) => {
          panelState.browseEra = e.target.value;
          panelState.browsePage = 1;
          onRenderRequested?.();
        },
      }, [
        el('option', { value: 'all', selected: panelState.browseEra === 'all', text: '全部时代' }),
        el('option', { value: 'ancient', selected: panelState.browseEra === 'ancient', text: '古代卷' }),
        el('option', { value: 'modern', selected: panelState.browseEra === 'modern', text: '现代卷' }),
        el('option', { value: 'wasteland', selected: panelState.browseEra === 'wasteland', text: '废土卷' }),
      ]),
      el('select', {
        className: 'jh-input',
        style: { width: 'auto', minWidth: '110px' },
        onChange: (e) => {
          panelState.browseCat = e.target.value;
          panelState.browsePage = 1;
          onRenderRequested?.();
        },
      }, [
        el('option', { value: 'all', selected: panelState.browseCat === 'all', text: '全部八志' }),
        ...ANNALS_CATEGORIES.map((c) => el('option', {
          value: c.key,
          selected: panelState.browseCat === c.key,
          text: c.label,
        })),
      ]),
      el('button', {
        type: 'button',
        className: panelState.browseOnlySealed ? 'jh-btn jh-btn-primary' : 'jh-btn',
        text: panelState.browseOnlySealed ? '仅看火漆密封 ✓' : '仅看火漆密封',
        onClick: () => {
          panelState.browseOnlySealed = !panelState.browseOnlySealed;
          panelState.browsePage = 1;
          onRenderRequested?.();
        },
      }),
    ]);
    sheet.appendChild(filterBar);
    sheet.appendChild(browseResultsHost);

    renderBrowseResults = () => {
      browseResultsHost.textContent = '';
      const q = String(panelState.browseQuery || '').trim().toLowerCase();
      const matchesItem = (it) => {
        if (panelState.browseOnlySealed && it.visibility !== 'sealed') return false;
        if (!q) return true;
        const body = it.visibility === 'sealed' ? it.unlockHint : [it.note, it.text, it.excerpt, it.inscription].join(' ');
        const hay = `${it.name || ''} ${it.title || ''} ${body || ''}`.toLowerCase();
        return hay.includes(q);
      };

      const filteredSeals = seals.filter((s) => {
        const eraKey = s.source?.era || 'ancient';
        if (panelState.browseEra !== 'all' && eraKey !== panelState.browseEra) return false;
        const cats = panelState.browseCat === 'all' ? ANNALS_CATEGORIES : ANNALS_CATEGORIES.filter((c) => c.key === panelState.browseCat);
        const anyItemMatch = cats.some((c) => (s.annals?.[c.key] || []).some(matchesItem));
        if (panelState.browseOnlySealed) return anyItemMatch;
        if (!q && panelState.browseCat === 'all') return true;
        const headHay = `${s.source?.protagonistName || ''} ${s.universeId || ''} ${publicSealSummary(s)}`.toLowerCase();
        return anyItemMatch || (q && panelState.browseCat === 'all' && headHay.includes(q));
      });

      const PAGE_SIZE = 5;
      const totalPages = Math.max(1, Math.ceil(filteredSeals.length / PAGE_SIZE));
      if (panelState.browsePage > totalPages) panelState.browsePage = totalPages;
      const pageSeals = filteredSeals.slice((panelState.browsePage - 1) * PAGE_SIZE, panelState.browsePage * PAGE_SIZE);

      if (seals.length === 0) {
        browseResultsHost.appendChild(el('div', { className: 'jh-muted', text: '史馆尚空，请先在「壹 · 封存此生」中采录并封存一卷史志。' }));
      } else if (filteredSeals.length === 0) {
        browseResultsHost.appendChild(el('div', { className: 'jh-muted', text: '当前筛选条件下未命中史志卷宗，可清空关键词或切换筛选维度。' }));
      } else {
        browseResultsHost.appendChild(el('div', {
          className: 'jh-annals-sec-hint',
          text: `共命中 ${filteredSeals.length} 卷（第 ${panelState.browsePage} / ${totalPages} 页）`,
        }));

      for (const s of pageSeals) {
        const eraKey = s.source?.era || 'ancient';
        const tome = el('div', { className: 'jh-annals-tome' });
        tome.appendChild(el('div', {
          className: `jh-annals-tome-spine era-${eraKey}`,
          text: `${ERA_LABELS[eraKey] || eraKey}卷`,
        }));
        const body = el('div', { className: 'jh-annals-tome-body' });
        const totalItems = ANNALS_CATEGORIES.reduce((acc, c) => acc + ((s.annals?.[c.key] || []).length), 0);
        const sealedCount = ANNALS_CATEGORIES.reduce(
          (acc, c) => acc + (s.annals?.[c.key] || []).filter((it) => it.visibility === 'sealed').length,
          0,
        );
        const topRow = el('div', { className: 'jh-annals-dir-head' });
        topRow.appendChild(el('div', {
          className: 'jh-annals-subcard-title',
          text: `${s.source?.protagonistName || '无名氏'} · ${s.universeId || '金河宇宙'}`,
        }));
        topRow.appendChild(el('span', {
          className: 'jh-annals-dir-badge',
          text: `修订 r${s.revision || 1} · ${totalItems} 条${sealedCount > 0 ? ` · 密封 ${sealedCount}` : ''}`,
        }));
        body.appendChild(topRow);

        if (publicSealSummary(s)) {
          body.appendChild(el('div', { className: 'jh-annals-subcard-body', text: s.summary }));
        }

        const catBadges = el('div', { className: 'jh-annals-tome-meta' },
          ANNALS_CATEGORIES
            .filter((c) => (s.annals?.[c.key] || []).length > 0)
            .map((c) => el('span', {
              className: 'jh-annals-mini-tag',
              text: `${c.label.replace(/[《》]/g, '')} ${(s.annals?.[c.key] || []).length}`,
            })),
        );
        body.appendChild(catBadges);

        const isExpanded = panelState.expandedSealId === s.sealId || Boolean(q) || panelState.browseOnlySealed;
        body.appendChild(el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '6px', marginTop: '4px' } }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary',
            text: '以此卷推演后世',
            onClick: () => {
              panelState.selectedSealId = s.sealId;
              panelState.targetEra = eraKey === 'ancient' ? 'modern' : 'wasteland';
              panelState.subView = 'evolve';
              onRenderRequested?.();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn',
            text: isExpanded ? '收起卷内详录' : '展卷细览',
            onClick: () => {
              panelState.expandedSealId = panelState.expandedSealId === s.sealId ? '' : s.sealId;
              onRenderRequested?.();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn',
            text: '删卷',
            onClick: async () => {
              const r = await api.annals.deleteSeal({ sealId: s.sealId });
              if (r?.ok) toast?.('已删除该份史志', 'ok');
              onRenderRequested?.();
            },
          }),
        ]));

        if (isExpanded) {
          const detailWrap = el('div', { className: 'jh-annals-subgrid', style: { marginTop: '6px' } });
          const catsToShow = panelState.browseCat === 'all'
            ? ANNALS_CATEGORIES
            : ANNALS_CATEGORIES.filter((c) => c.key === panelState.browseCat);
          for (const c of catsToShow) {
            const list = (s.annals?.[c.key] || []).filter(matchesItem);
            if (list.length === 0) continue;
            const box = el('div', { className: 'jh-annals-subcard' });
            box.appendChild(el('div', { className: 'jh-annals-subcard-title', text: `${c.label}（${list.length}）` }));
            for (const it of list) {
              const name = it.name || it.title || it.id;
              const txt = it.visibility === 'sealed' ? it.unlockHint : it.note || it.text || it.excerpt || it.inscription || '';
              const itemWrap = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', paddingTop: '4px', borderTop: '1px dashed var(--jh-line)' } });
              const rowTop = el('div', { className: 'jh-annals-dir-head' });
              rowTop.appendChild(el('div', {
                className: 'jh-annals-subcard-body',
                text: `${it.visibility === 'sealed' ? '[火漆密封] ' : it.unsealedAt ? '[已启封] ' : ''}${name}${txt ? `：${txt}` : ''}`,
              }));
              if (it.visibility === 'sealed' && api.annals.unsealItem) {
                rowTop.appendChild(el('button', {
                  type: 'button',
                  className: 'jh-btn',
                  style: { padding: '2px 8px', minHeight: '26px', fontSize: '11px', flexShrink: '0' },
                  text: '条件启封',
                  onClick: () => {
                    panelState.unsealTarget = {
                      sealId: s.sealId,
                      category: c.key,
                      itemId: it.id,
                      note: '',
                      hint: it.unlockHint || '',
                    };
                    onRenderRequested?.();
                  },
                }));
              }
              itemWrap.appendChild(rowTop);
              if (it.unsealNote) {
                itemWrap.appendChild(el('div', { className: 'jh-annals-sec-hint', text: `启封考据：${it.unsealNote}` }));
              }
              if (
                panelState.unsealTarget &&
                panelState.unsealTarget.sealId === s.sealId &&
                panelState.unsealTarget.category === c.key &&
                panelState.unsealTarget.itemId === it.id
              ) {
                const uBox = el('div', { className: 'jh-annals-conflict', style: { padding: '8px' } });
                if (panelState.unsealTarget.hint) {
                  uBox.appendChild(el('div', { className: 'jh-annals-sec-hint', text: `启封提示：${panelState.unsealTarget.hint}` }));
                }
                uBox.appendChild(el('input', {
                  className: 'jh-input',
                  value: panelState.unsealTarget.note,
                  placeholder: '填写启封考据契机（如：已在旧书店找到景和十七年残页）',
                  onInput: (e) => { panelState.unsealTarget.note = e.target.value; },
                }));
                uBox.appendChild(el('div', { className: 'jh-row', style: { gap: '6px' } }, [
                  el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-primary',
                    text: '确认揭封 · 转为公开传世',
                    onClick: async () => {
                      const r = await api.annals.unsealItem({
                        sealId: s.sealId,
                        category: c.key,
                        itemId: it.id,
                        unlockNote: panelState.unsealTarget.note,
                      });
                      if (r?.ok) {
                        panelState.unsealTarget = null;
                        toast?.('火漆已启封，该条目已转为公开传世并同步放开对应定史遗物', 'ok');
                      } else {
                        toast?.(r?.error?.message || '启封失败', 'error');
                      }
                      onRenderRequested?.();
                    },
                  }),
                  el('button', {
                    type: 'button',
                    className: 'jh-btn',
                    text: '取消',
                    onClick: () => {
                      panelState.unsealTarget = null;
                      onRenderRequested?.();
                    },
                  }),
                ]));
                itemWrap.appendChild(uBox);
              }
              box.appendChild(itemWrap);
            }
            detailWrap.appendChild(box);
          }
          body.appendChild(detailWrap);
        }

        tome.appendChild(body);
        browseResultsHost.appendChild(tome);
      }

      if (totalPages > 1) {
        browseResultsHost.appendChild(el('div', { className: 'jh-row', style: { justifyContent: 'center', gap: '8px' } }, [
          el('button', {
            type: 'button',
            className: 'jh-btn',
            disabled: panelState.browsePage <= 1,
            text: '上一页',
            onClick: () => {
              panelState.browsePage = Math.max(1, panelState.browsePage - 1);
              renderBrowseResults();
            },
          }),
          el('span', { className: 'jh-annals-sec-hint', text: `${panelState.browsePage} / ${totalPages}` }),
          el('button', {
            type: 'button',
            className: 'jh-btn',
            disabled: panelState.browsePage >= totalPages,
            text: '下一页',
            onClick: () => {
              panelState.browsePage = Math.min(totalPages, panelState.browsePage + 1);
              renderBrowseResults();
            },
          }),
        ]));
      }
      }
    };
    renderBrowseResults();
    root.appendChild(sheet);
    container.appendChild(root);
    return;
  }

  // ==================== 3. 岁月推演与锁盘定史 ====================
  if (panelState.subView === 'evolve') {
    const sheet = el('div', { className: 'jh-annals-sheet' });
    sheet.appendChild(el('div', { className: 'jh-annals-sec-head' }, [
      el('div', { className: 'jh-annals-sec-title', text: '岁月推演台 · 跨世定史' }),
      el('div', { className: 'jh-annals-sec-hint', text: '选定源卷、目标时代与推演方向，书写百年流变' }),
    ]));

    if (seals.length === 0) {
      sheet.appendChild(el('div', { className: 'jh-muted', text: '尚无可推演的源史志，请先在「壹 · 封存此生」完成封存。' }));
      root.appendChild(sheet);
      container.appendChild(root);
      return;
    }

    // 跨世航向条：源史志 ───▶ 目标时代
    const bridgeBar = el('div', { className: 'jh-annals-bridge-bar' });
    const srcCol = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } });
    srcCol.appendChild(el('div', { className: 'jh-annals-sec-hint', text: '源史志卷宗' }));
    srcCol.appendChild(el('select', {
      className: 'jh-input',
      onChange: (e) => { panelState.selectedSealId = e.target.value; },
    }, seals.map((s) => el('option', {
      value: s.sealId,
      selected: s.sealId === panelState.selectedSealId,
      text: `${s.source?.protagonistName || '无名氏'}（${ERA_LABELS[s.source?.era] || s.source?.era} · ${s.universeId}）`,
    }))));
    bridgeBar.appendChild(srcCol);
    bridgeBar.appendChild(el('div', { className: 'jh-annals-bridge-arrow', text: '── 岁月流变 ──▶' }));
    const dstCol = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } });
    dstCol.appendChild(el('div', { className: 'jh-annals-sec-hint', text: '推演目标时代' }));
    dstCol.appendChild(el('select', {
      className: 'jh-input',
      onChange: (e) => { panelState.targetEra = e.target.value; },
    }, ['modern', 'wasteland'].map((eraId) => el('option', {
      value: eraId,
      selected: panelState.targetEra === eraId,
      text: `推演至 · ${ERA_LABELS[eraId]}`,
    }))));
    bridgeBar.appendChild(dstCol);
    sheet.appendChild(bridgeBar);

    // 推演方向限定卡片墙
    const selectedDir = allDirections.find((d) => d.id === panelState.directionPreset) || allDirections[0];
    sheet.appendChild(el('div', { className: 'jh-annals-sec-hint', text: '选择 AI 推演方向限定（内置七大走向 + 您的本地自定义方向）：' }));
    const dirGrid = el('div', { className: 'jh-annals-dir-grid' },
      allDirections.map((d) => el('button', {
        type: 'button',
        className: panelState.directionPreset === d.id ? 'jh-annals-dir-card is-active' : 'jh-annals-dir-card',
        onClick: () => {
          panelState.directionPreset = d.id;
          onRenderRequested?.();
        },
      }, [
        el('div', { className: 'jh-annals-dir-head' }, [
          el('span', { className: 'jh-annals-dir-title', text: d.label }),
          ...(d.custom ? [el('span', { className: 'jh-annals-dir-badge', text: '自定义' })] : []),
        ]),
        el('div', { className: 'jh-annals-dir-desc', text: d.desc }),
      ])),
    );
    sheet.appendChild(dirGrid);

    if (selectedDir?.promptGuidance) {
      sheet.appendChild(el('div', {
        className: 'jh-guide-note',
        text: `当前方向限定要求：${selectedDir.promptGuidance}`,
      }));
    }

    sheet.appendChild(el('textarea', {
      className: 'jh-input',
      rows: 3,
      value: panelState.authorNote,
      placeholder: '可选作者叮嘱（不限字数，如：希望温氏在老街仅剩一位在奶茶店打工的旁系女孩，详细交代她的性格和背景）',
      onInput: (e) => { panelState.authorNote = e.target.value; },
    }));

    const evoMaxTokens = promptConfig.evolutionMaxTokens ?? DEFAULT_ANNALS_MAX_TOKENS;
    const sealMaxTokens = promptConfig.sealMaxTokens ?? DEFAULT_ANNALS_MAX_TOKENS;
    sheet.appendChild(el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '6px' } }, [
      el('button', {
        type: 'button',
        className: panelState.showCustomDirEditor ? 'jh-btn jh-btn-primary' : 'jh-btn',
        text: `＋ 新增/管理本地方向 (${customDirections.length})`,
        onClick: () => {
          panelState.showCustomDirEditor = !panelState.showCustomDirEditor;
          onRenderRequested?.();
        },
      }),
      el('button', {
        type: 'button',
        className: panelState.showPromptEditor ? 'jh-btn jh-btn-primary' : 'jh-btn',
        text: `提示词与 Max Tokens (${evoMaxTokens === 0 ? '不限' : evoMaxTokens})`,
        onClick: () => {
          panelState.showPromptEditor = !panelState.showPromptEditor;
          if (panelState.showPromptEditor) {
            panelState.promptDraft = {
              evolutionMaxTokens: evoMaxTokens,
              sealMaxTokens,
              evolutionSystemPrompt: promptConfig.evolutionSystemPrompt || promptDefaults.evolutionSystemPrompt || '',
              evolutionUserPromptTemplate: promptConfig.evolutionUserPromptTemplate || promptDefaults.evolutionUserPromptTemplate || '',
              sealSystemPrompt: promptConfig.sealSystemPrompt || promptDefaults.sealSystemPrompt || '',
            };
          }
          onRenderRequested?.();
        },
      }),
    ]));

    // 本地自定义方向工坊
    if (panelState.showCustomDirEditor) {
      const dirBox = el('div', { className: 'jh-annals-subcard', style: { gap: '8px', padding: '12px' } });
      dirBox.appendChild(el('div', { className: 'jh-annals-subcard-title', text: '新增本地推演方向（永久保存在本机）' }));
      dirBox.appendChild(el('input', {
        className: 'jh-input',
        value: panelState.newDirLabel,
        placeholder: '方向名称（如：商海沉浮·低调财阀 / 江湖遗脉·武馆传人）',
        onInput: (e) => { panelState.newDirLabel = e.target.value; },
      }));
      dirBox.appendChild(el('input', {
        className: 'jh-input',
        value: panelState.newDirDesc,
        placeholder: '简短一句话说明（显示在方向卡片上）',
        onInput: (e) => { panelState.newDirDesc = e.target.value; },
      }));
      dirBox.appendChild(el('select', {
        className: 'jh-input',
        onChange: (e) => { panelState.newDirBasePreset = e.target.value; },
      }, builtInDirections.map((b) => el('option', {
        value: b.id,
        selected: panelState.newDirBasePreset === b.id,
        text: `基础权重倾向：${b.label}`,
      }))));
      dirBox.appendChild(el('textarea', {
        className: 'jh-input',
        rows: 3,
        value: panelState.newDirGuidance,
        placeholder: '详细限定 AI 往哪个方向发展（不限字数，会直接注入岁月推演提示词）',
        onInput: (e) => { panelState.newDirGuidance = e.target.value; },
      }));
      dirBox.appendChild(el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-primary',
        disabled: panelState.busy,
        text: '保存到本地方向',
        onClick: async () => {
          if (!panelState.newDirLabel.trim()) {
            toast?.('请先填写方向名称', 'error');
            return;
          }
          const r = await api.annals.saveDirection({
            label: panelState.newDirLabel,
            desc: panelState.newDirDesc,
            promptGuidance: panelState.newDirGuidance,
            basePreset: panelState.newDirBasePreset,
          });
          if (r?.ok) {
            panelState.directionPreset = r.data.direction.id;
            panelState.newDirLabel = '';
            panelState.newDirDesc = '';
            panelState.newDirGuidance = '';
            toast?.('已保存为本地推演方向并自动选中', 'ok');
            onRenderRequested?.();
          } else {
            toast?.(r?.error?.message || '保存失败', 'error');
          }
        },
      }));

      if (customDirections.length > 0) {
        dirBox.appendChild(el('div', { className: 'jh-annals-sec-hint', text: '已保存的本地方向：' }));
        for (const cd of customDirections) {
          dirBox.appendChild(el('div', { className: 'jh-row', style: { justifyContent: 'space-between', alignItems: 'center', gap: '6px' } }, [
            el('div', { style: { flex: '1', fontSize: '12px' }, text: `${cd.label}（${cd.desc}）` }),
            el('button', {
              type: 'button',
              className: 'jh-btn',
              text: '选用',
              onClick: () => {
                panelState.directionPreset = cd.id;
                toast?.(`已选用方向：${cd.label}`, 'ok');
                onRenderRequested?.();
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn',
              text: '删除',
              onClick: async () => {
                const delRes = await api.annals.deleteDirection({ id: cd.id });
                if (delRes?.ok) {
                  if (panelState.directionPreset === cd.id) panelState.directionPreset = 'auto';
                  toast?.('已删除该本地方向', 'ok');
                  onRenderRequested?.();
                }
              },
            }),
          ]));
        }
      }
      sheet.appendChild(dirBox);
    }

    // 自定义提示词与 Max Tokens 工坊
    if (panelState.showPromptEditor && panelState.promptDraft) {
      const pd = panelState.promptDraft;
      const pBox = el('div', { className: 'jh-annals-subcard', style: { gap: '8px', padding: '12px' } });
      pBox.appendChild(el('div', { className: 'jh-annals-subcard-title', text: '自定义提示词与 Max Tokens（本地持久化）' }));
      pBox.appendChild(el('div', {
        className: 'jh-annals-sec-hint',
        text: '默认「不限制」（填 0 即不传 max_tokens，直接交给接口/模型原生上限）；若需手动指定，可填任意正整数，不设上限封顶。',
      }));

      const renderTokenRow = (titleText, fieldKey) => {
        const wrap = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } });
        wrap.appendChild(el('div', { className: 'jh-annals-sec-hint', text: titleText }));
        const row = el('div', { className: 'jh-row', style: { gap: '6px', flexWrap: 'wrap' } });
        const isPreset = maxTokenPresets.some((p) => p.value === Number(pd[fieldKey]));
        row.appendChild(el('select', {
          className: 'jh-input',
          style: { flex: '1', minWidth: '160px' },
          onChange: (e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v) && v >= 0) {
              pd[fieldKey] = v;
              onRenderRequested?.();
            }
          },
        }, [
          ...maxTokenPresets.map((p) => el('option', {
            value: String(p.value),
            selected: Number(pd[fieldKey]) === p.value,
            text: p.label,
          })),
          el('option', { value: '-1', selected: !isPreset, text: `自定义数值（${pd[fieldKey]}）` }),
        ]));
        row.appendChild(el('input', {
          type: 'number',
          className: 'jh-input',
          style: { width: '120px' },
          min: '0',
          step: '1024',
          value: String(pd[fieldKey]),
          placeholder: '0=不限，任意正数',
          onInput: (e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n) && n >= 0) pd[fieldKey] = Math.round(n);
          },
        }));
        wrap.appendChild(row);
        return wrap;
      };

      pBox.appendChild(renderTokenRow('岁月推演 Max Tokens（0 = 不限制）：', 'evolutionMaxTokens'));
      pBox.appendChild(renderTokenRow('史志润色 Max Tokens（0 = 不限制）：', 'sealMaxTokens'));

      pBox.appendChild(el('div', { className: 'jh-annals-sec-hint', text: '岁月推演 System Prompt：' }));
      pBox.appendChild(el('textarea', {
        className: 'jh-input',
        rows: 5,
        value: pd.evolutionSystemPrompt,
        onInput: (e) => { pd.evolutionSystemPrompt = e.target.value; },
      }));

      pBox.appendChild(el('div', {
        className: 'jh-annals-sec-hint',
        text: '岁月推演 User Prompt 模板（可用占位符：{{targetEra}} {{directionLabel}} {{directionDesc}} {{directionGuidance}} {{authorNote}} {{weightsText}} {{sealDigest}}）：',
      }));
      pBox.appendChild(el('textarea', {
        className: 'jh-input',
        rows: 5,
        value: pd.evolutionUserPromptTemplate,
        onInput: (e) => { pd.evolutionUserPromptTemplate = e.target.value; },
      }));

      pBox.appendChild(el('div', { className: 'jh-annals-sec-hint', text: '史志润色 System Prompt：' }));
      pBox.appendChild(el('textarea', {
        className: 'jh-input',
        rows: 4,
        value: pd.sealSystemPrompt,
        onInput: (e) => { pd.sealSystemPrompt = e.target.value; },
      }));

      pBox.appendChild(el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '6px' } }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary',
          text: '保存提示词与 Token 设置',
          onClick: async () => {
            const saveRes = await api.annals.savePromptConfig({
              evolutionMaxTokens: pd.evolutionMaxTokens,
              sealMaxTokens: pd.sealMaxTokens,
              evolutionSystemPrompt: pd.evolutionSystemPrompt === (promptDefaults.evolutionSystemPrompt || '') ? '' : pd.evolutionSystemPrompt,
              evolutionUserPromptTemplate: pd.evolutionUserPromptTemplate === (promptDefaults.evolutionUserPromptTemplate || '') ? '' : pd.evolutionUserPromptTemplate,
              sealSystemPrompt: pd.sealSystemPrompt === (promptDefaults.sealSystemPrompt || '') ? '' : pd.sealSystemPrompt,
            });
            if (saveRes?.ok) {
              toast?.('提示词与 Max Tokens 已保存到本地', 'ok');
              onRenderRequested?.();
            } else {
              toast?.(saveRes?.error?.message || '保存失败', 'error');
            }
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn',
          text: '恢复默认提示词',
          onClick: async () => {
            const rst = await api.annals.resetPromptConfig();
            if (rst?.ok) {
              panelState.promptDraft = {
                evolutionMaxTokens: DEFAULT_ANNALS_MAX_TOKENS,
                sealMaxTokens: DEFAULT_ANNALS_MAX_TOKENS,
                evolutionSystemPrompt: promptDefaults.evolutionSystemPrompt || '',
                evolutionUserPromptTemplate: promptDefaults.evolutionUserPromptTemplate || '',
                sealSystemPrompt: promptDefaults.sealSystemPrompt || '',
              };
              toast?.('已恢复默认提示词与不限制 Max Tokens', 'ok');
              onRenderRequested?.();
            }
          },
        }),
      ]));
      sheet.appendChild(pBox);
    }

    const runPreview = async (useModel) => {
      const myEpoch = panelState.panelEpoch;
      panelState.busy = true;
      onRenderRequested?.();
      try {
        const res = await api.annals.previewEvolution({
          sealId: panelState.selectedSealId,
          targetEra: panelState.targetEra,
          directionPreset: panelState.directionPreset,
          authorNote: panelState.authorNote,
          useModel,
        });
        if (panelState.panelEpoch !== myEpoch) return;
        if (res?.ok) {
          panelState.previewCanon = res.data.canon;
          panelState.previewWarnings = res.data.warnings || [];
          toast?.(
            res.data.reusedLocked
              ? '该宇宙在此时代已锁盘定史，已直接复用一致历史'
              : `岁月史书草卷已成（来源：${res.data.source === 'model' ? '副模型' : '本地确定性规则'}）`,
            'ok',
          );
        } else {
          toast?.(res?.error?.message || '推演失败，可点击本地规则立即兜底生成', 'error');
        }
      } finally {
        if (panelState.panelEpoch === myEpoch) {
          panelState.busy = false;
          onRenderRequested?.();
        }
      }
    };

    sheet.appendChild(el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '8px' } }, [
      el('button', { type: 'button', className: 'jh-btn jh-btn-primary', disabled: panelState.busy, text: '启卷 · 副模型岁月推演', onClick: () => runPreview(true) }),
      el('button', { type: 'button', className: 'jh-btn', disabled: panelState.busy, text: '本地史官立即推演（0 消耗）', onClick: () => runPreview(false) }),
    ]));

    if (panelState.previewCanon) {
      const c = panelState.previewCanon;
      sheet.appendChild(renderCanonScrollPreview({
        el,
        canon: c,
        warnings: panelState.previewWarnings,
        busy: panelState.busy,
        onCommit: async () => {
          const myEpoch = panelState.panelEpoch;
          panelState.busy = true;
          onRenderRequested?.();
          try {
            const res = await api.annals.commitCanon({ canon: c, lock: true });
            if (panelState.panelEpoch !== myEpoch) return;
            if (res?.ok) {
              panelState.previewCanon = res.data.canon;
              panelState.selectedCanonKey = res.data.canon.canonKey;
              panelState.subView = 'worldbook';
              toast?.('已锁盘定史，同宇宙同代角色卡将共享此历史', 'ok');
            } else {
              toast?.(res?.error?.message || '定史保存失败', 'error');
            }
          } finally {
            if (panelState.panelEpoch === myEpoch) {
              panelState.busy = false;
              onRenderRequested?.();
            }
          }
        },
      }));
    }

    root.appendChild(sheet);
    container.appendChild(root);
    return;
  }

  // ==================== 4. 蓝绿灯世界书挂卷与仪轨 ====================
  const wbSheet = el('div', { className: 'jh-annals-sheet' });
  wbSheet.appendChild(el('div', { className: 'jh-annals-sec-head' }, [
    el('div', { className: 'jh-annals-sec-title', text: '蓝绿灯世界书 · 仪轨挂卷' }),
    el('div', { className: 'jh-annals-sec-hint', text: '绝不触碰原卡主书与全局书，绝不静默覆盖玩家自用聊天书' }),
  ]));

  const slotInfo = bindStatus.slot || {};
  const isBound = Boolean(activeBinding && activeBinding.mode !== 'off');
  const isBlueActive = isBound && activeBinding?.frequency !== 'faint';
  const lampBar = el('div', { className: 'jh-annals-lamp-bar' }, [
    el('span', { className: `jh-annals-lamp${isBlueActive ? ' is-blue' : ''}` }, [
      el('span', { className: 'jh-annals-lamp-dot' }),
      el('span', { text: isBlueActive ? '蓝灯底色已就位' : (isBound ? '蓝灯休眠（隐约档）' : '蓝灯待命') }),
    ]),
    el('span', { className: `jh-annals-lamp${isBound ? ' is-green' : ''}` }, [
      el('span', { className: 'jh-annals-lamp-dot' }),
      el('span', { text: isBound ? '绿灯偶遇已就位' : '绿灯待命' }),
    ]),
    el('span', {
      className: 'jh-annals-sec-hint',
      text: activeBinding
        ? `${MODE_LABELS[activeBinding.mode] || activeBinding.mode}${activeBinding.bookName ? `（${activeBinding.bookName}）` : ''}`
        : `当前聊天尚未挂卷${slotInfo.slotName ? `（检测到已有聊天世界书：${slotInfo.slotName}）` : ''}`,
    }),
  ]);
  wbSheet.appendChild(lampBar);

  if (canons.length === 0) {
    wbSheet.appendChild(el('div', { className: 'jh-muted', text: '请先在「叁 · 岁月定史」中锁盘确认一份时代定史。' }));
    root.appendChild(wbSheet);
    container.appendChild(root);
    return;
  }

  const selectedCanonKey = panelState.selectedCanonKey || activeBinding?.canonKey || panelState.previewCanon?.canonKey || canons[0].canonKey;
  const selectedFreq = panelState.selectedFreq || activeBinding?.frequency || 'natural';
  const selectedLengthMode = panelState.selectedLengthMode || activeBinding?.lengthMode || 'unlimited';
  panelState.selectedCanonKey = selectedCanonKey;
  panelState.selectedFreq = selectedFreq;
  panelState.selectedLengthMode = selectedLengthMode;

  wbSheet.appendChild(el('div', { className: 'jh-annals-sec-hint', text: '选择要挂入当前聊天的定史卷宗：' }));
  wbSheet.appendChild(el('select', {
    className: 'jh-input',
    onChange: (e) => {
      panelState.selectedCanonKey = e.target.value;
      onRenderRequested?.();
    },
  }, canons.map((c) => el('option', {
    value: c.canonKey,
    selected: c.canonKey === selectedCanonKey,
    text: `${c.familyFate?.clanName || '旧族'} · ${ERA_LABELS[c.targetEra] || c.targetEra}（${c.familyFate?.outcomeLabel || ''}）`,
  }))));

  // 五档触发频率可视化卡片墙
  wbSheet.appendChild(el('div', { className: 'jh-annals-sec-hint', text: '触发频率仪轨（点击即切，已挂卷时实时生效）：' }));
  const freqGrid = el('div', { className: 'jh-annals-freq-grid' },
    WORLDBOOK_FREQUENCY_IDS.map((fid) => {
      const fMeta = WORLDBOOK_FREQUENCIES[fid];
      return el('button', {
        type: 'button',
        className: fid === selectedFreq ? 'jh-annals-freq-card is-active' : 'jh-annals-freq-card',
        onClick: async () => {
          panelState.selectedFreq = fid;
          if (activeBinding && activeBinding.canonKey === panelState.selectedCanonKey) {
            const r = await api.annals.setFrequency({ frequency: fid });
            if (r?.ok) toast?.(`已切换触发频率为：${fMeta.label}`, 'ok');
            else toast?.(r?.error?.message || '频率切换失败', 'error');
          }
          onRenderRequested?.();
        },
      }, [
        el('div', { className: 'jh-annals-dir-title', text: fMeta.label }),
        el('div', { className: 'jh-annals-dir-desc', text: fMeta.desc }),
      ]);
    }),
  );
  wbSheet.appendChild(freqGrid);

  // 字数模式双选
  wbSheet.appendChild(el('div', { className: 'jh-annals-sec-hint', text: '条目篇幅策略：' }));
  wbSheet.appendChild(el('div', { className: 'jh-char-segbar is-2col' },
    Object.values(WORLDBOOK_LENGTH_MODES).map((m) => el('button', {
      type: 'button',
      className: m.id === selectedLengthMode ? 'jh-char-segbtn is-active' : 'jh-char-segbtn',
      text: m.label,
      onClick: () => {
        panelState.selectedLengthMode = m.id;
        onRenderRequested?.();
      },
    })),
  ));

  const doBind = async (mode) => {
    const myEpoch = panelState.panelEpoch;
    panelState.busy = true;
    panelState.conflictInfo = null;
    onRenderRequested?.();
    try {
      const res = await api.annals.bindWorldbook({
        canonKey: panelState.selectedCanonKey,
        frequency: panelState.selectedFreq,
        lengthMode: panelState.selectedLengthMode,
        mode,
      });
      if (panelState.panelEpoch !== myEpoch) return;
      if (res?.ok) {
        toast?.(`世界书已生效（${MODE_LABELS[res.data.mode] || res.data.mode}）`, 'ok');
      } else if (res?.error?.code === 'CHAT_WORLDBOOK_CONFLICT') {
        panelState.conflictInfo = {
          existingName: res.error?.existingName || res.data?.existingName || res.error?.message || '已有聊天世界书',
          options: res.error?.options || res.data?.options || ['append_b1', 'builtin_b2', 'export_c'],
          message: res.error?.message || '',
        };
        toast?.('检测到已有玩家聊天世界书，请选择无损追加或内置蓝绿灯引擎', 'warn');
      } else {
        toast?.(res?.error?.message || '绑定失败', 'error');
      }
    } finally {
      if (panelState.panelEpoch === myEpoch) {
        panelState.busy = false;
        onRenderRequested?.();
      }
    }
  };

  wbSheet.appendChild(el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '8px' } }, [
    el('button', { type: 'button', className: 'jh-btn jh-btn-primary', disabled: panelState.busy, text: '挂入当前聊天世界书（推荐）', onClick: () => doBind('auto') }),
    el('button', { type: 'button', className: 'jh-btn', disabled: panelState.busy, text: '改用内置蓝绿灯（模式 B2）', onClick: () => doBind('builtin_b2') }),
    el('button', {
      type: 'button',
      className: 'jh-btn',
      text: '导出酒馆世界书 .json',
      onClick: async () => {
        const res = await api.annals.exportWorldbookJson({
          canonKey: panelState.selectedCanonKey,
          frequency: panelState.selectedFreq,
          lengthMode: panelState.selectedLengthMode,
        });
        if (res?.ok) {
          const downloaded = triggerJsonDownload(res.data.filename, res.data.jsonText);
          toast?.(downloaded ? `已导出 ${res.data.filename}` : '已生成世界书 JSON 数据', 'ok');
        } else {
          toast?.(res?.error?.message || '导出失败', 'error');
        }
      },
    }),
    ...(activeBinding
      ? [
          el('button', {
            type: 'button',
            className: 'jh-btn',
            disabled: panelState.busy,
            text: '忘碑 / 卸载',
            onClick: async () => {
              const res = await api.annals.unbindWorldbook();
              if (res?.ok) toast?.('已安全卸载金河史志托管条目', 'ok');
              else toast?.(res?.error?.message || '卸载失败', 'error');
              onRenderRequested?.();
            },
          }),
        ]
      : []),
  ]));

  // 防覆盖冲突二选一拦截卡片
  if (panelState.conflictInfo) {
    const conflictBox = el('div', { className: 'jh-annals-conflict' });
    conflictBox.appendChild(el('div', {
      className: 'jh-annals-subcard-title',
      text: `防覆盖拦截：当前聊天已绑定「${panelState.conflictInfo.existingName || '玩家自用世界书'}」`,
    }));
    conflictBox.appendChild(el('div', {
      className: 'jh-annals-subcard-body',
      text: '金河插件绝不静默覆盖您的世界书，请选择处理方式：',
    }));
    conflictBox.appendChild(el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '6px' } }, [
      el('button', { type: 'button', className: 'jh-btn jh-btn-primary', text: '模式 B1：无损追加 [金河史志] 条目', onClick: () => doBind('append_b1') }),
      el('button', { type: 'button', className: 'jh-btn', text: '模式 B2：改用插件内置蓝绿灯', onClick: () => doBind('builtin_b2') }),
    ]));
    wbSheet.appendChild(conflictBox);
  }

  // Phase 2 (v5.1): 主动寻根 & 听风岁月风声渗透联动
  if (api.annals.generateRootSeekingPrompt) {
    const seekCard = el('div', { className: 'jh-annals-subcard', style: { padding: '12px', gap: '8px', marginTop: '4px' } });
    seekCard.appendChild(el('div', { className: 'jh-annals-subcard-title', text: '主动寻根 · 探索引子与岁月风声' }));
    seekCard.appendChild(el('div', {
      className: 'jh-annals-sec-hint',
      text: '不必苦等偶遇：可一键生成贴合本时代的非剧透寻根引子填入酒馆输入框，或向右侧「听风」推送一则岁月余音（吃瓜群 / 93.7 FM）。',
    }));
    seekCard.appendChild(el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '6px' } }, [
      el('select', {
        className: 'jh-input',
        style: { width: 'auto', minWidth: '130px' },
        onChange: (e) => { panelState.rootSeekType = e.target.value; },
      }, [
        el('option', { value: 'auto', selected: panelState.rootSeekType === 'auto', text: '方向：自动推荐' }),
        el('option', { value: 'place', selected: panelState.rootSeekType === 'place', text: '踏勘旧迹地标' }),
        el('option', { value: 'descendant', selected: panelState.rootSeekType === 'descendant', text: '寻访旁系后人' }),
        el('option', { value: 'relic', selected: panelState.rootSeekType === 'relic', text: '考据旧物残篇' }),
        el('option', { value: 'folklore', selected: panelState.rootSeekType === 'folklore', text: '查证正史野史' }),
      ]),
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-primary',
        disabled: panelState.busy,
        text: '生成主动寻根引子',
        onClick: async () => {
          const r = await api.annals.generateRootSeekingPrompt({
            canonKey: panelState.selectedCanonKey,
            targetType: panelState.rootSeekType,
          });
          if (r?.ok) {
            panelState.rootSeekResult = r.data;
            toast?.(`已生成寻根引子：${r.data.title}`, 'ok');
          } else {
            toast?.(r?.error?.message || '生成失败', 'error');
          }
          onRenderRequested?.();
        },
      }),
      ...(api.tingfeng?.generateEraCanonEcho
        ? [
            el('button', {
              type: 'button',
              className: 'jh-btn',
              disabled: panelState.busy,
              text: '推送一则岁月风声至听风',
              onClick: async () => {
                const r = await api.tingfeng.generateEraCanonEcho({ canonKey: panelState.selectedCanonKey });
                if (r?.ok && !r.data?.skipped) {
                  toast?.(`已推送至「听风」：${r.data.echo?.carrierTitle || '岁月余音'}`, 'ok');
                } else {
                  toast?.(r?.data?.reason === 'CROSS_ERA_MUTED' ? '跨世历史处于静音状态，未推送' : (r?.data?.reason || '暂无可推送的新风声'), 'warn');
                }
              },
            }),
          ]
        : []),
    ]));

    if (panelState.rootSeekResult) {
      const rs = panelState.rootSeekResult;
      const resBox = el('div', { className: 'jh-annals-item-card', style: { gap: '6px' } });
      resBox.appendChild(el('div', { className: 'jh-annals-subcard-title', text: `${rs.title}${rs.hint ? `（${rs.hint}）` : ''}` }));
      resBox.appendChild(el('div', { className: 'jh-annals-subcard-body', text: rs.promptText }));
      resBox.appendChild(el('div', { className: 'jh-row', style: { flexWrap: 'wrap', gap: '6px' } }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary',
          text: '一键填入酒馆输入框',
          onClick: async () => {
            if (insertTextIntoChatComposer(rs.promptText)) {
              toast?.('已填入酒馆聊天输入框，可直接发送开始寻根', 'ok');
            } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(rs.promptText).catch(() => {});
              toast?.('未检测到酒馆输入框，已复制到剪贴板', 'ok');
            } else {
              toast?.('请手动复制上方寻根引子', 'warn');
            }
          },
        }),
      ]));
      seekCard.appendChild(resBox);
    }
    wbSheet.appendChild(seekCard);
  }

  root.appendChild(wbSheet);
  container.appendChild(root);
}
