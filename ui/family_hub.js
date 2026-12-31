/**
 * 金河宇宙 OS 7.6 · 《祖宗在上》极简 3 卡片大白话「家乘」主页（纯 DOM，零 innerHTML，按需懒加载）
 *
 * 设计理念：打开 3 秒看懂该点啥——只摆 3 张大白话核心卡片：
 * 1. 眼下事与来信（九号船抉择 / 待回书信 / 开场家宴 / 听全城风声）
 * 2. 盖大宅（当前祖宅高清缩略图 + 一键进入 3×3 九宫大营造买地摆家具）
 * 3. 家底、铺子与过日子（立账开铺 / 推进一月一季自动收钱 / 立一条祖训）
 * 其余高阶功能（化名、13 坊市、八家串门、谱系传位、回收站、跨世石碑、文风）全部折叠在底部「更多族务」。
 */

import { openFamilySection } from './family_link.js';
import { getAncientProseStyle, applyAncientProseStyle } from '../adapters/services/family_news.js';
import { resolvePlotImageUrl, computeEstateScaleTitle } from '../core/ancient_estate_engine.js';

export function renderAncientFamilyHub({
  el,
  api,
  toast = () => {},
  compose = () => {},
  onClose = () => {},
} = {}) {
  const root = el('div', { className: 'jh-phone-body jh-family-hub' });
  let pendingConfirm = null;
  let townNewsItems = [];
  let busy = false;
  let showMore = false;
  let moreSection = 'places'; // 'places' | 'houses' | 'clan' | 'stone' | 'settings'

  const kernelOf = () => api?.family?.kernel?.() || null;
  const snapOf = () => kernelOf()?.getSnapshot?.() || null;

  function openEstate(snap) {
    import('./ancient_estate_studio.js')
      .then(({ openAncientEstateStudio }) => {
        openAncientEstateStudio({ api, scopeKey: snap?.family?.clan || 'ancient', toast, compose });
      })
      .catch(() => toast('祖宅大营造工坊加载失败', 'warn'));
  }

  function requestPreview(actionKey, arg = {}) {
    const res = kernelOf()?.preview?.(actionKey, arg);
    if (!res?.ok) {
      toast(res?.reason || '现在还不能执行这项操作', 'warn');
      return;
    }
    pendingConfirm = { actionKey, arg, title: res.title || actionKey, detail: res.detail || '' };
    render();
  }

  async function confirmCommit() {
    if (!pendingConfirm || busy) return;
    busy = true;
    const item = pendingConfirm;
    render();
    try {
      const res = await kernelOf()?.commit?.(item.actionKey, item.arg);
      if (!res?.ok) toast(res?.reason || '未能保存，请先回到最新一条回复重试', 'warn');
      else {
        pendingConfirm = null;
        toast(res.detail || '已确认保存', 'info');
      }
    } finally {
      busy = false;
      render();
    }
  }

  function renderFallbackLegacy() {
    root.replaceChildren();
    root.appendChild(
      el('div', { className: 'jh-family-card' }, [
        el('div', { className: 'jh-family-card-hd', text: '旧版家乘兼容模式（1.1）' }),
        el('p', { text: '当前存档是 1.1 旧版卡，点下方可直接翻到对应页，或直接打开九宫大营造试玩：' }),
        el('div', { className: 'jh-family-row' }, [
          el('button', { type: 'button', className: 'jh-btn is-primary', text: '打开祖宅九宫大营造', onClick: () => openEstate(null) }),
          ...['尺牍', '宗亲', '商号', '族库', '风闻'].map((sec) =>
            el('button', {
              type: 'button',
              className: 'jh-btn',
              text: '翻到' + sec,
              onClick: () => {
                if (openFamilySection(api, sec)) onClose();
                else toast('请先在最新回复里展开家乘', 'info');
              },
            }),
          ),
        ]),
      ]),
    );
  }

  function renderConfirmBar() {
    if (!pendingConfirm) return null;
    return el('div', { className: 'jh-family-confirm', role: 'alert' }, [
      el('div', { className: 'jh-family-confirm-title', text: '确认一下 · ' + pendingConfirm.title }),
      el('p', { className: 'jh-family-confirm-detail', text: pendingConfirm.detail }),
      el('div', { className: 'jh-family-row' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn is-primary',
          disabled: busy,
          text: busy ? '保存中…' : '确认执行',
          onClick: () => confirmCommit(),
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn',
          disabled: busy,
          text: '先算了',
          onClick: () => { pendingConfirm = null; render(); },
        }),
      ]),
    ]);
  }

  function renderMoreDrawer(snap) {
    const s = snap.self;
    const f = snap.family;
    const box = el('div', { className: 'jh-family-card' });
    const nav = el('div', { className: 'jh-family-row' });
    const secs = [
      ['places', '出门逛街'],
      ['houses', '串门拉关系'],
      ['clan', '传位与管人'],
      ['stone', '跨世石碑'],
      ['settings', '改名与文风'],
    ];
    for (const [id, label] of secs) {
      nav.appendChild(
        el('button', {
          type: 'button',
          className: 'jh-btn' + (moreSection === id ? ' is-primary' : ''),
          text: label,
          onClick: () => { moreSection = id; render(); },
        }),
      );
    }
    box.appendChild(nav);

    if (moreSection === 'places') {
      box.appendChild(el('p', { text: '点击任意地点立刻动身，不花钱也不推月：' }));
      const grid = el('div', { className: 'jh-family-grid' });
      for (const p of snap.places || []) {
        const here = p.id === s.placeId;
        grid.appendChild(
          el('button', {
            type: 'button',
            className: 'jh-btn' + (here ? ' is-primary' : ''),
            text: here ? `${p.name}（正在这）` : p.name,
            onClick: () => {
              if (here) {
                compose(`我在${p.name}，打算${p.freeAction}。`);
                toast('已填入聊天框，可直接发送', 'info');
              } else {
                requestPreview('移步', { placeId: p.id, placeName: p.name });
              }
            },
          }),
        );
      }
      box.appendChild(grid);
    } else if (moreSection === 'houses') {
      box.appendChild(el('p', { text: '县中八大家（每家每季能去串一次门，情分到 12 可签大单）：' }));
      for (const h of snap.houses || []) {
        box.appendChild(
          el('div', { className: 'jh-family-row' }, [
            el('span', { text: `${h.name}家（${h.stance} · 情分 ${h.favor}）` }),
            el('button', { type: 'button', className: 'jh-btn', text: '免费串门 +6', onClick: () => requestPreview('叙旧', { name: h.name }) }),
            snap.assets?.ledgerOpened
              ? el('button', { type: 'button', className: 'jh-btn', text: '带礼拜访(50文)+12', onClick: () => requestPreview('拜访', { name: h.name }) })
              : null,
          ]),
        );
      }
    } else if (moreSection === 'clan') {
      box.appendChild(el('p', { text: `现任家主：${f.currentHead} ｜ 已选接班人：${f.designatedHeir || '还没选'}` }));
      if (f.designatedHeir) {
        box.appendChild(el('button', { type: 'button', className: 'jh-btn is-primary', text: `把家主印传给 ${f.designatedHeir}`, onClick: () => requestPreview('交接', { name: f.designatedHeir }) }));
      }
      if ((snap.ranks || []).length) {
        for (const c of snap.ranks) {
          if (!c.eligible) continue;
          box.appendChild(
            el('div', { className: 'jh-family-row' }, [
              el('span', { text: `${c.name}（${c.age}岁）` }),
              el('button', { type: 'button', className: 'jh-btn', text: '选为接班人', onClick: () => requestPreview('立嗣', { name: c.name }) }),
              c.name !== f.designatedHeir
                ? el('button', { type: 'button', className: 'jh-btn', text: '分家另立', onClick: () => requestPreview('分房', { name: c.name }) })
                : null,
            ]),
          );
        }
      } else {
        box.appendChild(el('p', { text: '目前还没有成年子嗣，等以后开枝散叶了再挑接班人。' }));
      }
      box.appendChild(el('div', { className: 'jh-family-card-hd', text: '在册人物隐藏 / 恢复' }));
      for (const r of (snap.roster || []).slice(0, 10)) {
        box.appendChild(
          el('div', { className: 'jh-family-row' }, [
            el('span', { text: `${r.name}（${r.identity}）` }),
            el('button', { type: 'button', className: 'jh-btn', text: '本档隐藏', onClick: () => requestPreview('隐藏', { names: [r.name] }) }),
          ]),
        );
      }
      for (const name of snap.hiddenRoster || []) {
        box.appendChild(
          el('div', { className: 'jh-family-row' }, [
            el('span', { text: `${name}（已隐藏）` }),
            el('button', { type: 'button', className: 'jh-btn', text: '恢复出场', onClick: () => requestPreview('恢复', { names: [name] }) }),
          ]),
        );
      }
    } else if (moreSection === 'stone') {
      const list = snap.heritageCandidates || [];
      box.appendChild(el('p', { text: '这里自动收集你干成的公开大事（修桥、大府、祖训），可刻碑带去现代/废土卡：' }));
      box.appendChild(
        el('button', {
          type: 'button',
          className: 'jh-btn is-primary',
          text: '去大中枢刻碑传世',
          onClick: () => { api?.ui?.openDrawer?.('heritage'); onClose(); },
        }),
      );
      if (!list.length) box.appendChild(el('p', { text: '暂时还没有可刻碑的公开大事，盖到 5 院大宅或立一条祖训后会自动出现。' }));
      for (const item of list) {
        box.appendChild(
          el('div', { className: 'jh-family-subcard' }, [
            el('b', { text: item.title }),
            el('p', { text: item.summary }),
          ]),
        );
      }
    } else if (moreSection === 'settings') {
      const curStyle = getAncientProseStyle();
      box.appendChild(el('div', { className: 'jh-family-card-hd', text: '说话与剧情文风' }));
      box.appendChild(
        el('div', { className: 'jh-family-row' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn' + (curStyle === 'vernacular' ? ' is-primary' : ''),
            text: '顺口古风白话',
            onClick: () => { applyAncientProseStyle('vernacular', { enabled: true }); toast('已切为顺口古风白话', 'info'); render(); },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn' + (curStyle === 'semi_classical' ? ' is-primary' : ''),
            text: '雅致半文言',
            onClick: () => { applyAncientProseStyle('semi_classical', { enabled: true }); toast('已切为雅致半文言', 'info'); render(); },
          }),
        ]),
      );
      const clanInput = el('input', { type: 'text', value: f.clan === '未定' ? '' : f.clan, placeholder: '给自家定个族姓（如：陈、温、林）' });
      const aliasInput = el('input', { type: 'text', value: s.alias || '', placeholder: '微服出门用的化名（留空恢复真名）' });
      box.appendChild(el('div', { className: 'jh-family-card-hd', text: '定族姓 / 换名字出门' }));
      box.appendChild(clanInput);
      box.appendChild(el('button', { type: 'button', className: 'jh-btn', text: '保存族姓', onClick: () => requestPreview('改族姓', { clan: clanInput.value }) }));
      box.appendChild(aliasInput);
      box.appendChild(el('button', { type: 'button', className: 'jh-btn', text: '改用此化名出门', onClick: () => requestPreview('化名', { alias: aliasInput.value }) }));
    }
    return box;
  }

  function render() {
    const snap = snapOf();
    if (!snap) {
      renderFallbackLegacy();
      return;
    }
    root.replaceChildren();
    const confirmBar = renderConfirmBar();
    if (confirmBar) root.appendChild(confirmBar);

    const s = snap.self;
    const f = snap.family;
    const a = snap.assets;
    const estate = snap.estate || { 地块: ['core'], 核心阶: 1, 家具: [], 入住: [] };
    const plotCount = (estate.地块 || ['core']).length;
    const coreStage = Number(estate.核心阶 || 1);
    const scaleTitle = computeEstateScaleTitle(plotCount, coreStage);

    // === 卡片 1：眼下要事、命运抉择与书信 ===
    const card1 = el('div', { className: 'jh-family-card' }, [
      el('div', { className: 'jh-family-card-hd', text: `1 · 眼下事与来信（${snap.date}）` }),
      el('p', { text: `你现在在「${s.placeName}」${snap.presentActors?.length ? ` · 眼前有：${snap.presentActors.join('、')}` : ''}` }),
      snap.currentAffair ? el('p', { text: `眼下要事：${snap.currentAffair}` }) : null,
    ]);

    const shipFate = snap.destiny?.ship_no9_route;
    if (shipFate && shipFate.状态 === '待抉择' && Array.isArray(shipFate.候选路线)) {
      const fateBox = el('div', { className: 'jh-family-subcard' }, [
        el('b', { text: '主线抉择 · 九号船契你怎么选？（点一个拍板）' }),
      ]);
      const row = el('div', { className: 'jh-family-row' });
      for (const route of shipFate.候选路线) {
        row.appendChild(
          el('button', {
            type: 'button',
            className: 'jh-btn',
            text: route,
            onClick: () => requestPreview('命运抉择', { route }),
          }),
        );
      }
      fateBox.appendChild(row);
      card1.appendChild(fateBox);
    }

    const pendingLetters = (snap.letters || []).filter(x => !x.text).slice(0, 3);
    for (const row of pendingLetters) {
      const sub = el('div', { className: 'jh-family-subcard' }, [
        el('b', { text: `新书信 · ${row.name}（${row.reason || '来信找你'}）` }),
      ]);
      const acts = el('div', { className: 'jh-family-row' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn is-primary',
          disabled: busy,
          text: busy ? '等回信…' : '打开看信(AI)',
          onClick: async () => {
            if (busy) return;
            busy = true;
            render();
            try {
              const payload = kernelOf()?.buildLetterContext?.(row.id) || { name: row.name, reason: row.reason };
              const res = await api.family.letter(payload);
              if (!res?.ok) toast(res?.error?.message || '没收到回信，请检查酒馆模型', 'warn');
              else requestPreview('来信', { id: row.id, name: row.name, text: res.data.text });
            } finally {
              busy = false;
              render();
            }
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn',
          text: '先婉拒',
          onClick: () => requestPreview('谢绝来访', { name: row.name, letterId: row.id, reason: '暂不方便相见' }),
        }),
      ]);
      sub.appendChild(acts);
      card1.appendChild(sub);
    }

    card1.appendChild(
      el('div', { className: 'jh-family-row' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn',
          text: '摆一桌家宴（填入聊天）',
          onClick: () => {
            compose('我吩咐备下好酒好菜，今晚开一桌家宴，请眼前熟人与家中得力之人同席叙话。');
            toast('已填入聊天框，点发送就能开宴', 'info');
            onClose();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn',
          disabled: busy,
          text: busy ? '打听中…' : '打听全城风声(AI)',
          onClick: async () => {
            if (busy) return;
            busy = true;
            render();
            try {
              const r = await api.family.townNews();
              if (!r?.ok) toast(r?.error?.message || '没拉到风声，请检查模型', 'warn');
              else { townNewsItems = r.data.channels || []; toast('已打听到全城四处风声', 'info'); }
            } finally {
              busy = false;
              render();
            }
          },
        }),
      ]),
    );
    for (const ch of townNewsItems) {
      card1.appendChild(
        el('div', { className: 'jh-family-subcard' }, [
          el('b', { text: `【${ch.title}】${ch.headline}` }),
          el('p', { text: ch.body }),
          el('button', {
            type: 'button',
            className: 'jh-btn',
            text: '带进聊天打听',
            onClick: () => { compose(`听说【${ch.title}】传出风声：${ch.body}`); toast('已填入聊天框', 'info'); onClose(); },
          }),
        ]),
      );
    }
    root.appendChild(card1);

    // === 卡片 2：盖大宅（3×3 九宫大府直达） ===
    const thumb = el('img', {
      src: resolvePlotImageUrl('core', coreStage),
      alt: scaleTitle,
      className: 'jh-family-estate-thumb',
    });
    root.appendChild(
      el('div', { className: 'jh-family-card' }, [
        el('div', { className: 'jh-family-card-hd', text: `2 · 盖大宅（${scaleTitle} · ${plotCount}/9 院）` }),
        thumb,
        el('p', { text: `主宅第 ${coreStage}/3 阶 ｜ 已摆古风家具 ${(estate.家具 || []).length} 件 ｜ 入住 ${(estate.入住 || []).length} 人` }),
        el('button', {
          type: 'button',
          className: 'jh-btn is-primary',
          text: '进入盖大宅 · 买地扩建 / 摆家具 / 请女主入住',
          onClick: () => openEstate(snap),
        }),
      ]),
    );

    // === 卡片 3：家底、赚钱与推进时节 ===
    const cashLine = a?.ledgerOpened
      ? `现银公账 ${a.publicCash} 文（铺子 ${(snap.shops || []).length} 家${snap.land ? ` · 余粮 ${snap.land.余粮} 石` : ''}）`
      : '还没开账房（不开也能聊天盖房，开了能开铺子每月自动生钱）';
    const card3 = el('div', { className: 'jh-family-card' }, [
      el('div', { className: 'jh-family-card-hd', text: `3 · 家底与赚钱（${f.rankName} · ${a?.wealthTier || f.wealthTier}）` }),
      el('p', { text: cashLine }),
    ]);
    const bizRow = el('div', { className: 'jh-family-row' });
    if (!a?.ledgerOpened) {
      bizRow.appendChild(el('button', { type: 'button', className: 'jh-btn is-primary', text: '开启赚钱账房', onClick: () => requestPreview('立账', {}) }));
    } else {
      for (const sName of ['米铺', '布庄', '茶肆']) {
        if (!(snap.shops || []).some(x => x.name === sName)) {
          bizRow.appendChild(el('button', { type: 'button', className: 'jh-btn', text: `开${sName}(500文)`, onClick: () => requestPreview('开铺', { name: sName }) }));
        }
      }
      if (!snap.land) bizRow.appendChild(el('button', { type: 'button', className: 'jh-btn', text: '买田庄(350文)', onClick: () => requestPreview('置田', {}) }));
      else if (snap.land.余粮 >= 5) bizRow.appendChild(el('button', { type: 'button', className: 'jh-btn', text: '卖粮5石(+60文)', onClick: () => requestPreview('卖粮', {}) }));
    }
    bizRow.appendChild(el('button', { type: 'button', className: 'jh-btn', text: '过一个月(自动结算)', onClick: () => requestPreview('推进时节', { step: 'month' }) }));
    bizRow.appendChild(el('button', { type: 'button', className: 'jh-btn', text: '过一季度(3个月)', onClick: () => requestPreview('推进时节', { step: 'season' }) }));
    card3.appendChild(bizRow);

    // 一句话立祖训（极简 2 栏）
    const lawTitle = el('input', { type: 'text', placeholder: '祖训名（如：兴学令、守信约）' });
    const lawRule = el('input', { type: 'text', placeholder: '写一句家规，后代都要照办' });
    card3.appendChild(
      el('div', { className: 'jh-family-subcard' }, [
        el('b', { text: `立一条祖宗之法（已立 ${(snap.laws || []).length} 条）` }),
        lawTitle,
        lawRule,
        el('button', {
          type: 'button',
          className: 'jh-btn',
          text: '立下此祖训',
          onClick: () => requestPreview('立祖训', { title: lawTitle.value, rule: lawRule.value }),
        }),
      ]),
    );
    root.appendChild(card3);

    // === 底部可折叠：更多进阶族务 ===
    root.appendChild(
      el('button', {
        type: 'button',
        className: 'jh-btn',
        text: showMore ? '收起更多族务 ▲' : '展开更多族务（出门 / 串门 / 传位 / 石碑 / 改名与文风）▼',
        onClick: () => { showMore = !showMore; render(); },
      }),
    );
    if (showMore) root.appendChild(renderMoreDrawer(snap));
  }

  render();
  return root;
}
