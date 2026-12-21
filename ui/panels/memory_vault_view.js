/**
 * 金河宇宙 OS · 结构化记忆表 v2 视图（5+1 表 + 0耗MVU同步 + 副模型补记 + 撤销 + 透明预览）
 *
 * 严格遵循零 innerHTML 规范，时代无关，适配全部金河系列角色卡。
 */

import { VAULT_TABLES } from '../../core/memory_vault.js';

const viewState = {
  activeTable: 'events', // 'events' | 'characters' | 'threads' | 'world' | 'items' | 'playerMemo'
  showPreview: false,
  editingId: '',
  searchQuery: '',
  busy: false,
};

const SOURCE_LABELS = {
  mvu_diff: 'MVU 0耗',
  sub_model: '副模型补记',
  local: '本地提取',
  manual: '手动录入',
};

const THREAD_STATUS_LABELS = {
  active: '进行中',
  resolved: '已解决',
  exposed: '已暴露',
};

export async function renderMemoryVaultView({
  container,
  el,
  api,
  sess,
  toast,
  onRefresh,
  onBindingChanged,
}) {
  const scope = {
    cardId: sess.cardId,
    chatKey: sess.chatKey || 'standalone',
    branchKey: sess.branchKey || 'b.main',
  };

  const [vaultRes, previewRes] = await Promise.all([
    api.memoryVault.get({ ...scope, liveMessages: sess.messages || null }),
    viewState.showPreview
      ? api.memoryVault.previewInjection({
          ...scope,
          presentActorNames: sess.presentActorNames || sess.presentActorIds || [],
          placeName: sess.placeName || '',
          recentText: sess.recentText || '',
          liveMessages: sess.messages || null,
        })
      : Promise.resolve(null),
  ]);

  const vault = vaultRes?.data?.vault || {
    events: [],
    characters: [],
    threads: [],
    world: [],
    items: [],
    playerMemo: '',
  };
  const filtered = vaultRes?.data?.filtered || vault;
  const hiddenCount = Number(vaultRes?.data?.hiddenByFloorOrSwipe || 0);
  const preview = previewRes?.data || null;

  // ── 1. 顶部快捷操作栏 ──
  const totalCount =
    filtered.events.length +
    filtered.characters.length +
    filtered.threads.length +
    filtered.world.length +
    filtered.items.length;

  const topActions = [
    el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs',
      disabled: viewState.busy,
      text: '⚡ 0耗同步MVU变动',
      onClick: async () => {
        if (viewState.busy) return;
        viewState.busy = true;
        try {
          const res = await api.memoryVault.syncMvuNow({
            ...scope,
            messages: sess.messages || [],
            recordUndo: true,
          });
          if (!res?.ok) {
            toast(res?.error?.message || '同步失败', 'error');
          } else if (!res.data?.synced) {
            toast('当前卡未检测到 MVU 变量快照，可直接用「补记近况」或手动录入');
          } else if ((res.data?.changes || []).length === 0) {
            toast('MVU 已比对完成，暂无新增变动（已省 0 Token）');
          } else {
            toast(`0 耗提取 ${res.data.changes.length} 项 MVU 变动并落表`);
            if (onBindingChanged) await onBindingChanged();
          }
        } finally {
          viewState.busy = false;
          onRefresh?.();
        }
      },
    }),
    el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-primary jh-btn-xs',
      disabled: viewState.busy,
      text: '✨ 补记近况（4~6楼）',
      onClick: async () => {
        if (viewState.busy) return;
        viewState.busy = true;
        toast('正在同步 MVU 变动并补记近期对话细节…');
        try {
          const res = await api.memoryVault.supplementRecentNow({
            ...scope,
            messages: sess.messages || [],
            placeName: sess.placeName || '',
            presentActorNames: sess.presentActorNames || sess.presentActorIds || [],
            stepSize: 6,
          });
          if (!res?.ok) {
            toast(res?.error?.message || '补记失败', 'error');
          } else {
            const d = res.data || {};
            const f = d.floorRange || [];
            const modeText = d.usedAssistant ? '副模型补记' : '本地兜底提取';
            toast(
              `已补记第 ${f[0] ?? '?'}~${f[1] ?? '?'} 楼（${modeText}：新增 ${d.addedCount || 0} 条、更新 ${d.updatedCount || 0} 条）`,
            );
            if (onBindingChanged) await onBindingChanged();
          }
        } finally {
          viewState.busy = false;
          onRefresh?.();
        }
      },
    }),
    el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs',
      disabled: !vault.undoSnapshot || viewState.busy,
      text: '↩ 撤销上次自动更新',
      onClick: async () => {
        const res = await api.memoryVault.undoLastBatch(scope);
        if (!res?.ok) {
          toast(res?.error?.message || '暂无可撤销的自动更新', 'error');
          return;
        }
        toast('已撤销上次自动更新，恢复到更新前状态');
        if (onBindingChanged) await onBindingChanged();
        onRefresh?.();
      },
    }),
    el('button', {
      type: 'button',
      className: `jh-btn jh-btn-xs${viewState.showPreview ? ' jh-btn-primary' : ''}`,
      text: viewState.showPreview ? '收起下轮喂给AI预览' : '🔍 预览下轮喂给AI的记忆',
      onClick: () => {
        viewState.showPreview = !viewState.showPreview;
        onRefresh?.();
      },
    }),
  ];

  container.appendChild(
    el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-row-between' }, [
        el('div', { className: 'jh-card-title', text: `结构化记忆表（共 ${totalCount} 条有效记录）` }),
        hiddenCount > 0
          ? el('span', {
              className: 'jh-status-pill',
              text: `已自动隐身 ${hiddenCount} 条删楼/旧刷卡记忆`,
            })
          : null,
      ]),
      el('div', {
        className: 'jh-muted',
        text: 'MVU 实时数值（好感/地点/金钱/衣着）仅用于检索，绝不重复喂给主模型；此处只存「变化量」与 MVU 记不到的细节。',
      }),
      el('div', { className: 'jh-row-actions jh-vault-toolbar' }, topActions),
      viewState.showPreview && preview
        ? el('div', { className: 'jh-vault-preview-box' }, [
            el('div', {
              className: 'jh-kv',
              text: `下轮将注入：${preview.totalChars || 0} / ${preview.budgetChars || 1400} 字（约 ${preview.estimatedTokens || 0} Token，命中 ${(preview.included || []).length} 条${
                (preview.blockedByEarmusi || []).length
                  ? ` · 耳目司拦截 ${preview.blockedByEarmusi.length} 条非知情人秘密`
                  : ''
              }）`,
            }),
            el('pre', {
              className: 'jh-vault-preview-pre',
              text: preview.promptText || '（当前结构化记忆表为空或未命中注入条件，下轮将注入 0 字）',
            }),
            (preview.blockedByEarmusi || []).length > 0
              ? el('div', {
                  className: 'jh-muted',
                  text: `耳目司已拦截秘密：${preview.blockedByEarmusi.map((b) => `${b.title}（仅${b.witnesses.join('/')}知情）`).join('；')}`,
                })
              : null,
          ])
        : null,
    ]),
  );

  // ── 2. 5+1 分表切换栏 ──
  const tableTabs = [
    ...VAULT_TABLES.map((t) => ({
      key: t.key,
      label: `${t.label} (${(filtered[t.key] || []).length})`,
      desc: t.desc,
    })),
    {
      key: 'playerMemo',
      label: `玩家备忘${filtered.playerMemo ? ' ●' : ''}`,
      desc: '用户置顶铁律、称呼偏好、绝对避雷，始终优先常驻注入',
    },
  ];

  container.appendChild(
    el(
      'div',
      { className: 'jh-vault-tabs', role: 'tablist', 'aria-label': '结构化记忆分表' },
      tableTabs.map((t) =>
        el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': viewState.activeTable === t.key ? 'true' : 'false',
          className: `jh-vault-tab${viewState.activeTable === t.key ? ' is-active' : ''}`,
          text: t.label,
          onClick: () => {
            viewState.activeTable = t.key;
            viewState.editingId = '';
            onRefresh?.();
          },
        }),
      ),
    ),
  );

  // ── 3. 玩家备忘单页 ──
  if (viewState.activeTable === 'playerMemo') {
    const memoArea = el('textarea', {
      className: 'jh-textarea',
      rows: 5,
      maxLength: 600,
      placeholder: '写下希望 AI 永远记住的规则、称呼或避雷（最多 600 字，始终常驻最高优先级）…',
      value: filtered.playerMemo || '',
    });
    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '玩家置顶备忘（常驻最高优先级）' }),
        memoArea,
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary jh-btn-xs',
            text: '保存备忘',
            onClick: async () => {
              const nextVal = String(memoArea.value || '');
              const prevVal = String(filtered.playerMemo || '').trim();
              let allowClear = false;
              if (!nextVal.trim() && prevVal) {
                const ok = typeof window !== 'undefined' && typeof window.confirm === 'function'
                  ? window.confirm('确认清空已有的玩家置顶备忘吗？')
                  : true;
                if (!ok) return;
                allowClear = true;
              }
              const res = await api.memoryVault.setPlayerMemo({ ...scope, memo: nextVal, allowClear });
              if (!res?.ok) {
                toast(res?.error?.message || '保存失败', 'error');
                return;
              }
              toast(allowClear ? '已清空玩家置顶备忘' : '已保存玩家置顶备忘');
              if (onBindingChanged) await onBindingChanged();
              onRefresh?.();
            },
          }),
        ]),
      ]),
    );
    return;
  }

  // ── 4. 当前分表快速新增表单 ──
  const tableKey = viewState.activeTable;
  const activeMeta = VAULT_TABLES.find((t) => t.key === tableKey) || VAULT_TABLES[0];
  container.appendChild(
    buildAddCard({ el, api, scope, tableKey, activeMeta, toast, onRefresh, onBindingChanged }),
  );

  // ── 5. 搜索筛选栏 & 早期细录精简 ──
  const allRows = filtered[tableKey] || [];
  const listHost = el('div', { className: 'jh-vault-list-host' });

  const renderFilteredRows = () => {
    listHost.textContent = '';
    const q = viewState.searchQuery.trim().toLowerCase();
    const rows = q
      ? allRows.filter((r) => JSON.stringify(r).toLowerCase().includes(q))
      : allRows;
    if (rows.length === 0) {
      listHost.appendChild(
        el('div', {
          className: 'jh-card jh-muted',
          text: q
            ? `未找到包含「${viewState.searchQuery.trim()}」的记录。`
            : `「${activeMeta.label}」暂无记录。可点击上方「⚡ 0耗同步MVU变动」「✨ 补记近况」自动生成，或手动新增。`,
        }),
      );
      return;
    }
    const listWrap = el('div', { className: 'jh-vault-list' });
    for (const row of rows) {
      listWrap.appendChild(
        buildRowCard({ el, api, scope, tableKey, row, toast, onRefresh, onBindingChanged }),
      );
    }
    listHost.appendChild(listWrap);
  };

  if (allRows.length > 0) {
    const searchInput = el('input', {
      type: 'search',
      className: 'jh-input',
      placeholder: `🔎 在「${activeMeta.label}」中按人名/关键词筛选（共 ${allRows.length} 条）`,
      value: viewState.searchQuery,
      onInput: (ev) => {
        viewState.searchQuery = ev.target.value || '';
        renderFilteredRows();
      },
    });
    const filterBarItems = [searchInput];
    const unlockedEventsCount = tableKey === 'events' ? allRows.filter((e) => !e.locked).length : 0;
    if (tableKey === 'events' && unlockedEventsCount > 12 && api.memoryVault.compactEvents) {
      filterBarItems.push(
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: `🗜 合并精简早期细录（保留最新 10 条）`,
          onClick: async () => {
            const res = await api.memoryVault.compactEvents({ ...scope, keepRecent: 10 });
            if (!res?.ok) return toast(res?.error?.message || '暂无可合并的早期细录', 'error');
            toast(`已将 ${res.data.mergedCount} 条早期细录合并为 1 条精简纪要（可一键撤销）`);
            if (onBindingChanged) await onBindingChanged();
            onRefresh?.();
          },
        }),
      );
    }
    container.appendChild(el('div', { className: 'jh-row-actions jh-vault-toolbar' }, filterBarItems));
  }

  renderFilteredRows();
  container.appendChild(listHost);
}

function buildAddCard({ el, api, scope, tableKey, activeMeta, toast, onRefresh, onBindingChanged }) {
  const fields = {};
  const inputs = [];

  const addInput = (name, placeholder, isArea = false) => {
    const node = isArea
      ? el('textarea', { className: 'jh-textarea', rows: 2, placeholder })
      : el('input', { type: 'text', className: 'jh-input', placeholder });
    fields[name] = node;
    inputs.push(node);
    return node;
  };

  if (tableKey === 'events') {
    addInput('title', '事件标题（如：雨夜书房密谈）');
    addInput('timeLabel', '时间（选填）');
    addInput('place', '地点（选填）');
    addInput('actors', '相关人物（逗号分隔，选填）');
    addInput('detail', '剧情细录：关键原话、情绪转折与前因后果（最多 400 字）', true);
  } else if (tableKey === 'characters') {
    addInput('name', '人物姓名（必填）');
    addInput('role', '身份/职业（选填）');
    addInput('impression', '对主角的印象与态度');
    addInput('habits', '小习惯/口癖/弱点（选填）');
    addInput('relationNotes', '恩怨/人情/隐秘关联（选填）');
    addInput('quotes', '令人难忘的原话（选填）');
  } else if (tableKey === 'threads') {
    addInput('title', '伏笔/约定/秘密标题（必填）');
    addInput('detail', '具体内容与条件', true);
    addInput('parties', '涉及人物（逗号分隔）');
    addInput('witnesses', '知情人（耳目司隔离：填在场者姓名；留空代表公开）');
  } else if (tableKey === 'world') {
    addInput('topic', '势力/地标/格局名称（必填）');
    addInput('category', '分类（如：势力 / 地标 / 格局）');
    addInput('state', '当前永久状态（如：已结盟 / 已建成）');
    addInput('impact', '对主角或后续剧情的影响（选填）');
  } else if (tableKey === 'items') {
    addInput('name', '物品/信物/契约名称（必填）');
    addInput('holder', '当前持有者（如：主角）');
    addInput('provenance', '来历与象征意义');
    addInput('effect', '效用或备注（选填）');
  }

  let heirloomCheck = null;
  if (tableKey === 'items') {
    heirloomCheck = el('input', { type: 'checkbox' });
    inputs.push(
      el('label', { className: 'jh-inline-check' }, [
        heirloomCheck,
        el('span', { text: '标记为「跨世传承物」（方便未来刻入万世石碑）' }),
      ]),
    );
  }

  return el('div', { className: 'jh-card' }, [
    el('div', { className: 'jh-card-title', text: `新增 · ${activeMeta.label}` }),
    el('div', { className: 'jh-muted', text: activeMeta.desc }),
    el('div', { className: 'jh-vault-form-grid' }, inputs),
    el('div', { className: 'jh-row-actions' }, [
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-primary jh-btn-xs',
        text: '+ 添加到记忆表',
        onClick: async () => {
          const item = { source: 'manual' };
          for (const [k, node] of Object.entries(fields)) {
            item[k] = node.value.trim();
          }
          if (heirloomCheck) item.heirloom = Boolean(heirloomCheck.checked);
          const res = await api.memoryVault.upsertItem({ ...scope, table: tableKey, item });
          if (!res?.ok) {
            toast(res?.error?.message || '请填写必填内容', 'error');
            return;
          }
          toast(`已添加到「${activeMeta.label}」`);
          if (onBindingChanged) await onBindingChanged();
          onRefresh?.();
        },
      }),
    ]),
  ]);
}

function buildRowCard({ el, api, scope, tableKey, row, toast, onRefresh, onBindingChanged }) {
  const isEditing = viewState.editingId === row.id;
  const titleText = row.title || row.name || row.topic || '未命名条目';
  const badges = [
    el('span', { className: 'jh-vault-badge', text: SOURCE_LABELS[row.source] || row.source }),
    row.sourceFloor != null ? el('span', { className: 'jh-vault-badge', text: `第 ${row.sourceFloor} 楼` }) : null,
    row.locked ? el('span', { className: 'jh-vault-badge is-locked', text: '🔒 已锁' }) : null,
    tableKey === 'threads'
      ? el('span', {
          className: `jh-vault-badge${row.status === 'active' ? ' is-active' : ''}`,
          text: THREAD_STATUS_LABELS[row.status] || row.status,
        })
      : null,
    tableKey === 'items' && row.heirloom
      ? el('span', { className: 'jh-vault-badge is-locked', text: '🏛 跨世传承' })
      : null,
  ].filter(Boolean);

  if (isEditing) {
    const editFields = {};
    const editNodes = [];
    const addEdit = (key, label, val, isArea = false) => {
      const node = isArea
        ? el('textarea', { className: 'jh-textarea', rows: 3, value: val || '' })
        : el('input', { type: 'text', className: 'jh-input', value: val || '' });
      editFields[key] = node;
      editNodes.push(el('div', { className: 'jh-muted', text: label }), node);
    };

    if (tableKey === 'events') {
      addEdit('title', '标题', row.title);
      addEdit('timeLabel', '时间', row.timeLabel);
      addEdit('place', '地点', row.place);
      addEdit('actors', '相关人物（逗号分隔）', (row.actors || []).join('、'));
      addEdit('detail', '剧情细录', row.detail, true);
    } else if (tableKey === 'characters') {
      addEdit('name', '姓名', row.name);
      addEdit('role', '身份', row.role);
      addEdit('impression', '印象与态度', row.impression);
      addEdit('habits', '小习惯/口癖', row.habits);
      addEdit('relationNotes', '关系与恩怨', row.relationNotes);
      addEdit('quotes', '难忘原话', row.quotes);
    } else if (tableKey === 'threads') {
      addEdit('title', '标题', row.title);
      addEdit('detail', '具体内容', row.detail, true);
      addEdit('parties', '涉及人物（逗号分隔）', (row.parties || []).join('、'));
      addEdit('witnesses', '知情人（耳目司隔离，留空=公开）', (row.witnesses || []).join('、'));
    } else if (tableKey === 'world') {
      addEdit('topic', '主题', row.topic);
      addEdit('category', '分类', row.category);
      addEdit('state', '当前状态', row.state);
      addEdit('impact', '影响', row.impact);
    } else if (tableKey === 'items') {
      addEdit('name', '名称', row.name);
      addEdit('holder', '持有者', row.holder);
      addEdit('provenance', '来历与意义', row.provenance);
      addEdit('effect', '效用', row.effect);
    }

    return el('div', { className: 'jh-card jh-vault-row' }, [
      el('div', { className: 'jh-card-title', text: `编辑 · ${titleText}` }),
      ...editNodes,
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary jh-btn-xs',
          text: '保存修改',
          onClick: async () => {
            const updated = { ...row, source: 'manual' };
            for (const [k, node] of Object.entries(editFields)) {
              updated[k] = node.value.trim();
            }
            const res = await api.memoryVault.upsertItem({ ...scope, table: tableKey, item: updated });
            if (!res?.ok) {
              toast(res?.error?.message || '保存失败', 'error');
              return;
            }
            viewState.editingId = '';
            toast('已更新记忆条目');
            if (onBindingChanged) await onBindingChanged();
            onRefresh?.();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '取消',
          onClick: () => {
            viewState.editingId = '';
            onRefresh?.();
          },
        }),
      ]),
    ]);
  }

  // 只读摘要内容
  const detailLines = [];
  if (tableKey === 'events') {
    const meta = [row.timeLabel, row.place, (row.actors || []).length ? `人物：${row.actors.join('、')}` : '']
      .filter(Boolean)
      .join(' ｜ ');
    if (meta) detailLines.push(el('div', { className: 'jh-muted', text: meta }));
    if (row.detail) detailLines.push(el('div', { className: 'jh-kv', text: row.detail }));
  } else if (tableKey === 'characters') {
    if (row.role) detailLines.push(el('div', { className: 'jh-muted', text: `身份：${row.role}` }));
    if (row.impression) detailLines.push(el('div', { className: 'jh-kv', text: `印象：${row.impression}` }));
    if (row.habits) detailLines.push(el('div', { className: 'jh-kv', text: `习惯：${row.habits}` }));
    if (row.relationNotes) detailLines.push(el('div', { className: 'jh-kv', text: `关联：${row.relationNotes}` }));
    if (row.quotes) detailLines.push(el('div', { className: 'jh-kv', text: `原话：${row.quotes}` }));
  } else if (tableKey === 'threads') {
    if (row.detail) detailLines.push(el('div', { className: 'jh-kv', text: row.detail }));
    const meta = [
      (row.parties || []).length ? `相关：${row.parties.join('、')}` : '',
      (row.witnesses || []).length ? `🔒 耳目司知情人：${row.witnesses.join('、')}` : '公开/无隔离限制',
    ]
      .filter(Boolean)
      .join(' ｜ ');
    detailLines.push(el('div', { className: 'jh-muted', text: meta }));
  } else if (tableKey === 'world') {
    detailLines.push(
      el('div', {
        className: 'jh-kv',
        text: `${row.category ? `[${row.category}] ` : ''}${row.state}${row.impact ? `（${row.impact}）` : ''}`,
      }),
    );
  } else if (tableKey === 'items') {
    if (row.holder) detailLines.push(el('div', { className: 'jh-muted', text: `当前持有：${row.holder}` }));
    if (row.provenance) detailLines.push(el('div', { className: 'jh-kv', text: `来历：${row.provenance}` }));
    if (row.effect) detailLines.push(el('div', { className: 'jh-kv', text: `效用：${row.effect}` }));
  }

  const actions = [
    el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs',
      text: row.locked ? '解锁' : '朱印锁定',
      onClick: async () => {
        await api.memoryVault.upsertItem({ ...scope, table: tableKey, item: { ...row, locked: !row.locked } });
        toast(row.locked ? '已解锁，允许后续自动更新' : '已锁定，自动更新不会覆盖此条');
        onRefresh?.();
      },
    }),
  ];

  if (tableKey === 'threads') {
    const nextStatus = row.status === 'active' ? 'resolved' : 'active';
    actions.push(
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        text: row.status === 'active' ? '标记已解决' : '重新激活',
        onClick: async () => {
          await api.memoryVault.upsertItem({ ...scope, table: tableKey, item: { ...row, status: nextStatus } });
          toast(nextStatus === 'resolved' ? '已标记为解决（不再常驻占预算）' : '已重新激活为进行中');
          if (onBindingChanged) await onBindingChanged();
          onRefresh?.();
        },
      }),
    );
  }

  if (tableKey === 'items') {
    actions.push(
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        text: row.heirloom ? '取消传承' : '设为跨世传承',
        onClick: async () => {
          await api.memoryVault.upsertItem({ ...scope, table: tableKey, item: { ...row, heirloom: !row.heirloom } });
          toast(row.heirloom ? '已取消跨世传承标记' : '已标记为跨世传承物');
          onRefresh?.();
        },
      }),
    );
  }

  actions.push(
    el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs',
      text: '编辑',
      onClick: () => {
        viewState.editingId = row.id;
        onRefresh?.();
      },
    }),
    el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-warn jh-btn-xs',
      text: '删除',
      onClick: async () => {
        await api.memoryVault.deleteItem({ ...scope, table: tableKey, id: row.id });
        toast('已删除记忆条目');
        if (onBindingChanged) await onBindingChanged();
        onRefresh?.();
      },
    }),
  );

  return el('div', { className: 'jh-card jh-vault-row' }, [
    el('div', { className: 'jh-row-between' }, [
      el('div', { className: 'jh-card-title', text: titleText }),
      el('div', { className: 'jh-vault-badges' }, badges),
    ]),
    ...detailLines,
    el('div', { className: 'jh-row-actions' }, actions),
  ]);
}
