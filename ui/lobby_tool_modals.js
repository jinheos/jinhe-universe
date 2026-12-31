/**
 * 金河宇宙 OS 7.5 · 角色卡中枢工具弹窗群（纯 DOM 构建，零原生弹窗）
 *
 * 包含 6 个核心工作台弹窗：
 * 1. openAiFactoryModal  — AI 批量写简介与自动打标（进度实时刷新）+ 英文卡双栏对照汉化（支持另存中文副本）
 * 2. openAiFindModal     — AI 自然语言找卡（基于精简本地简介库，低 Token 推荐 TOP 3）
 * 3. openFateDrawModal   — 命运三牌高级随机抽卡盲盒（全库 / 吃灰新卡 / <15k 轻卡 / 收藏 / 金河）
 * 4. openImportModal     — 本地多文件拖拽/选择导入 + URL 直链批量导入
 * 5. openBackupModal     — 一键导出/合并导入管理库配置 JSON（标签树/歌单/评分/备注/书签/皮肤）
 * 6. openTagEditorModal & openPlaylistEditorModal — 新建一级/二级彩色标签与游玩合集歌单
 */

import { resolveCardCoverUrl } from './scroll_art.js';
import { downloadTextFile, el, formatStars, formatTok } from './lobby_dom_helpers.js';
import {
  TAG_COLOR_PRESETS,
  drawFateCards,
  exportManagerConfigJson,
  importManagerConfigJson,
} from '../core/lobby_card_manager.js';
import { parseImportUrls } from '../core/lobby_card_tools.js';
import {
  runAiFindCards,
  runAiTranslateCard,
  runBatchAiOverview,
} from '../core/lobby_card_ai.js';

function createModalShell(mountParent, title, subtitle = '', sizeClass = '') {
  const parent = mountParent || document.body;
  const overlay = el('div', {
    className: 'jh-cm-modal-overlay',
    onClick: (ev) => {
      if (ev.target === overlay) close();
    },
  });
  const bodyEl = el('div', { className: 'jh-cm-modal-body' });
  const footEl = el('div', { className: 'jh-cm-modal-foot' });
  const dialog = el('div', { className: `jh-cm-modal-card ${sizeClass}`.trim(), role: 'dialog', 'aria-modal': 'true' }, [
    el('div', { className: 'jh-cm-modal-head' }, [
      el('div', {}, [
        el('h3', { className: 'jh-cm-modal-title', text: title }),
        subtitle ? el('div', { className: 'jh-cm-sub-text', text: subtitle }) : null,
      ]),
      el('button', { type: 'button', className: 'jh-cm-close-btn', text: '×', onClick: () => close() }),
    ]),
    bodyEl,
    footEl,
  ]);
  overlay.appendChild(dialog);
  parent.appendChild(overlay);
  function close() {
    overlay.remove();
  }
  return { overlay, dialog, bodyEl, footEl, close };
}

/**
 * 1. AI 卡片工厂：批量简介打标 + 英文卡双栏对比汉化
 */
export function openAiFactoryModal({
  mountParent,
  initialTab = 'overview',
  initialCard = null,
  cards = [],
  targetCards = null,
  managerState,
  host,
  onBatchApplied,
  onLibraryChanged,
  onToast,
} = {}) {
  const { bodyEl, footEl, close } = createModalShell(
    mountParent,
    'AI 卡片工厂',
    '直连金河副模型路由（免重填 API Key），支持批量整理简介打标与双栏对比汉化',
    'is-detail',
  );
  let tab = initialTab;
  let running = false;
  let progressText = '';
  let batchLogs = [];
  const englishCards = cards.filter((c) => !c.hidden && c.isEnglish);
  let transCardKey = initialCard?.key || englishCards[0]?.key || cards[0]?.key || '';
  let transResult = null; // { description: { original, translated }, ... }
  const checkedFields = new Set(['description', 'personality', 'scenario', 'first_mes']);

  const queueCards =
    Array.isArray(targetCards) && targetCards.length > 0
      ? targetCards
      : cards.filter((c) => !c.hidden && (!c.aiOverview || !c.tags?.length));

  function render() {
    bodyEl.textContent = '';
    footEl.textContent = '';

    bodyEl.appendChild(
      el('div', { className: 'jh-cm-tabbar is-inline' }, [
        el('button', {
          type: 'button',
          className: `jh-cm-tab-btn${tab === 'overview' ? ' is-active' : ''}`,
          text: `批量 AI 简介 + 打标 (${queueCards.length})`,
          onClick: () => {
            tab = 'overview';
            render();
          },
        }),
        el('button', {
          type: 'button',
          className: `jh-cm-tab-btn${tab === 'translate' ? ' is-active' : ''}`,
          text: `双栏对比 AI 汉化 (${englishCards.length} 英文卡)`,
          onClick: () => {
            tab = 'translate';
            render();
          },
        }),
      ]),
    );

    if (tab === 'overview') {
      bodyEl.appendChild(
        el('div', { className: 'jh-cm-panel is-ai' }, [
          el('div', { className: 'jh-cm-panel-head' }, [
            el('strong', { text: `待整理队列：共 ${queueCards.length} 张角色卡` }),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-ai',
              text: running ? progressText || '整理中…' : '开始批量生成简介并打标',
              disabled: running || queueCards.length === 0,
              onClick: async () => {
                if (!host) return onToast?.('离线预览不可调用副模型', 'error');
                running = true;
                batchLogs = [];
                progressText = `0 / ${queueCards.length}`;
                render();
                try {
                  const tagNames = (managerState?.tags || []).map((t) => t.name);
                  const res = await runBatchAiOverview({
                    cards: queueCards,
                    existingTagNames: tagNames,
                    concurrency: 2,
                    lim: await host.getInputLimits?.(),
                    completeFn: (msgs, opts) => host.completeWithAi(msgs, opts),
                    onProgress: ({ completed, total, latest }) => {
                      progressText = `${completed} / ${total}`;
                      batchLogs.unshift(
                        latest.ok
                          ? `[成功] ${latest.name} -> ${latest.overview.slice(0, 42)}…`
                          : `[失败/已标待重试] ${latest.name} (${latest.error || 'err'})`,
                      );
                      render();
                    },
                  });
                  onBatchApplied?.(res.results);
                  onToast?.(`批量整理完成：成功 ${res.succeeded} 张，失败 ${res.failed} 张`);
                } finally {
                  running = false;
                  render();
                }
              },
            }),
          ]),
          el('div', {
            className: 'jh-cm-sub-text',
            text: '将自动为每张卡生成 60-110 字种草简介并匹配现有标签；失败项会自动打上「AI待重试」标签，方便后续补跑。',
          }),
        ]),
      );

      if (batchLogs.length > 0) {
        bodyEl.appendChild(
          el(
            'div',
            { className: 'jh-cm-log-list' },
            batchLogs.slice(0, 30).map((line) => el('div', { className: 'jh-cm-log-item', text: line })),
          ),
        );
      } else if (queueCards.length > 0) {
        bodyEl.appendChild(
          el(
            'div',
            { className: 'jh-cm-log-list' },
            queueCards.slice(0, 20).map((c) =>
              el('div', { className: 'jh-cm-log-item', text: `${c.name}（${formatTok(c.tokens?.total)} tok）` }),
            ),
          ),
        );
      } else {
        bodyEl.appendChild(el('div', { className: 'jh-cm-empty-box', text: '所有可见卡片均已有简介与标签，可在批量模式下手动勾选指定卡片重写。' }));
      }
    } else {
      const target = cards.find((c) => c.key === transCardKey) || englishCards[0] || cards[0];
      const cardSelect = el(
        'select',
        {
          className: 'jh-cm-select is-grow',
          onChange: (ev) => {
            transCardKey = ev.target.value;
            transResult = null;
            render();
          },
        },
        cards
          .filter((c) => !c.hidden)
          .map((c) =>
            el('option', {
              value: c.key,
              selected: c.key === target?.key,
              text: `${c.isEnglish ? '[EN] ' : ''}${c.name}`,
            }),
          ),
      );

      bodyEl.appendChild(
        el('div', { className: 'jh-cm-panel' }, [
          el('div', { className: 'jh-cm-inline-row' }, [
            cardSelect,
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-sky',
              text: running ? progressText || '翻译中…' : '开始分字段 AI 汉化',
              disabled: running || !target,
              onClick: async () => {
                if (!host || !target) return onToast?.('离线预览不可调用副模型', 'error');
                running = true;
                progressText = '翻译中…';
                render();
                try {
                  const res = await runAiTranslateCard({
                    card: target,
                    fieldsToTranslate: ['description', 'personality', 'scenario', 'first_mes'],
                    lim: await host.getInputLimits?.(),
                    completeFn: (msgs, opts) => host.completeWithAi(msgs, opts),
                    onFieldDone: ({ fieldKey }) => {
                      progressText = `已完成 ${fieldKey}…`;
                      render();
                    },
                  });
                  if (!res.ok) return onToast?.(res.error || '翻译失败', 'error');
                  transResult = res.translations;
                  onToast?.(`已完成 ${res.successCount} 个字段翻译，请核对双栏结果后勾选采纳`);
                } finally {
                  running = false;
                  render();
                }
              },
            }),
          ]),
        ]),
      );

      if (transResult && target) {
        const entries = Object.entries(transResult);
        bodyEl.appendChild(
          el('div', { className: 'jh-cm-inline-row is-between' }, [
            el('span', { className: 'jh-cm-sub-text', text: '勾选需要写入的中文译文字段，推荐「另存为中文副本」绝不破坏原卡：' }),
            el('div', { className: 'jh-cm-inline-row' }, [
              el('button', {
                type: 'button',
                className: 'jh-cm-btn is-sky is-xs',
                text: '另存为中文副本（保留原英卡）',
                onClick: async () => {
                  const patch = {};
                  for (const [k, v] of entries) {
                    if (checkedFields.has(k)) patch[k] = v.translated;
                  }
                  const r = await host?.duplicateCharacterWithPatch?.({
                    characterIndex: target.characterIndex,
                    avatar: target.avatar,
                    newName: `${target.name} (CN)`,
                    patch,
                  });
                  if (!r?.ok) return onToast?.(r?.error || '创建中文副本失败', 'error');
                  onToast?.(`已另存为中文副本「${target.name} (CN)」`);
                  close();
                  onLibraryChanged?.();
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-cm-btn is-xs',
                text: '直接覆盖当前卡',
                onClick: async () => {
                  const patch = {};
                  for (const [k, v] of entries) {
                    if (checkedFields.has(k)) patch[k] = v.translated;
                  }
                  const r = await host?.updateCharacterFields?.({
                    characterIndex: target.characterIndex,
                    avatar: target.avatar,
                    patch,
                  });
                  if (!r?.ok) return onToast?.(r?.error || '写回覆盖失败', 'error');
                  onToast?.('已将中文译文写回当前角色卡');
                  close();
                  onLibraryChanged?.();
                },
              }),
            ]),
          ]),
        );

        for (const [k, v] of entries) {
          bodyEl.appendChild(
            el('div', { className: 'jh-cm-panel' }, [
              el('label', { className: 'jh-cm-check-row' }, [
                el('input', {
                  type: 'checkbox',
                  checked: checkedFields.has(k),
                  onChange: (ev) => {
                    if (ev.target.checked) checkedFields.add(k);
                    else checkedFields.delete(k);
                  },
                }),
                el('strong', { text: `采纳字段：${k}` }),
              ]),
              el('div', { className: 'jh-cm-two-col' }, [
                el('div', { className: 'jh-cm-diff-box' }, [
                  el('div', { className: 'jh-cm-sub-text', text: '原文' }),
                  el('div', { className: 'jh-cm-diff-text', text: v.original }),
                ]),
                el('div', { className: 'jh-cm-diff-box is-new' }, [
                  el('div', { className: 'jh-cm-sub-text', text: 'AI 中文译文' }),
                  el('div', { className: 'jh-cm-diff-text', text: v.translated }),
                ]),
              ]),
            ]),
          );
        }
      }
    }

    footEl.appendChild(el('button', { type: 'button', className: 'jh-cm-btn', text: '关闭', onClick: close }));
  }

  render();
  return { close };
}

/**
 * 2. AI 自然语言找卡
 */
export function openAiFindModal({ mountParent, cards = [], managerState, host, onPlayCard, onOpenDetail, onToast } = {}) {
  const { bodyEl, footEl, close } = createModalShell(
    mountParent,
    'AI 自然语言找卡',
    '直接说出今晚想玩什么感觉，只传本地精简索引给副模型，低消耗推荐最对口的 3 张卡',
  );
  let promptText = '';
  let loading = false;
  let recs = [];

  function render() {
    bodyEl.textContent = '';
    footEl.textContent = '';
    const inputEl = el('input', {
      type: 'text',
      className: 'jh-cm-input is-grow',
      placeholder: '例如：今晚想玩一个雨夜小城、嘴硬心软、带多开场白的现代卡…',
      value: promptText,
      onInput: (ev) => {
        promptText = ev.target.value;
      },
      onKeydown: (ev) => {
        if (ev.key === 'Enter') triggerFind();
      },
    });

    async function triggerFind() {
      if (!promptText.trim()) return onToast?.('请先描述你想玩什么风格', 'error');
      if (!host) return onToast?.('离线预览不可调用副模型', 'error');
      loading = true;
      render();
      try {
        const res = await runAiFindCards({
          prompt: promptText,
          cards,
          tagsList: managerState?.tags || [],
          lim: await host.getInputLimits?.(),
          completeFn: (msgs, opts) => host.completeWithAi(msgs, opts),
        });
        if (!res.ok) return onToast?.(res.error || 'AI 找卡失败', 'error');
        recs = res.recommendations || [];
        if (recs.length === 0) onToast?.('未找到高度匹配的角色卡，可以换个描述试试');
      } finally {
        loading = false;
        render();
      }
    }

    bodyEl.appendChild(
      el('div', { className: 'jh-cm-inline-row' }, [
        inputEl,
        el('button', {
          type: 'button',
          className: 'jh-cm-btn is-ai',
          text: loading ? '匹配中…' : '智能挑卡',
          disabled: loading,
          onClick: triggerFind,
        }),
      ]),
    );

    const listEl = el('div', { className: 'jh-cm-tab-stack' });
    for (const r of recs) {
      const card = cards.find((c) => c.key === r.key);
      if (!card) continue;
      listEl.appendChild(
        el('div', { className: 'jh-cm-save-row' }, [
          el('div', { className: 'jh-cm-save-info' }, [
            el('div', { className: 'jh-cm-save-title' }, [
              el('strong', { text: card.name }),
              el('span', { className: 'jh-cm-pill is-gold', text: formatStars(card.rating) }),
            ]),
            el('div', { className: 'jh-cm-overview-text', text: `推荐理由：${r.reason}` }),
          ]),
          el('div', { className: 'jh-cm-inline-row' }, [
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-xs',
              text: '详情',
              onClick: () => {
                close();
                onOpenDetail?.(card);
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-primary is-xs',
              text: '直接游玩',
              onClick: () => {
                close();
                onPlayCard?.(card);
              },
            }),
          ]),
        ]),
      );
    }
    bodyEl.appendChild(listEl);
    footEl.appendChild(el('button', { type: 'button', className: 'jh-cm-btn', text: '关闭', onClick: close }));
  }

  render();
  return { close };
}

/**
 * 3. 命运三牌高级随机抽卡盲盒
 */
export function openFateDrawModal({ mountParent, cards = [], onPlayCard, onOpenDetail } = {}) {
  const { bodyEl, footEl, close } = createModalShell(
    mountParent,
    '命运三牌 · 随机抽卡盲盒',
    '按条件池洗牌抽出 3 张命运牌，翻牌直接开局',
    'is-detail',
  );
  let pool = 'all';
  let drawn = drawFateCards(cards, { pool, count: 3 });

  const pools = [
    { id: 'all', label: '全库重抽' },
    { id: 'dusty', label: '只抽吃灰新卡' },
    { id: 'light', label: '只抽 <15k 轻卡' },
    { id: 'fav', label: '只抽收藏/高分' },
    { id: 'jinhe', label: '只抽金河宇宙' },
  ];

  function render() {
    bodyEl.textContent = '';
    footEl.textContent = '';
    bodyEl.appendChild(
      el(
        'div',
        { className: 'jh-cm-chip-row' },
        pools.map((p) =>
          el('button', {
            type: 'button',
            className: `jh-cm-btn is-xs${pool === p.id ? ' is-accent' : ''}`,
            text: p.label,
            onClick: () => {
              pool = p.id;
              drawn = drawFateCards(cards, { pool, count: 3 });
              render();
            },
          }),
        ),
      ),
    );

    if (!drawn.length) {
      bodyEl.appendChild(el('div', { className: 'jh-cm-empty-box', text: '当前抽卡池暂无符合条件的卡片，试试切换到「全库重抽」。' }));
    } else {
      bodyEl.appendChild(
        el(
          'div',
          { className: 'jh-cm-fate-grid' },
          drawn.map((card, idx) => {
            const cover = resolveCardCoverUrl(card);
            return el('div', { className: 'jh-cm-fate-card' }, [
              cover ? el('img', { className: 'jh-cm-fate-bg', src: cover, alt: '' }) : null,
              el('div', { className: 'jh-cm-fate-shade' }),
              el('div', { className: 'jh-cm-fate-inner' }, [
                el('div', { className: 'jh-cm-inline-row is-between' }, [
                  el('span', { className: 'jh-cm-pill is-gold', text: `命运牌 #${idx + 1}` }),
                  el('span', { className: 'jh-cm-pill', text: `${formatTok(card.tokens?.total)} tok` }),
                ]),
                el('div', { className: 'jh-cm-fate-bottom' }, [
                  el('div', { className: 'jh-cm-fate-name', text: card.name }),
                  el('div', {
                    className: 'jh-cm-sub-text',
                    text: card.aiOverview || card.note || `${card.greetings?.length || 1} 条开场白`,
                  }),
                  el('div', { className: 'jh-cm-inline-row' }, [
                    el('button', {
                      type: 'button',
                      className: 'jh-cm-btn is-primary is-grow',
                      text: '翻牌开局',
                      onClick: () => {
                        close();
                        onPlayCard?.(card);
                      },
                    }),
                    el('button', {
                      type: 'button',
                      className: 'jh-cm-btn is-xs',
                      text: '详情',
                      onClick: () => {
                        close();
                        onOpenDetail?.(card);
                      },
                    }),
                  ]),
                ]),
              ]),
            ]);
          }),
        ),
      );
    }
    footEl.appendChild(el('button', { type: 'button', className: 'jh-cm-btn', text: '关闭', onClick: close }));
  }

  render();
  return { close };
}

/**
 * 4. 多途径导入弹窗（本地多文件拖拽/选择 + URL 批量直链）
 */
export function openImportModal({ mountParent, host, onLibraryChanged, onToast } = {}) {
  const { bodyEl, footEl, close } = createModalShell(
    mountParent,
    '多途径导入角色卡',
    '支持一次拖入多个 PNG / JSON / CharX 卡片，或粘贴直链批量导入',
  );
  let urlText = '';
  let busy = false;

  const fileInput = el('input', {
    type: 'file',
    accept: '.png,.json,.charx,image/png,application/json',
    multiple: true,
    hidden: true,
    onChange: async (ev) => {
      await handleFiles(ev.target.files);
      ev.target.value = '';
    },
  });

  async function handleFiles(files) {
    if (!files || !files.length) return;
    if (!host) return onToast?.('离线预览不可导入酒馆', 'error');
    busy = true;
    render();
    try {
      const r = await host.importCharacterFiles(files);
      if (r.ok) {
        onToast?.(`成功导入 ${r.imported} / ${r.total} 张角色卡，已切至角色卡中枢置顶显示`);
        close();
        onLibraryChanged?.({ importedAvatars: r.importedAvatars || [] });
      } else {
        onToast?.(r.errors?.[0] || r.error || '导入失败', 'error');
      }
    } finally {
      busy = false;
      render();
    }
  }

  function render() {
    bodyEl.textContent = '';
    footEl.textContent = '';

    const dropZone = el(
      'div',
      {
        className: 'jh-cm-dropzone',
        onDragover: (ev) => {
          ev.preventDefault();
          dropZone.classList.add('is-over');
        },
        onDragleave: () => dropZone.classList.remove('is-over'),
        onDrop: async (ev) => {
          ev.preventDefault();
          dropZone.classList.remove('is-over');
          await handleFiles(ev.dataTransfer?.files);
        },
      },
      [
        el('strong', { text: '拖拽多个 PNG / JSON / CharX 角色卡到这里' }),
        el('div', { className: 'jh-cm-sub-text', text: '导入后自动增量体检（计算 Token、探测 MVU/世界书与重复提示）' }),
        el('button', {
          type: 'button',
          className: 'jh-cm-btn is-primary',
          text: busy ? '正在导入…' : '选择本地角色卡文件',
          disabled: busy,
          onClick: () => fileInput.click(),
        }),
        fileInput,
      ],
    );

    const urlTa = el('textarea', {
      className: 'jh-cm-textarea',
      rows: 3,
      placeholder: '每行粘贴一个 https:// 角色卡或卡站直链…',
      value: urlText,
      onInput: (ev) => {
        urlText = ev.target.value;
      },
    });

    bodyEl.appendChild(
      el('div', { className: 'jh-cm-tab-stack' }, [
        dropZone,
        el('div', { className: 'jh-cm-panel' }, [
          el('div', { className: 'jh-cm-panel-head' }, [
            el('strong', { text: 'URL 直链批量导入' }),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-accent is-xs',
              text: busy ? '拉取中…' : '开始 URL 导入',
              disabled: busy,
              onClick: async () => {
                const { valid, invalid } = parseImportUrls(urlText);
                if (!valid.length) return onToast?.('请输入至少一个合法的 http/https 链接', 'error');
                if (!host) return onToast?.('离线预览不可导入', 'error');
                busy = true;
                render();
                let okCount = 0;
                const importedAvatars = [];
                try {
                  for (const u of valid) {
                    const r = await host.importCharacterFromUrl(u);
                    if (r.ok) {
                      okCount += 1;
                      if (r.fileName) importedAvatars.push(r.fileName.endsWith('.png') ? r.fileName : `${r.fileName}.png`);
                    }
                  }
                  onToast?.(
                    `URL 导入完成：成功 ${okCount}/${valid.length}${invalid.length ? `（忽略 ${invalid.length} 条无效行）` : ''}`,
                  );
                  if (okCount > 0) {
                    close();
                    onLibraryChanged?.({ importedAvatars });
                  }
                } finally {
                  busy = false;
                  render();
                }
              },
            }),
          ]),
          urlTa,
        ]),
      ]),
    );
    footEl.appendChild(el('button', { type: 'button', className: 'jh-cm-btn', text: '关闭', onClick: close }));
  }

  render();
  return { close };
}

/**
 * 5. 配置备份与跨设备迁移弹窗
 */
export function openBackupModal({ mountParent, managerState, onImportState, onToast } = {}) {
  const { bodyEl, footEl, close } = createModalShell(
    mountParent,
    '管理库配置备份与跨设备迁移',
    '一键打包你的二级标签树、游玩合集歌单、5星评分、个人备注、AI 简介、阅读书签与单卡皮肤记忆',
  );

  const fileInput = el('input', {
    type: 'file',
    accept: '.json,application/json',
    hidden: true,
    onChange: async (ev) => {
      const f = ev.target.files?.[0];
      if (!f) return;
      try {
        const txt = await f.text();
        const res = importManagerConfigJson(txt, managerState);
        if (!res.ok) return onToast?.(res.error || '导入配置失败', 'error');
        onImportState?.(res.state);
        onToast?.(
          `配置合并完成：新增标签 ${res.stats.addedTags}，合集 ${res.stats.addedPlaylists}，合并 ${res.stats.mergedCards} 张卡元数据`,
        );
        close();
      } catch (err) {
        onToast?.(err?.message || '读取备份文件失败', 'error');
      } finally {
        ev.target.value = '';
      }
    },
  });

  bodyEl.appendChild(
    el('div', { className: 'jh-cm-two-col' }, [
      el(
        'button',
        {
          type: 'button',
          className: 'jh-cm-action-tile',
          onClick: () => {
            const json = exportManagerConfigJson(managerState);
            const name = `jinhe-card-manager-backup-${new Date().toISOString().slice(0, 10)}.json`;
            downloadTextFile(name, json, 'application/json;charset=utf-8');
            onToast?.(`已导出备份配置：${name}`);
          },
        },
        [
          el('strong', { text: '导出管理配置 JSON' }),
          el('span', { text: '仅几十 KB，完整保留所有标签树、歌单与个人备注' }),
        ],
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'jh-cm-action-tile',
          onClick: () => fileInput.click(),
        },
        [
          el('strong', { text: '导入并合并配置 JSON' }),
          el('span', { text: '自动按卡片文件名非破坏性合并，不覆盖未冲突数据' }),
        ],
      ),
      fileInput,
    ]),
  );
  footEl.appendChild(el('button', { type: 'button', className: 'jh-cm-btn', text: '关闭', onClick: close }));
  return { close };
}

/**
 * 6. 新建一级/二级彩色标签小窗 & 新建游玩合集歌单小窗
 */
export function openTagEditorModal({ mountParent, managerState, onSaveTag, onToast } = {}) {
  const { bodyEl, footEl, close } = createModalShell(mountParent, '新建分级彩色标签', '支持创建一级分类、二级子标签或 @作者 标签', 'is-narrow');
  let name = '';
  let color = TAG_COLOR_PRESETS[1];
  let parentId = '';
  let isAuthor = false;

  const parents = (managerState?.tags || []).filter((t) => !t.parentId && !t.isAuthor);

  function render() {
    bodyEl.textContent = '';
    footEl.textContent = '';
    bodyEl.appendChild(
      el('div', { className: 'jh-cm-tab-stack' }, [
        el('input', {
          type: 'text',
          className: 'jh-cm-input',
          placeholder: '标签名称（如：县城夜市、@某作者）',
          value: name,
          onInput: (ev) => {
            name = ev.target.value;
          },
        }),
        el('div', { className: 'jh-cm-inline-row' }, [
          el('span', { className: 'jh-cm-sub-text', text: '归属上级：' }),
          el(
            'select',
            {
              className: 'jh-cm-select is-grow',
              onChange: (ev) => {
                parentId = ev.target.value;
              },
            },
            [
              el('option', { value: '', text: '作为一级主标签', selected: !parentId }),
              ...parents.map((p) => el('option', { value: p.id, text: `子标签 -> ${p.name}`, selected: parentId === p.id })),
            ],
          ),
        ]),
        el('label', { className: 'jh-cm-check-row' }, [
          el('input', {
            type: 'checkbox',
            checked: isAuthor,
            onChange: (ev) => {
              isAuthor = ev.target.checked;
            },
          }),
          el('span', { text: '标记为「@作者」专属标签' }),
        ]),
        el(
          'div',
          { className: 'jh-cm-color-row' },
          TAG_COLOR_PRESETS.map((c) =>
            el('button', {
              type: 'button',
              className: `jh-cm-color-dot${color === c ? ' is-active' : ''}`,
              style: { backgroundColor: c },
              title: c,
              onClick: () => {
                color = c;
                render();
              },
            }),
          ),
        ),
      ]),
    );
    footEl.appendChild(el('button', { type: 'button', className: 'jh-cm-btn', text: '取消', onClick: close }));
    footEl.appendChild(
      el('button', {
        type: 'button',
        className: 'jh-cm-btn is-primary',
        text: '创建标签',
        onClick: () => {
          const clean = name.trim();
          if (!clean) return onToast?.('请输入标签名', 'error');
          const finalName = isAuthor && !clean.startsWith('@') ? `@${clean}` : clean;
          onSaveTag?.({
            id: `tag_${Date.now().toString(36)}`,
            name: finalName,
            color,
            isAuthor: isAuthor || finalName.startsWith('@'),
            parentId: isAuthor ? null : parentId || null,
            order: (managerState?.tags?.length || 0) + 1,
          });
          close();
        },
      }),
    );
  }
  render();
  return { close };
}

export function openPlaylistEditorModal({ mountParent, onSavePlaylist, onToast } = {}) {
  const { bodyEl, footEl, close } = createModalShell(mountParent, '新建游玩合集（歌单）', '像音乐歌单一样把同口味的角色卡收进专题合集', 'is-narrow');
  let name = '';
  let desc = '';

  bodyEl.appendChild(
    el('div', { className: 'jh-cm-tab-stack' }, [
      el('input', {
        type: 'text',
        className: 'jh-cm-input',
        placeholder: '合集名称（如：周末重剧情必玩）',
        onInput: (ev) => { name = ev.target.value; },
      }),
      el('input', {
        type: 'text',
        className: 'jh-cm-input',
        placeholder: '一句话说明（选填）',
        onInput: (ev) => { desc = ev.target.value; },
      }),
    ]),
  );
  footEl.appendChild(el('button', { type: 'button', className: 'jh-cm-btn', text: '取消', onClick: close }));
  footEl.appendChild(
    el('button', {
      type: 'button',
      className: 'jh-cm-btn is-primary',
      text: '创建合集',
      onClick: () => {
        if (!name.trim()) return onToast?.('请输入合集名称', 'error');
        onSavePlaylist?.({ id: `pl_${Date.now().toString(36)}`, name: name.trim(), desc: desc.trim(), cardKeys: [] });
        close();
      },
    }),
  );
  return { close };
}
