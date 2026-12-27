/**
 * 金河宇宙 OS 7.0 · 旗舰资料片 1《暗涌金河 · 欲海假面》交互工作台
 * 纯 DOM 实现（严禁 innerHTML），按需懒加载挂载于典藏馆「剧本扩展与工坊」。
 */

function h(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, String(v));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

export async function mountDlcCampaignStudio(container, { api, onToast, scopeKey = '' } = {}) {
  if (!container || !api?.countyControl?.getDlcCampaignSnapshotAsync) return;

  const toast = (msg) => {
    if (typeof onToast === 'function') onToast(msg);
  };

  const root = h('div', {
    className: 'jh-dlc-campaign-studio',
    style: {
      border: '1px solid rgba(244, 63, 94, 0.35)',
      borderRadius: '12px',
      padding: '14px',
      marginBottom: '16px',
      background: 'linear-gradient(135deg, rgba(24, 16, 28, 0.92), rgba(15, 23, 42, 0.92))',
      color: '#f8fafc',
    },
  });
  container.appendChild(root);

  async function render() {
    while (root.firstChild) root.removeChild(root.firstChild);
    const res = await api.countyControl.getDlcCampaignSnapshotAsync({ scopeKey });
    if (!res?.ok || !res.data) {
      root.appendChild(h('div', { text: '资料片引擎加载失败，请刷新重试。' }));
      return;
    }

    const { isActive, campaign, meta, promptSlice } = res.data;
    const profiles = meta?.profiles || [];
    const motifs = meta?.motifs || [];

    // 1. 头部海报与严格隔离开关
    const toggleBtn = h('button', {
      type: 'button',
      text: isActive ? '关闭资料片（恢复0注入）' : '启用旗舰资料片 1',
      style: {
        padding: '6px 14px',
        borderRadius: '8px',
        border: 'none',
        cursor: 'pointer',
        fontWeight: '600',
        background: isActive ? '#475569' : '#e11d48',
        color: '#fff',
      },
      onClick: async () => {
        if (isActive) {
          await api.countyControl.deactivateDlcCampaign({ scopeKey });
          toast('已关闭《暗涌金河 · 欲海假面》，已恢复 0 字符 0 Token 注入，进度已保留。');
        } else {
          await api.countyControl.activateDlcCampaign('dark_jinhe_veil', { scopeKey });
          toast('已启用《暗涌金河 · 欲海假面》涌现式成人 RPG 资料片！');
        }
        await render();
      },
    });

    root.appendChild(
      h('div', {
        style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' },
      }, [
        h('div', {}, [
          h('div', {
            text: '旗舰资料片 1 ·《暗涌金河 · 欲海假面》',
            style: { fontSize: '15px', fontWeight: '700', color: '#fda4af' },
          }),
          h('div', {
            text: isActive
              ? '状态：已启用（涌现式自由 RPG · 零NTR · 仅user占有 · 无反噬）'
              : '状态：未启用（严格 0 字符 0 Token 注入，原版金河夜市一切如常）',
            style: { fontSize: '12px', color: '#cbd5e1', marginTop: '2px' },
          }),
        ]),
        toggleBtn,
      ])
    );

    if (!isActive) {
      root.appendChild(
        h('div', {
          text: '提示：仅在点击上方启用按钮后，才会引入 13 姝表里反差状态机、活体势力暗战与涌现式成人导演切片；随时关闭即刻归零。',
          style: { fontSize: '12px', color: '#94a3b8', marginTop: '10px', lineHeight: '1.5' },
        })
      );
      return;
    }

    // 2. 活体势力态势与当前涌现局势
    const drama = campaign.currentDrama || {};
    const factions = campaign.factions || {};
    root.appendChild(
      h('div', {
        style: {
          marginTop: '12px',
          padding: '10px',
          borderRadius: '8px',
          background: 'rgba(255,255,255,0.05)',
          fontSize: '12px',
          lineHeight: '1.6',
        },
      }, [
        h('div', {
          text: `第 ${campaign.turn || 1} 轮局势 · 兴隆网警觉 ${factions.xinglong?.alert ?? 0}% / 完整 ${factions.xinglong?.integrity ?? 100}% · 盛华资本完整 ${factions.shenghua?.integrity ?? 100}% · 流言热度 ${factions.rumorHeat ?? 0}%`,
          style: { color: '#fcd34d', fontWeight: '600', marginBottom: '4px' },
        }),
        h('div', { text: `势力动向：${drama.faction || '-'} — ${drama.factionMove || '-'}` }),
        h('div', { text: `焦点人物：${drama.primaryGirlName || '-'}  |  关联撞破/交集：${drama.coStarGirlName || '无'}` }),
        h('div', { text: `高反差现场：${drama.venueName || '-'}（${drama.venueTag || '-'}）  |  反差母题：${drama.motifName || '-'}` }),
      ])
    );

    // 3. 涌现推演控制条（支持自由指定主角/搭档/母题，或一键全随机）
    const girlSelect = h('select', { style: { padding: '4px 6px', borderRadius: '6px', background: '#1e293b', color: '#fff', border: '1px solid #334155' } },
      profiles.map((p) => {
        const opt = h('option', { value: p.id, text: p.name });
        if (p.id === campaign.focusGirlId) opt.selected = true;
        return opt;
      })
    );
    const coSelect = h('select', { style: { padding: '4px 6px', borderRadius: '6px', background: '#1e293b', color: '#fff', border: '1px solid #334155' } }, [
      h('option', { value: '', text: '随机关联撞破人' }),
      ...profiles.map((p) => {
        const opt = h('option', { value: p.id, text: `关联:${p.name}` });
        if (p.id === campaign.coStarGirlId) opt.selected = true;
        return opt;
      }),
    ]);
    const motifSelect = h('select', { style: { padding: '4px 6px', borderRadius: '6px', background: '#1e293b', color: '#fff', border: '1px solid #334155' } }, [
      h('option', { value: '', text: '随机反差母题' }),
      ...motifs.map((m) => h('option', { value: m.id, text: m.name })),
    ]);
    const rollBtn = h('button', {
      type: 'button',
      text: '推演新涌现局势',
      style: { padding: '5px 12px', borderRadius: '6px', border: 'none', background: '#db2777', color: '#fff', cursor: 'pointer', fontWeight: '600' },
      onClick: async () => {
        await api.countyControl.rollDlcDrama({
          scopeKey,
          girlId: girlSelect.value,
          coStarGirlId: coSelect.value || undefined,
          motifId: motifSelect.value || undefined,
          salt: Date.now() % 97,
        });
        toast('已推演新一轮涌现式复杂局势。');
        await render();
      },
    });

    root.appendChild(
      h('div', {
        style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginTop: '10px' },
      }, [girlSelect, coSelect, motifSelect, rollBtn])
    );

    // 4. 自由因果账本写入区（无死选项）
    const noteInput = h('input', {
      type: 'text',
      placeholder: '记下你刚在对话里干的任意自由手段/撞破/把柄（写入活体账本影响后续）',
      style: {
        flex: '1 1 240px',
        padding: '6px 8px',
        borderRadius: '6px',
        border: '1px solid #334155',
        background: '#0f172a',
        color: '#f8fafc',
        fontSize: '12px',
      },
    });
    const recordBtn = h('button', {
      type: 'button',
      text: '写入因果并推升淫堕',
      style: { padding: '6px 12px', borderRadius: '6px', border: 'none', background: '#0284c7', color: '#fff', cursor: 'pointer', fontSize: '12px', fontWeight: '600' },
      onClick: async () => {
        const note = noteInput.value.trim();
        if (!note) {
          toast('请先输入一段本轮自由因果摘要。');
          return;
        }
        await api.countyControl.recordDlcOutcome({
          scopeKey,
          girlId: girlSelect.value,
          coStarGirlId: coSelect.value || null,
          note,
          dCorrupt: 12,
          dLeverage: -8,
          dRisk: 10,
          markWitnessed: Boolean(coSelect.value),
        });
        toast('已写入活体因果账本并更新导演切片。');
        await render();
      },
    });

    root.appendChild(
      h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' } }, [noteInput, recordBtn])
    );

    // 5. 13 姝表里反差速览网格
    const grid = h('div', {
      style: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))',
        gap: '6px',
        marginTop: '10px',
      },
    });
    for (const p of profiles) {
      const gs = campaign.girls?.[p.id] || {};
      const isFocus = p.id === campaign.focusGirlId;
      grid.appendChild(
        h('div', {
          style: {
            padding: '6px 8px',
            borderRadius: '6px',
            border: isFocus ? '1px solid #f43f5e' : '1px solid rgba(148,163,184,0.2)',
            background: isFocus ? 'rgba(244,63,94,0.16)' : 'rgba(15,23,42,0.55)',
            fontSize: '11px',
            cursor: 'pointer',
          },
          onClick: async () => {
            await api.countyControl.rollDlcDrama({ scopeKey, girlId: p.id, salt: Date.now() % 53 });
            await render();
          },
        }, [
          h('div', { text: `${p.name}${p.ntlTarget ? ' [NTL]' : ''}`, style: { fontWeight: '600', color: '#f8fafc' } }),
          h('div', { text: `表壳 ${gs.mask ?? 0} · 淫堕 ${gs.corrupt ?? 0}`, style: { color: '#fda4af', marginTop: '2px' } }),
        ])
      );
    }
    root.appendChild(grid);

    // 6. 实时导演切片预览（≤ 260 字）
    root.appendChild(
      h('div', {
        style: {
          marginTop: '10px',
          padding: '8px',
          borderRadius: '6px',
          background: 'rgba(2, 6, 23, 0.7)',
          border: '1px dashed rgba(148,163,184,0.35)',
          fontSize: '11px',
          color: '#94a3b8',
          wordBreak: 'break-all',
        },
        text: `实时导演切片 (${(promptSlice || '').length}/260字)：${promptSlice || '（空）'}`,
      })
    );
  }

  await render();
}
