/**
 * 金河宇宙 OS 7.6 · 手机设置页「本卡世界书联动」按需渲染器（纯 DOM，零 innerHTML）
 */

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'value') node.value = String(v);
    else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

export function mountPhoneWorldbookSettingsSection({ container, api, onToast = () => {} } = {}) {
  if (!container || typeof api?.phone?.getWorldbookSyncState !== 'function') return;
  const wbStatus = el('div', { className: 'jh-phone-row-sub', text: '正在读取当前角色卡绑定的世界书…' });
  const wbPills = el('div', { className: 'jh-gp-pills', style: 'margin:6px 0;' });
  const wbPickerWrap = el('div', { style: 'margin-top:6px;' });
  container.replaceChildren(wbStatus, wbPills, wbPickerWrap);

  let wbSearchTerm = '';
  const renderWbState = (data) => {
    if (!container.isConnected || !data) return;
    const cfg = data.config || { mode: 'auto', maxChars: 1800, selectedEntryKeys: [] };
    const prev = data.preview || { usedEntries: [], totalChars: 0, blockedCount: 0 };
    const booksTxt = (data.bookNames || []).length > 0 ? data.bookNames.join('、') : '未检测到绑定世界书';
    if (cfg.mode === 'off') {
      wbStatus.textContent = `已关闭世界书注入（0 额外 Token）｜当前卡绑定：${booksTxt}`;
    } else if (prev.usedEntries?.length > 0) {
      const names = prev.usedEntries.map((x) => `《${x.title}》`).join('、');
      wbStatus.textContent = `当前已载入 ${prev.usedEntries.length} 条：${names}（共 ${prev.totalChars} 字，已自动跳过 ${prev.blockedCount || 0} 条 MVU/规则防污染）`;
    } else {
      wbStatus.textContent = `世界书：${booksTxt}｜当前未选中可注入条目（可切换手动勾选或检查世界书绑定）`;
    }

    const modes = [
      { id: 'auto', label: '自动精选世界观(推荐)' },
      { id: 'custom', label: '手动勾选条目' },
      { id: 'off', label: '关闭注入' },
    ];
    wbPills.replaceChildren(...modes.map((m) =>
      el('button', {
        type: 'button',
        className: `jh-gp-pill${cfg.mode === m.id ? ' is-active' : ''}`,
        dataset: { phoneWbMode: m.id },
        text: m.label,
        onClick: async () => {
          const saved = await api.phone.saveWorldbookSyncConfig({ mode: m.id });
          if (saved?.ok) {
            onToast(`已切换手机世界书联动：${m.label}`, 'info');
            const fresh = await api.phone.getWorldbookSyncState();
            if (fresh?.ok) renderWbState(fresh.data);
          }
        },
      }),
    ));

    wbPickerWrap.replaceChildren();
    if (cfg.mode === 'custom') {
      const selectedSet = new Set(cfg.selectedEntryKeys || []);
      const searchInp = el('input', {
        type: 'text',
        className: 'jh-wx-input',
        value: wbSearchTerm,
        placeholder: '搜索世界书条目标题（已自动隐藏 MVU 规则条防污染）…',
        style: 'width:100%;margin-bottom:6px;',
        onInput: (ev) => {
          wbSearchTerm = String(ev.target.value || '').trim().toLowerCase();
          renderWbState(data);
        },
      });
      const listWrap = el('div', { style: 'max-height:170px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;' });
      const safeEntries = (data.entries || [])
        .filter((e) => !e.isRuleBlocked)
        .filter((e) => !wbSearchTerm || e.title.toLowerCase().includes(wbSearchTerm) || e.bookName.toLowerCase().includes(wbSearchTerm))
        .sort((a, b) => (selectedSet.has(b.entryKey) ? 1 : 0) - (selectedSet.has(a.entryKey) ? 1 : 0) || b.autoScore - a.autoScore)
        .slice(0, 60);
      for (const ent of safeEntries) {
        const checked = selectedSet.has(ent.entryKey);
        listWrap.appendChild(
          el('button', {
            type: 'button',
            className: 'jh-phone-list-row',
            style: `padding:6px 8px;text-align:left;${checked ? 'border-color:rgba(244,114,182,0.65);background:rgba(244,114,182,0.12);' : ''}`,
            onClick: async () => {
              if (selectedSet.has(ent.entryKey)) selectedSet.delete(ent.entryKey);
              else selectedSet.add(ent.entryKey);
              const saved = await api.phone.saveWorldbookSyncConfig({ mode: 'custom', selectedEntryKeys: [...selectedSet] });
              if (saved?.ok) {
                data.config = saved.data.config;
                data.preview = saved.data.preview;
                renderWbState(data);
              }
            },
          }, [
            el('div', { className: 'jh-phone-row-main' }, [
              el('strong', { text: `${checked ? '[已选] ' : ''}${ent.title}` }),
              el('span', { className: 'jh-phone-row-sub', text: `${ent.bookName} · ${ent.chars}字${ent.constant ? ' · 常驻' : ''}` }),
            ]),
          ]),
        );
      }
      if (safeEntries.length === 0) {
        listWrap.appendChild(el('div', { className: 'jh-phone-row-sub', text: '没有匹配的世界书条目' }));
      }
      wbPickerWrap.append(searchInp, listWrap);
    }
  };

  api.phone.getWorldbookSyncState().then((res) => {
    if (res?.ok) renderWbState(res.data);
    else wbStatus.textContent = '暂未读取到角色卡世界书（不影响默认使用）';
  }).catch(() => {
    wbStatus.textContent = '读取世界书失败（不影响默认使用）';
  });
}
