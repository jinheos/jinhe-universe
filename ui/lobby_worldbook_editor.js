/**
 * 金河宇宙 OS 7.5 · 角色卡/独立世界书直接在线编辑器（纯 DOM 构建，零原始 HTML 注入，零原生弹窗）
 *
 * 支持：
 * 1. 直接读取并编辑酒馆独立世界书（/api/worldinfo/get -> /api/worldinfo/edit）与角色卡内嵌 character_book；
 * 2. 条目搜索、蓝灯常驻 / 绿灯关键词 / 已禁用快速筛选；
 * 3. 新增条目、删除条目、一键切换蓝灯/绿灯与启用/禁用、编辑名称/关键词/插入顺序/深度/正文内容；
 * 4. 实时估算总 Token 与蓝灯常驻 Token，一键写回酒馆并刷新缓存。
 */

import { estimateTokens } from '../core/lobby_card_manager.js';
import { el, openConfirmSheet } from './lobby_dom_helpers.js';

function normalizeEditableEntry(raw = {}, idx = 0) {
  const keys = Array.isArray(raw.key)
    ? raw.key
    : Array.isArray(raw.keys)
      ? raw.keys
      : [];
  const secKeys = Array.isArray(raw.keysecondary)
    ? raw.keysecondary
    : Array.isArray(raw.secondary_keys)
      ? raw.secondary_keys
      : [];
  const disabled = Boolean(raw.disable === true || raw.enabled === false);
  return {
    ...raw,
    uid: Number.isInteger(Number(raw.uid ?? raw.id)) ? Number(raw.uid ?? raw.id) : idx,
    comment: String(raw.comment || raw.name || '').trim(),
    key: keys.map((k) => String(k || '').trim()).filter(Boolean),
    keysecondary: secKeys.map((k) => String(k || '').trim()).filter(Boolean),
    content: String(raw.content || ''),
    constant: Boolean(raw.constant),
    disable: disabled,
    order: Number.isFinite(Number(raw.order ?? raw.insertion_order)) ? Number(raw.order ?? raw.insertion_order) : 100,
    depth: Number.isFinite(Number(raw.depth)) ? Number(raw.depth) : 4,
    position: Number.isFinite(Number(raw.position)) ? Number(raw.position) : 0,
  };
}

function splitKeywords(str) {
  return String(str || '')
    .split(/[,，、\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function formatTok(n) {
  const v = Number(n || 0);
  if (v >= 10000) return `${(v / 1000).toFixed(1)}k`;
  return String(v);
}

/**
 * 渲染可嵌入详情页或弹窗的在线世界书编辑器面板
 */
export function createWorldbookInlineEditor({
  mountParent,
  bookName = '',
  characterIndex = null,
  avatar = '',
  host = null,
  onSaved = null,
  onOpenNative = null,
  onToast = null,
} = {}) {
  const wrap = el('div', { className: 'jh-wb-editor', dataset: { worldbookEditor: '1' } });
  const toast = (msg, kind = 'info') => onToast?.(msg, kind);

  let loading = false;
  let loaded = false;
  let saving = false;
  let dirty = false;
  let errorText = '';
  let source = 'standalone';
  let resolvedName = bookName;
  let rawData = null;
  let entries = [];
  let selectedUid = null;
  let query = '';
  let filterMode = 'all'; // 'all' | 'blue' | 'green' | 'disabled'

  async function load(force = false) {
    if (loading || (loaded && !force)) return;
    if (!host || typeof host.loadWorldbook !== 'function') {
      loaded = true;
      errorText = '当前为离线预览模式，无法读写酒馆世界书。';
      render();
      return;
    }
    loading = true;
    errorText = '';
    render();
    try {
      const r = await host.loadWorldbook({ bookName: resolvedName, characterIndex, avatar });
      if (!r?.ok) {
        errorText = r?.error || '读取世界书失败';
      } else {
        source = r.source || 'standalone';
        resolvedName = r.bookName || resolvedName;
        rawData = r.rawData || null;
        entries = (r.entries || []).map((e, i) => normalizeEditableEntry(e, i));
        dirty = false;
        if (entries.length > 0 && !entries.some((e) => e.uid === selectedUid)) {
          selectedUid = entries[0].uid;
        }
      }
    } catch (err) {
      errorText = err?.message || '读取世界书异常';
    } finally {
      loading = false;
      loaded = true;
      render();
    }
  }

  async function saveAll() {
    if (saving) return;
    if (!host || typeof host.saveWorldbook !== 'function') {
      return toast('离线模式无法写回酒馆世界书', 'error');
    }
    saving = true;
    render();
    try {
      const r = await host.saveWorldbook({
        bookName: resolvedName,
        source,
        rawData,
        entries,
        characterIndex,
        avatar,
      });
      if (!r?.ok) {
        toast(r?.error || '保存世界书失败', 'error');
      } else {
        dirty = false;
        toast(`已保存世界书「${resolvedName}」（共 ${entries.length} 条目）`);
        onSaved?.({ bookName: resolvedName, count: entries.length });
      }
    } finally {
      saving = false;
      render();
    }
  }

  function addEntry() {
    const maxUid = entries.reduce((m, e) => Math.max(m, Number(e.uid) || 0), -1);
    const next = normalizeEditableEntry(
      {
        uid: maxUid + 1,
        comment: `新条目 #${maxUid + 2}`,
        key: [],
        keysecondary: [],
        content: '',
        constant: false,
        disable: false,
        order: 100,
        depth: 4,
        position: 0,
      },
      entries.length,
    );
    entries.unshift(next);
    selectedUid = next.uid;
    dirty = true;
    render();
  }

  function render() {
    wrap.textContent = '';

    let totalTok = 0;
    let blueTok = 0;
    for (const e of entries) {
      const t = estimateTokens(e.content);
      totalTok += t;
      if (!e.disable && e.constant) blueTok += t;
    }

    const head = el('div', { className: 'jh-cm-panel-head' }, [
      el('div', {}, [
        el('strong', { text: `${resolvedName || '世界书'}${source === 'embedded' ? '（角色卡内嵌）' : ''}${dirty ? ' · 未保存' : ''}` }),
        el('div', {
          className: 'jh-cm-sub-text',
          text: `${entries.length} 条目 · 总估算 ${formatTok(totalTok)} tok · 蓝灯常驻 ${formatTok(blueTok)} tok`,
        }),
      ]),
      el('div', { className: 'jh-cm-inline-row' }, [
        el('button', {
          type: 'button',
          className: 'jh-cm-btn is-xs',
          text: '+ 新增条目',
          disabled: loading || saving,
          onClick: () => addEntry(),
        }),
        el('button', {
          type: 'button',
          className: `jh-cm-btn is-xs${dirty ? ' is-primary' : ''}`,
          text: saving ? '保存中…' : '保存到酒馆',
          disabled: loading || saving || !loaded,
          onClick: () => saveAll(),
        }),
        typeof onOpenNative === 'function'
          ? el('button', {
              type: 'button',
              className: 'jh-cm-btn is-xs',
              text: '原生打开',
              onClick: () => onOpenNative(resolvedName),
            })
          : null,
      ]),
    ]);

    wrap.appendChild(head);

    if (loading && !loaded) {
      wrap.appendChild(el('div', { className: 'jh-cm-empty-box', text: '正在加载世界书全部条目…' }));
      return;
    }
    if (errorText) {
      wrap.appendChild(
        el('div', { className: 'jh-cm-empty-box' }, [
          el('div', { className: 'jh-cm-error-text', text: errorText }),
          el('button', { type: 'button', className: 'jh-cm-btn is-xs', text: '重试加载', onClick: () => load(true) }),
        ]),
      );
      return;
    }

    // 过滤工具栏
    const searchInput = el('input', {
      type: 'search',
      className: 'jh-cm-input',
      placeholder: '搜索条目名、关键词或正文…',
      value: query,
      onInput: (ev) => {
        query = ev.target.value;
        render();
      },
    });
    const filters = [
      ['all', `全部 (${entries.length})`],
      ['blue', `蓝灯 (${entries.filter((e) => !e.disable && e.constant).length})`],
      ['green', `绿灯 (${entries.filter((e) => !e.disable && !e.constant).length})`],
      ['disabled', `已禁用 (${entries.filter((e) => e.disable).length})`],
    ];
    wrap.appendChild(
      el('div', { className: 'jh-wb-toolbar' }, [
        searchInput,
        el(
          'div',
          { className: 'jh-cm-chip-row' },
          filters.map(([id, lbl]) =>
            el('button', {
              type: 'button',
              className: `jh-cm-strip-pill${filterMode === id ? ' is-gold-active' : ''}`,
              text: lbl,
              onClick: () => {
                filterMode = id;
                render();
              },
            }),
          ),
        ),
      ]),
    );

    const kw = query.trim().toLowerCase();
    const visibleEntries = entries.filter((e) => {
      if (filterMode === 'blue' && (e.disable || !e.constant)) return false;
      if (filterMode === 'green' && (e.disable || e.constant)) return false;
      if (filterMode === 'disabled' && !e.disable) return false;
      if (!kw) return true;
      return `${e.comment} ${e.key.join(' ')} ${e.content}`.toLowerCase().includes(kw);
    });

    const cur = visibleEntries.find((e) => e.uid === selectedUid) || visibleEntries[0] || null;
    if (cur) selectedUid = cur.uid;

    const listCol = el('div', { className: 'jh-wb-entry-list' });
    if (visibleEntries.length === 0) {
      listCol.appendChild(el('div', { className: 'jh-cm-empty-box', text: '没有匹配的世界书条目，可点上方「+ 新增条目」。' }));
    } else {
      for (const item of visibleEntries) {
        const isSel = cur && cur.uid === item.uid;
        listCol.appendChild(
          el(
            'div',
            {
              className: `jh-wb-entry-row${isSel ? ' is-active' : ''}${item.disable ? ' is-disabled' : ''}`,
              onClick: () => {
                selectedUid = item.uid;
                render();
              },
            },
            [
              el('button', {
                type: 'button',
                className: `jh-wb-lamp${item.disable ? ' is-off' : item.constant ? ' is-blue' : ' is-green'}`,
                title: item.disable ? '已禁用（点击启用）' : item.constant ? '蓝灯常驻（点击切换为绿灯）' : '绿灯关键词（点击切换为蓝灯）',
                text: item.disable ? '关' : item.constant ? '蓝' : '绿',
                onClick: (ev) => {
                  ev.stopPropagation();
                  if (item.disable) item.disable = false;
                  else item.constant = !item.constant;
                  dirty = true;
                  render();
                },
              }),
              el('div', { className: 'jh-wb-entry-meta' }, [
                el('strong', { text: item.comment || `未命名条目 #${item.uid}` }),
                el('span', {
                  className: 'jh-cm-sub-text',
                  text: `${item.key.slice(0, 3).join(' / ') || (item.constant ? '蓝灯常驻' : '未填关键词')} · ${estimateTokens(item.content)} tok`,
                }),
              ]),
            ],
          ),
        );
      }
    }

    const detailCol = el('div', { className: 'jh-wb-entry-detail' });
    if (!cur) {
      detailCol.appendChild(el('div', { className: 'jh-cm-empty-box', text: '在左侧选择或新增一个条目开始编辑。' }));
    } else {
      const nameInput = el('input', {
        type: 'text',
        className: 'jh-cm-input',
        value: cur.comment,
        placeholder: '条目标题 / 备注',
        onInput: (ev) => {
          cur.comment = ev.target.value;
          dirty = true;
        },
      });
      const keyInput = el('input', {
        type: 'text',
        className: 'jh-cm-input',
        value: cur.key.join(', '),
        placeholder: '触发关键词（多个用逗号分隔）',
        onInput: (ev) => {
          cur.key = splitKeywords(ev.target.value);
          dirty = true;
        },
      });
      const orderInput = el('input', {
        type: 'number',
        className: 'jh-cm-input',
        value: String(cur.order),
        onInput: (ev) => {
          cur.order = Number(ev.target.value) || 0;
          dirty = true;
        },
      });
      const depthInput = el('input', {
        type: 'number',
        className: 'jh-cm-input',
        value: String(cur.depth),
        onInput: (ev) => {
          cur.depth = Number(ev.target.value) || 0;
          dirty = true;
        },
      });
      const contentTa = el('textarea', {
        className: 'jh-cm-textarea jh-wb-content-ta',
        rows: 10,
        value: cur.content,
        placeholder: '条目正文内容（支持宏与 EJS 模板）',
        onInput: (ev) => {
          cur.content = ev.target.value;
          dirty = true;
        },
      });

      detailCol.appendChild(
        el('div', { className: 'jh-cm-tab-stack' }, [
          el('div', { className: 'jh-cm-inline-row is-between' }, [
            el('div', { className: 'jh-cm-inline-row' }, [
              el('button', {
                type: 'button',
                className: `jh-cm-btn is-xs${!cur.disable ? ' is-primary' : ''}`,
                text: cur.disable ? '已禁用（点此启用）' : '已启用（点此禁用）',
                onClick: () => {
                  cur.disable = !cur.disable;
                  dirty = true;
                  render();
                },
              }),
              el('button', {
                type: 'button',
                className: `jh-cm-btn is-xs${cur.constant ? ' is-sky' : ''}`,
                text: cur.constant ? '蓝灯常驻' : '绿灯关键词',
                onClick: () => {
                  cur.constant = !cur.constant;
                  dirty = true;
                  render();
                },
              }),
            ]),
            el('button', {
              type: 'button',
              className: 'jh-cm-btn is-danger is-xs',
              text: '删除此条目',
              onClick: async () => {
                const conf = await openConfirmSheet(mountParent || wrap, {
                  title: '删除世界书条目',
                  message: `确定删除条目「${cur.comment || `#${cur.uid}`}」吗？（点「保存到酒馆」后永久生效）`,
                  confirmText: '删除条目',
                  danger: true,
                });
                if (!conf.confirmed) return;
                entries = entries.filter((x) => x.uid !== cur.uid);
                selectedUid = entries[0]?.uid ?? null;
                dirty = true;
                render();
              },
            }),
          ]),
          el('label', { className: 'jh-cm-field' }, [el('span', { text: '条目标题' }), nameInput]),
          el('label', { className: 'jh-cm-field' }, [el('span', { text: '主关键词（绿灯触发，逗号隔开）' }), keyInput]),
          el('div', { className: 'jh-cm-two-col' }, [
            el('label', { className: 'jh-cm-field' }, [el('span', { text: '排序权重 (order)' }), orderInput]),
            el('label', { className: 'jh-cm-field' }, [el('span', { text: '深度 (depth)' }), depthInput]),
          ]),
          el('label', { className: 'jh-cm-field' }, [
            el('span', { text: `条目正文（约 ${estimateTokens(cur.content)} tok）` }),
            contentTa,
          ]),
        ]),
      );
    }

    wrap.appendChild(el('div', { className: 'jh-wb-split' }, [listCol, detailCol]));
  }

  load();
  return { root: wrap, reload: () => load(true) };
}

/**
 * 弹窗直接编辑任意世界书（供「世界书全景台」直接点击编辑使用）
 */
export function openWorldbookEditorModal({
  mountParent,
  bookName,
  characterIndex = null,
  avatar = '',
  host = null,
  onSaved = null,
  onOpenNative = null,
  onToast = null,
} = {}) {
  const parent = mountParent || document.body;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    backdrop.remove();
  };

  const bodyEl = el('div', { className: 'jh-cm-modal-body' });
  const footEl = el('div', { className: 'jh-cm-modal-foot' }, [
    el('button', { type: 'button', className: 'jh-cm-btn', text: '关闭', onClick: close }),
  ]);
  const modal = el('div', { className: 'jh-cm-modal is-wide', onClick: (ev) => ev.stopPropagation() }, [
    el('div', { className: 'jh-cm-modal-head' }, [
      el('div', {}, [
        el('strong', { text: `直接编辑世界书 · ${bookName || ''}` }),
        el('div', { className: 'jh-cm-sub-text', text: '修改完成后点「保存到酒馆」即实时写入 SillyTavern' }),
      ]),
      el('button', { type: 'button', className: 'jh-cm-icon-btn', text: '×', onClick: close }),
    ]),
    bodyEl,
    footEl,
  ]);
  const backdrop = el('div', { className: 'jh-cm-modal-backdrop', onClick: close }, [modal]);
  parent.appendChild(backdrop);

  const editor = createWorldbookInlineEditor({
    mountParent: parent,
    bookName,
    characterIndex,
    avatar,
    host,
    onSaved,
    onOpenNative: onOpenNative
      ? (name) => {
          close();
          onOpenNative(name);
        }
      : null,
    onToast,
  });
  bodyEl.appendChild(editor.root);
  return { close };
}
