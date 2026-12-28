import {peopleManager} from './people_manager.js';
/**
 * 金河宇宙 OS 7.5 · 6.1 全量 MVU 变量安全编辑器（纯 DOM，零 innerHTML）
 *
 * 双端共用（九号随身机「调卡变量」App + 典藏馆「方言与改变量」）：
 * 1. 方言与世界：全局对白语言 + 完整 scene 全字段 + 七大方言解锁与收藏进度；
 * 2. 主角与资产：现金/体力/风声/黑市/背包 + 主角回乡档案 14 项 + 违禁品/租约/劫案 + 53 处物业产权；
 * 3. 人物全档（55+ 字段）：基础/单人方言/穿搭/名器(含词条、尺寸、今日计数)/宫腔受孕/发情体位/身材手感/四档开发史/日常作息 + 熟人名录一键拉回；
 * 4. 全量变量树（安全直改一切）+ 高级 JSON：递归展开当前楼层全部 stat_data 节点，按 Zod 类型生成防错控件并自动锁定底层对账区（phone_book 等），改完支持一键撤销！
 */

import {
  OFFICIAL_PURCHASABLE_PROPERTIES,
  formatYuanPrice,
} from '../core/county_purchasable_properties.js';
import { setBuildingOwnership } from '../core/county_interior_engine.js';
import {
  COUNTY_RETURN_PROFILE_FIELDS,
  UNLOCKED_DIALECT_KEYS,
  collectEditableMvuEntries,
} from '../core/county_var_guard.js';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'open') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
    } else if (k === 'dataset' && typeof v === 'object') {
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

const SINGLE_GIRL_DIALECTS = Object.freeze([
  { id: '', label: '默认（按角色原籍贯）' },
  { id: 'dongbei', label: '东北话' },
  { id: 'zhongyuan', label: '中原河南话' },
  { id: 'beijing', label: '京腔' },
  { id: 'sichuan', label: '川渝话' },
  { id: 'cantonese', label: '粤语' },
  { id: 'guangxi', label: '广西口音' },
  { id: 'mandarin', label: '普通话' },
]);

const MEIKI_PRESETS = Object.freeze([
  { name: '平月', grade: '凡品', tightness: 78, suction: 70 },
  { name: '浅湾', grade: '凡品', tightness: 80, suction: 72 },
  { name: '玉蚌含珠', grade: '良器', tightness: 85, suction: 78 },
  { name: '一线天白虎', grade: '名器', tightness: 90, suction: 82 },
  { name: '九曲吸魂螺', grade: '极品名器', tightness: 94, suction: 92 },
  { name: '电动缠肉蜜壶', grade: '传说绝器', tightness: 98, suction: 96 },
]);

let activeConsoleTab = 'scene'; // 'presets' | 'scene' | 'player' | 'girl' | 'tree' | 'json'
let selectedGirlId = '';
let selectedPropKey = OFFICIAL_PURCHASABLE_PROPERTIES[0]?.assetKey || 'booth';
let treeSearchQuery = '';
let treeShowReadonly = false;

function field(label, inputEl, fullWidth = false) {
  return el('label', { className: `jh-vc-field${fullWidth ? ' is-full' : ''}` }, [
    el('span', { text: label }),
    inputEl,
  ]);
}

function groupBox(title, children, defaultOpen = false) {
  return el('details', { className: 'jh-vc-group', open: defaultOpen }, [
    el('summary', { className: 'jh-vc-group-sum', text: title }),
    el('div', { className: 'jh-vc-grid' }, children),
  ]);
}

export function renderCountyControlConsole(container, { api, scopeKey = 'default', toast, onChanged, compact = false } = {}) {
  if (!container) return;
  const rerender = () => renderCountyControlConsole(container, { api, scopeKey, toast, onChanged, compact });
  container.textContent = '';

  const root = el('div', { className: `jh-var-console${compact ? ' is-compact' : ''}`, dataset: { countyVarConsole: '1' } });
  const snapRes = api?.countyControl?.getMvuSnapshot?.();
  const snap = snapRes?.ok ? snapRes.data : null;

  const binding = { scopeKey, writeRevision: snap?.writeRevision };
  const patch = async (data) => {
    const result = await api?.countyControl?.patchMvuVariables?.(data, binding);
    if (!result?.ok) toast?.(result?.error?.message || '修改未保存，请检查数值格式或刷新后重试。', 'error');
    return result;
  };

  const visibility = api?.countyControl?.getPresetVisibility?.();
  if (!visibility && activeConsoleTab === 'presets') activeConsoleTab = 'scene';

  const tabDefs = [
    ...(visibility ? [{ id: 'presets', label: api.people&&visibility.peopleVersion===1?'本档人物管理':`预设人物(${visibility.hidden.length}隐)` }] : []),
    { id: 'scene', label: '🗣️ 方言与世界' },
    { id: 'player', label: '👤 主角/档案/物业' },
    { id: 'girl', label: `💗 人物全档(${snap?.activeGirls?.length || 0})` },
    { id: 'tree', label: '🗂️ 全量变量树' },
    { id: 'json', label: '🧾 高级JSON' },
  ];

  root.appendChild(
    el('div', { className: 'jh-vc-topbar' }, [
      el('div', { className: 'jh-vc-tabs' }, tabDefs.map((t) =>
        el('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${activeConsoleTab === t.id ? ' jh-btn-primary' : ''}`,
          dataset: { vcTab: t.id },
          text: t.label,
          onClick: () => { activeConsoleTab = t.id; rerender(); },
        }),
      )),
      snap?.canUndo
        ? el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-warn',
            text: '↩ 撤销上次改动',
            onClick: async () => {
              const r = await api?.countyControl?.undoLastMvuPatch?.(binding);
              if (r?.ok) {
                toast?.('已撤销上一次变量修改并恢复原楼层数据', 'info');
                onChanged?.();
                rerender();
              } else {
                toast?.(r?.error?.message || '撤销失败', 'error');
              }
            },
          })
        : null,
    ]),
  );

  // === Tab 0：预设人物显隐 ===
  if (activeConsoleTab === 'presets' && visibility) {
    if(api.people&&visibility.peopleVersion===1){
      root.appendChild(peopleManager(api,()=>{onChanged?.();rerender();},toast,true));
      container.appendChild(root);
      return;
    }
    const hidden = new Set(visibility.hidden);
    const status = el('p', { className: 'jh-muted', role: 'status' });
    const list = el('div', { className: 'jh-vc-grid jh-vc-cast' });
    const refresh = () => {
      status.textContent = `当前存档 · 隐藏 ${hidden.size} / ${visibility.people.length} 人`;
      list.textContent = '';
      for (const person of visibility.people) {
        const off = hidden.has(person.id);
        list.appendChild(el('button', {
          type: 'button',
          className: `jh-btn jh-btn-sm${off ? ' jh-btn-warn' : ''}`,
          text: person.name + (off ? ' · 已隐藏' : ' · 可见'),
          title: off ? '点此恢复' : '点此隐藏',
          dataset: { presetId: person.id },
          'aria-pressed': String(off),
          onClick: () => { if (off) hidden.delete(person.id); else hidden.add(person.id); refresh(); },
        }));
      }
    };
    refresh();
    const save = el('button', {
      type: 'button', className: 'jh-btn jh-btn-primary', text: '保存本局名单',
      onClick: async () => {
        save.disabled = true;
        const result = await api.countyControl.setPresetVisibility({ stamp: visibility.stamp, hidden: [...hidden] });
        save.disabled = false;
        if (!result?.ok) { toast?.(result?.error?.message || '名单未保存', 'error'); return; }
        selectedGirlId = '';
        toast?.('名单已提交。重新打开地图或手机查看，下一回合按新名单选人。', 'info');
        onChanged?.();
        rerender();
      },
    });
    root.appendChild(el('section', { className: 'jh-card jh-vc-sec' }, [
      el('strong', { text: '本局出场名单' }), status,
      el('p', { className: 'jh-muted', text: '点击姓名切换，保存后仅当前聊天和分支生效。隐藏保留关系、资产与旧记录，恢复不会找回已删除的档案。' }),
      !visibility.linked && el('p', { className: 'jh-muted', text: '当前卡未声明人物联动。完整过滤请使用 6.2 版角色卡。' }),
      list,
      el('div', { className: 'jh-vc-tabs' }, [
        el('button', { type: 'button', className: 'jh-btn', text: '全部隐藏', onClick: () => { visibility.people.forEach((p) => hidden.add(p.id)); refresh(); } }),
        el('button', { type: 'button', className: 'jh-btn', text: '全部恢复', onClick: () => { hidden.clear(); refresh(); } }),
        save,
      ]),
    ]));
    container.appendChild(root);
    return;
  }

  // === Tab 1：方言、场景全字段与收藏进度 ===
  if (activeConsoleTab === 'scene') {
    const langRes = api?.countyControl?.getDialogueLanguage?.();
    const curLang = langRes?.ok ? langRes.data?.mode || 'bilingual' : 'bilingual';
    const langOptions = [
      { id: 'bilingual', icon: '🗣️', label: '方言＋普通话意译', hint: '保留地道方言原味，并附带普通话意译（推荐）' },
      { id: 'dialect', icon: '🔥', label: '纯方言原声', hint: '纯原汁原味本地方言对白，不加翻译' },
      { id: 'mandarin', icon: '📢', label: '纯普通话', hint: '全员自然流畅普通话交流' },
    ];

    root.appendChild(
      el('section', { className: 'jh-card jh-vc-sec', dataset: { vcSection: 'dialect' } }, [
        el('div', { className: 'jh-vc-head' }, [
          el('strong', { text: '🗣️ 全局对白与方言设置' }),
          el('span', { className: 'jh-vc-pill', text: langOptions.find((x) => x.id === curLang)?.label || curLang }),
        ]),
        el('div', { className: 'jh-vc-lang-row' }, langOptions.map((opt) =>
          el('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs jh-vc-lang-btn${curLang === opt.id ? ' jh-btn-primary is-active' : ''}`,
            dataset: { dialectMode: opt.id },
            text: `${opt.icon} ${opt.label}`,
            onClick: async () => {
              const res = await api?.countyControl?.setDialogueLanguage?.({ mode: opt.id });
              if (res?.ok) {
                toast?.(`已切换对白语言：${opt.label}（下轮对话即刻生效）`, 'info');
                onChanged?.();
                rerender();
              }
            },
          }),
        )),
        el('div', { className: 'jh-muted', text: `${langOptions.find((x) => x.id === curLang)?.hint || ''}；若需单独改某个小妹的口音，请切到「💗 人物全档」里修改单人方言覆写。` }),
      ]),
    );

    if (snap?.available) {
      const countyNameInp = el('input', { type: 'text', className: 'jh-input', value: snap.countyName || '金河县' });
      const dayInp = el('input', { type: 'number', className: 'jh-input', value: String(snap.day ?? 1), min: '1' });
      const dateInp = el('input', { type: 'text', className: 'jh-input', value: snap.date || '', placeholder: 'YYYY-MM-DD' });
      const timeInp = el('input', { type: 'text', className: 'jh-input', value: snap.timeText || '', placeholder: '如：周五 22:30' });
      const zoneInp = el('input', { type: 'text', className: 'jh-input', value: snap.zoneId || 'old', placeholder: 'old / new / river ...' });
      const locIdInp = el('input', { type: 'text', className: 'jh-input', value: snap.locationId || '', placeholder: 'night_market ...' });
      const locInp = el('input', { type: 'text', className: 'jh-input', value: snap.locationName || '', placeholder: '如：皇冠台球厅' });
      const spotInp = el('input', { type: 'text', className: 'jh-input', value: snap.spot || '', placeholder: '如：二楼磨砂玻璃包厢' });
      const spaceSel = el('select', { className: 'jh-select' }, [
        { v: 'L1', t: 'L1 · 公共显眼区' },
        { v: 'L2', t: 'L2 · 半封闭暧昧区' },
        { v: 'L3', t: 'L3 · 完全私密反锁区' },
      ].map((o) => el('option', { value: o.v, text: o.t, selected: snap.spaceLevel === o.v })));
      const modeSel = el('select', { className: 'jh-select' }, [
        { v: 'SFW', t: 'SFW · 日常暧昧推拉' },
        { v: 'NSFW', t: 'NSFW · 亲密解锁模式' },
      ].map((o) => el('option', { value: o.v, text: o.t, selected: snap.contentMode === o.v })));
      const lockChk = el('input', { type: 'checkbox', checked: Boolean(snap.encounterLock) });
      const participantsInp = el('input', { type: 'text', className: 'jh-input', value: (snap.modeParticipants || []).join('、'), placeholder: '逗号或顿号分隔' });
      const vibeInp = el('input', { type: 'text', className: 'jh-input', value: snap.vibeNote || '', placeholder: '当前灯光、音乐、氛围描述…' });

      root.appendChild(
        el('section', { className: 'jh-card jh-vc-sec', dataset: { vcSection: 'scene' } }, [
          el('div', { className: 'jh-vc-head' }, [
            el('strong', { text: '🎬 场景、空间等级与世界参数' }),
            el('span', { className: 'jh-muted', text: `第 ${snap.floorIndex} 楼 MVU` }),
          ]),
          el('div', { className: 'jh-vc-grid' }, [
            field('县城名称 (county_name)', countyNameInp),
            field('第几天 (day)', dayInp),
            field('日期 (date)', dateInp),
            field('当前时段 (time_slot)', timeInp),
            field('当前地点名 (location_name)', locInp),
            field('地点 ID (location_id)', locIdInp),
            field('片区 ID (zone_id)', zoneInp),
            field('空间等级 (L1/L2/L3)', spaceSel),
            field('内容模式 (SFW/NSFW)', modeSel),
            el('label', { className: 'jh-vc-field' }, [
              el('span', { text: '互动锁 (encounter_lock)' }),
              el('div', { className: 'jh-row-actions' }, [lockChk, el('span', { text: '锁定在场互动' })]),
            ]),
            field('具体角落 (spot)', spotInp, true),
            field('模式参与人 (mode_participants)', participantsInp, true),
            field('当前氛围 (vibe_note)', vibeInp, true),
          ]),
          el('div', { className: 'jh-row-actions' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '💾 保存场景变量',
              onClick: async () => {
                const dateVal = String(dateInp.value || '').trim();
                if (dateVal && !/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
                  toast?.('日期格式必须为 YYYY-MM-DD（例如 2026-05-01）', 'error');
                  return;
                }
                const res = await patch({
                  scenePatch: {
                    county_name: countyNameInp.value,
                    day: Number(dayInp.value),
                    date: dateVal,
                    time_slot: timeInp.value,
                    zone_id: zoneInp.value,
                    location_id: locIdInp.value,
                    location_name: locInp.value,
                    spot: spotInp.value,
                    space_level: spaceSel.value,
                    content_mode: modeSel.value,
                    encounter_lock: lockChk.checked,
                    mode_participants: String(participantsInp.value || '').split(/[、,，|/]+/).map((s) => s.trim()).filter(Boolean),
                    vibe_note: vibeInp.value,
                  },
                });
                if (res?.ok) {
                  toast?.('当前回答的场景设置已安全写入。', 'info');
                  onChanged?.();
                  rerender();
                }
              },
            }),
          ]),
        ]),
      );

      // 收藏与七大方言解锁进度
      const dlChecks = {};
      const unlocked = snap.unlockedDialects || {};
      const totalEncInp = el('input', { type: 'number', className: 'jh-input', value: String(snap.totalEncountered ?? 0), min: '0', max: '999' });
      const recentStylesInp = el('input', { type: 'text', className: 'jh-input', value: (snap.recentStyles || []).join('、'), placeholder: '顿号或逗号分隔' });
      root.appendChild(
        el('section', { className: 'jh-card jh-vc-sec', dataset: { vcSection: 'collection' } }, [
          el('strong', { text: '🏅 收藏进度与七大方言解锁 (collection)' }),
          el('div', { className: 'jh-row-actions', style: 'flex-wrap:wrap;gap:8px;margin:4px 0;' }, UNLOCKED_DIALECT_KEYS.map((d) => {
            const chk = el('input', { type: 'checkbox', checked: Boolean(unlocked[d.key]) });
            dlChecks[d.key] = chk;
            return el('label', { className: 'jh-row-actions', style: 'font-size:12px;' }, [chk, el('span', { text: d.label })]);
          })),
          el('div', { className: 'jh-vc-grid' }, [
            field('累计邂逅人数 (0–999)', totalEncInp),
            field('近期相处风格', recentStylesInp),
          ]),
          el('div', { className: 'jh-row-actions' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: '一键全解锁七大方言',
              onClick: () => { Object.values(dlChecks).forEach((c) => { c.checked = true; }); },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '💾 保存收藏进度',
              onClick: async () => {
                const unlocked_dialects = {};
                for (const d of UNLOCKED_DIALECT_KEYS) unlocked_dialects[d.key] = Boolean(dlChecks[d.key]?.checked);
                const res = await patch({
                  collectionPatch: {
                    unlocked_dialects,
                    total_encountered: Number(totalEncInp.value),
                    recent_styles: String(recentStylesInp.value || '').split(/[、,，|/]+/).map((s) => s.trim()).filter(Boolean),
                  },
                });
                if (res?.ok) {
                  toast?.('收藏与方言解锁进度已安全保存。', 'info');
                  onChanged?.();
                  rerender();
                }
              },
            }),
          ]),
        ]),
      );
    }
    container.appendChild(root);
    return;
  }

  if (!snap || !snap.available) {
    root.appendChild(
      el('section', { className: 'jh-card jh-vc-sec' }, [
        el('strong', { text: '未检测到当前楼层 MVU 变量' }),
        el('p', { className: 'jh-muted', text: '请等待当前回答的变量加载完成，再刷新工作台。不会修改其他回答或历史楼层。' }),
      ]),
    );
    container.appendChild(root);
    return;
  }

  // === Tab 2：主角属性、回乡档案 14 项、违禁品/租约/劫案与 53 处物业 ===
  if (activeConsoleTab === 'player') {
    const cashInp = el('input', { type: 'number', className: 'jh-input', value: String(snap.cash ?? 0), min: '0', step: '100' });
    const staminaInp = el('input', { type: 'number', className: 'jh-input', value: String(snap.stamina ?? 100), min: '0', max: '100' });
    const heatInp = el('input', { type: 'number', className: 'jh-input', value: String(snap.heatLevel ?? 0), min: '0', max: '5' });
    const repInp = el('input', { type: 'number', className: 'jh-input', value: String(snap.blackMarketRep ?? 0), min: '0', max: '100' });
    const itemsArea = el('textarea', {
      className: 'jh-input jh-vc-textarea',
      rows: '4',
      value: (snap.items || []).join('\n'),
      placeholder: '每行一件随身道具（如：华子半包 / 九号改装电驴钥匙 / 草莓味001）',
    });

    root.appendChild(
      el('section', { className: 'jh-card jh-vc-sec', dataset: { vcSection: 'player' } }, [
        el('strong', { text: '👤 主角资金、风声、黑市信誉与随身背包' }),
        el('div', { className: 'jh-vc-grid' }, [
          field('手头现金 (¥)', cashInp),
          field('精力腰力 (0–100)', staminaInp),
          field('通缉风声星级 (0–5)', heatInp),
          field('地下黑市信誉 (0–100)', repInp),
          field('随身道具清单（每行一条）', itemsArea, true),
        ]),
        el('div', { className: 'jh-row-actions' }, [
          el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '+¥1万', onClick: () => { cashInp.value = String((Number(cashInp.value) || 0) + 10000); } }),
          el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '+¥100万', onClick: () => { cashInp.value = String((Number(cashInp.value) || 0) + 1000000); } }),
          el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '+¥5000万', onClick: () => { cashInp.value = String((Number(cashInp.value) || 0) + 50000000); } }),
          el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '⚡ 满血清风声', onClick: () => { staminaInp.value = '100'; heatInp.value = '0'; } }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            dataset: { vcSavePlayer: '1' },
            text: '💾 保存主角与背包',
            onClick: async () => {
              const items = String(itemsArea.value || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
              const res = await patch({
                playerPatch: {
                  cash: Number(cashInp.value),
                  stamina: Number(staminaInp.value),
                  heat_level: Number(heatInp.value),
                  black_market_rep: Number(repInp.value),
                  items,
                },
              });
              if (res?.ok) {
                toast?.('主角属性和背包修改已安全保存。', 'info');
                onChanged?.();
                rerender();
              }
            },
          }),
        ]),
      ]),
    );

    // 主角回乡档案 14 项（return_profile）
    const rp = snap.returnProfile || {};
    const rpInputs = {};
    const rpFields = COUNTY_RETURN_PROFILE_FIELDS.map((f) => {
      const inp = el('input', {
        type: 'text',
        className: 'jh-input',
        value: String(rp[f.key] || ''),
        maxlength: String(f.limit),
        placeholder: `最多 ${f.limit} 字`,
      });
      rpInputs[f.key] = inp;
      return field(`${f.label} (${f.key})`, inp, f.limit >= 90);
    });
    root.appendChild(
      el('section', { className: 'jh-card jh-vc-sec', dataset: { vcSection: 'return_profile' } }, [
        groupBox('🪪 主角回乡个人档案（14 项全字段，按 Zod 上限自动防超长）', [
          ...rpFields,
          el('div', { className: 'jh-row-actions jh-vc-field is-full' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '💾 保存主角回乡档案',
              onClick: async () => {
                const returnProfilePatch = {};
                for (const f of COUNTY_RETURN_PROFILE_FIELDS) returnProfilePatch[f.key] = rpInputs[f.key].value;
                const res = await patch({ returnProfilePatch });
                if (res?.ok) {
                  toast?.('主角回乡档案（14 项）已安全保存。', 'info');
                  onChanged?.();
                  rerender();
                }
              },
            }),
          ]),
        ], false),
      ]),
    );

    // 违禁品、租约与劫案
    const cbLines = (snap.contraband || []).map((c) => `${c.name || ''} | ${c.qty ?? 1} | ${c.risk ?? 1} | ${c.value ?? 0}`).join('\n');
    const cbArea = el('textarea', {
      className: 'jh-input jh-vc-textarea',
      rows: '3',
      value: cbLines,
      placeholder: '每行一条：名称 | 数量 | 风险(0-5) | 估价(元)\n例如：走私洋酒 | 3 | 2 | 1800',
    });
    const curAssets = snap.assets || {};
    const leasePropInp = el('input', { type: 'text', className: 'jh-input', value: String(curAssets.property || ''), placeholder: '如：桥北合租两居' });
    const leaseRentInp = el('input', { type: 'number', className: 'jh-input', value: String(curAssets.monthly_cost ?? 0), min: '0' });
    const leaseOccInp = el('input', { type: 'text', className: 'jh-input', value: (curAssets.occupants || []).join('、'), placeholder: '同住人物，顿号分隔' });
    const curHeist = snap.activeHeist || null;
    const heistKindInp = el('input', { type: 'text', className: 'jh-input', value: String(curHeist?.kind || ''), placeholder: '留空表示无进行中行动' });
    const heistTargetInp = el('input', { type: 'text', className: 'jh-input', value: String(curHeist?.target || '') });
    const heistStageSel = el('select', { className: 'jh-select' }, [
      { v: '', t: '无进行中劫案' },
      { v: 'scout', t: 'scout · 踩点侦查' },
      { v: 'prepare', t: 'prepare · 筹备器械' },
      { v: 'hit', t: 'hit · 正在动手' },
      { v: 'escape', t: 'escape · 撤离销赃' },
      { v: 'done', t: 'done · 已完结' },
    ].map((o) => el('option', { value: o.v, text: o.t, selected: (curHeist?.stage || '') === o.v })));
    const heistNoteInp = el('input', { type: 'text', className: 'jh-input', value: String(curHeist?.note || '') });

    root.appendChild(
      el('section', { className: 'jh-card jh-vc-sec', dataset: { vcSection: 'underworld_assets' } }, [
        groupBox('🕶 违禁品清单、当前租约与高危劫案进度', [
          field('违禁品清单（名称 | 数量 | 风险0-5 | 估价）', cbArea, true),
          field('当前租约物业 (assets.property)', leasePropInp),
          field('月租 (monthly_cost)', leaseRentInp),
          field('同住人 (occupants)', leaseOccInp, true),
          field('高危行动类型 (heist.kind)', heistKindInp),
          field('劫案阶段 (heist.stage)', heistStageSel),
          field('劫案目标 (heist.target)', heistTargetInp),
          field('劫案备注 (heist.note)', heistNoteInp),
          el('div', { className: 'jh-row-actions jh-vc-field is-full' }, [
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: '清空进行中劫案',
              onClick: async () => {
                const res = await patch({ heistPatch: null });
                if (res?.ok) {
                  toast?.('已清空当前劫案进度', 'info');
                  onChanged?.();
                  rerender();
                }
              },
            }),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '💾 保存违禁品/租约/劫案',
              onClick: async () => {
                const contrabandPatch = String(cbArea.value || '')
                  .split(/\r?\n/)
                  .map((line) => line.trim())
                  .filter(Boolean)
                  .map((line, i) => {
                    const parts = line.split(/[|｜]/).map((s) => s.trim());
                    return {
                      id: `cb_${i + 1}`,
                      name: parts[0] || '',
                      qty: Number(parts[1]) || 1,
                      risk: Number(parts[2]) || 1,
                      value: Number(parts[3]) || 0,
                    };
                  })
                  .filter((x) => x.name);
                const heistPatch = heistStageSel.value
                  ? { kind: heistKindInp.value, stage: heistStageSel.value, target: heistTargetInp.value, note: heistNoteInp.value }
                  : null;
                const assetsPatch = (leasePropInp.value.trim() || Number(leaseRentInp.value) > 0 || leaseOccInp.value.trim())
                  ? {
                      property: leasePropInp.value,
                      monthly_cost: Number(leaseRentInp.value),
                      occupants: String(leaseOccInp.value || '').split(/[、,，|/]+/).map((s) => s.trim()).filter(Boolean),
                    }
                  : null;
                const res = await patch({ contrabandPatch, heistPatch, assetsPatch });
                if (res?.ok) {
                  toast?.('违禁品、租约与劫案进度已安全保存。', 'info');
                  onChanged?.();
                  rerender();
                }
              },
            }),
          ]),
        ], false),
      ]),
    );

    const ownedProps = snap.properties || {};
    const propSel = el('select', { className: 'jh-select', onChange: () => { selectedPropKey = propSel.value; rerender(); } },
      OFFICIAL_PURCHASABLE_PROPERTIES.map((p) =>
        el('option', {
          value: p.assetKey,
          text: `${ownedProps[p.assetKey] ? '👑 已拥 · ' : ''}${p.propertyName}（${formatYuanPrice(p.price)}）`,
          selected: p.assetKey === selectedPropKey,
        }),
      ),
    );
    const curProp = OFFICIAL_PURCHASABLE_PROPERTIES.find((p) => p.assetKey === selectedPropKey) || OFFICIAL_PURCHASABLE_PROPERTIES[0];
    const curOwned = Boolean(ownedProps[curProp.assetKey]);

    root.appendChild(
      el('section', { className: 'jh-card jh-vc-sec', dataset: { vcSection: 'property' } }, [
        el('div', { className: 'jh-vc-head' }, [
          el('strong', { text: '🏢 53 处官方物业产权管理' }),
          el('span', { className: 'jh-muted', text: `已登记 ${Object.keys(ownedProps).length} / 53 处` }),
        ]),
        propSel,
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs ${curOwned ? 'jh-btn-warn' : 'jh-btn-primary'}`,
            text: curOwned ? `🗑 撤销「${curProp.propertyName}」产权` : `👑 授予「${curProp.propertyName}」产权`,
            onClick: async () => {
              const nextOwned = !curOwned;
              const res = await patch({
                propertyPatch: { assetKey: curProp.assetKey, propertyName: curProp.propertyName, price: curProp.price, owned: nextOwned },
              });
              if (res?.ok) {
                setBuildingOwnership(scopeKey, curProp.id, { owned: nextOwned, ownedMode: nextOwned ? 'buy' : '' });
                toast?.(nextOwned ? `已登记「${curProp.propertyName}」并解锁大世界 90° 改造！` : `已撤销「${curProp.propertyName}」产权`, 'info');
                onChanged?.();
                rerender();
              }
            },
          }),
        ]),
      ]),
    );
    container.appendChild(root);
    return;
  }

  // === Tab 3：人物全量精修（55+ 字段全覆盖） ===
  if (activeConsoleTab === 'girl') {
    const girls = Array.isArray(snap.activeGirls) ? snap.activeGirls : [];
    const roster = Array.isArray(snap.rosterGirls) ? snap.rosterGirls : [];

    if (roster.length > 0) {
      const pullSel = el('select', { className: 'jh-select' }, roster.map((r) =>
        el('option', { value: r.id, text: `${r.name}（好感 ${r.affinity} · 上次在 ${r.lastLocation || '县城'}）` }),
      ));
      root.appendChild(
        el('section', { className: 'jh-card jh-vc-sec' }, [
          el('strong', { text: '📲 把熟人名录中的角色拉回当前场景' }),
          el('div', { className: 'jh-row-actions' }, [
            pullSel,
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '✨ 设为在场并编辑',
              onClick: async () => {
                const rid = pullSel.value;
                const res = await patch({ pullRosterId: rid });
                if (res?.ok) {
                  selectedGirlId = rid;
                  toast?.('已将该熟人拉回在场名单，现在可直接精修她的全量档案！', 'info');
                  onChanged?.();
                  rerender();
                }
              },
            }),
          ]),
        ]),
      );
    }

    if (girls.length === 0) {
      root.appendChild(el('div', { className: 'jh-card jh-vc-sec jh-muted', text: '当前楼层 active_girls 为空，等人物登场或从上方熟人名录拉入即可编辑全量 55+ 字段。' }));
      container.appendChild(root);
      return;
    }

    if (!girls.some((x) => x.id === selectedGirlId)) selectedGirlId = girls[0].id;
    const g = girls.find((x) => x.id === selectedGirlId) || girls[0];
    const girlSel = el('select', { className: 'jh-select', onChange: () => { selectedGirlId = girlSel.value; rerender(); } },
      girls.map((item) => el('option', { value: item.id, text: `${item.present ? '● 在场 ' : '○ 离场 '}${item.name}（好感${item.affinity} / 开发${item.devDegree}%）`, selected: item.id === g.id })),
    );

    const presentChk = el('input', { type: 'checkbox', checked: g.present });
    const nameInp = el('input', { type: 'text', className: 'jh-input', value: g.name });
    const affInp = el('input', { type: 'number', className: 'jh-input', value: String(g.affinity), min: '0', max: '100' });
    const dialectSel = el('select', { className: 'jh-select' }, SINGLE_GIRL_DIALECTS.map((d) =>
      el('option', { value: d.id, text: d.label, selected: (g.dialectOverride || '') === d.id }),
    ));
    const hometownInp = el('input', { type: 'text', className: 'jh-input', value: g.hometown });
    const archInp = el('input', { type: 'text', className: 'jh-input', value: g.archetype });
    const interactInp = el('input', { type: 'text', className: 'jh-input', value: g.interactionStyle });
    const contrastInp = el('input', { type: 'text', className: 'jh-input', value: g.personalityContrast });
    const innerVoiceInp = el('input', { type: 'text', className: 'jh-input', value: g.innerVoice });

    const styleNameInp = el('input', { type: 'text', className: 'jh-input', value: g.styleName });
    const outerWearInp = el('input', { type: 'text', className: 'jh-input', value: g.outerWear });
    const innerSecretInp = el('input', { type: 'text', className: 'jh-input', value: g.innerSecret });
    const stripStageInp = el('input', { type: 'text', className: 'jh-input', value: g.stripStage });

    const mkNameInp = el('input', { type: 'text', className: 'jh-input', value: g.meikiName });
    const mkGradeSel = el('select', { className: 'jh-select' }, ['未鉴定', '凡品', '良器', '名器', '极品名器', '传说绝器'].map((lv) =>
      el('option', { value: lv, text: lv, selected: g.meikiGrade === lv }),
    ));
    const devInp = el('input', { type: 'number', className: 'jh-input', value: String(g.devDegree), min: '0', max: '100' });
    const tightInp = el('input', { type: 'number', className: 'jh-input', value: String(g.tightness), min: '0', max: '100' });
    const suctInp = el('input', { type: 'number', className: 'jh-input', value: String(g.suction), min: '0', max: '100' });
    const wetInp = el('input', { type: 'number', className: 'jh-input', value: String(g.wetness), min: '0', max: '100' });
    const orgInp = el('input', { type: 'number', className: 'jh-input', value: String(g.orgasmCount), min: '0', max: '9999' });
    const creamInp = el('input', { type: 'number', className: 'jh-input', value: String(g.creampieCount), min: '0', max: '9999' });
    const todayOrgInp = el('input', { type: 'number', className: 'jh-input', value: String(g.todayOrgasmCount ?? 0), min: '0', max: '999' });
    const todayCreamInp = el('input', { type: 'number', className: 'jh-input', value: String(g.todayCreampieCount ?? 0), min: '0', max: '999' });
    const perkTagsInp = el('input', { type: 'text', className: 'jh-input', value: (g.perkTags || []).join('、'), placeholder: '顿号或逗号分隔，如：冠沟死锁、温度滚烫' });
    const maxSizeInp = el('input', { type: 'text', className: 'jh-input', value: g.maxInsertSize || '' });
    const outerShapeInp = el('input', { type: 'text', className: 'jh-input', value: g.outerShape });
    const innerTexInp = el('input', { type: 'text', className: 'jh-input', value: g.innerTexture });
    const cervixInp = el('input', { type: 'text', className: 'jh-input', value: g.cervixTrait });
    const reflexInp = el('input', { type: 'text', className: 'jh-input', value: g.climaxReflex });

    const cycSel = el('select', { className: 'jh-select' }, ['安全期', '排卵易孕期', '排卵日高危', '经期', '孕早期', '孕中期'].map((st) =>
      el('option', { value: st, text: st, selected: g.cycleStage === st }),
    ));
    const semInp = el('input', { type: 'number', className: 'jh-input', value: String(g.semenVolume), min: '0', max: '500' });
    const fillInp = el('input', { type: 'number', className: 'jh-input', value: String(g.fillRate), min: '0', max: '100' });
    const conInp = el('input', { type: 'number', className: 'jh-input', value: String(g.conceptionChance), min: '0', max: '100' });
    const pregSel = el('select', { className: 'jh-select' }, ['未受孕', '精卵结合观察中', '疑似着床', '已确认怀孕'].map((st) =>
      el('option', { value: st, text: st, selected: g.pregnancyState === st }),
    ));
    const wombTempInp = el('input', { type: 'text', className: 'jh-input', value: g.wombTemp });
    const wombReactInp = el('input', { type: 'text', className: 'jh-input', value: g.wombReact });

    const aroInp = el('input', { type: 'number', className: 'jh-input', value: String(g.arousal), min: '0', max: '100' });
    const shameInp = el('input', { type: 'number', className: 'jh-input', value: String(g.shame), min: '0', max: '100' });
    const xpInp = el('input', { type: 'text', className: 'jh-input', value: g.fetishXp });
    const postureInp = el('input', { type: 'text', className: 'jh-input', value: g.posture });
    const curReactInp = el('input', { type: 'text', className: 'jh-input', value: g.currentReact });

    const figSumInp = el('input', { type: 'text', className: 'jh-input', value: g.figureSummary });
    const figDetailInp = el('input', { type: 'text', className: 'jh-input', value: g.figure || '' });
    const tattooInp = el('input', { type: 'text', className: 'jh-input', value: g.tattooPiercing });
    const sexExpInp = el('input', { type: 'text', className: 'jh-input', value: g.sexExp });
    const expSumInp = el('input', { type: 'text', className: 'jh-input', value: g.experienceSummary || '' });
    const sensProfInp = el('input', { type: 'text', className: 'jh-input', value: g.sensitivityProfile || '' });
    const fertInp = el('input', { type: 'text', className: 'jh-input', value: g.fertilityState || '' });
    const shBasicInp = el('input', { type: 'text', className: 'jh-input', value: g.sexualHistory?.basic || '' });
    const shAdvInp = el('input', { type: 'text', className: 'jh-input', value: g.sexualHistory?.advanced || '' });
    const shExtInp = el('input', { type: 'text', className: 'jh-input', value: g.sexualHistory?.extreme || '' });
    const shSpecInp = el('input', { type: 'text', className: 'jh-input', value: g.sexualHistory?.special || '' });
    const dateCntInp = el('input', { type: 'number', className: 'jh-input', value: String(g.datingCount), min: '0' });
    const partCntInp = el('input', { type: 'number', className: 'jh-input', value: String(g.partnerCount), min: '0' });
    const spouseInp = el('input', { type: 'text', className: 'jh-input', value: g.spouseOrPartner });
    const debtInp = el('input', { type: 'text', className: 'jh-input', value: g.debtStatus });
    const workInp = el('input', { type: 'text', className: 'jh-input', value: g.work });
    const incInp = el('input', { type: 'text', className: 'jh-input', value: g.income });
    const routineInp = el('input', { type: 'text', className: 'jh-input', value: g.routine || '' });
    const availInp = el('input', { type: 'text', className: 'jh-input', value: g.availability || '' });
    const locGirlInp = el('input', { type: 'text', className: 'jh-input', value: g.location });

    const girlSec = el('section', { className: 'jh-card jh-vc-sec', dataset: { vcSection: 'girl' } }, [
      el('div', { className: 'jh-vc-head' }, [
        el('strong', { text: `💗 「${g.name}」全量档案精修（55+ 字段）` }),
        el('label', { className: 'jh-row-actions' }, [presentChk, el('span', { text: '在场' })]),
      ]),
      girlSel,
      groupBox('① 基础情感、姓名、单人方言与心声', [
        field('姓名 (name)', nameInp),
        field('好感度 (0–100)', affInp),
        field('单人方言覆写', dialectSel),
        field('籍贯 (hometown)', hometownInp),
        field('职业流派 (archetype)', archInp),
        field('互动风格 (interaction_style)', interactInp),
        field('床笫反差面', contrastInp, true),
        field('此刻方言心声 (inner_voice)', innerVoiceInp, true),
      ], true),
      groupBox('② 双层擦边穿搭与剥离状态 (outfit)', [
        field('穿搭流派', styleNameInp),
        field('当前剥离阶段 (strip_stage)', stripStageInp),
        field('外层穿搭 (outer_wear)', outerWearInp, true),
        field('衣下私密心机 (inner_secret)', innerSecretInp, true),
      ], false),
      groupBox('③ 名器全属性、被动词条与次数统计 (meiki)', [
        field('名器称号', mkNameInp),
        field('名器品阶', mkGradeSel),
        field('开发度 (0–100%)', devInp),
        field('紧致度 (0–100)', tightInp),
        field('吸附缠绕 (0–100)', suctInp),
        field('湿润泛滥 (0–100)', wetInp),
        field('累计高潮次数', orgInp),
        field('累计内射次数', creamInp),
        field('今日高潮次数', todayOrgInp),
        field('今日内射次数', todayCreamInp),
        field('被动词条 (perk_tags)', perkTagsInp, true),
        field('最大插入尺寸 (max_insert_size)', maxSizeInp, true),
        field('外鲍形态 (outer_shape)', outerShapeInp, true),
        field('内壁纹理 (inner_texture)', innerTexInp, true),
        field('宫口特性 (cervix_trait)', cervixInp, true),
        field('高潮痉挛机制 (climax_reflex)', reflexInp, true),
      ], false),
      groupBox('④ 宫腔精液、周期与受孕状态 (womb)', [
        field('生理周期 (cycle_stage)', cycSel),
        field('受孕状态 (pregnancy_state)', pregSel),
        field('宫腔精液留存 (ml)', semInp),
        field('宫腔灌满度 (%)', fillInp),
        field('受孕概率 (%)', conInp),
        field('宫温与宫口 (womb_temp)', wombTempInp),
        field('小腹实时体感 (womb_react)', wombReactInp, true),
      ], true),
      groupBox('⑤ 发情羞耻、专属 XP 与实时体位 (body_status)', [
        field('发情/情欲 (0–100)', aroInp),
        field('羞耻/刺激 (0–100)', shameInp),
        field('专属 XP (fetish_xp)', xpInp, true),
        field('当前体位 (posture)', postureInp, true),
        field('实时生理反应', curReactInp, true),
      ], false),
      groupBox('⑥ 身材手感、敏感体质、四档开发史与日常', [
        field('身高体重罩杯简表', figSumInp, true),
        field('身材胸型肉感详描 (figure)', figDetailInp, true),
        field('纹身穿环细节', tattooInp, true),
        field('稳定敏感体质 (sensitivity_profile)', sensProfInp, true),
        field('过往性经验概述 (sex_exp)', sexExpInp, true),
        field('过往经验概况 (experience_summary)', expSumInp, true),
        field('生育/避孕状态 (fertility_state)', fertInp, true),
        field('开发史·基础 (basic)', shBasicInp, true),
        field('开发史·进阶 (advanced)', shAdvInp, true),
        field('开发史·极限 (extreme)', shExtInp, true),
        field('开发史·特殊 (special)', shSpecInp, true),
        field('恋爱次数', dateCntInp),
        field('伴侣人数', partCntInp),
        field('配偶/现任', spouseInp),
        field('欠债/缺钱处境', debtInp),
        field('工作排班', workInp),
        field('收入周期', incInp),
        field('日常作息 (routine)', routineInp, true),
        field('可约状态 (availability)', availInp, true),
        field('常在地点', locGirlInp, true),
      ], false),
      el('div', { className: 'jh-row-actions' }, [
        ...MEIKI_PRESETS.slice(3).map((mp) =>
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: `🌸 套用「${mp.name}」`,
            onClick: () => {
              mkNameInp.value = mp.name;
              mkGradeSel.value = mp.grade;
              tightInp.value = String(mp.tightness);
              suctInp.value = String(mp.suction);
            },
          }),
        ),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '🛁 一键清空精液',
          onClick: () => { semInp.value = '0'; fillInp.value = '0'; conInp.value = '0'; },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-primary',
          dataset: { vcSaveGirl: '1' },
          text: `💾 保存「${g.name}」全部变量`,
          onClick: async () => {
            const res = await patch({
              girlPatch: {
                id: g.id,
                name: nameInp.value,
                present: presentChk.checked,
                affinity: Number(affInp.value),
                dialectOverride: dialectSel.value,
                hometown: hometownInp.value,
                archetype: archInp.value,
                interactionStyle: interactInp.value,
                personalityContrast: contrastInp.value,
                innerVoice: innerVoiceInp.value,
                styleName: styleNameInp.value,
                outerWear: outerWearInp.value,
                innerSecret: innerSecretInp.value,
                stripStage: stripStageInp.value,
                meikiName: mkNameInp.value,
                meikiGrade: mkGradeSel.value,
                devDegree: Number(devInp.value),
                tightness: Number(tightInp.value),
                suction: Number(suctInp.value),
                wetness: Number(wetInp.value),
                orgasmCount: Number(orgInp.value),
                creampieCount: Number(creamInp.value),
                todayOrgasmCount: Number(todayOrgInp.value),
                todayCreampieCount: Number(todayCreamInp.value),
                perkTags: String(perkTagsInp.value || '').split(/[、,，|/]+/).map((s) => s.trim()).filter(Boolean),
                maxInsertSize: maxSizeInp.value,
                outerShape: outerShapeInp.value,
                innerTexture: innerTexInp.value,
                cervixTrait: cervixInp.value,
                climaxReflex: reflexInp.value,
                cycleStage: cycSel.value,
                pregnancyState: pregSel.value,
                semenVolume: Number(semInp.value),
                fillRate: Number(fillInp.value),
                conceptionChance: Number(conInp.value),
                wombTemp: wombTempInp.value,
                wombReact: wombReactInp.value,
                arousal: Number(aroInp.value),
                shame: Number(shameInp.value),
                fetishXp: xpInp.value,
                posture: postureInp.value,
                currentReact: curReactInp.value,
                figureSummary: figSumInp.value,
                figure: figDetailInp.value,
                tattooPiercing: tattooInp.value,
                sexExp: sexExpInp.value,
                experienceSummary: expSumInp.value,
                sensitivityProfile: sensProfInp.value,
                fertilityState: fertInp.value,
                sexualHistory: {
                  basic: shBasicInp.value,
                  advanced: shAdvInp.value,
                  extreme: shExtInp.value,
                  special: shSpecInp.value,
                },
                datingCount: Number(dateCntInp.value),
                partnerCount: Number(partCntInp.value),
                spouseOrPartner: spouseInp.value,
                debtStatus: debtInp.value,
                work: workInp.value,
                income: incInp.value,
                routine: routineInp.value,
                availability: availInp.value,
                location: locGirlInp.value,
              },
            });
            if (res?.ok) {
              toast?.(`已将「${g.name}」的档案修改安全写入（第 ${snap.floorIndex} 楼）。`, 'info');
              onChanged?.();
              rerender();
            }
          },
        }),
      ]),
    ]);
    root.appendChild(girlSec);
    container.appendChild(root);
    return;
  }

  // === Tab 4：🗂️ 全量变量树（安全直改所有字段，按类型防错，自动锁定只读系统对账区） ===
  if (activeConsoleTab === 'tree') {
    const allEntries = collectEditableMvuEntries(snap.rawStatData || {});
    const dirtyMap = new Map(); // pathStr -> { path, type, value }
    const saveBarBtn = el('button', {
      type: 'button',
      className: 'jh-btn jh-btn-xs jh-btn-primary',
      disabled: true,
      dataset: { vcSaveTree: '1' },
      text: '💾 保存修改 (0 项)',
      onClick: async () => {
        if (dirtyMap.size === 0) return;
        const patches = [...dirtyMap.values()];
        const res = await patch({ safePathsPatch: patches });
        if (res?.ok) {
          toast?.(`已通过安全校验并写入 ${patches.length} 项变量（随时可点「↩ 撤销」）`, 'info');
          onChanged?.();
          rerender();
        }
      },
    });
    const syncSaveBtn = () => {
      saveBarBtn.disabled = dirtyMap.size === 0;
      saveBarBtn.textContent = `💾 校验并安全保存 (${dirtyMap.size} 项修改)`;
    };

    const searchInp = el('input', {
      type: 'search',
      className: 'jh-input',
      value: treeSearchQuery,
      placeholder: '🔎 搜索任意变量（支持中文如：现金/好感/宫腔/丝袜/回乡，或英文键名）…',
    });
    const listWrap = el('div', { className: 'jh-vc-tree-list', style: 'display:flex;flex-direction:column;gap:8px;' });

    const renderTreeList = () => {
      listWrap.textContent = '';
      const q = String(treeSearchQuery || '').trim().toLowerCase();
      const filtered = allEntries.filter((entry) => {
        if (entry.readOnly && !treeShowReadonly) return false;
        if (!q) return true;
        const valText = Array.isArray(entry.value) ? entry.value.join(' ') : String(entry.value ?? '');
        return `${entry.section} ${entry.label} ${entry.pathStr} ${valText}`.toLowerCase().includes(q);
      });

      if (filtered.length === 0) {
        listWrap.appendChild(el('div', { className: 'jh-muted', text: '没有匹配到符合该关键词的变量字段。' }));
        return;
      }

      const bySection = new Map();
      for (const entry of filtered) {
        if (!bySection.has(entry.section)) bySection.set(entry.section, []);
        bySection.get(entry.section).push(entry);
      }

      let secIdx = 0;
      for (const [secTitle, items] of bySection.entries()) {
        const rows = items.map((entry) => {
          if (entry.readOnly) {
            return el('div', { className: 'jh-vc-field is-full', style: 'opacity:0.68;' }, [
              el('span', { text: `🔒 ${entry.label}` }),
              el('div', { className: 'jh-muted', text: entry.reason }),
            ]);
          }
          const curVal = dirtyMap.has(entry.pathStr) ? dirtyMap.get(entry.pathStr).value : entry.value;
          const markDirty = (val) => {
            dirtyMap.set(entry.pathStr, { path: entry.path, type: entry.type, value: val });
            syncSaveBtn();
          };

          let ctrl;
          if (entry.enumOptions) {
            ctrl = el('select', {
              className: 'jh-select',
              onChange: (e) => markDirty(e.target.value),
            }, entry.enumOptions.map((opt) => el('option', { value: opt, text: opt, selected: String(curVal) === opt })));
          } else if (entry.type === 'boolean') {
            const chk = el('input', {
              type: 'checkbox',
              checked: Boolean(curVal),
              onChange: (e) => markDirty(Boolean(e.target.checked)),
            });
            ctrl = el('div', { className: 'jh-row-actions' }, [chk, el('span', { text: Boolean(curVal) ? '开启 (true)' : '关闭 (false)' })]);
          } else if (entry.type === 'number') {
            ctrl = el('input', {
              type: 'number',
              className: 'jh-input',
              value: String(curVal ?? 0),
              min: entry.min !== undefined ? String(entry.min) : undefined,
              max: entry.max !== undefined ? String(entry.max) : undefined,
              onInput: (e) => markDirty(e.target.value),
            });
          } else if (entry.type === 'string_array') {
            ctrl = el('textarea', {
              className: 'jh-input jh-vc-textarea',
              rows: '2',
              value: Array.isArray(curVal) ? curVal.join('\n') : String(curVal || ''),
              placeholder: '每行一条（自动按数组安全写回）',
              onInput: (e) => markDirty(e.target.value),
            });
          } else {
            ctrl = el('input', {
              type: 'text',
              className: 'jh-input',
              value: String(curVal ?? ''),
              onInput: (e) => markDirty(e.target.value),
            });
          }

          const hintRange = entry.min !== undefined && entry.max !== undefined ? ` [${entry.min}–${entry.max}]` : '';
          return field(`${entry.label}${hintRange} · ${entry.pathStr}`, ctrl, entry.type !== 'number' && entry.type !== 'boolean');
        });

        listWrap.appendChild(groupBox(`${secTitle}（${items.length} 项）`, rows, Boolean(q) || secIdx < 2));
        secIdx += 1;
      }
    };

    searchInp.addEventListener('input', () => {
      treeSearchQuery = searchInp.value;
      renderTreeList();
    });
    renderTreeList();

    const editableCount = allEntries.filter((e) => !e.readOnly).length;
    const lockedCount = allEntries.length - editableCount;

    root.appendChild(
      el('section', { className: 'jh-card jh-vc-sec', dataset: { vcSection: 'tree' } }, [
        el('div', { className: 'jh-vc-head' }, [
          el('strong', { text: `🗂️ 全量变量安全树（共 ${editableCount} 项可改 / ${lockedCount} 项防崩锁定）` }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: treeShowReadonly ? '隐藏只读区' : `查看锁定区(${lockedCount})`,
            onClick: () => { treeShowReadonly = !treeShowReadonly; renderTreeList(); },
          }),
        ]),
        el('div', { className: 'jh-muted', text: '自动读取当前楼层全部 stat_data 变量，严格按原类型与 6.2 Zod 范围校验写入；底层手机账本与收据已自动锁定，绝不会把存档改坏。' }),
        searchInp,
        el('div', { className: 'jh-row-actions' }, [saveBarBtn]),
        listWrap,
        el('div', { className: 'jh-row-actions', style: 'margin-top:8px;' }, [saveBarBtn.cloneNode ? el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-primary',
          text: '💾 校验并安全保存全部修改',
          onClick: () => saveBarBtn.click(),
        }) : null]),
      ]),
    );
    container.appendChild(root);
    return;
  }

  // === Tab 5：🧾 高级 stat_data JSON 源码精修（带系统内核只读保护） ===
  const rawJsonText = JSON.stringify(snap.rawStatData || {}, null, 2);
  const jsonArea = el('textarea', {
    className: 'jh-input jh-vc-json',
    rows: compact ? '12' : '18',
    value: rawJsonText,
    spellcheck: 'false',
  });
  const filterInp = el('input', {
    type: 'search',
    className: 'jh-input',
    placeholder: '🔎 搜索字段名或数值（回车跳到匹配行）…',
    onKeydown: (e) => {
      if (e.key === 'Enter' && filterInp.value.trim()) {
        const idx = jsonArea.value.toLowerCase().indexOf(filterInp.value.trim().toLowerCase());
        if (idx >= 0) {
          jsonArea.focus();
          jsonArea.setSelectionRange(idx, idx + filterInp.value.trim().length);
        } else {
          toast?.('未在当前 stat_data 中找到该关键词', 'info');
        }
      }
    },
  });

  root.appendChild(
    el('section', { className: 'jh-card jh-vc-sec', dataset: { vcSection: 'json' } }, [
      el('div', { className: 'jh-vc-head' }, [
        el('strong', { text: `🧾 高级 stat_data JSON 源码（第 ${snap.floorIndex} 楼）` }),
        el('span', { className: 'jh-muted', text: `${rawJsonText.length} 字符` }),
      ]),
      el('div', { className: 'jh-muted', text: '建议优先使用「🗂️ 全量变量树」防错编辑。高级 JSON 写入前会自动校验合法性并保留底层手机账本（phone_book）防改崩，改错可随时点右上角「↩ 撤销」。' }),
      filterInp,
      jsonArea,
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '📋 复制 JSON 备份',
          onClick: () => {
            navigator.clipboard?.writeText?.(jsonArea.value).catch(() => {});
            toast?.('已复制整份 stat_data JSON 到剪贴板', 'info');
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-primary',
          dataset: { vcSaveJson: '1' },
          text: '💾 校验并覆写整份 stat_data',
          onClick: async () => {
            let parsed;
            try {
              parsed = JSON.parse(jsonArea.value);
            } catch (err) {
              toast?.(`JSON 语法有误，未写入：${err.message}`, 'error');
              return;
            }
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
              toast?.('根结构必须是 JSON 对象 {}', 'error');
              return;
            }
            const res = await patch({ replaceStatData: parsed });
            if (res?.ok) {
              toast?.('全量 stat_data JSON 已校验写入（已自动保护 phone_book 内核，支持一键撤销）', 'info');
              onChanged?.();
              rerender();
            }
          },
        }),
      ]),
    ]),
  );
  container.appendChild(root);
}
