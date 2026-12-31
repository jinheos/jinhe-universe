/**
 * 金河宇宙 OS 7.5 · 7 页签全能角色卡详情弹窗（纯 DOM 构建）
 *
 * 7 大页签：
 * 1. overview  — 静态体检雷达（Token 构成/蓝灯/技术栈/安全）、5星评分、皮肤记忆、写回开关、AI 简介、标签与备注
 * 2. greetings — 开场白浏览 + AI 续写新开场白 + 开局快速配装台（指定开场白开新局）
 * 3. fields    — 核心字段直编 + 单字段 AI 精修（前后对比采纳）+ 英文卡双栏汉化入口
 * 4. replace   — 卡内跨字段全局搜索替换器（支持正则/大小写、高亮命中预览、执行与一键撤销）
 * 5. worldbook — 绑定世界书详情、蓝灯占比与一键打开原生酒馆编辑器
 * 6. saves     — 全库通用历史存档列表（支持第三方卡）+ 读取 + 删除 + 导出纯净小说稿（MD / TXT）
 * 7. actions   — 阅读书签、加入游玩合集歌单、隐藏/恢复、导出原卡 PNG/JSON、安全删除角色卡
 */

import { resolveCardCoverUrl } from './scroll_art.js';
import { resolveCountyBuiltinPortrait } from '../core/county_portrait_pool.js';
import {
  buildHighlightedTextNodes,
  downloadTextFile,
  el,
  formatStars,
  formatTok,
  openConfirmSheet,
  tokLevelClass,
} from './lobby_dom_helpers.js';
import {
  computeCardSearchReplacePatch,
  formatChatAsNovel,
  previewCardSearchReplace,
} from '../core/lobby_card_tools.js';
import {
  runAiGenerateGreeting,
  runAiOverviewAndTagging,
  runAiPolishField,
} from '../core/lobby_card_ai.js';
import { createWorldbookInlineEditor } from './lobby_worldbook_editor.js';

const SKIN_OPTIONS = Object.freeze([
  { id: 'auto', label: '跟随时代自动' },
  { id: 'ancient', label: '宣纸朱砂' },
  { id: 'flirtatious', label: '微醺绯夜' },
  { id: 'modern', label: '素纸青墨' },
  { id: 'wasteland', label: '废土荧光' },
]);

export function openCardDetailModal({
  mountParent,
  card,
  initialTab = 'overview',
  managerState,
  host,
  onMutateMeta,
  onTogglePlaylistCard,
  onPlayCard,
  onStartWithGreeting,
  onOpenAiTranslate,
  onExitImmersive,
  onLibraryChanged,
  onToast,
} = {}) {
  const parent = mountParent || document.body;
  let activeTab = initialTab;
  let greetingIdx = 0;
  let busyText = '';
  let savesState = { loaded: false, loading: false, error: '', chats: [] };
  let replaceState = { find: '', replace: '', useRegex: false, caseSensitive: false, undoPatch: null };
  let polishPreview = null; // { fieldKey, original, polished }
  let draftFields = {
    description: card.fields?.description || '',
    personality: card.fields?.personality || '',
    scenario: card.fields?.scenario || '',
    first_mes: card.fields?.first_mes || '',
    creator_notes: card.fields?.creator_notes || '',
  };
  let greetingPrompt = '';
  let noteDraft = card.note || '';
  let sourceDraft = card.sourceUrl || '';

  const toast = (msg, kind = 'info') => onToast?.(msg, kind);
  const overlay = el('div', {
    className: 'jh-cm-modal-overlay',
    onClick: (ev) => {
      if (ev.target === overlay) close();
    },
  });
  const dialog = el('div', { className: 'jh-cm-modal-card is-detail', role: 'dialog', 'aria-modal': 'true' });
  overlay.appendChild(dialog);
  parent.appendChild(overlay);

  function close() {
    overlay.remove();
  }

  async function ensureSavesLoaded(force = false) {
    if (!host || savesState.loading || (savesState.loaded && !force)) return;
    savesState = { loaded: false, loading: true, error: '', chats: [] };
    render();
    const res = await host.listCharacterPastChats({ characterIndex: card.characterIndex, avatar: card.avatar });
    if (!res?.ok) {
      savesState = { loaded: true, loading: false, error: res?.error || '读取存档失败', chats: [] };
    } else {
      const chats = res.chats || [];
      const totalFloors = chats.reduce((s, c) => s + (Number(c.messageCount || 0) || 0), 0);
      if (totalFloors > (card.totalFloors || 0)) {
        card.totalFloors = totalFloors;
        onMutateMeta?.(card.key, { totalFloors });
      }
      savesState = { loaded: true, loading: false, error: '', chats };
    }
    render();
  }

  function syncMetaToHostIfEnabled(patchObj) {
    if (!card.syncToCard || !host) return;
    host
      .updateCharacterFields({
        characterIndex: card.characterIndex,
        avatar: card.avatar,
        patch: {
          extensions: {
            jinheCardMgr: {
              tags: card.tags,
              rating: card.rating,
              note: card.note,
              aiOverview: card.aiOverview,
              skinPref: card.skinPref,
              bookmarked: card.bookmarked,
              bookmarkPos: card.bookmarkPos,
              ...patchObj,
            },
          },
        },
      })
      .catch(() => {});
  }

  function renderOverviewTab() {
    const tok = card.tokens || { desc: 0, personality: 0, scenario: 0, greeting: 0, worldbook: 0, blueWb: 0, total: 0 };
    const total = Math.max(1, tok.total || 1);
    const pct = (v) => `${Math.max(v > 0 ? 4 : 0, Math.round((v / total) * 100))}%`;

    const starBtns = [1, 2, 3, 4, 5].map((n) =>
      el('button', {
        type: 'button',
        className: `jh-cm-star-btn${n <= (card.rating || 0) ? ' is-on' : ''}`,
        text: '★',
        title: `评为 ${n} 星`,
        onClick: () => {
          card.rating = card.rating === n ? 0 : n;
          onMutateMeta?.(card.key, { rating: card.rating });
          syncMetaToHostIfEnabled({ rating: card.rating });
          render();
        },
      }),
    );

    const skinSel = el(
      'select',
      {
        className: 'jh-cm-select',
        onChange: (ev) => {
          card.skinPref = ev.target.value || 'auto';
          onMutateMeta?.(card.key, { skinPref: card.skinPref });
          syncMetaToHostIfEnabled({ skinPref: card.skinPref });
          toast(`已记住「${card.name}」的专属沉浸皮肤`);
        },
      },
      SKIN_OPTIONS.map((s) => el('option', { value: s.id, text: s.label, selected: (card.skinPref || 'auto') === s.id })),
    );

    const tagButtons = (managerState?.tags || []).map((t) => {
      const has = Array.isArray(card.tags) && card.tags.includes(t.id);
      return el(
        'button',
        {
          type: 'button',
          className: `jh-cm-tag-pill${has ? ' is-selected' : ''}`,
          onClick: () => {
            const next = has ? card.tags.filter((x) => x !== t.id) : [...(card.tags || []), t.id];
            card.tags = next;
            onMutateMeta?.(card.key, { tags: next });
            syncMetaToHostIfEnabled({ tags: next });
            render();
          },
        },
        [
          el('span', { className: 'jh-cm-tag-dot', style: { backgroundColor: t.color } }),
          el('span', { text: `${t.name}${has ? ' ✓' : ''}` }),
        ],
      );
    });

    const noteTa = el('textarea', {
      className: 'jh-cm-textarea',
      rows: 3,
      placeholder: '写点个人攻略备注、推荐破限或剧情触发条件…',
      value: noteDraft,
      onInput: (ev) => {
        noteDraft = ev.target.value;
      },
    });

    const srcInput = el('input', {
      type: 'text',
      className: 'jh-cm-input',
      placeholder: '来源网址 / 作者主页 / 下载出处（选填）',
      value: sourceDraft,
      onInput: (ev) => {
        sourceDraft = ev.target.value;
      },
    });

    return el('div', { className: 'jh-cm-tab-stack' }, [
      el('div', { className: 'jh-cm-two-col' }, [
        // 体检雷达卡
        el('div', { className: 'jh-cm-panel' }, [
          el('div', { className: 'jh-cm-panel-head' }, [
            el('strong', { text: '卡片静态体检雷达' }),
            el('span', {
              className: `jh-cm-pill ${card.radar?.riskLevel === 'warn' ? 'is-warn' : 'is-safe'}`,
              text: card.radar?.riskLabel || '安全',
            }),
          ]),
          el(
            'div',
            { className: 'jh-cm-chip-row' },
            [
              ...(card.radar?.stack || ['纯文字']).map((st) => el('span', { className: 'jh-cm-pill is-info', text: st })),
              el('span', { className: 'jh-cm-pill is-gold', text: card.radar?.compat || '阅读壳兼容' }),
              card.isEnglish ? el('span', { className: 'jh-cm-pill is-sky', text: '英文卡' }) : null,
            ],
          ),
          el('div', {
            className: 'jh-cm-sub-text',
            text: `蓝灯常驻世界书约 ${formatTok(tok.blueWb)} tok · 累计已统计 ${card.totalFloors || 0} 楼`,
          }),
        ]),
        // 评分与皮肤记忆
        el('div', { className: 'jh-cm-panel' }, [
          el('div', { className: 'jh-cm-panel-head' }, [
            el('strong', { text: '评分、皮肤与双轨存态' }),
            el('button', {
              type: 'button',
              className: `jh-cm-link-btn${card.syncToCard ? ' is-on' : ''}`,
              text: card.syncToCard ? '已同步原卡 extensions' : '仅存插件本地库',
              onClick: () => {
                card.syncToCard = !card.syncToCard;
                onMutateMeta?.(card.key, { syncToCard: card.syncToCard });
                if (card.syncToCard) syncMetaToHostIfEnabled({});
                toast(card.syncToCard ? '已开启：此卡标签与备注同步写入原卡 extensions' : '已切换为仅存插件本地库');
                render();
              },
            }),
          ]),
          el('div', { className: 'jh-cm-star-row' }, [
            ...starBtns,
            el('span', { className: 'jh-cm-sub-text', text: formatStars(card.rating) }),
          ]),
          el('div', { className: 'jh-cm-inline-row' }, [
            el('span', { className: 'jh-cm-sub-text', text: '进入此卡自动配色：' }),
            skinSel,
          ]),
        ]),
      ]),

      // Token 构成拆解
      el('div', { className: 'jh-cm-panel' }, [
        el('div', { className: 'jh-cm-panel-head' }, [
          el('strong', { text: 'Token 构成拆解' }),
          el('span', { className: `jh-cm-pill ${tokLevelClass(tok.total)}`, text: `合计 ${tok.total.toLocaleString()} tokens` }),
        ]),
        el('div', { className: 'jh-cm-tok-bar' }, [
          el('div', { className: 'jh-cm-tok-seg is-desc', style: { width: pct(tok.desc + tok.personality) }, title: '设定与性格' }),
          el('div', { className: 'jh-cm-tok-seg is-scen', style: { width: pct(tok.scenario) }, title: '场景' }),
          el('div', { className: 'jh-cm-tok-seg is-greet', style: { width: pct(tok.greeting) }, title: '开场白' }),
          el('div', { className: 'jh-cm-tok-seg is-wb', style: { width: pct(tok.worldbook) }, title: '世界书' }),
        ]),
        el('div', { className: 'jh-cm-tok-grid' }, [
          el('div', { className: 'jh-cm-tok-cell', text: `设定/性格 ${formatTok(tok.desc + tok.personality)}` }),
          el('div', { className: 'jh-cm-tok-cell', text: `背景场景 ${formatTok(tok.scenario)}` }),
          el('div', { className: 'jh-cm-tok-cell', text: `开场白 ${formatTok(tok.greeting)}` }),
          el('div', { className: 'jh-cm-tok-cell', text: `世界书 ${formatTok(tok.worldbook)}` }),
        ]),
      ]),

      // AI 简介卡片
      el('div', { className: 'jh-cm-panel is-ai' }, [
        el('div', { className: 'jh-cm-panel-head' }, [
          el('strong', { text: 'AI 种草简介（同时用于 AI 自然语言找卡）' }),
          el('button', {
            type: 'button',
            className: 'jh-cm-btn is-ai is-xs',
            text: busyText ? busyText : 'AI 生成简介 + 自动打标',
            disabled: Boolean(busyText),
            onClick: async () => {
              if (!host) return toast('当前离线预览模式不可调用副模型', 'error');
              busyText = '副模型整理中…';
              render();
              try {
                const tagNames = (managerState?.tags || []).map((t) => t.name);
                const r = await runAiOverviewAndTagging({
                  card,
                  existingTagNames: tagNames,
                  lim: await host.getInputLimits?.(),
                  completeFn: (msgs, opts) => host.completeWithAi(msgs, opts),
                });
                if (!r.ok) {
                  toast(r.error || 'AI 生成失败，请先在金河大中枢配置副模型', 'error');
                  return;
                }
                card.aiOverview = r.overview;
                const matchedIds = new Set(card.tags || []);
                for (const tn of r.tags || []) {
                  const found = (managerState?.tags || []).find((t) => t.name.toLowerCase() === tn.toLowerCase());
                  if (found) matchedIds.add(found.id);
                }
                card.tags = Array.from(matchedIds);
                onMutateMeta?.(card.key, { aiOverview: card.aiOverview, tags: card.tags });
                syncMetaToHostIfEnabled({ aiOverview: card.aiOverview, tags: card.tags });
                toast('已完成 AI 简介生成与标签匹配');
              } finally {
                busyText = '';
                render();
              }
            },
          }),
        ]),
        el('p', {
          className: 'jh-cm-overview-text',
          text: card.aiOverview || '尚未生成简介，点击右上角按钮即可直连金河副模型自动概括并匹配标签。',
        }),
      ]),

      // 标签快选
      el('div', { className: 'jh-cm-panel' }, [
        el('div', { className: 'jh-cm-panel-head' }, [
          el('strong', { text: '分级标签（点击增删）' }),
        ]),
        el('div', { className: 'jh-cm-chip-row' }, tagButtons),
      ]),

      // 备注与来源
      el('div', { className: 'jh-cm-panel' }, [
        el('div', { className: 'jh-cm-panel-head' }, [
          el('strong', { text: '个人攻略备注 & 来源出处' }),
          el('button', {
            type: 'button',
            className: 'jh-cm-btn is-primary is-xs',
            text: '保存备注',
            onClick: () => {
              card.note = noteDraft;
              card.sourceUrl = sourceDraft.trim();
              onMutateMeta?.(card.key, { note: card.note, sourceUrl: card.sourceUrl });
              syncMetaToHostIfEnabled({ note: card.note, sourceUrl: card.sourceUrl });
              toast('个人备注与来源信息已保存');
            },
          }),
        ]),
        noteTa,
        srcInput,
      ]),
    ]);
  }

  function renderGreetingsTab() {
    const greetings = Array.isArray(card.greetings) && card.greetings.length > 0
      ? card.greetings
      : [{ index: 0, title: '主开场白 (#0)', text: card.fields?.first_mes || '（该卡未填写开场白）' }];
    const safeIdx = Math.min(greetingIdx, greetings.length - 1);
    const current = greetings[safeIdx];
    const greetingsMeta = Array.isArray(card.raw?.data?.extensions?.jinhe?.greetingsMeta)
      ? card.raw.data.extensions.jinhe.greetingsMeta
      : (Array.isArray(card.extensions?.jinhe?.greetingsMeta) ? card.extensions.jinhe.greetingsMeta : []);
    const metaByIdx = new Map(greetingsMeta.map((m) => [Number(m?.index), m]));
    const curMeta = metaByIdx.get(safeIdx) || null;

    const promptInput = el('input', {
      type: 'text',
      className: 'jh-cm-input',
      placeholder: '输入想要的新开场场景（留空则按人设自由创作深夜偶遇）…',
      value: greetingPrompt,
      onInput: (ev) => {
        greetingPrompt = ev.target.value;
      },
    });

    const galleryGrid = greetingsMeta.length > 0
      ? el(
          'div',
          { className: 'jh-cm-greet-gallery' },
          greetings.map((g, i) => {
            const m = metaByIdx.get(i);
            const lead = Array.isArray(m?.leadActors) && m.leadActors.length > 0 ? m.leadActors[0] : '';
            const thumb = lead ? resolveCountyBuiltinPortrait(lead) : '';
            return el(
              'button',
              {
                type: 'button',
                className: `jh-cm-greet-card${i === safeIdx ? ' is-active' : ''}`,
                onClick: () => {
                  greetingIdx = i;
                  render();
                },
              },
              [
                thumb
                  ? el('img', { src: thumb, alt: m?.title || g.title, className: 'jh-cm-greet-thumb', loading: 'lazy' })
                  : el('span', { className: 'jh-cm-greet-thumb is-fallback', text: `#${i}` }),
                el('div', { className: 'jh-cm-greet-meta' }, [
                  el('div', { className: 'jh-cm-greet-top' }, [
                    el('strong', { text: m?.title || g.title }),
                    m?.moodTag ? el('span', { className: 'jh-cm-greet-tag', text: m.moodTag }) : null,
                  ]),
                  m?.placeName
                    ? el('span', { className: 'jh-cm-greet-place', text: `${m.placeName}${Array.isArray(m.leadActors) && m.leadActors.length ? ` · ${m.leadActors.slice(0, 3).join(' / ')}` : ''}` })
                    : null,
                  m?.summary ? el('p', { className: 'jh-cm-greet-sum', text: m.summary }) : null,
                ]),
              ],
            );
          }),
        )
      : el(
          'div',
          { className: 'jh-cm-chip-row' },
          greetings.map((g, i) =>
            el('button', {
              type: 'button',
              className: `jh-cm-btn is-xs${i === safeIdx ? ' is-accent' : ''}`,
              text: g.title,
              onClick: () => {
                greetingIdx = i;
                render();
              },
            }),
          ),
        );

    return el('div', { className: 'jh-cm-tab-stack' }, [
      galleryGrid,
      el('div', { className: 'jh-cm-greeting-box', text: current.text || '（空开场白）' }),
      el('div', { className: 'jh-cm-panel' }, [
        el('div', { className: 'jh-cm-panel-head' }, [
          el('strong', { text: '开局快速配装台' }),
          el('button', {
            type: 'button',
            className: 'jh-cm-btn is-accent',
            text: `用「${curMeta?.title || current.title}」直接开新局`,
            onClick: async () => {
              close();
              await onStartWithGreeting?.(card, safeIdx);
            },
          }),
        ]),
        el('div', {
          className: 'jh-cm-sub-text',
          text: '将自动切换到本角色卡、安全新开存档（绝不删旧聊），并自动定位到选中的备用开场白。',
        }),
      ]),
      el('div', { className: 'jh-cm-panel is-ai' }, [
        el('div', { className: 'jh-cm-panel-head' }, [
          el('strong', { text: 'AI 续写一条新的备用开场白（直接写回卡片）' }),
        ]),
        el('div', { className: 'jh-cm-inline-row' }, [
          promptInput,
          el('button', {
            type: 'button',
            className: 'jh-cm-btn is-ai',
            text: busyText || '+ 生成并写入',
            disabled: Boolean(busyText),
            onClick: async () => {
              if (!host) return toast('当前离线预览模式不可调用副模型', 'error');
              busyText = '创作中…';
              render();
              try {
                const res = await runAiGenerateGreeting({
                  card,
                  instruction: greetingPrompt,
                  lim: await host.getInputLimits?.(),
                  completeFn: (msgs, opts) => host.completeWithAi(msgs, opts),
                });
                if (!res.ok) return toast(res.error || 'AI 生成开场白失败', 'error');
                const nextAlts = [...greetings.slice(1).map((x) => x.text), res.greeting];
                const saved = await host.updateCharacterFields({
                  characterIndex: card.characterIndex,
                  avatar: card.avatar,
                  patch: { alternate_greetings: nextAlts },
                });
                if (!saved.ok) return toast(saved.error || '写回新开场白失败', 'error');
                card.greetings.push({ index: card.greetings.length, title: `备用开场白 (#${card.greetings.length})`, text: res.greeting });
                greetingIdx = card.greetings.length - 1;
                greetingPrompt = '';
                toast('新备用开场白已写入角色卡');
                onLibraryChanged?.();
              } finally {
                busyText = '';
                render();
              }
            },
          }),
        ]),
      ]),
    ]);
  }

  function renderFieldsTab() {
    const fieldDefs = [
      { key: 'description', label: '角色设定 (description)', rows: 5 },
      { key: 'personality', label: '性格特征 (personality)', rows: 3 },
      { key: 'scenario', label: '背景场景 (scenario)', rows: 3 },
      { key: 'first_mes', label: '主开场白 (first_mes)', rows: 4 },
      { key: 'creator_notes', label: '作者说明 (creator_notes)', rows: 2 },
    ];

    const nodes = [
      el('div', { className: 'jh-cm-inline-row is-between' }, [
        el('span', { className: 'jh-cm-sub-text', text: '可直接编辑并写回酒馆角色卡，或调用金河副模型精修任意字段。' }),
        el('div', { className: 'jh-cm-inline-row' }, [
          card.isEnglish
            ? el('button', {
                type: 'button',
                className: 'jh-cm-btn is-sky is-xs',
                text: '打开 AI 双栏汉化',
                onClick: () => {
                  close();
                  onOpenAiTranslate?.(card);
                },
              })
            : null,
          el('button', {
            type: 'button',
            className: 'jh-cm-btn is-primary is-xs',
            text: busyText || '保存全部字段写回酒馆',
            disabled: Boolean(busyText),
            onClick: async () => {
              if (!host) return toast('离线模式无法写回酒馆', 'error');
              busyText = '保存中…';
              render();
              try {
                const res = await host.updateCharacterFields({
                  characterIndex: card.characterIndex,
                  avatar: card.avatar,
                  patch: { ...draftFields },
                });
                if (!res.ok) return toast(res.error || '写回失败', 'error');
                Object.assign(card.fields, draftFields);
                if (card.greetings?.[0]) card.greetings[0].text = draftFields.first_mes;
                toast('已写回角色卡字段');
                onLibraryChanged?.();
              } finally {
                busyText = '';
                render();
              }
            },
          }),
        ]),
      ]),
    ];

    if (polishPreview) {
      nodes.push(
        el('div', { className: 'jh-cm-panel is-ai' }, [
          el('div', { className: 'jh-cm-panel-head' }, [
            el('strong', { text: `AI 精修对比预览：${polishPreview.fieldKey}` }),
            el('div', { className: 'jh-cm-inline-row' }, [
              el('button', {
                type: 'button',
                className: 'jh-cm-btn is-primary is-xs',
                text: '采纳填入编辑框',
                onClick: () => {
                  draftFields[polishPreview.fieldKey] = polishPreview.polished;
                  polishPreview = null;
                  toast('已填入编辑框，点击「保存全部字段写回酒馆」即可生效');
                  render();
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-cm-btn is-xs',
                text: '放弃',
                onClick: () => {
                  polishPreview = null;
                  render();
                },
              }),
            ]),
          ]),
          el('div', { className: 'jh-cm-two-col' }, [
            el('div', { className: 'jh-cm-diff-box' }, [
              el('div', { className: 'jh-cm-sub-text', text: '原文' }),
              el('div', { className: 'jh-cm-diff-text', text: polishPreview.original }),
            ]),
            el('div', { className: 'jh-cm-diff-box is-new' }, [
              el('div', { className: 'jh-cm-sub-text', text: 'AI 精修版' }),
              el('div', { className: 'jh-cm-diff-text', text: polishPreview.polished }),
            ]),
          ]),
        ]),
      );
    }

    for (const f of fieldDefs) {
      nodes.push(
        el('div', { className: 'jh-cm-panel' }, [
          el('div', { className: 'jh-cm-panel-head' }, [
            el('strong', { text: f.label }),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-ai is-xs',
              text: 'AI 精修',
              disabled: Boolean(busyText),
              onClick: async () => {
                if (!host) return toast('离线模式不可用', 'error');
                busyText = `精修 ${f.key}…`;
                render();
                try {
                  const r = await runAiPolishField({
                    card,
                    fieldKey: f.key,
                    fieldValue: draftFields[f.key],
                    lim: await host.getInputLimits?.(),
                    completeFn: (msgs, opts) => host.completeWithAi(msgs, opts),
                  });
                  if (!r.ok) return toast(r.error || 'AI 精修失败', 'error');
                  polishPreview = { fieldKey: f.key, original: r.original, polished: r.polished };
                } finally {
                  busyText = '';
                  render();
                }
              },
            }),
          ]),
          el('textarea', {
            className: 'jh-cm-textarea',
            rows: f.rows,
            value: draftFields[f.key],
            onInput: (ev) => {
              draftFields[f.key] = ev.target.value;
            },
          }),
        ]),
      );
    }
    return el('div', { className: 'jh-cm-tab-stack' }, nodes);
  }

  function renderReplaceTab() {
    const preview = replaceState.find
      ? previewCardSearchReplace(card, replaceState)
      : { ok: true, totalHits: 0, hits: [] };

    const findInput = el('input', {
      type: 'text',
      className: 'jh-cm-input',
      placeholder: '输入要查找的词或正则（如主角名、称呼、口癖）',
      value: replaceState.find,
      onInput: (ev) => {
        replaceState.find = ev.target.value;
        const caret = ev.target.selectionStart;
        render();
        const nextInp = dialog.querySelector('.jh-cm-replace-find');
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(caret, caret); } catch {}
        }
      },
    });
    findInput.classList.add('jh-cm-replace-find');

    const repInput = el('input', {
      type: 'text',
      className: 'jh-cm-input',
      placeholder: '替换为…',
      value: replaceState.replace,
      onInput: (ev) => {
        replaceState.replace = ev.target.value;
      },
    });

    const hitList = el('div', { className: 'jh-cm-tab-stack' });
    if (!preview.ok) {
      hitList.appendChild(el('div', { className: 'jh-cm-error-text', text: preview.error }));
    } else if (preview.hits.length === 0) {
      hitList.appendChild(
        el('div', {
          className: 'jh-cm-sub-text',
          text: replaceState.find ? '当前角色卡内没有匹配项。' : '输入查找词后可实时高亮预览设定与全部备用开场白中的命中上下文。',
        }),
      );
    } else {
      for (const h of preview.hits) {
        const excerptBox = el('div', { className: 'jh-cm-diff-text' });
        excerptBox.appendChild(
          replaceState.useRegex
            ? document.createTextNode(h.excerpt)
            : buildHighlightedTextNodes(h.excerpt, replaceState.find, { caseSensitive: replaceState.caseSensitive }),
        );
        hitList.appendChild(
          el('div', { className: 'jh-cm-panel' }, [
            el('div', { className: 'jh-cm-panel-head' }, [
              el('strong', { text: h.label }),
              el('span', { className: 'jh-cm-pill is-gold', text: `命中 ${h.count} 处` }),
            ]),
            excerptBox,
          ]),
        );
      }
    }

    return el('div', { className: 'jh-cm-tab-stack' }, [
      el('div', { className: 'jh-cm-two-col' }, [findInput, repInput]),
      el('div', { className: 'jh-cm-inline-row is-between' }, [
        el('div', { className: 'jh-cm-inline-row' }, [
          el('label', { className: 'jh-cm-check-row' }, [
            el('input', {
              type: 'checkbox',
              checked: replaceState.useRegex,
              onChange: (ev) => {
                replaceState.useRegex = ev.target.checked;
                render();
              },
            }),
            el('span', { text: '正则模式' }),
          ]),
          el('label', { className: 'jh-cm-check-row' }, [
            el('input', {
              type: 'checkbox',
              checked: replaceState.caseSensitive,
              onChange: (ev) => {
                replaceState.caseSensitive = ev.target.checked;
                render();
              },
            }),
            el('span', { text: '区分大小写' }),
          ]),
          el('span', { className: 'jh-cm-pill is-info', text: `共命中 ${preview.totalHits || 0} 处` }),
        ]),
        el('div', { className: 'jh-cm-inline-row' }, [
          replaceState.undoPatch
            ? el('button', {
                type: 'button',
                className: 'jh-cm-btn is-xs',
                text: '撤销上次替换',
                onClick: async () => {
                  if (!host) return;
                  const r = await host.updateCharacterFields({
                    characterIndex: card.characterIndex,
                    avatar: card.avatar,
                    patch: replaceState.undoPatch,
                  });
                  if (!r.ok) return toast(r.error || '撤销失败', 'error');
                  Object.assign(card.fields, replaceState.undoPatch);
                  if (Array.isArray(replaceState.undoPatch.alternate_greetings)) {
                    card.greetings = [
                      card.greetings[0],
                      ...replaceState.undoPatch.alternate_greetings.map((t, i) => ({
                        index: i + 1,
                        title: `备用开场白 (#${i + 1})`,
                        text: t,
                      })),
                    ];
                  }
                  replaceState.undoPatch = null;
                  toast('已撤销上次全卡替换');
                  onLibraryChanged?.();
                  render();
                },
              })
            : null,
          el('button', {
            type: 'button',
            className: 'jh-cm-btn is-accent is-xs',
            text: '执行全部替换',
            disabled: !preview.ok || !preview.totalHits,
            onClick: async () => {
              if (!host) return toast('离线模式无法写回酒馆', 'error');
              const computed = computeCardSearchReplacePatch(card, replaceState);
              if (!computed.ok || !computed.replacedCount) return toast('没有可替换项', 'error');
              const conf = await openConfirmSheet(parent, {
                title: '确认卡内全局替换',
                message: `将在「${card.name}」的设定与开场白中替换 ${computed.replacedCount} 处内容，替换后可点击「撤销上次替换」回滚。`,
                confirmText: '确认替换',
              });
              if (!conf.confirmed) return;
              const r = await host.updateCharacterFields({
                characterIndex: card.characterIndex,
                avatar: card.avatar,
                patch: computed.patch,
              });
              if (!r.ok) return toast(r.error || '写回替换失败', 'error');
              Object.assign(card.fields, computed.patch);
              Object.assign(draftFields, computed.patch);
              if (computed.patch.first_mes && card.greetings?.[0]) card.greetings[0].text = computed.patch.first_mes;
              if (Array.isArray(computed.patch.alternate_greetings)) {
                card.greetings = [
                  card.greetings[0],
                  ...computed.patch.alternate_greetings.map((t, i) => ({
                    index: i + 1,
                    title: `备用开场白 (#${i + 1})`,
                    text: t,
                  })),
                ];
              }
              replaceState.undoPatch = computed.undoPatch;
              toast(`已替换 ${computed.replacedCount} 处内容`);
              onLibraryChanged?.();
              render();
            },
          }),
        ]),
      ]),
      hitList,
    ]);
  }

  let wbEditorInstance = null;

  function renderWorldbookTab() {
    if (!card.worldbook) {
      return el('div', { className: 'jh-cm-empty-box', text: '该角色卡尚未绑定独立或内嵌世界书。' });
    }
    const wb = card.worldbook;
    if (!wbEditorInstance) {
      wbEditorInstance = createWorldbookInlineEditor({
        mountParent: parent,
        bookName: wb.name,
        characterIndex: card.characterIndex,
        avatar: card.avatar,
        host,
        onSaved: () => onLibraryChanged?.(),
        onOpenNative: (name) => {
          close();
          const r = host?.openNativeWorldbookEditor?.(name, { onExitImmersive });
          if (r?.note) toast(r.note);
        },
        onToast: toast,
      });
    }
    return el('div', { className: 'jh-cm-tab-stack' }, [wbEditorInstance.root]);
  }

  function renderSavesTab() {
    if (!savesState.loaded && !savesState.loading) {
      ensureSavesLoaded();
    }
    const rows = [
      el('div', { className: 'jh-cm-inline-row is-between' }, [
        el('span', { className: 'jh-cm-sub-text', text: '全库通用历史存档（金河卡与第三方卡均可直接读档、删档、导出纯净小说稿）' }),
        el('button', {
          type: 'button',
          className: 'jh-cm-btn is-xs',
          text: '刷新存档',
          onClick: () => ensureSavesLoaded(true),
        }),
      ]),
    ];

    if (savesState.loading) {
      rows.push(el('div', { className: 'jh-cm-empty-box', text: '正在按需读取酒馆历史存档…' }));
    } else if (savesState.error) {
      rows.push(el('div', { className: 'jh-cm-error-text', text: savesState.error }));
    } else if (!savesState.chats.length) {
      rows.push(el('div', { className: 'jh-cm-empty-box', text: '该角色卡暂无历史聊天记录。' }));
    } else {
      for (const ch of savesState.chats) {
        const metaLine = [
          ch.messageCount !== null && ch.messageCount !== undefined ? `${ch.messageCount} 楼` : '',
          ch.lastMessageLabel || '',
        ]
          .filter(Boolean)
          .join(' · ');
        rows.push(
          el('div', { className: `jh-cm-save-row${ch.isCurrent ? ' is-current' : ''}` }, [
            el('div', { className: 'jh-cm-save-info' }, [
              el('div', { className: 'jh-cm-save-title' }, [
                el('span', { text: ch.chatId }),
                ch.isCurrent ? el('span', { className: 'jh-cm-pill is-safe', text: '当前存档' }) : null,
              ]),
              metaLine ? el('div', { className: 'jh-cm-sub-text', text: metaLine }) : null,
              ch.preview ? el('div', { className: 'jh-cm-save-preview', text: ch.preview }) : null,
            ]),
            el('div', { className: 'jh-cm-inline-row' }, [
              el('button', {
                type: 'button',
                className: 'jh-cm-btn is-xs',
                text: '设为书签',
                onClick: () => {
                  const pos = `${ch.chatId}${ch.messageCount ? ` · 第${ch.messageCount}楼` : ''}`;
                  card.bookmarked = true;
                  card.bookmarkPos = pos;
                  onMutateMeta?.(card.key, { bookmarked: true, bookmarkPos: pos });
                  toast(`已将书签定位到「${pos}」`);
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-cm-btn is-sky is-xs',
                text: '导小说稿',
                onClick: async () => {
                  const loaded = await host?.loadChatMessages?.({
                    characterIndex: card.characterIndex,
                    avatar: card.avatar,
                    chatId: ch.chatId,
                  });
                  if (!loaded?.ok) return toast(loaded?.error || '读取存档内容失败', 'error');
                  const novel = formatChatAsNovel(loaded.messages, {
                    cardName: card.name,
                    chatId: ch.chatId,
                    format: 'markdown',
                  });
                  downloadTextFile(novel.fileName, novel.content, 'text/markdown;charset=utf-8');
                  toast(`已导出纯净小说稿（共 ${novel.floorCount} 节）：${novel.fileName}`);
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-cm-btn is-primary is-xs',
                text: ch.isCurrent ? '继续' : '读取',
                onClick: async () => {
                  const r = await host?.openCharacterChat?.({ characterIndex: card.characterIndex, chatId: ch.chatId });
                  if (!r?.ok) return toast(r?.error || '读取存档失败', 'error');
                  close();
                  onPlayCard?.(card, { alreadyEntered: true });
                },
              }),
              !ch.isCurrent
                ? el('button', {
                    type: 'button',
                    className: 'jh-cm-btn is-danger is-xs',
                    text: '删除',
                    onClick: async () => {
                      const conf = await openConfirmSheet(parent, {
                        title: '永久删除存档',
                        message: `确定要永久删除「${card.name}」的存档「${ch.chatId}」吗？此操作不可撤销。`,
                        confirmText: '确认删除存档',
                        danger: true,
                      });
                      if (!conf.confirmed) return;
                      const r = await host?.deleteCharacterChat?.({
                        characterIndex: card.characterIndex,
                        avatar: card.avatar,
                        chatId: ch.chatId,
                      });
                      if (!r?.ok) return toast(r?.error || '删除存档失败', 'error');
                      toast(`已删除存档「${ch.chatId}」`);
                      ensureSavesLoaded(true);
                    },
                  })
                : null,
            ]),
          ]),
        );
      }
    }
    return el('div', { className: 'jh-cm-tab-stack' }, rows);
  }

  function renderActionsTab() {
    const playlists = Array.isArray(managerState?.playlists) ? managerState.playlists : [];
    const plChips = playlists.map((pl) => {
      const inPl = Array.isArray(pl.cardKeys) && pl.cardKeys.includes(card.key);
      return el('button', {
        type: 'button',
        className: `jh-cm-tag-pill${inPl ? ' is-selected' : ''}`,
        text: `${pl.name}${inPl ? ' ✓' : ''}`,
        onClick: () => {
          onTogglePlaylistCard?.(pl.id, card.key);
          render();
        },
      });
    });

    return el('div', { className: 'jh-cm-tab-stack' }, [
      el('div', { className: 'jh-cm-panel' }, [
        el('div', { className: 'jh-cm-panel-head' }, [el('strong', { text: '加入游玩合集（歌单）' })]),
        el('div', { className: 'jh-cm-chip-row' }, plChips.length ? plChips : [el('span', { className: 'jh-cm-sub-text', text: '暂无合集，可在左侧栏新建。' })]),
      ]),
      el('div', { className: 'jh-cm-two-col' }, [
        el(
          'button',
          {
            type: 'button',
            className: 'jh-cm-action-tile',
            onClick: () => {
              card.bookmarked = !card.bookmarked;
              onMutateMeta?.(card.key, { bookmarked: card.bookmarked });
              toast(card.bookmarked ? '已加入阅读书签' : '已取消阅读书签');
              render();
            },
          },
          [
            el('strong', { text: card.bookmarked ? '取消阅读书签' : '加入阅读书签' }),
            el('span', { text: card.bookmarkPos || '标记为正在攻略，方便在书签栏一键直达' }),
          ],
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'jh-cm-action-tile',
            onClick: () => {
              card.hidden = !card.hidden;
              onMutateMeta?.(card.key, { hidden: card.hidden });
              toast(card.hidden ? '已移入「已隐藏」分类（未删文件）' : '已从隐藏恢复显示');
              close();
            },
          },
          [
            el('strong', { text: card.hidden ? '恢复显示到主列表' : '收入已隐藏分类' }),
            el('span', { text: '仅在管理台隐藏，绝不删除原卡文件' }),
          ],
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'jh-cm-action-tile',
            onClick: () => {
              const r = host?.exportCharacterCard?.({ characterIndex: card.characterIndex, avatar: card.avatar, format: 'png' });
              if (r?.ok) toast(`已导出原卡 PNG：${r.fileName}`);
              else toast(r?.error || '导出失败', 'error');
            },
          },
          [el('strong', { text: '导出原卡 PNG' }), el('span', { text: '直接下载 SillyTavern 原卡图片文件' })],
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'jh-cm-action-tile',
            onClick: () => {
              const r = host?.exportCharacterCard?.({ characterIndex: card.characterIndex, avatar: card.avatar, format: 'json' });
              if (r?.ok) toast(`已导出 JSON：${r.fileName}`);
              else toast(r?.error || '导出失败', 'error');
            },
          },
          [el('strong', { text: '导出原卡 JSON' }), el('span', { text: '导出纯文本 JSON 备份方便查看设定' })],
        ),
      ]),
      el(
        'button',
        {
          type: 'button',
          className: 'jh-cm-action-tile is-danger',
          onClick: async () => {
            const conf = await openConfirmSheet(parent, {
              title: '危险操作：永久删除角色卡',
              message: `确定要从 SillyTavern 中永久删除「${card.name}」吗？删除后角色卡本体无法恢复。`,
              checkboxLabel: '同时删除该角色卡的全部历史聊天记录',
              checkboxDefault: false,
              confirmText: '确认永久删除',
              danger: true,
            });
            if (!conf.confirmed) return;
            const r = await host?.deleteCharacterCard?.({
              characterIndex: card.characterIndex,
              avatar: card.avatar,
              deleteChats: conf.checked,
            });
            if (!r?.ok) return toast(r?.error || '删除角色卡失败', 'error');
            toast(`已删除角色卡「${card.name}」`);
            close();
            onLibraryChanged?.();
          },
        },
        [
          el('strong', { text: '永久删除此角色卡（需二次确认）' }),
          el('span', { text: '支持勾选是否一并清理聊天记录，默认保留聊天备份' }),
        ],
      ),
    ]);
  }

  function render() {
    const coverUrl = resolveCardCoverUrl(card);
    const tabs = [
      { id: 'overview', label: '概览与体检' },
      { id: 'greetings', label: `开场配装 (${card.greetings?.length || 1})` },
      { id: 'fields', label: '字段直编/AI' },
      { id: 'replace', label: '搜索替换' },
      { id: 'worldbook', label: '世界书' },
      { id: 'saves', label: '历史存档' },
      { id: 'actions', label: '维护/删除' },
    ];

    let bodyNode = null;
    if (activeTab === 'overview') bodyNode = renderOverviewTab();
    else if (activeTab === 'greetings') bodyNode = renderGreetingsTab();
    else if (activeTab === 'fields') bodyNode = renderFieldsTab();
    else if (activeTab === 'replace') bodyNode = renderReplaceTab();
    else if (activeTab === 'worldbook') bodyNode = renderWorldbookTab();
    else if (activeTab === 'saves') bodyNode = renderSavesTab();
    else bodyNode = renderActionsTab();

    const avatarBox = el('div', { className: 'jh-cm-detail-avatar' }, [
      coverUrl
        ? el('img', {
            src: coverUrl,
            alt: card.name,
            onError: (ev) => ev?.target?.remove?.(),
          })
        : el('span', { text: String(card.name || '卡').slice(0, 1) }),
    ]);

    dialog.textContent = '';
    dialog.appendChild(
      el('div', { className: 'jh-cm-modal-head' }, [
        el('div', { className: 'jh-cm-detail-hero' }, [
          avatarBox,
          el('div', { className: 'jh-cm-detail-titles' }, [
            el('div', { className: 'jh-cm-chip-row' }, [
              card.isJinhe
                ? el('span', { className: 'jh-cm-pill is-jinhe', text: '金河宇宙' })
                : el('span', { className: 'jh-cm-pill', text: '第三方角色卡' }),
              card.version ? el('span', { className: 'jh-cm-sub-text', text: card.version }) : null,
              card.creator ? el('span', { className: 'jh-cm-sub-text', text: `作者 ${card.creator}` }) : null,
            ]),
            el('h3', { className: 'jh-cm-modal-title', text: card.name }),
          ]),
        ]),
        el('button', { type: 'button', className: 'jh-cm-close-btn', text: '×', onClick: close }),
      ]),
    );

    dialog.appendChild(
      el(
        'div',
        { className: 'jh-cm-tabbar' },
        tabs.map((t) =>
          el('button', {
            type: 'button',
            className: `jh-cm-tab-btn${activeTab === t.id ? ' is-active' : ''}`,
            text: t.label,
            onClick: () => {
              activeTab = t.id;
              render();
            },
          }),
        ),
      ),
    );

    dialog.appendChild(el('div', { className: 'jh-cm-modal-body' }, [bodyNode]));

    dialog.appendChild(
      el('div', { className: 'jh-cm-modal-foot is-between' }, [
        el('button', {
          type: 'button',
          className: 'jh-cm-btn',
          text: card.fav ? '★ 已收藏' : '☆ 收藏',
          onClick: () => {
            card.fav = !card.fav;
            onMutateMeta?.(card.key, { fav: card.fav });
            render();
          },
        }),
        el('div', { className: 'jh-cm-inline-row' }, [
          el('button', { type: 'button', className: 'jh-cm-btn', text: '关闭', onClick: close }),
          el('button', {
            type: 'button',
            className: 'jh-cm-btn is-primary',
            text: '立即进入游玩',
            onClick: async () => {
              close();
              await onPlayCard?.(card);
            },
          }),
        ]),
      ]),
    );
  }

  render();
  return { close };
}
