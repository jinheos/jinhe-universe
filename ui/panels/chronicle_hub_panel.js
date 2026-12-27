/**
 * 金河宇宙 OS · 本局记忆中心（金河太史令 v4.1 三段式面板）
 *
 * 将原本分散在「通用设置 / 金河太史令 / 雷达遥测」的记忆功能统一收口：
 * - 顶部常驻「记忆健康度状态条」+ 一键「立即总结最近楼层」
 * - 子标签 1：📜 卷宗与上轮预览（上轮注入原文、手动录史、筛选编辑、归并与撤销）
 * - 子标签 2：⚙️ 记忆策略与开关（记忆模式、三档预算、步长、尾部保留楼层、MVU 双层软收卷）
 * - 子标签 3：🤖 文房副手 API（共用主 Key、四槽模型、超时熔断、拉取列表与连通测试）
 *
 * 严格遵循零 innerHTML 规范。
 */

import { AI_ROUTER_FEATURES } from '../../core/ai_router.js';
import { MEMORY_BUDGET_PRESETS } from '../../core/context_radar.js';
import { BUILTIN_MEMORY_PROMPT_PRESETS, normalizeMemoryPromptsConfig } from '../../core/memory_prompts.js';
import { VAULT_BUDGET_CHARS } from '../../core/memory_vault.js';
import {
  BUDGET_FEATURE_SPECS,
  PROMPT_FEATURE_SPECS,
} from '../../core/prompt_budget_center.js';
import { SCRIBE_PRESETS } from '../../core/scribe_assistants.js';
import { renderMemoryVaultView } from './memory_vault_view.js';

const uiState = {
  subTab: 'vault', // 'vault' | 'policy' | 'assistants'
  selectedPromptFeature: 'dossier',
  editingPresetId: '',
};

function makeSecretRow(el, placeholder, hasKey, onClear) {
  const input = el('input', {
    type: 'password',
    className: 'jh-input',
    placeholder: hasKey ? '已安全保存本地密钥（留空不变，输入新值可覆盖）' : placeholder,
  });
  const row = el('div', { className: 'jh-row-actions' }, [
    input,
    hasKey
      ? el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-warn jh-btn-xs',
          text: '清除密钥',
          onClick: onClear,
        })
      : null,
  ]);
  return { input, row };
}

export async function renderChronicleHubPanel({
  container,
  el,
  api,
  sess,
  toast,
  onRefresh,
  onBindingChanged,
  pendingScrollTargetId = '',
}) {
  if (!sess.cardId || !sess.chatKey) {
    container.appendChild(
      el('div', {
        className: 'jh-card',
        text: '打开金河系列的单人聊天后，可在此管理本局记忆、查看上轮注入与配置文房副手。',
      }),
    );
    return;
  }

  if (pendingScrollTargetId === 'jh-scribe-config-box') {
    uiState.subTab = 'assistants';
  }

  const [vaultRes, statusRes, behaviorRes] = await Promise.all([
    api.memoryVault
      ? api.memoryVault.get({
          cardId: sess.cardId,
          chatKey: sess.chatKey || 'standalone',
          branchKey: sess.branchKey || 'b.main',
          liveMessages: sess.messages || null,
        })
      : Promise.resolve(null),
    api.chronicle.getAssistantStatus(),
    api.behavior.get({
      cardId: sess.cardId,
      chatKey: sess.chatKey || 'standalone',
      branchKey: sess.branchKey || 'b.main',
    }),
  ]);

  const vaultFiltered = vaultRes?.data?.filtered || { events: [], characters: [], threads: [], world: [], items: [] };
  const vaultTotal =
    (vaultFiltered.events?.length || 0) +
    (vaultFiltered.characters?.length || 0) +
    (vaultFiltered.threads?.length || 0) +
    (vaultFiltered.world?.length || 0) +
    (vaultFiltered.items?.length || 0);
  const activeThreadCount = (vaultFiltered.threads || []).filter((t) => t.status === 'active').length;
  const heirloomCount = (vaultFiltered.items || []).filter((it) => it.heirloom).length;

  const scribeCfg = statusRes?.data?.config || {};
  const keyPresence = statusRes?.data?.keyPresence || {};
  const ownKeyPresence = statusRes?.data?.ownKeyPresence || keyPresence;
  const cooldowns = statusRes?.data?.cooldowns || {};
  const effBeh = behaviorRes?.data?.effective || {};
  const modeInfo = api.behavior?.modeInfo || behaviorRes?.data?.modeInfo || {};
  const lastTel = api.getLastTelemetry?.() || null;
  const lastFold = api.getLastFoldStats?.() || null;
  const activeBudget = MEMORY_BUDGET_PRESETS[scribeCfg.memoryBudgetPreset] || MEMORY_BUDGET_PRESETS.balanced;

  // ── 顶部常驻：记忆健康度状态条 ──
  const telSummary = lastTel
    ? `上轮注入：本局 ${lastTel.chronicleChars || 0} 字 / 跨世 ${lastTel.stoneChars || 0} 字（约 ${lastTel.estimatedTokens || 0} Token）`
    : '上轮注入：尚未触发对话生成或未命中记忆';
  const foldSummary =
    lastFold && lastFold.savedChars > 0
      ? ` ｜ 软收卷已省 ${lastFold.savedChars} 字（折 ${lastFold.foldedCount} 楼${lastFold.mvuFoldedCount ? `，含 MVU ${lastFold.mvuFoldedCount} 楼` : ''}）`
      : '';

  const healthActions = [
    el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-primary jh-btn-xs',
      text: '✨ 立即补记近况（4~6楼）',
      onClick: async () => {
        if (!api.memoryVault) return;
        toast('正在同步 MVU 变动并补记近期细节…');
        const res = await api.memoryVault.supplementRecentNow({
          cardId: sess.cardId,
          chatKey: sess.chatKey || 'standalone',
          branchKey: sess.branchKey || 'b.main',
          messages: sess.messages || [],
          statData: sess.mvuStatData || null,
          placeName: sess.placeName || '',
          presentActorNames: sess.presentActorNames || sess.presentActorIds || [],
          stepSize: 6,
        });
        if (!res?.ok) {
          toast(res?.error?.message || '暂无可补记的新楼层', 'error');
          return;
        }
        const d = res.data || {};
        const f = d.floorRange || [];
        toast(`已补记第 ${f[0] ?? '?'}~${f[1] ?? '?'} 楼（${d.usedAssistant ? '副模型补记' : '本地提取'}：+${d.addedCount || 0} / 更新 ${d.updatedCount || 0} 条）`);
        if (onBindingChanged) await onBindingChanged();
        onRefresh?.();
      },
    }),
  ];

  if (effBeh.memoryMode !== 'full_scribe') {
    healthActions.push(
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs',
        text: '一键开启本局自动记忆',
        onClick: async () => {
          await api.behavior.configure({
            scope: 'global',
            patch: { memoryMode: 'full_scribe' },
          });
          toast('已开启本局自动记忆：MVU 0耗同步、每 4~6 楼自动补记与软收卷已就绪');
          if (onBindingChanged) await onBindingChanged();
          onRefresh?.();
        },
      }),
    );
  }

  container.appendChild(
    el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-row-between' }, [
        el('div', { className: 'jh-card-title', text: '本局记忆中心（结构化记忆 v2）' }),
        el('span', {
          className: 'jh-status-pill',
          text: `${effBeh.memoryModeLabel || '仅跨世历史'} · ${activeBudget.label}`,
        }),
      ]),
      el('div', {
        className: 'jh-kv',
        text: `结构化记忆 ${vaultTotal} 条（进行中伏笔 ${activeThreadCount} 条 · 跨世传承物 ${heirloomCount} 件） ｜ ${telSummary}${foldSummary}`,
      }),
      el('div', { className: 'jh-row-actions' }, healthActions),
    ]),
  );

  // ── 3 段式子标签切换（结构化记忆表 / 记忆策略 / 文房副手 API）──
  const subTabs = [
    { id: 'vault', label: `🗂 结构化记忆表 (${vaultTotal})` },
    { id: 'policy', label: '⚙️ 记忆策略与开关' },
    { id: 'assistants', label: '🤖 文房副手 API' },
  ];
  container.appendChild(
    el(
      'div',
      { className: 'jh-char-segbar', role: 'tablist', 'aria-label': '记忆中心分区' },
      subTabs.map((t) =>
        el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': uiState.subTab === t.id ? 'true' : 'false',
          className: `jh-char-segbtn${uiState.subTab === t.id ? ' is-active' : ''}`,
          text: t.label,
          onClick: () => {
            uiState.subTab = t.id;
            onRefresh?.();
          },
        }),
      ),
    ),
  );

  // =========================================================================
  // 子标签 1：🗂 结构化记忆表（5+1 表 · MVU 0耗协同）
  // =========================================================================
  if (uiState.subTab === 'vault' && api.memoryVault) {
    const budgetChars = Math.max(400, Number(activeBudget?.maxTotalChars || VAULT_BUDGET_CHARS.balanced || 2400));
    const chronicleChars = Number(lastTel?.chronicleChars || 0);
    const stoneChars = Number(lastTel?.stoneChars || 0);
    const totalInjChars = chronicleChars + stoneChars;
    const estTokens = Number(lastTel?.estimatedTokens || Math.ceil(totalInjChars / 1.8));
    const pct = Math.min(100, Math.round((totalInjChars / budgetChars) * 100));
    const barFill = el('div', {
      className: 'jh-token-bar-fill',
      style: `width:${pct}%;height:6px;border-radius:3px;background:${pct >= 90 ? 'var(--jh-warn, #e57373)' : 'var(--jh-accent, #64b5f6)'};`,
    });
    const barTrack = el(
      'div',
      { className: 'jh-token-bar-track', style: 'width:100%;height:6px;border-radius:3px;background:rgba(128,128,128,0.2);overflow:hidden;margin:6px 0;' },
      [barFill],
    );
    const injDetails = el('details', { className: 'jh-char-subdetails' });
    injDetails.appendChild(el('summary', { text: '🔍 发送前上下文注入与 Token 占比透明预览' }));
    injDetails.appendChild(
      el('div', { className: 'jh-stack-sm' }, [
        el('div', {
          className: 'jh-muted',
          text: `当前预算档位：${activeBudget?.label || '均衡'}（上限 ${budgetChars} 字）｜ 本轮已占 ${totalInjChars} 字（${pct}% · 约 ${estTokens} Token）｜ 本局记忆 ${chronicleChars} 字 + 跨世碑文 ${stoneChars} 字`,
        }),
        barTrack,
        el('div', {
          className: 'jh-muted',
          text: lastFold && lastFold.savedChars > 0
            ? `旧楼软收卷已省约 ${lastFold.savedChars} 字（折 ${lastFold.foldedCount} 楼${lastFold.mvuFoldedCount ? `，含 MVU ${lastFold.mvuFoldedCount} 楼` : ''}），不会重复塞入主模型上下文。`
            : '尚未触发旧楼软收卷；开启自动摘要与软收卷后将在此实时显示节省字数。',
        }),
      ]),
    );
    container.appendChild(el('div', { className: 'jh-card' }, [injDetails]));
    await renderMemoryVaultView({
      container,
      el,
      api,
      sess,
      toast,
      onRefresh,
      onBindingChanged,
    });
    return;
  }



  // =========================================================================
  // 子标签 2：⚙️ 记忆策略与开关
  // =========================================================================
  if (uiState.subTab === 'policy') {
    const modeSelect = el(
      'select',
      {
        className: 'jh-input',
        onChange: async () => {
          await api.behavior.configure({
            scope: 'global',
            patch: { memoryMode: modeSelect.value },
          });
          toast(`记忆模式已切换为：${modeInfo[modeSelect.value]?.label || modeSelect.value}`);
          if (onBindingChanged) await onBindingChanged();
          onRefresh?.();
        },
      },
      ['full_scribe', 'cross_era_only', 'manual_only', 'off'].map((m) =>
        el('option', {
          value: m,
          text: modeInfo[m]?.label || m,
          selected: m === effBeh.memoryMode,
        }),
      ),
    );

    const budgetSelect = el(
      'select',
      {
        className: 'jh-input',
        onChange: async () => {
          const nextVal = budgetSelect.value;
          await api.chronicle.configureAssistants({ memoryBudgetPreset: nextVal }, {});
          if (api.promptBudget?.saveBudgets) {
            await api.promptBudget.saveBudgets({
              memoryInjection: { mode: nextVal === 'custom' ? 'custom' : 'preset' },
            });
          }
          const p = MEMORY_BUDGET_PRESETS[nextVal];
          toast(`记忆注入预算已切换为：${nextVal === 'custom' ? '自定义预算（可在「文房副手 · 预算上限自定义中心」精确调节）' : p?.label || nextVal}`);
          if (onBindingChanged) await onBindingChanged();
          onRefresh?.();
        },
      },
      [
        ...Object.values(MEMORY_BUDGET_PRESETS).map((p) =>
          el('option', {
            value: p.id,
            text: `${p.label}（本局记忆表 ${VAULT_BUDGET_CHARS[p.id] || p.chronicleMaxChars} 字 + 跨世 ${p.stoneMaxChars} 字）`,
            selected: p.id === (scribeCfg.memoryBudgetPreset || 'balanced'),
          }),
        ),
        el('option', {
          value: 'custom',
          text: '自定义预算（可在「文房副手 · 预算上限自定义中心」自由设定，支持 0 = 不限）',
          selected: scribeCfg.memoryBudgetPreset === 'custom',
        }),
      ],
    );

    const stepInput = el('input', {
      type: 'number',
      className: 'jh-input',
      min: 4,
      max: 20,
      value: String(scribeCfg.stepSize || 6),
    });
    const tailInput = el('input', {
      type: 'number',
      className: 'jh-input',
      min: 2,
      max: 16,
      value: String(scribeCfg.keepTailFloors ?? 6),
    });
    const mvuFoldCheck = el('input', {
      type: 'checkbox',
      checked: scribeCfg.mvuNarrativeFold !== false,
    });

    const sw = effBeh.switches || {};
    const makeSwitchRow = (key, title, desc, checkedVal) => {
      const cb = el('input', {
        type: 'checkbox',
        checked: Boolean(checkedVal),
        onChange: async () => {
          await api.behavior.configure({
            scope: 'global',
            patch: { switches: { [key]: cb.checked } },
          });
          toast(`已${cb.checked ? '开启' : '关闭'}「${title}」`);
          if (onBindingChanged) await onBindingChanged();
          onRefresh?.();
        },
      });
      return el('label', { className: 'jh-check-inline' }, [
        cb,
        el('span', { text: `${title} — ${desc}` }),
      ]);
    };

    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '记忆模式与注入预算（跨世与本局分槽计费）' }),
        el('div', { className: 'jh-form-grid' }, [
          el('label', { className: 'jh-field' }, [el('span', { text: '记忆工作模式' }), modeSelect]),
          el('label', { className: 'jh-field' }, [el('span', { text: '每轮注入预算档位' }), budgetSelect]),
        ]),
        el('div', { className: 'jh-muted', text: modeInfo[effBeh.memoryMode]?.desc || '' }),
        makeSwitchRow('autoSummarize', '自动补记近期细节', '每满一个步长后后台自动把 MVU 记不到的原话、习惯与伏笔落表', sw.autoSummarize),
        makeSwitchRow('autoRecallChronicles', '自动注入结构化记忆', '每轮生成前按在场人物与预算档位分层注入 5+1 记忆表', sw.autoRecallChronicles),
        makeSwitchRow('autoFold', '旧楼软收卷（省 Token）', '已补记入表的早期楼层在发包副本中折叠，界面原文不动', sw.autoFold),
      ]),
    );

    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '自动补记步长与 MVU 软收卷设置' }),
        el('div', { className: 'jh-form-grid' }, [
          el('label', { className: 'jh-field' }, [el('span', { text: '自动补记步长（4–20 楼，推荐 4–6 楼）' }), stepInput]),
          el('label', { className: 'jh-field' }, [el('span', { text: '软收卷尾部保留原文（2–16 楼）' }), tailInput]),
        ]),
        el('label', { className: 'jh-check-inline' }, [
          mvuFoldCheck,
          el('span', { text: 'MVU / 状态栏卡双层软收卷（推荐：保留旧楼变量对象不动，仅收起更早旧楼正文，真正省 Token）' }),
        ]),
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary',
            text: '保存记忆参数',
            onClick: async () => {
              const res = await api.chronicle.configureAssistants(
                {
                  stepSize: Math.max(4, Math.min(20, Number(stepInput.value) || 6)),
                  keepTailFloors: Number(tailInput.value) || 6,
                  mvuNarrativeFold: mvuFoldCheck.checked,
                },
                {},
              );
              if (!res?.ok) return toast(res?.error?.message || '保存失败', 'error');
              toast('已保存记忆步长与软收卷参数');
              onRefresh?.();
            },
          }),
        ]),
      ]),
    );
    return;
  }

  // =========================================================================
  // 子标签 3：🤖 文房副手 API
  // =========================================================================
  const primaryKeyCtl = makeSecretRow(
    el,
    '共用主 API Key（四个副手可共用，仅存本机）',
    ownKeyPresence.primary,
    async () => {
      await api.chronicle.configureAssistants({}, { primary: '' });
      toast('已清除共用主 API Key');
      onRefresh?.();
    },
  );
  const shareKeyCheck = el('input', {
    type: 'checkbox',
    checked: scribeCfg.sharePrimaryKey !== false,
  });
  const timeoutInput = el('input', {
    type: 'number',
    className: 'jh-input',
    min: 200,
    max: 5000,
    step: 100,
    value: String(scribeCfg.retrievalTimeoutMs || 2500),
  });
  const rerankMinInput = el('input', {
    type: 'number',
    className: 'jh-input',
    min: 5,
    max: 500,
    value: String(scribeCfg.slots?.reranker?.minEntries || 20),
  });
  const presetSelect = el(
    'select',
    { className: 'jh-input' },
    Object.values(SCRIBE_PRESETS).map((p) => el('option', { value: p.id, text: p.label })),
  );

  const slotDefs = [
    { key: 'diaryClerk', name: '抄书小吏（自动补记）', hint: 'OpenAI Chat 兼容模型，每 4~6 楼后台补记结构化记忆表' },
    { key: 'chiefEditor', name: '总纂大笔（备用模型）', hint: 'OpenAI Chat 兼容模型，主补记模型未配置时的备用模型' },
    { key: 'inkSearch', name: '墨意检索（语义向量）', hint: 'Embedding 接口，语义召回相似历史' },
    { key: 'reranker', name: '精选批阅（结果重排）', hint: 'Rerank 接口，对召回候选做二次精选' },
  ];

  const slotRefs = {};
  const slotCards = slotDefs.map((def) => {
    const cur = scribeCfg.slots?.[def.key] || {};
    const enCb = el('input', { type: 'checkbox', checked: Boolean(cur.enabled) });
    const urlIn = el('input', {
      type: 'text',
      className: 'jh-input',
      value: cur.baseUrl || '',
      placeholder: 'API Base URL（如 https://api.siliconflow.cn/v1）',
    });
    const modelIn = el('input', {
      type: 'text',
      className: 'jh-input',
      value: cur.model || '',
      placeholder: '模型名称',
    });
    const ownKeyCtl = makeSecretRow(
      el,
      '独立 API Key（可选，留空自动复用共用主 Key）',
      ownKeyPresence[def.key],
      async () => {
        await api.chronicle.configureAssistants({}, { [def.key]: '' });
        toast(`已清除「${def.name}」的独立 Key`);
        onRefresh?.();
      },
    );
    const cd = cooldowns[def.key];
    slotRefs[def.key] = { enCb, urlIn, modelIn, ownKeyCtl };

    return el('div', { className: 'jh-stone-item' }, [
      el('div', { className: 'jh-row-between' }, [
        el('label', { className: 'jh-check-inline' }, [enCb, el('strong', { text: def.name })]),
        el('span', {
          className: 'jh-muted',
          text: cd ? `限流冷却中（剩 ${Math.ceil(cd.remainingMs / 1000)}s）` : def.hint,
        }),
      ]),
      el('div', { className: 'jh-form-grid' }, [
        el('label', { className: 'jh-field' }, [el('span', { text: '接口地址 (Base URL)' }), urlIn]),
        el('label', { className: 'jh-field' }, [el('span', { text: '模型 ID' }), modelIn]),
      ]),
      ownKeyCtl.row,
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '拉取模型列表',
          onClick: async () => {
            const r = await api.chronicle.fetchAssistantModels?.({
              baseUrl: urlIn.value,
              slot: def.key,
              apiKey: ownKeyCtl.input.value || primaryKeyCtl.input.value || '',
            });
            if (!r?.ok) return toast(r?.error?.message || '拉取模型失败', 'error');
            const first = r.data?.models?.[0];
            if (first && !modelIn.value.trim()) modelIn.value = first;
            toast(`已拉取 ${r.data?.models?.length || 0} 个模型${first ? `（示例：${first}）` : ''}`);
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '测试连通',
          onClick: async () => {
            const r = await api.chronicle.testAssistantSlot?.({
              slot: def.key,
              configPatch: {
                slots: {
                  [def.key]: {
                    baseUrl: urlIn.value.trim(),
                    model: modelIn.value.trim(),
                  },
                },
              },
              apiKey: ownKeyCtl.input.value || primaryKeyCtl.input.value || '',
            });
            if (!r?.ok) return toast(r?.error?.message || '连通测试失败', 'error');
            toast(`「${def.name}」连通正常（${r.data?.latencyMs ?? '?'}ms）`);
          },
        }),
      ]),
    ]);
  });

  container.appendChild(
    el('div', { id: 'jh-scribe-config-box', className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: '文房副手 API 配置（零配置自动走 L0 本地引擎）' }),
      el('div', { className: 'jh-form-grid' }, [
        el('label', { className: 'jh-field' }, [el('span', { text: '快捷接口预设' }), presetSelect]),
        el('label', { className: 'jh-field' }, [el('span', { text: '检索超时熔断（200–5000ms）' }), timeoutInput]),
        el('label', { className: 'jh-field' }, [el('span', { text: '重排启用门槛（满多少条启用）' }), rerankMinInput]),
      ]),
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '一键填入所选预设',
          onClick: async () => {
            const p = SCRIBE_PRESETS[presetSelect.value] || SCRIBE_PRESETS.siliconflow_free;
            await api.chronicle.configureAssistants({
              slots: {
                inkSearch: { baseUrl: p.baseUrl, model: p.models.inkSearch },
                diaryClerk: { baseUrl: p.baseUrl, model: p.models.diaryClerk },
                chiefEditor: { baseUrl: p.baseUrl, model: p.models.chiefEditor },
                reranker: { baseUrl: p.baseUrl, model: p.models.reranker },
              },
            });
            toast(`已填入预设：${p.label}`);
            onRefresh?.();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '清理旧模型向量缓存',
          onClick: async () => {
            const r = await api.chronicle.rebuildVectorIndex();
            toast(`已清理旧模型向量 ${r?.data?.removedStaleVectors || 0} 条`);
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '解除限流冷却',
          onClick: async () => {
            await api.chronicle.clearAssistantCooldown?.({});
            toast('已解除全部槽位限流冷却');
            onRefresh?.();
          },
        }),
      ]),
      el('label', { className: 'jh-field' }, [el('span', { text: '共用主 API Key' }), primaryKeyCtl.row]),
      el('label', { className: 'jh-check-inline' }, [shareKeyCheck, el('span', { text: '四个副手默认共用主 API Key' })]),
      ...slotCards,
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary',
          text: '保存全部文房副手配置',
          onClick: async () => {
            const slotsPatch = {};
            const keysPatch = {};
            if (primaryKeyCtl.input.value.trim()) keysPatch.primary = primaryKeyCtl.input.value.trim();
            for (const def of slotDefs) {
              const ref = slotRefs[def.key];
              slotsPatch[def.key] = {
                enabled: ref.enCb.checked,
                baseUrl: ref.urlIn.value.trim(),
                model: ref.modelIn.value.trim(),
                ...(def.key === 'reranker' ? { minEntries: Number(rerankMinInput.value) || 20 } : {}),
              };
              if (ref.ownKeyCtl.input.value.trim()) {
                keysPatch[def.key] = ref.ownKeyCtl.input.value.trim();
              }
            }
            const res = await api.chronicle.configureAssistants(
              {
                sharePrimaryKey: shareKeyCheck.checked,
                retrievalTimeoutMs: Number(timeoutInput.value) || 2500,
                slots: slotsPatch,
              },
              keysPatch,
            );
            primaryKeyCtl.input.value = '';
            if (!res?.ok) return toast(res?.error?.message || '保存失败', 'error');
            toast('已保存文房副手四槽配置');
            onRefresh?.();
          },
        }),
      ]),
    ]),
  );

  // 记忆提示词预设卡片（史官实录内置 / 实时直读酒馆预设 / 自定义预设）
  const mp = normalizeMemoryPromptsConfig(scribeCfg.memoryPrompts);
  const modeSelect = el('select', { className: 'jh-input' }, [
    el('option', { value: 'preset', text: '使用记忆提示词预设（内置史官实录 / 自定义）', selected: mp.mode !== 'st_live' }),
    el('option', { value: 'st_live', text: '实时跟随酒馆当前预设（只读提取，不改酒馆原预设）', selected: mp.mode === 'st_live' }),
  ]);

  const allPresets = [...Object.values(BUILTIN_MEMORY_PROMPT_PRESETS), ...mp.customPresets];
  const activePresetSelect = el(
    'select',
    { className: 'jh-input' },
    allPresets.map((p) =>
      el('option', {
        value: p.id,
        text: `${p.builtin ? '[内置] ' : '[自定义] '}${p.name}`,
        selected: p.id === mp.activePresetId,
      }),
    ),
  );

  const stPresetNameInput = el('input', {
    type: 'text',
    className: 'jh-input',
    value: mp.stPresetName || '',
    placeholder: '留空 = 自动跟随酒馆当前激活预设；也可填指定酒馆预设名',
  });
  const keepArchivistCb = el('input', {
    type: 'checkbox',
    checked: mp.includeArchivistFramingWithSt !== false,
  });

  const selectedCustom = mp.customPresets.find((p) => p.id === mp.activePresetId) || null;
  const editNameInput = el('input', {
    type: 'text',
    className: 'jh-input',
    value: selectedCustom?.name || '',
    placeholder: '新预设名称（如：暗黑权谋实录 / 破限总结预设）',
  });
  const editPreambleArea = el('textarea', {
    className: 'jh-input',
    rows: 4,
    placeholder: '填写前置语境/破限/史官记录原则（插件会自动在末尾锁死 JSON 填表格式，无需手写字段结构）',
  });
  editPreambleArea.value = selectedCustom?.preamble || '';
  const editExtraArea = el('textarea', {
    className: 'jh-input',
    rows: 2,
    placeholder: '可选：附加关注重点（如：重点记录人物暗线、伏笔与对话原话）',
  });
  editExtraArea.value = selectedCustom?.extraRules || '';

  activePresetSelect.addEventListener('change', () => {
    const picked = mp.customPresets.find((p) => p.id === activePresetSelect.value);
    if (picked) {
      editNameInput.value = picked.name || '';
      editPreambleArea.value = picked.preamble || '';
      editExtraArea.value = picked.extraRules || '';
    } else {
      const bi = BUILTIN_MEMORY_PROMPT_PRESETS[activePresetSelect.value];
      editNameInput.value = '';
      editPreambleArea.value = bi?.preamble || '';
      editExtraArea.value = bi?.extraRules || '';
    }
  });

  const hostStatusSpan = el('span', {
    className: 'jh-muted',
    text: '内置「太史令实录」已默认支持暗黑/冲突剧情客观归档；插件会在末尾强制锁死 JSON 填表契约，切换预设不会填坏记忆表。',
  });

  container.appendChild(
    el('div', { id: 'jh-memory-prompt-presets-box', className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: '记忆提示词预设（史官实录 / 直读酒馆预设 / 自定义）' }),
      hostStatusSpan,
      el('div', { className: 'jh-form-grid' }, [
        el('label', { className: 'jh-field' }, [el('span', { text: '提示词来源模式' }), modeSelect]),
        el('label', { className: 'jh-field' }, [el('span', { text: '当前生效预设（模式为「预设」时生效）' }), activePresetSelect]),
        el('label', { className: 'jh-field' }, [el('span', { text: '指定酒馆预设名（模式为「跟随酒馆」时可选）' }), stPresetNameInput]),
      ]),
      el('label', { className: 'jh-check-inline' }, [
        keepArchivistCb,
        el('span', { text: '跟随酒馆预设时，仍保留内置「史官客观归档声明」' }),
      ]),
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-primary jh-btn-xs',
          text: '保存提示词模式与当前选用',
          onClick: async () => {
            const res = await api.chronicle.configureAssistants({
              memoryPrompts: {
                ...mp,
                mode: modeSelect.value === 'st_live' ? 'st_live' : 'preset',
                activePresetId: activePresetSelect.value || 'archivist_standard',
                stPresetName: stPresetNameInput.value.trim(),
                includeArchivistFramingWithSt: keepArchivistCb.checked,
              },
            });
            if (!res?.ok) return toast(res?.error?.message || '保存失败', 'error');
            toast('已保存记忆提示词预设配置');
            onRefresh?.();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '探测酒馆端预设',
          onClick: async () => {
            const res = await api.chronicle.listHostPromptPresets?.();
            if (!res?.ok || !res.data?.available) {
              return toast('当前环境未检测到酒馆 Chat Completion 预设管理器', 'error');
            }
            const active = res.data.activeName || '当前预设';
            const cnt = res.data.names?.length || 0;
            const chars = res.data.activePreview?.chars || 0;
            hostStatusSpan.textContent = `已检测到酒馆预设共 ${cnt} 套，当前激活：「${active}」（可提取 ${chars} 字前置提示词）`;
            toast(`酒馆当前预设：${active}（共 ${cnt} 套）`);
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '从酒馆导入为可编辑预设',
          onClick: async () => {
            const res = await api.chronicle.importHostPromptPreset?.({
              presetName: stPresetNameInput.value.trim(),
              activate: true,
            });
            if (!res?.ok) return toast(res?.error?.message || '导入酒馆预设失败', 'error');
            toast(`已导入「${res.data?.preset?.name || '酒馆预设'}」（提取 ${res.data?.promptCount || 0} 条，跳过 ${res.data?.skippedMarkers || 0} 个占位符）`);
            onRefresh?.();
          },
        }),
      ]),
      el('div', { className: 'jh-stone-item' }, [
        el('div', { className: 'jh-muted', text: '新增或编辑自定义记忆预设（可基于上方选中的内置/酒馆预设直接改写保存）' }),
        el('label', { className: 'jh-field' }, [el('span', { text: '自定义预设名称' }), editNameInput]),
        el('label', { className: 'jh-field' }, [el('span', { text: '前置提示词 / 语境设定' }), editPreambleArea]),
        el('label', { className: 'jh-field' }, [el('span', { text: '附加记录侧重点（可选）' }), editExtraArea]),
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '保存为自定义预设并启用',
            onClick: async () => {
              const name = editNameInput.value.trim();
              if (!name) return toast('请先填写自定义预设名称', 'error');
              const existing = mp.customPresets.find((p) => p.name === name);
              const res = await api.chronicle.saveMemoryPromptPreset?.({
                id: existing?.id || '',
                name,
                preamble: editPreambleArea.value.trim(),
                extraRules: editExtraArea.value.trim(),
                activate: true,
              });
              if (!res?.ok) return toast(res?.error?.message || '保存自定义预设失败', 'error');
              toast(`已保存并启用预设「${name}」`);
              onRefresh?.();
            },
          }),
          selectedCustom
            ? el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-warn jh-btn-xs',
                text: '删除当前自定义预设',
                onClick: async () => {
                  const res = await api.chronicle.deleteMemoryPromptPreset?.({ id: selectedCustom.id });
                  if (!res?.ok) return toast(res?.error?.message || '删除失败', 'error');
                  toast(`已删除预设「${selectedCustom.name}」`);
                  onRefresh?.();
                },
              })
            : null,
        ]),
      ]),
    ]),
  );

  // ── 统一副模型预设池与分功能路由（v4.2.2）──
  if (api.aiRouter) {
    const routerRes = await api.aiRouter.getConfig().catch(() => null);
    const routerCfg = routerRes?.data?.config || { enabled: false, presets: [], perFeature: {} };
    const routerToggle = el('input', {
      type: 'checkbox',
      checked: Boolean(routerCfg.enabled),
      onChange: async () => {
        const r = await api.aiRouter.configure({ enabled: routerToggle.checked });
        if (r?.ok) {
          toast(routerToggle.checked ? '已启用统一副模型分功能路由' : '已关闭统一副模型路由（回退文房副手四槽）');
          onRefresh?.();
        }
      },
    });
    const newPresetName = el('input', { className: 'jh-input', type: 'text', placeholder: '预设名称（如：硅基免费 / DeepSeek V3 / 本地 Ollama）' });
    const newPresetUrl = el('input', { className: 'jh-input', type: 'text', placeholder: 'OpenAI 兼容 Base URL' });
    const newPresetModel = el('input', { className: 'jh-input', type: 'text', placeholder: '模型 ID（如 Qwen/Qwen2.5-7B-Instruct）' });
    const routeRows = AI_ROUTER_FEATURES.map((feat) => {
      const curPresetId = routerCfg.perFeature?.[feat.key] || '';
      const sel = el(
        'select',
        {
          className: 'jh-select',
          onChange: async () => {
            const r = await api.aiRouter.configure({ enabled: true, perFeature: { [feat.key]: sel.value } });
            if (r?.ok) {
              toast(`已更新「${feat.label}」的模型路由`);
              onRefresh?.();
            }
          },
        },
        [
          el('option', { value: '', text: '跟随文房副手默认槽位', selected: !curPresetId }),
          ...(routerCfg.presets || []).map((p) =>
            el('option', { value: p.id, text: `${p.name}（${p.model || '未填模型'}）`, selected: p.id === curPresetId }),
          ),
        ],
      );
      return el('label', { className: 'jh-field' }, [el('span', { text: feat.label }), sel]);
    });
    const presetTags = (routerCfg.presets || []).map((p) =>
      el('button', {
        type: 'button',
        className: 'jh-chip-btn',
        text: `${p.name} ×`,
        title: `${p.baseUrl || ''} / ${p.model || ''}`,
        onClick: async () => {
          const r = await api.aiRouter.deletePreset({ id: p.id });
          if (r?.ok) {
            toast(`已删除副模型预设「${p.name}」`);
            onRefresh?.();
          }
        },
      }),
    );
    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-row-between' }, [
          el('div', { className: 'jh-card-title', text: '🎛️ 统一副模型预设池与分功能路由' }),
          el('label', { className: 'jh-row-actions' }, [routerToggle, el('span', { text: '启用分功能路由' })]),
        ]),
        el('div', {
          className: 'jh-muted',
          text: '可为细察密档、暗室私访、世间听风、剧情插图、外貌提炼、起居注、县志归并分别指定不同副模型预设；留空则沿用上方文房副手槽位。',
        }),
        presetTags.length ? el('div', { className: 'jh-launcher-filters' }, presetTags) : null,
        el('div', { className: 'jh-form-grid' }, routeRows),
        el('details', { className: 'jh-char-subdetails' }, [
          el('summary', { text: '＋ 新增副模型预设' }),
          el('div', { className: 'jh-stack-sm' }, [
            el('div', { className: 'jh-form-grid' }, [
              el('label', { className: 'jh-field' }, [el('span', { text: '预设名称' }), newPresetName]),
              el('label', { className: 'jh-field' }, [el('span', { text: '模型 ID' }), newPresetModel]),
            ]),
            el('label', { className: 'jh-field' }, [el('span', { text: 'Base URL' }), newPresetUrl]),
            el('div', { className: 'jh-row-actions' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-primary jh-btn-xs',
                text: '保存预设',
                onClick: async () => {
                  const name = newPresetName.value.trim();
                  if (!name) return toast('请填写预设名称', 'error');
                  const r = await api.aiRouter.savePreset({
                    name,
                    baseUrl: newPresetUrl.value.trim(),
                    model: newPresetModel.value.trim(),
                  });
                  if (r?.ok) {
                    toast(`已保存副模型预设「${name}」`);
                    onRefresh?.();
                  }
                },
              }),
            ]),
          ]),
        ]),
      ]),
    );
  }

  // ── 全插件预算上限自定义中心 + 全功能多套提示词预设管理中心（v5.3）──
  if (api.promptBudget) {
    const pbcRes = await api.promptBudget.getConfig().catch(() => null);
    const pbcCfg = pbcRes?.data?.config || {
      budgets: { dailyJobBudget: 20, memoryInjection: {}, featureMaxTokens: {} },
      promptPresets: [],
      activePresetByFeature: {},
    };
    const budgets = pbcCfg.budgets || {};
    const memInj = budgets.memoryInjection || {};
    const tokenMap = budgets.featureMaxTokens || {};

    const dailyInput = el('input', {
      type: 'number',
      className: 'jh-input',
      min: 0,
      value: String(budgets.dailyJobBudget ?? 20),
    });
    const memModeCheck = el('input', {
      type: 'checkbox',
      checked: memInj.mode === 'custom',
    });
    const memInputs = {
      vaultBudgetChars: el('input', { type: 'number', className: 'jh-input', min: 0, value: String(memInj.vaultBudgetChars ?? 1400) }),
      stoneMaxItems: el('input', { type: 'number', className: 'jh-input', min: 0, value: String(memInj.stoneMaxItems ?? 2) }),
      stoneMaxChars: el('input', { type: 'number', className: 'jh-input', min: 0, value: String(memInj.stoneMaxChars ?? 240) }),
      chronicleMaxItems: el('input', { type: 'number', className: 'jh-input', min: 0, value: String(memInj.chronicleMaxItems ?? 4) }),
      chronicleMaxChars: el('input', { type: 'number', className: 'jh-input', min: 0, value: String(memInj.chronicleMaxChars ?? 650) }),
      itemMaxChars: el('input', { type: 'number', className: 'jh-input', min: 0, value: String(memInj.itemMaxChars ?? 220) }),
    };

    const tokenInputs = {};
    const tokenRows = BUDGET_FEATURE_SPECS.map((spec) => {
      const inp = el('input', {
        type: 'number',
        className: 'jh-input',
        min: 0,
        value: String(tokenMap[spec.key] ?? spec.defaultMaxTokens),
        placeholder: '0 = 不限',
      });
      tokenInputs[spec.key] = inp;
      return el('label', { className: 'jh-field', title: spec.desc }, [
        el('span', { text: `${spec.label}（默认 ${spec.defaultMaxTokens === 0 ? '不限' : spec.defaultMaxTokens}）` }),
        inp,
      ]);
    });

    const saveAllBudgets = async (overrideTokens = null) => {
      const nextTokens = {};
      for (const spec of BUDGET_FEATURE_SPECS) {
        nextTokens[spec.key] = overrideTokens !== null
          ? overrideTokens
          : Number(tokenInputs[spec.key]?.value ?? spec.defaultMaxTokens);
      }
      const r = await api.promptBudget.saveBudgets({
        dailyJobBudget: Number(dailyInput.value),
        memoryInjection: {
          mode: memModeCheck.checked ? 'custom' : 'preset',
          vaultBudgetChars: Number(memInputs.vaultBudgetChars.value),
          stoneMaxItems: Number(memInputs.stoneMaxItems.value),
          stoneMaxChars: Number(memInputs.stoneMaxChars.value),
          chronicleMaxItems: Number(memInputs.chronicleMaxItems.value),
          chronicleMaxChars: Number(memInputs.chronicleMaxChars.value),
          itemMaxChars: Number(memInputs.itemMaxChars.value),
        },
        featureMaxTokens: nextTokens,
      });
      if (r?.ok) {
        toast('已保存全插件自定义预算上限');
        if (onBindingChanged) await onBindingChanged();
        onRefresh?.();
      }
    };

    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '🎛️ 全插件预算上限自定义中心（支持 0 = 不限制）' }),
        el('div', {
          className: 'jh-muted',
          text: '开放调节每日副模型调用额度、记忆注入条数/字数上限，以及全部 12 项 AI 功能的 Max Tokens；填 0 即彻底解除上限（适配 DeepSeek 4.1 1M 等长上下文模型）。',
        }),
        el('div', { className: 'jh-form-grid' }, [
          el('label', { className: 'jh-field' }, [
            el('span', { text: '每日副模型调用额度上限（0 = 不限）' }),
            dailyInput,
          ]),
          el('label', { className: 'jh-check-inline' }, [
            memModeCheck,
            el('span', { text: '启用下方自定义记忆注入预算（覆盖省流/均衡/丰厚三档）' }),
          ]),
        ]),
        el('details', { className: 'jh-char-subdetails', open: memInj.mode === 'custom' }, [
          el('summary', { text: '📏 自定义记忆注入字数与条数上限（填 0 = 不截断）' }),
          el('div', { className: 'jh-form-grid' }, [
            el('label', { className: 'jh-field' }, [el('span', { text: '本局 5+1 记忆表总字数' }), memInputs.vaultBudgetChars]),
            el('label', { className: 'jh-field' }, [el('span', { text: '跨世石碑最大条数' }), memInputs.stoneMaxItems]),
            el('label', { className: 'jh-field' }, [el('span', { text: '跨世石碑最大字数' }), memInputs.stoneMaxChars]),
            el('label', { className: 'jh-field' }, [el('span', { text: '太史令卷宗最大条数' }), memInputs.chronicleMaxItems]),
            el('label', { className: 'jh-field' }, [el('span', { text: '太史令卷宗最大字数' }), memInputs.chronicleMaxChars]),
            el('label', { className: 'jh-field' }, [el('span', { text: '单条记忆最大字数' }), memInputs.itemMaxChars]),
          ]),
        ]),
        el('details', { className: 'jh-char-subdetails' }, [
          el('summary', { text: '⚡ 全部 12 项 AI 功能 Max Tokens 独立上限（填 0 = 不限）' }),
          el('div', { className: 'jh-row-actions' }, [
            el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '全部设为不限 (0)', onClick: () => saveAllBudgets(0) }),
            el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '全部设为 4096', onClick: () => saveAllBudgets(4096) }),
            el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '全部设为 16384', onClick: () => saveAllBudgets(16384) }),
          ]),
          el('div', { className: 'jh-form-grid' }, tokenRows),
        ]),
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary jh-btn-xs',
            text: '保存全部预算设置',
            onClick: () => saveAllBudgets(null),
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '恢复默认预算',
            onClick: async () => {
              const r = await api.promptBudget.resetDefaults({ scope: 'budgets' });
              if (r?.ok) {
                toast('已恢复全插件默认预算');
                onRefresh?.();
              }
            },
          }),
        ]),
      ]),
    );

    const curFeatKey = PROMPT_FEATURE_SPECS.some((s) => s.key === uiState.selectedPromptFeature)
      ? uiState.selectedPromptFeature
      : 'dossier';
    const curSpec = PROMPT_FEATURE_SPECS.find((s) => s.key === curFeatKey) || PROMPT_FEATURE_SPECS[0];
    const featPresets = (pbcCfg.promptPresets || []).filter((p) => p.featureKey === curFeatKey);
    const activePresetId = pbcCfg.activePresetByFeature?.[curFeatKey] || '';
    const editingObj = featPresets.find((p) => p.id === uiState.editingPresetId) || null;

    const featSelect = el(
      'select',
      {
        className: 'jh-select',
        onChange: () => {
          uiState.selectedPromptFeature = featSelect.value;
          uiState.editingPresetId = '';
          onRefresh?.();
        },
      },
      PROMPT_FEATURE_SPECS.map((sp) =>
        el('option', {
          value: sp.key,
          text: `${sp.label}${pbcCfg.activePresetByFeature?.[sp.key] ? ' [已启用自定义预设]' : ''}`,
          selected: sp.key === curFeatKey,
        }),
      ),
    );

    const activeSelect = el(
      'select',
      {
        className: 'jh-select',
        onChange: async () => {
          const r = await api.promptBudget.setActivePromptPreset({
            featureKey: curFeatKey,
            presetId: activeSelect.value,
          });
          if (r?.ok) {
            toast(`已切换「${curSpec.label}」当前激活提示词预设`);
            onRefresh?.();
          }
        },
      },
      [
        el('option', { value: '', text: '系统默认提示词', selected: !activePresetId }),
        ...featPresets.map((p) =>
          el('option', { value: p.id, text: `自定义：${p.name}`, selected: p.id === activePresetId }),
        ),
      ],
    );

    const pNameInput = el('input', {
      type: 'text',
      className: 'jh-input',
      value: editingObj?.name || '',
      placeholder: `新预设名称（如：${curSpec.label} · 电影感深描版）`,
    });
    const pSysArea = el('textarea', {
      className: 'jh-input',
      rows: 4,
      value: editingObj?.systemPrompt || '',
      placeholder: '自定义 System Prompt（留空则沿用系统默认提示词）',
    });
    const pExtraArea = el('textarea', {
      className: 'jh-input',
      rows: 2,
      value: editingObj?.extraRules || '',
      placeholder: '附加规则 Extra Rules（自动追加在 System 末尾，推荐用于文风/视角/禁忌微调而不破坏 JSON 契约）',
    });
    const pUserArea = el('textarea', {
      className: 'jh-input',
      rows: 3,
      value: editingObj?.userPromptTemplate || '',
      placeholder: '自定义 User Prompt 模板（支持 {{user}} 或 {{context}} 占位符，留空沿用默认）',
    });

    const presetCards = featPresets.map((p) =>
      el('div', { className: 'jh-row-between' }, [
        el('span', {
          className: 'jh-muted',
          text: `${p.id === activePresetId ? '★ [当前激活] ' : '· '}${p.name}`,
        }),
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: p.id === activePresetId ? '已激活' : '启用',
            disabled: p.id === activePresetId,
            onClick: async () => {
              const r = await api.promptBudget.setActivePromptPreset({ featureKey: curFeatKey, presetId: p.id });
              if (r?.ok) {
                toast(`已启用预设「${p.name}」`);
                onRefresh?.();
              }
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '编辑',
            onClick: () => {
              uiState.editingPresetId = p.id;
              onRefresh?.();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '复制',
            onClick: async () => {
              const r = await api.promptBudget.savePromptPreset({
                featureKey: curFeatKey,
                name: `${p.name}（副本）`,
                systemPrompt: p.systemPrompt,
                extraRules: p.extraRules,
                userPromptTemplate: p.userPromptTemplate,
              });
              if (r?.ok) {
                toast(`已复制为新预设「${p.name}（副本）」`);
                onRefresh?.();
              }
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-warn jh-btn-xs',
            text: '删除',
            onClick: async () => {
              const r = await api.promptBudget.deletePromptPreset({ id: p.id });
              if (r?.ok) {
                if (uiState.editingPresetId === p.id) uiState.editingPresetId = '';
                toast(`已删除预设「${p.name}」`);
                onRefresh?.();
              }
            },
          }),
        ]),
      ]),
    );

    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '📝 全功能提示词自定义与多套预设管理中心' }),
        el('div', {
          className: 'jh-muted',
          text: '为细察密档、人物心声、暗室私访、世间听风、行动灵感、外貌提炼、封存此生、岁月推演全部 8 大提示词功能独立创建、切换与管理多套预设。',
        }),
        el('div', { className: 'jh-form-grid' }, [
          el('label', { className: 'jh-field' }, [el('span', { text: '选择功能模块' }), featSelect]),
          el('label', { className: 'jh-field' }, [el('span', { text: '当前生效预设' }), activeSelect]),
        ]),
        el('div', { className: 'jh-muted', text: `默认说明：${curSpec.defaultHint}` }),
        presetCards.length ? el('div', { className: 'jh-stack-sm' }, presetCards) : null,
        el('details', { className: 'jh-char-subdetails', open: Boolean(editingObj) }, [
          el('summary', { text: editingObj ? `✏️ 正在编辑预设：${editingObj.name}` : `＋ 为「${curSpec.label}」新建提示词预设` }),
          el('div', { className: 'jh-stack-sm' }, [
            el('label', { className: 'jh-field' }, [el('span', { text: '预设名称' }), pNameInput]),
            el('label', { className: 'jh-field' }, [el('span', { text: 'System Prompt（留空沿用默认）' }), pSysArea]),
            el('label', { className: 'jh-field' }, [el('span', { text: '附加规则 Extra Rules（追加在末尾，不破坏格式契约）' }), pExtraArea]),
            el('label', { className: 'jh-field' }, [el('span', { text: 'User Prompt 模板（支持 {{user}} / {{context}}）' }), pUserArea]),
            el('div', { className: 'jh-row-actions' }, [
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs',
                text: '载入默认蓝本',
                onClick: () => {
                  pSysArea.value = curSpec.defaultSystemSummary;
                  toast('已填入系统默认提示词蓝本，可按需修改');
                },
              }),
              el('button', {
                type: 'button',
                className: 'jh-btn jh-btn-primary jh-btn-xs',
                text: editingObj ? '保存预设修改' : '创建并启用此预设',
                onClick: async () => {
                  const name = pNameInput.value.trim();
                  if (!name) return toast('请填写预设名称', 'error');
                  const r = await api.promptBudget.savePromptPreset({
                    id: editingObj?.id || '',
                    featureKey: curFeatKey,
                    name,
                    systemPrompt: pSysArea.value,
                    extraRules: pExtraArea.value,
                    userPromptTemplate: pUserArea.value,
                  });
                  if (!r?.ok) return toast(r?.error?.message || '保存预设失败', 'error');
                  if (!editingObj && r.data?.preset?.id) {
                    await api.promptBudget.setActivePromptPreset({
                      featureKey: curFeatKey,
                      presetId: r.data.preset.id,
                    });
                  }
                  uiState.editingPresetId = '';
                  toast(`已保存提示词预设「${name}」`);
                  onRefresh?.();
                },
              }),
              editingObj
                ? el('button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs',
                    text: '取消编辑',
                    onClick: () => {
                      uiState.editingPresetId = '';
                      onRefresh?.();
                    },
                  })
                : null,
            ]),
          ]),
        ]),
      ]),
    );
  }

  // ── 无密钥预设分享包（导入 / 导出，v4.2.2）──
  if (api.presetBundle) {
    const bundleArea = el('textarea', {
      className: 'jh-input',
      rows: 4,
      placeholder: '点击「导出无密钥分享包」将在此生成安全 JSON，或直接粘贴他人分享的预设包 JSON 后点击导入（强制剥离一切 API Key / Token）。',
    });
    container.appendChild(
      el('div', { className: 'jh-card' }, [
        el('div', { className: 'jh-card-title', text: '📦 无密钥预设分享包（安全分享给同好）' }),
        el('div', {
          className: 'jh-muted',
          text: '一键打包记忆提示词预设、副模型路由、生图通道模板与画师/衣柜预设（强制剥离所有 API Key / Token / 密钥），可放心发给群友导入。',
        }),
        bundleArea,
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '导出无密钥分享包 (JSON)',
            onClick: async () => {
              const r = await api.presetBundle.exportBundle({ title: '金河宇宙预设分享包' });
              if (!r?.ok) return toast(r?.error?.message || '导出失败', 'error');
              bundleArea.value = r.data?.json || JSON.stringify(r.data?.bundle || {}, null, 2);
              try {
                if (navigator?.clipboard?.writeText) await navigator.clipboard.writeText(bundleArea.value);
                toast('已生成无密钥分享包并尝试复制到剪贴板（零密钥泄露）');
              } catch {
                toast('已生成无密钥分享包，请直接全选复制');
              }
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary jh-btn-xs',
            text: '校验并导入预设包',
            onClick: async () => {
              const json = bundleArea.value.trim();
              if (!json) return toast('请先粘贴分享包 JSON', 'error');
              const r = await api.presetBundle.importBundle({ json });
              if (!r?.ok) return toast(r?.error?.message || '导入失败', 'error');
              toast(
                `预设包导入成功（记忆预设 +${r.data?.importedMemoryPrompts || 0}，副模型预设 +${r.data?.importedAiRouterPresets || 0}，零密钥写入）`,
              );
              onRefresh?.();
            },
          }),
        ]),
      ]),
    );
  }
}
