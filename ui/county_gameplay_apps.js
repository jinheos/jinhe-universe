import { exploredScopeKey } from '../core/store.js';
/**
 * 金河宇宙 OS 7.0 · 金河县「江湖全联动玩法 App 套件 + 电影感特殊剧场浮窗」（纯 DOM，零 innerHTML）
 *
 * 完整落定 v2.0 方案：
 * 1. openCountyEncounterModal · 12 大交叉特殊剧场浮窗（暴雨湿身避雨 / 漆黑车厢躲临检 / 移动L3隔窗独处 /
 *    豪车截胡打脸 / 暗市U盘把柄赎身or暗黑掌控 / 销赃撞破成共犯 / 劫案危机小妹出租屋救场 / 物业砸场护妹 /
 *    命定礼换装验收 / 不夜城急电私汤），所有选项直接写 MVU 数值 + 记入全城传闻回响池 + 送入主聊天框！
 * 2. renderGarageApp     · 🏍️ 我的车库 · 金河车行 · 14款深度改装工坊 · 28车图鉴 · 自建新车
 * 3. renderUnderworldApp · 🕶️ 6种气象 · 13片区风声雷达 · 避风头/打点 · 6暗货浮动行情 · 4奇物 · 四阶段劫案 · 暗市AI刷单
 * 4. renderNightShopApp  · 🌃 不夜城四榜(真AI) · 🛍️ 金河淘货(真进背包/真送命定礼暴击) · 💼 同城委托 · 🎲 三阶大转盘/刮刮乐/今日签
 */

import {
  FORTUNE_POOL,
  NIGHTLIFE_SEEDS,
  VEHICLE_COLORS,
  renderStarString,
} from '../core/county_gameplay_engine.js';
import {
  WHEEL_STAGES,
  getGirlAffinityProfile,
  isPreferredVehicleForGirl,
  isSignatureGiftForGirl,
} from '../core/county_story_events.js';

function h(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'disabled' || k === 'checked' || k === 'selected' || k === 'hidden') {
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
    node.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
  }
  return node;
}

const ENCOUNTER_MODAL_ID = 'jinhe-county-encounter-modal';

export function openCountyEncounterModal({
  encounter,
  api = null,
  scopeKey = 'default',
  writeRevision,
  onToast = () => {},
  onFillInput = null,
  onResolved = () => {},
  doc = typeof document !== 'undefined' ? document : null,
} = {}) {
  if (!doc || !encounter) return false;
  const existing = doc.getElementById(ENCOUNTER_MODAL_ID);
  if (existing) existing.remove();

  const overlay = h(doc, 'div', {
    id: ENCOUNTER_MODAL_ID,
    className: 'jh-encounter-overlay',
    role: 'dialog',
    'aria-modal': 'true',
    dataset: { encounterKind: encounter.kind || '' },
  });

  const closeModal = () => {
    try { overlay.remove(); } catch {}
  };

  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) closeModal();
  });

  const card = h(doc, 'div', { className: 'jh-encounter-card' }, [
    h(doc, 'div', { className: 'jh-encounter-head' }, [
      h(doc, 'span', { className: 'jh-encounter-badge', text: encounter.badge || '⚡ 江湖突发遭遇' }),
      h(doc, 'button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-ghost',
        text: '× 暂缓',
        onClick: closeModal,
      }),
    ]),
    h(doc, 'h3', { className: 'jh-encounter-title', text: encounter.title || '突发境遇' }),
    encounter.subtitle
      ? h(doc, 'div', { className: 'jh-encounter-sub', text: encounter.subtitle })
      : null,
    h(doc, 'p', { className: 'jh-encounter-prose', text: encounter.sceneText || '' }),
    h(doc, 'div', { className: 'jh-encounter-choices' }, (encounter.choices || []).map((ch) =>
      h(doc, 'button', {
        type: 'button',
        className: `jh-encounter-choice is-${ch.tagTone || 'rose'}`,
        dataset: { choiceId: ch.id || '' },
        onClick: async () => {
          if (typeof api?.countyControl?.mutateGameplay === 'function') {
            const res = await api.countyControl.mutateGameplay({
              action: 'resolve_encounter',
              writeRevision,
              scopeKey,
              payload: {
                effects: ch.effects || {},
                echoText: ch.echoText || '',
                draftPrompt: ch.draftPrompt || '',
                summaryMessage: `已执行【${ch.tag || '抉择'}】：${ch.hint || '已写入存档'}`,
              },
            });
            if (!res?.ok) {
              onToast(res?.error?.message || '执行失败', 'error');
              return;
            }
            onToast(res.data?.message || '已写入江湖抉择', 'info');
            if (res.data?.draftPrompt && typeof onFillInput === 'function') {
              onFillInput(res.data.draftPrompt);
            }
          } else if (ch.draftPrompt && typeof onFillInput === 'function') {
            onFillInput(ch.draftPrompt);
          }
          closeModal();
          onResolved(ch);
        },
      }, [
        h(doc, 'div', { className: 'jh-encounter-choice-top' }, [
          h(doc, 'strong', { text: ch.label || '选择此项' }),
          h(doc, 'span', { className: `jh-encounter-tag is-${ch.tagTone || 'rose'}`, text: ch.tag || '分支' }),
        ]),
        ch.hint ? h(doc, 'div', { className: 'jh-encounter-choice-hint', text: ch.hint }) : null,
      ]),
    )),
  ]);

  overlay.appendChild(card);
  (doc.body || doc.documentElement)?.appendChild(overlay);
  return true;
}

export function createCountyGameplayAppsController({
  api = null,
  onToast = () => {},
  onFillInput = null,
  getDoc = () => (typeof document !== 'undefined' ? document : null),
} = {}) {
  // === 局部 UI 状态 ===
  let garageTab = 'mine'; // 'mine' | 'mods' | 'dealer' | 'custom'
  let dealerCat = 'all';
  let garageSelectedGirl = '';
  let underworldTab = 'radar'; // 'radar' | 'market' | 'heist' | 'intel'
  let darkMarketBusy = false;
  let darkMarketItems = [];
  let nightTab = 'nightlife'; // 'nightlife' | 'shop' | 'jobs' | 'games'
  let nightlifeBoard = '全部';
  let nightlifeBusy = false;
  let nightlifeItems = [...NIGHTLIFE_SEEDS];
  let shopBusy = false;
  let shopKeyword = '';
  let shopTargetGirl = '';
  let shopAiItems = [];
  let wheelStage = 1;
  let wheelTargetGirl = '';
  let wheelResult = '';
  let scratchCells = [];
  let scratchOpened = new Set();
  let scratchSettled = false;
  let fortuneResult = null;

  function resolveScopeKey(model) {
    return exploredScopeKey(model?.session?.cardId || 'jinhe.modern.county', model?.session?.chatKey || 'default', model?.session?.branchKey);
  }

  function getState(model, rerender) {
    const scopeKey = resolveScopeKey(model);
    const res = api?.countyControl?.getGameplayState?.({ scopeKey });
    if (!res?.data && typeof api?.countyControl?.ensureGameplayReady === 'function') {
      void api.countyControl.ensureGameplayReady().then(() => rerender?.());
    }
    return { binding: { scopeKey, writeRevision: res?.data?.writeRevision }, data: res?.ok ? res.data : null };
  }

  function getCandidateGirlNames(model, state) {
    const out = [];
    const seen = new Set();
    for (const g of Array.isArray(state?.activeGirls) ? state.activeGirls : []) {
      const nm = String(g.name || '').trim();
      if (!nm || seen.has(nm)) continue;
      seen.add(nm);
      out.push({ id: g.id, name: nm, favor: g.favor || 0, present: g.present !== false });
    }
    for (const c of Array.isArray(model?.contacts) ? model.contacts : []) {
      const nm = String(c?.name || '').trim();
      if (!nm || seen.has(nm)) continue;
      seen.add(nm);
      out.push({ id: '', name: nm, favor: Number(c.favor) || 0, present: Boolean(c.present) });
    }
    if (out.length === 0) {
      out.push(
        { id: '', name: '林雅琪', favor: 10, present: true },
        { id: '', name: '陈梦瑶', favor: 10, present: false },
        { id: '', name: '许楠', favor: 10, present: false },
        { id: '', name: '任小满', favor: 10, present: false },
        { id: '', name: '赵小弦', favor: 10, present: false },
      );
    }
    const filter = api?.countyControl?.getPresetFilter?.();
    return out.filter(g => !filter?.blocked(g));
  }

  async function runAction(binding, action, payload, rerender, { autoFillDraft = false } = {}) {
    if (typeof api?.countyControl?.mutateGameplay !== 'function') {
      onToast('当前环境未连接江湖玩法桥接接口', 'error');
      return null;
    }
    const res = await api.countyControl.mutateGameplay({ action, ...binding, payload });
    if (!res?.ok) {
      onToast(res?.error?.message || '操作失败', 'error');
      return null;
    }
    if (res.data?.message) onToast(res.data.message, 'info');
    // OS 7.6 融合：若卡端声明 underworldSyncVersion >= 1，同步把载具/改装/暗货/风声/劫案写入卡端权威状态（单账本，不重复扣款）
    if (typeof api?.countyControl?.syncUnderworldAction === 'function') {
      const uwPatch = {};
      if (action === 'buy_vehicle' && payload?.vehicleId) uwPatch.addVehicle = payload.vehicleId;
      if (action === 'set_vehicle' && payload?.vehicleId) uwPatch.activeVehicleId = payload.vehicleId;
      if (action === 'install_mod' && payload?.modId) uwPatch.addModPart = payload.modId;
      if (action === 'buy_contraband' && payload?.itemName) {
        uwPatch.addContraband = payload.itemName;
        uwPatch.heatDelta = 1;
        uwPatch.repDelta = 2;
      }
      if (action === 'sell_contraband' && payload?.itemName) {
        uwPatch.removeContraband = payload.itemName;
        uwPatch.repDelta = 3;
      }
      if (action === 'reduce_heat') uwPatch.heatDelta = -1;
      if ((action === 'start_heist' || action === 'advance_heist') && res.data?.player?.activeHeist !== undefined) {
        uwPatch.activeHeist = res.data.player.activeHeist;
      }
      if (Object.keys(uwPatch).length > 0) {
        void api.countyControl.syncUnderworldAction({
          mode: 'none',
          label: `江湖同步:${action}`,
          ...uwPatch,
        }).catch(() => {});
      }
    }
    if (autoFillDraft && res.data?.draftPrompt && typeof onFillInput === 'function') {
      onFillInput(res.data.draftPrompt);
    }
    if (res.data?.triggeredEncounter) {
      openCountyEncounterModal({
        encounter: res.data.triggeredEncounter,
        api,
        scopeKey: binding.scopeKey,
        writeRevision: res.data.writeRevision,
        onToast,
        onFillInput,
        onResolved: () => rerender?.(),
        doc: getDoc(),
      });
    }
    rerender?.();
    return res.data;
  }

  // ==================== 1. 🏍️ 车库与车行 App ====================
  function renderGarageApp(model, rerender) {
    const doc = getDoc();
    const { binding, data } = getState(model, rerender);
    const wrap = h(doc, 'div', { className: 'jh-app-native jh-app-gp jh-app-garage', dataset: { nativeApp: 'garage' } });
    if (!data) {
      wrap.appendChild(h(doc, 'div', { className: 'jh-phone-empty', text: '正在初始化金河车库…' }));
      return wrap;
    }

    const v = data.activeVehicle;
    const eff = v.effective;
    const girls = getCandidateGirlNames(model, data);
    if (!girls.some(g => g.name === garageSelectedGirl)) garageSelectedGirl = girls[0]?.name || '';
    const selGirlObj = girls.find((g) => g.name === garageSelectedGirl) || girls[0];
    const prefVehMatch = isPreferredVehicleForGirl(garageSelectedGirl, v.id);
    const check = data.overallCheckRisk;

    // 顶部座驾英雄卡
    wrap.appendChild(
      h(doc, 'div', { className: 'jh-gp-hero is-garage' }, [
        h(doc, 'div', { className: 'jh-gp-hero-top' }, [
          h(doc, 'div', {}, [
            h(doc, 'div', { className: 'jh-gp-kicker', text: `${data.engineLive ? '🟢 宇宙内核已联动' : '🔵 独立引擎'} · 兜里 ¥${data.player.cash.toLocaleString()}` }),
            h(doc, 'strong', { className: 'jh-gp-title', text: `${eff.type === 'car' ? '🚗' : eff.type === 'walk' ? '🚶' : '🏍️'} ${v.meta?.nickname || v.name}` }),
            h(doc, 'div', { className: 'jh-gp-sub', text: `${v.meta?.color || '原厂色'}${v.meta?.plate ? ` · 牌照 ${v.meta.plate}` : ''} · ${data.weather.icon}${data.weather.name}` }),
          ]),
          h(doc, 'span', {
            className: `jh-gp-risk-pill is-${check.level}`,
            text: `临检 ${check.percent}%`,
          }),
        ]),
        h(doc, 'div', { className: 'jh-gp-stat-chips' }, [
          h(doc, 'span', { className: 'jh-gp-chip', text: `⚡ 极速 ${eff.speed}` }),
          h(doc, 'span', { className: 'jh-gp-chip', text: `👑 排面 ★${eff.prestige}` }),
          h(doc, 'span', { className: 'jh-gp-chip', text: `🔒 私密 ${eff.privacy}` }),
          h(doc, 'span', { className: 'jh-gp-chip', text: `📦 货舱 ${data.player.contrabandCount}/${data.player.cargoCap}` }),
          h(doc, 'span', { className: 'jh-gp-chip', text: eff.rainCover ? '☔ 防雨顶棚' : '🌧 无顶棚' }),
          eff.hasHiddenStash ? h(doc, 'span', { className: 'jh-gp-chip is-gold', text: '🕶 隐藏暗格' }) : null,
          eff.hasStealthMod ? h(doc, 'span', { className: 'jh-gp-chip is-cyan', text: '🛡 低调伪装' }) : null,
          eff.mobileL3Unlocked ? h(doc, 'span', { className: 'jh-gp-chip is-hot', text: '💋 移动L3就绪' }) : null,
        ]),
        data.weather.isRain && !eff.rainCover
          ? h(doc, 'div', { className: 'jh-gp-alert is-warn', text: `🌧 当前${data.weather.name}，骑两轮出门会淋透——点「接她下班」可触发暴雨桥洞湿身避雨剧场，或换台四轮！` })
          : null,
        // 搭伴小妹 + 一键出发特殊剧场
        h(doc, 'div', { className: 'jh-gp-row' }, [
          h(doc, 'select', {
            className: 'jh-gp-select',
            value: garageSelectedGirl,
            onChange: (e) => { garageSelectedGirl = e.target.value; rerender(); },
          }, girls.map((g) => h(doc, 'option', { value: g.name, text: `同乘：${g.name}${isPreferredVehicleForGirl(g.name, v.id) ? '（❤️心动车型）' : ''}`, selected: g.name === garageSelectedGirl }))),
          prefVehMatch ? h(doc, 'span', { className: 'jh-gp-chip is-hot', text: '💘 命中她心头好！' }) : null,
        ]),
        h(doc, 'div', { className: 'jh-gp-action-row' }, [
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: data.weather.isRain && !eff.rainCover ? '🌧 冒雨接她（湿身剧场）' : '🌆 约她夜游兜风',
            onClick: () => {
              if (data.weather.isRain && !eff.rainCover) {
                runAction(binding, 'trigger_encounter', {
                  triggerType: 'rain_shelter',
                  zoneId: 'old',
                  girlId: selGirlObj?.id || '',
                  girlName: garageSelectedGirl,
                }, rerender);
              } else {
                const boost = prefVehMatch ? '她一眼认出这辆心头好，眼睛亮晶晶地主动跨上来紧贴着我。' : '她笑着拉开车门/跨上后座，迎着金河晚风和我并肩出发。';
                onFillInput?.(`（我开着「${v.meta?.nickname || v.name}」来接${garageSelectedGirl}去金水河畔夜游兜风。${boost}）`);
                onToast('已生成兜风入戏草稿！', 'info');
              }
            },
          }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '🕶 黑市运货 / 闯临检',
            onClick: () => runAction(binding, 'trigger_encounter', {
              triggerType: 'patrol_ambush',
              zoneId: 'river',
              girlId: selGirlObj?.id || '',
              girlName: garageSelectedGirl,
            }, rerender),
          }),
          eff.mobileL3Unlocked
            ? h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '💋 移动L3车内独处',
                onClick: () => runAction(binding, 'trigger_encounter', {
                  triggerType: 'mobile_l3',
                  zoneId: 'river',
                  placeName: '金水河畔薄雾树影',
                  girlId: selGirlObj?.id || '',
                  girlName: garageSelectedGirl,
                }, rerender),
              })
            : null,
          eff.prestige >= 4
            ? h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-warn',
                text: '👑 豪车压场截胡',
                onClick: () => runAction(binding, 'trigger_encounter', {
                  triggerType: 'luxury_intercept',
                  zoneId: 'river',
                  placeName: '夜巴黎酒吧门口',
                  girlId: selGirlObj?.id || '',
                  girlName: garageSelectedGirl,
                }, rerender),
              })
            : null,
        ]),
      ]),
    );

    // 4 页签栏
    wrap.appendChild(
      h(doc, 'div', { className: 'jh-gp-tabs' }, [
        ['mine', `🔑 我的车库(${data.catalogVehicles.filter((x) => x.owned).length})`],
        ['mods', '🔧 改装工坊'],
        ['dealer', '🏪 金河车行(28)'],
        ['custom', '➕ 自建新车'],
      ].map(([id, label]) =>
        h(doc, 'button', {
          type: 'button',
          className: `jh-gp-tab${garageTab === id ? ' is-active' : ''}`,
          text: label,
          onClick: () => { garageTab = id; rerender(); },
        }),
      )),
    );

    const body = h(doc, 'div', { className: 'jh-gp-body' });

    if (garageTab === 'mine') {
      // 当前爱车定制（昵称/车牌/车漆）
      if (v.type !== 'walk') {
        const nickIn = h(doc, 'input', { className: 'jh-gp-input', value: v.meta?.nickname || '', placeholder: '爱车昵称（如：解放路暗夜鬼火）' });
        const plateIn = h(doc, 'input', { className: 'jh-gp-input', value: v.meta?.plate || '', placeholder: '车牌（如：江K·88888）' });
        const colorSel = h(doc, 'select', { className: 'jh-gp-select', value: v.meta?.color || '原厂色' },
          VEHICLE_COLORS.map((c) => h(doc, 'option', { value: c, text: c, selected: c === (v.meta?.color || '原厂色') })),
        );
        body.appendChild(
          h(doc, 'div', { className: 'jh-gp-card' }, [
            h(doc, 'div', { className: 'jh-gp-card-title', text: '🎨 当前座驾外观与牌照定制（同步至宇宙内核）' }),
            h(doc, 'div', { className: 'jh-gp-grid-2' }, [nickIn, plateIn]),
            h(doc, 'div', { className: 'jh-gp-row' }, [
              colorSel,
              h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '💾 保存外观',
                onClick: () => runAction(binding, 'update_vehicle_meta', {
                  vehicleId: v.id,
                  nickname: nickIn.value,
                  plate: plateIn.value,
                  color: colorSel.value,
                }, rerender),
              }),
            ]),
          ]),
        );
      }

      const ownedList = data.catalogVehicles.filter((x) => x.owned);
      for (const item of ownedList) {
        const isActive = item.id === v.id;
        body.appendChild(
          h(doc, 'div', { className: `jh-gp-item${isActive ? ' is-active' : ''}` }, [
            h(doc, 'div', { className: 'jh-gp-item-main' }, [
              h(doc, 'strong', { text: `${item.meta?.nickname || item.name}${isActive ? ' · 当前出车' : ''}` }),
              h(doc, 'div', { className: 'jh-gp-item-sub', text: `速${item.effective.speed} · 排面★${item.effective.prestige} · 私密${item.effective.privacy} · 货舱${item.effective.cargo} · 已改${item.installedMods.length}件` }),
              h(doc, 'div', { className: 'jh-gp-item-note', text: item.note }),
            ]),
            h(doc, 'div', { className: 'jh-gp-item-ops' }, [
              !isActive
                ? h(doc, 'button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs jh-btn-primary',
                    text: '出车',
                    onClick: () => runAction(binding, 'set_vehicle', { vehicleId: item.id }, rerender),
                  })
                : h(doc, 'span', { className: 'jh-gp-chip is-cyan', text: '驾驶中' }),
              !item.defaultOwned && item.source === 'core'
                ? h(doc, 'button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs jh-btn-ghost',
                    text: `七折卖(¥${Math.round(item.price * 0.7).toLocaleString()})`,
                    onClick: () => runAction(binding, 'sell_vehicle', { vehicleId: item.id }, rerender),
                  })
                : null,
              item.source === 'custom'
                ? h(doc, 'button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs jh-btn-warn',
                    text: '删除',
                    onClick: () => runAction(binding, 'remove_custom_vehicle', { vehicleId: item.id }, rerender),
                  })
                : null,
            ]),
          ]),
        );
      }
    } else if (garageTab === 'mods') {
      const compatible = data.modsCatalog.filter((m) => m.target === v.type);
      if (compatible.length === 0) {
        body.appendChild(h(doc, 'div', { className: 'jh-phone-empty', text: '徒步无法改装，请先在「我的车库」切一辆两轮或四轮座驾！' }));
      } else {
        body.appendChild(h(doc, 'div', { className: 'jh-gp-tip', text: `当前改装对象：${v.name}（装「隐私黑膜+后排大床」私密≥4可解锁移动L3；装「隐藏暗格」货舱翻倍+劫案收益+15%！）` }));
        for (const mod of compatible) {
          const installed = v.installedMods.includes(mod.id);
          body.appendChild(
            h(doc, 'div', { className: `jh-gp-item${installed ? ' is-active' : ''}` }, [
              h(doc, 'div', { className: 'jh-gp-item-main' }, [
                h(doc, 'strong', { text: `【${mod.slot}】${mod.name}` }),
                h(doc, 'div', { className: 'jh-gp-item-sub', text: `¥${mod.price.toLocaleString()} · ${mod.tag}` }),
                h(doc, 'div', { className: 'jh-gp-item-note', text: mod.desc }),
              ]),
              h(doc, 'div', { className: 'jh-gp-item-ops' }, [
                h(doc, 'button', {
                  type: 'button',
                  className: `jh-btn jh-btn-xs${installed ? ' jh-btn-ghost' : ' jh-btn-primary'}`,
                  text: installed ? '拆除(退半价)' : `安装 ¥${mod.price}`,
                  onClick: () => runAction(binding, 'toggle_mod', {
                    vehicleId: v.id,
                    modId: mod.id,
                    install: !installed,
                  }, rerender),
                }),
              ]),
            ]),
          );
        }
      }
    } else if (garageTab === 'dealer') {
      body.appendChild(
        h(doc, 'div', { className: 'jh-gp-pills' }, [
          ['all', '全部(28)'],
          ['ebike', '电驴电摩'],
          ['moto', '仿赛重机'],
          ['economy', '实用越野'],
          ['sedan', '商务新能源'],
          ['luxury', '豪车超跑'],
        ].map(([cid, label]) =>
          h(doc, 'button', {
            type: 'button',
            className: `jh-gp-pill${dealerCat === cid ? ' is-active' : ''}`,
            text: label,
            onClick: () => { dealerCat = cid; rerender(); },
          }),
        )),
      );
      const list = data.catalogVehicles.filter((x) => x.source === 'core' && x.category !== 'walk' && (dealerCat === 'all' || x.category === dealerCat));
      for (const car of list) {
        const canAfford = data.player.cash >= car.price;
        body.appendChild(
          h(doc, 'div', { className: `jh-gp-item${car.owned ? ' is-active' : ''}` }, [
            h(doc, 'div', { className: 'jh-gp-item-main' }, [
              h(doc, 'strong', { text: `${car.name} · ¥${car.price.toLocaleString()}` }),
              h(doc, 'div', { className: 'jh-gp-item-sub', text: `速${car.speed} · ${car.seats}座 · ${car.rainCover ? '防雨' : '敞风'} · 排面★${car.prestige} · 私密${car.privacy} · 查车风险${car.checkRisk}` }),
              h(doc, 'div', { className: 'jh-gp-item-note', text: car.note }),
            ]),
            h(doc, 'div', { className: 'jh-gp-item-ops' }, [
              car.owned
                ? h(doc, 'button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs',
                    text: car.id === v.id ? '已出车' : '换这台开',
                    disabled: car.id === v.id,
                    onClick: () => runAction(binding, 'set_vehicle', { vehicleId: car.id }, rerender),
                  })
                : h(doc, 'button', {
                    type: 'button',
                    className: `jh-btn jh-btn-xs${canAfford ? ' jh-btn-primary' : ' jh-btn-ghost'}`,
                    text: canAfford ? '全款提车' : '余额不足',
                    onClick: () => runAction(binding, 'buy_vehicle', { vehicleId: car.id }, rerender, { autoFillDraft: true }),
                  }),
            ]),
          ]),
        );
      }
    } else if (garageTab === 'custom') {
      const brandIn = h(doc, 'input', { className: 'jh-gp-input', placeholder: '品牌（如：兰博基尼 / 仰望 / 劳斯莱斯）' });
      const nameIn = h(doc, 'input', { className: 'jh-gp-input', placeholder: '车型名称 *（如：仰望 U8 越野玩家版）' });
      const typeSel = h(doc, 'select', { className: 'jh-gp-select' }, [
        h(doc, 'option', { value: 'car', text: '四轮汽车（防雨顶棚 + 支持隐私改装）' }),
        h(doc, 'option', { value: 'two_wheel', text: '两轮电摩/机车（钻暗巷灵活）' }),
      ]);
      const noteIn = h(doc, 'input', { className: 'jh-gp-input', placeholder: '车辆卖点与江湖排面描述' });
      body.appendChild(
        h(doc, 'div', { className: 'jh-gp-card' }, [
          h(doc, 'div', { className: 'jh-gp-card-title', text: '➕ 自定义梦想座驾免费入库（支持后续改装与宇宙内核联动）' }),
          h(doc, 'div', { className: 'jh-gp-grid-2' }, [brandIn, nameIn]),
          typeSel,
          noteIn,
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '🚗 立即定制入库并出车',
            onClick: async () => {
              const out = await runAction(binding, 'add_custom_vehicle', {
                brand: brandIn.value,
                name: nameIn.value,
                type: typeSel.value,
                note: noteIn.value,
              }, rerender);
              if (out) { garageTab = 'mine'; rerender(); }
            },
          }),
        ]),
      );
    }

    wrap.appendChild(body);
    return wrap;
  }

  // ==================== 2. 🕶️ 风声与地下黑市 App ====================
  function renderUnderworldApp(model, rerender) {
    const doc = getDoc();
    const { binding, data } = getState(model, rerender);
    const wrap = h(doc, 'div', { className: 'jh-app-native jh-app-gp jh-app-underworld', dataset: { nativeApp: 'underworld' } });
    if (!data) return wrap;

    const p = data.player;
    const arts = data.darkArtifacts || { ownedIds: [], jammerCharges: 0, grayDeedAvailable: false, catalog: [] };
    const girls = getCandidateGirlNames(model, data);
    const topGirl = girls[0] || { id: '', name: '' };

    // 顶部风声与黑市状态总览
    wrap.appendChild(
      h(doc, 'div', { className: 'jh-gp-hero is-underworld' }, [
        h(doc, 'div', { className: 'jh-gp-hero-top' }, [
          h(doc, 'div', {}, [
            h(doc, 'div', { className: 'jh-gp-kicker', text: `通缉风声 ${renderStarString(p.heatLevel)} · 黑市信誉 ${p.blackMarketRep}/100` }),
            h(doc, 'strong', { className: 'jh-gp-title', text: `${data.weather.icon} ${data.weather.name} · 兜里 ¥${p.cash.toLocaleString()}` }),
            h(doc, 'div', { className: 'jh-gp-sub', text: `体力 ${p.stamina}/100 · 车舱违禁品 ${p.contrabandCount}/${p.cargoCap} 件` }),
          ]),
          h(doc, 'span', { className: `jh-gp-risk-pill is-${data.overallCheckRisk.level}`, text: `查车 ${data.overallCheckRisk.percent}%` }),
        ]),
        // 6种实时气象快捷切换条
        h(doc, 'div', { className: 'jh-gp-pills' }, data.weathersCatalog.map((w) =>
          h(doc, 'button', {
            type: 'button',
            className: `jh-gp-pill${data.weather.id === w.id ? ' is-active' : ''}`,
            text: `${w.icon}${w.name}`,
            title: w.vibe,
            onClick: () => runAction(binding, 'set_weather', { weatherId: w.id }, rerender),
          }),
        )),
        // 奇物激活状态徽章
        h(doc, 'div', { className: 'jh-gp-stat-chips' }, [
          arts.ownedIds.includes('art_vip_pass') ? h(doc, 'span', { className: 'jh-gp-chip is-gold', text: '🗝️ 暗门万能卡已持' }) : null,
          arts.jammerCharges > 0 ? h(doc, 'span', { className: 'jh-gp-chip is-cyan', text: `📵 反追踪干扰器 ×${arts.jammerCharges}` }) : null,
          arts.ownedIds.includes('art_incense') ? h(doc, 'span', { className: 'jh-gp-chip is-hot', text: '🧪 微醺特调香薰已持' }) : null,
          arts.grayDeedAvailable ? h(doc, 'span', { className: 'jh-gp-chip is-gold', text: '📜 75折灰道暗契可用' }) : null,
        ]),
      ]),
    );

    wrap.appendChild(
      h(doc, 'div', { className: 'jh-gp-tabs' }, [
        ['radar', '🚨 13片区风声'],
        ['market', '📦 暗货与奇物'],
        ['heist', `🎯 高危劫案${p.activeHeist ? '●' : ''}`],
        ['intel', '🕶️ 暗盘AI/传闻'],
      ].map(([id, label]) =>
        h(doc, 'button', {
          type: 'button',
          className: `jh-gp-tab${underworldTab === id ? ' is-active' : ''}`,
          text: label,
          onClick: () => { underworldTab = id; rerender(); },
        }),
      )),
    );

    const body = h(doc, 'div', { className: 'jh-gp-body' });

    if (underworldTab === 'radar') {
      // 主动避风头 / 暗门打点工具条
      body.appendChild(
        h(doc, 'div', { className: 'jh-gp-action-row' }, [
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '🕳️ 偏僻窝点避风头(-15体力)',
            onClick: () => runAction(binding, 'lay_low', { mode: 'hideout' }, rerender, { autoFillDraft: true }),
          }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-warn',
            text: '💸 滨河暗门打点(-¥2,500)',
            onClick: () => runAction(binding, 'lay_low', { mode: 'bribe' }, rerender, { autoFillDraft: true }),
          }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '🚓 触发临检躲暗巷剧场',
            onClick: () => runAction(binding, 'trigger_encounter', {
              triggerType: 'patrol_ambush',
              zoneId: 'old',
              girlId: topGirl.id,
              girlName: topGirl.name,
            }, rerender),
          }),
        ]),
      );

      const zoneList = Object.values(data.zones).sort((a, b) => b.heat - a.heat);
      for (const z of zoneList) {
        const tone = z.stars >= 4 ? 'high' : z.stars >= 2 ? 'warn' : 'safe';
        body.appendChild(
          h(doc, 'div', { className: 'jh-gp-zone-row' }, [
            h(doc, 'div', { className: 'jh-gp-zone-main' }, [
              h(doc, 'strong', { text: `${z.name}` }),
              h(doc, 'div', { className: 'jh-gp-item-note', text: z.alert || '街面正常巡逻' }),
            ]),
            h(doc, 'div', { className: 'jh-gp-zone-heat' }, [
              h(doc, 'span', { className: `jh-gp-heat-stars is-${tone}`, text: `${renderStarString(z.stars)} (${z.heat})` }),
              h(doc, 'div', { className: 'jh-row-actions' }, [
                h(doc, 'button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-ghost',
                  text: '-10',
                  onClick: () => runAction(binding, 'adjust_zone_heat', { zoneId: z.id, delta: -10 }, rerender),
                }),
                h(doc, 'button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-ghost',
                  text: '+10',
                  onClick: () => runAction(binding, 'adjust_zone_heat', { zoneId: z.id, delta: 10 }, rerender),
                }),
              ]),
            ]),
          ]),
        );
      }
    } else if (underworldTab === 'market') {
      body.appendChild(
        h(doc, 'div', { className: 'jh-gp-row' }, [
          h(doc, 'span', { className: 'jh-gp-tip', text: `车舱容量 ${p.contrabandCount}/${p.cargoCap}（买「匿名加密U盘」触发把柄大剧场；高危销赃可遇枕边共犯！）` }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '🔄 刷新暗市行情',
            onClick: () => runAction(binding, 'refresh_market', {}, rerender),
          }),
        ]),
      );

      for (const it of data.marketPrices) {
        const held = (p.contraband || []).find((c) => c.id === it.id);
        const qty = held ? Number(held.qty) || 0 : 0;
        body.appendChild(
          h(doc, 'div', { className: `jh-gp-item${qty > 0 ? ' is-active' : ''}` }, [
            h(doc, 'div', { className: 'jh-gp-item-main' }, [
              h(doc, 'strong', { text: `${it.name}${qty > 0 ? `（车上 ×${qty}）` : ''}` }),
              h(doc, 'div', { className: 'jh-gp-item-sub', text: `进 ¥${it.buyPrice.toLocaleString()} → 出 ¥${it.sellPrice.toLocaleString()} · ${it.trendTag} · 热区：${it.hotZoneName}` }),
              h(doc, 'div', { className: 'jh-gp-item-note', text: it.desc }),
            ]),
            h(doc, 'div', { className: 'jh-gp-item-ops' }, [
              h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '进货 +1',
                onClick: () => runAction(binding, 'trade_contraband', {
                  mode: 'buy',
                  itemId: it.id,
                  qty: 1,
                  targetGirlId: topGirl.id,
                  targetGirlName: topGirl.name,
                }, rerender),
              }),
              qty > 0
                ? h(doc, 'button', {
                    type: 'button',
                    className: 'jh-btn jh-btn-xs jh-btn-warn',
                    text: `销赃 ¥${it.sellPrice}`,
                    onClick: () => runAction(binding, 'trade_contraband', {
                      mode: 'sell',
                      itemId: it.id,
                      qty: 1,
                      targetGirlId: topGirl.id,
                      targetGirlName: topGirl.name,
                    }, rerender, { autoFillDraft: true }),
                  })
                : null,
            ]),
          ]),
        );
      }

      // 4 件改变规则的黑市稀有奇物
      body.appendChild(h(doc, 'div', { className: 'jh-gp-sec-title', text: '🔮 暗市稀有奇物（改写游戏规则的灰道神物）' }));
      for (const art of arts.catalog || []) {
        const ownedPermanent = art.kind === 'permanent' && arts.ownedIds.includes(art.id);
        const repOk = p.blackMarketRep >= art.minRep;
        body.appendChild(
          h(doc, 'div', { className: `jh-gp-item${ownedPermanent ? ' is-active' : ''}` }, [
            h(doc, 'div', { className: 'jh-gp-item-main' }, [
              h(doc, 'strong', { text: `${art.icon} ${art.name} · ¥${art.price.toLocaleString()}` }),
              h(doc, 'div', { className: 'jh-gp-item-sub', text: `需黑市信誉 ${art.minRep}（当前 ${p.blackMarketRep}）· 【${art.tag}】` }),
              h(doc, 'div', { className: 'jh-gp-item-note', text: art.desc }),
            ]),
            h(doc, 'div', { className: 'jh-gp-item-ops' }, [
              ownedPermanent
                ? h(doc, 'span', { className: 'jh-gp-chip is-gold', text: '已持有' })
                : h(doc, 'button', {
                    type: 'button',
                    className: `jh-btn jh-btn-xs${repOk ? ' jh-btn-primary' : ' jh-btn-ghost'}`,
                    text: repOk ? '拍下奇物' : `信誉不足(${art.minRep})`,
                    onClick: () => runAction(binding, 'buy_artifact', { artifactId: art.id }, rerender),
                  }),
            ]),
          ]),
        );
      }
    } else if (underworldTab === 'heist') {
      const cur = p.activeHeist;
      if (cur && cur.id) {
        const stageSteps = [
          ['scout', '① 踩点'],
          ['prepare', '② 筹备'],
          ['hit', '③ 下手'],
          ['escape', '④ 脱身'],
        ];
        const curIdx = stageSteps.findIndex(([k]) => k === cur.stage);
        body.appendChild(
          h(doc, 'div', { className: 'jh-gp-card is-heist-active' }, [
            h(doc, 'div', { className: 'jh-gp-card-title', text: `🎯 进行中：【${cur.kind || '高危行动'}】${cur.target || cur.id}` }),
            h(doc, 'div', { className: 'jh-gp-stepper' }, stageSteps.map(([k, lb], i) =>
              h(doc, 'span', { className: `jh-gp-step${i <= curIdx ? ' is-done' : ''}${k === cur.stage ? ' is-now' : ''}`, text: lb }),
            )),
            h(doc, 'p', { className: 'jh-gp-item-note', text: cur.note || '等待下一步行动指示' }),
            h(doc, 'div', { className: 'jh-gp-action-row' }, [
              h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: cur.stage === 'escape' ? '💰 完成脱身并结算巨额报酬！' : '⚡ 推进下一阶段（含危机剧场）',
                onClick: () => runAction(binding, 'heist_advance', {}, rerender, { autoFillDraft: true }),
              }),
              h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-ghost',
                text: '中止行动',
                onClick: () => runAction(binding, 'heist_abort', {}, rerender),
              }),
            ]),
          ]),
        );
      }

      body.appendChild(h(doc, 'div', { className: 'jh-gp-sec-title', text: '🗂 暗市四阶段大案委托（暗格座驾收益 +15%，危机可急电熟人小妹藏身！）' }));
      for (const bp of data.heistBlueprints || []) {
        const locked = p.blackMarketRep < bp.minRep;
        body.appendChild(
          h(doc, 'div', { className: 'jh-gp-item' }, [
            h(doc, 'div', { className: 'jh-gp-item-main' }, [
              h(doc, 'strong', { text: `【${bp.kind}】${bp.title}` }),
              h(doc, 'div', { className: 'jh-gp-item-sub', text: `报酬 ¥${bp.rewardCash.toLocaleString()} · 信誉 +${bp.rewardRep} · 风声 +${bp.heatGain} · 门槛信誉 ${bp.minRep}` }),
              h(doc, 'div', { className: 'jh-gp-item-note', text: bp.summary }),
            ]),
            h(doc, 'div', { className: 'jh-gp-item-ops' }, [
              h(doc, 'button', {
                type: 'button',
                className: `jh-btn jh-btn-xs${locked ? ' jh-btn-ghost' : ' jh-btn-primary'}`,
                disabled: Boolean(cur && cur.id),
                text: cur?.id === bp.id ? '进行中' : locked ? `需信誉${bp.minRep}` : '立案接单',
                onClick: () => runAction(binding, 'heist_start', { blueprintId: bp.id }, rerender, { autoFillDraft: true }),
              }),
            ]),
          ]),
        );
      }
    } else if (underworldTab === 'intel') {
      body.appendChild(
        h(doc, 'div', { className: 'jh-gp-action-row' }, [
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            disabled: darkMarketBusy,
            text: darkMarketBusy ? '线人发回密报中…' : '✨ AI 实时刷新暗市暗盘',
            onClick: async () => {
              if (darkMarketBusy || typeof api?.phone?.generateSocialAppFeed !== 'function') return;
              darkMarketBusy = true;
              rerender();
              try {
                const res = await api.phone.generateSocialAppFeed({ appId: 'dark_market' });
                if (res?.ok && Array.isArray(res.data?.payload?.items) && res.data.payload.items.length > 0) {
                  darkMarketItems = res.data.payload.items;
                  onToast('暗市线人已传回最新密报！', 'info');
                } else {
                  onToast(res?.error?.message || '未连接副模型或返回为空', 'warn');
                }
              } finally {
                darkMarketBusy = false;
                rerender();
              }
            },
          }),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '💾 触发暗市 U 盘秘档剧场',
            onClick: () => runAction(binding, 'trigger_encounter', {
              triggerType: 'usb_leverage',
              zoneId: 'civic',
              girlId: topGirl.id,
              girlName: topGirl.name,
            }, rerender),
          }),
        ]),
      );

      if (darkMarketItems.length > 0) {
        for (const it of darkMarketItems) {
          body.appendChild(
            h(doc, 'div', { className: 'jh-gp-card' }, [
              h(doc, 'div', { className: 'jh-gp-card-title', text: `【暗语：${it.codeword || '灰门'}】${it.title || '暗盘线索'}` }),
              h(doc, 'div', { className: 'jh-gp-item-sub', text: `线人：${it.broker || '灰哥'} · 片区：${it.zone || '滨河'} · 报价：${it.price || '暗盘现结'} · 风险：${it.risk || '中'}` }),
              h(doc, 'p', { className: 'jh-gp-item-note', text: it.desc || '' }),
              h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '⚡ 按暗语赴约入戏',
                onClick: () => {
                  onFillInput?.(it.draftHint || `（我按暗语「${it.codeword || '灰门'}」动身去${it.zone || '滨河'}暗点找${it.broker || '线人'}接头。）`);
                  onToast('暗盘接头草稿已填入主输入框', 'info');
                },
              }),
            ]),
          );
        }
      } else {
        body.appendChild(h(doc, 'div', { className: 'jh-gp-tip', text: '点击上方「✨ AI 实时刷新暗市暗盘」即可结合最近剧情和你的江湖传闻，生成带暗语接头的活体黑市情报！' }));
      }

      // 全城舆情回响池展示
      body.appendChild(h(doc, 'div', { className: 'jh-gp-sec-title', text: '📡 全城江湖传闻回响池（自动喂给微博/贴吧/小红书/暗市 AI 刷新！）' }));
      const rumors = data.echoRumors || [];
      if (rumors.length === 0) {
        body.appendChild(h(doc, 'div', { className: 'jh-gp-tip', text: '你干完飙车甩铁骑、豪车截胡、黑市大案或端掉砸场混混后，全城传闻会自动沉淀在这里并引发贴吧/微博热议！' }));
      } else {
        for (const r of rumors) {
          body.appendChild(h(doc, 'div', { className: 'jh-gp-rumor', text: `🔥 ${r.text}` }));
        }
      }
    }

    wrap.appendChild(body);
    return wrap;
  }

  // ==================== 3. 🌃 不夜城 · 金河淘货 · 委托 · 整活游戏 App ====================
  function renderNightShopApp(model, rerender) {
    const doc = getDoc();
    const { binding, data } = getState(model, rerender);
    const wrap = h(doc, 'div', { className: 'jh-app-native jh-app-gp jh-app-nightshop', dataset: { nativeApp: 'night_shop' } });
    if (!data) return wrap;

    const p = data.player;
    const eff = data.activeVehicle.effective;
    const girls = getCandidateGirlNames(model, data);
    if (!girls.some(g => g.name === shopTargetGirl)) shopTargetGirl = girls[0]?.name || '';
    if (!girls.some(g => g.name === wheelTargetGirl)) wheelTargetGirl = girls[0]?.name || '';
    const selShopGirl = girls.find((g) => g.name === shopTargetGirl) || girls[0];
    const shopGirlProf = getGirlAffinityProfile(shopTargetGirl);

    wrap.appendChild(
      h(doc, 'div', { className: 'jh-gp-hero is-night' }, [
        h(doc, 'div', { className: 'jh-gp-hero-top' }, [
          h(doc, 'div', {}, [
            h(doc, 'div', { className: 'jh-gp-kicker', text: `金河夜生活与消遣 · 座驾排面 ★${eff.prestige}` }),
            h(doc, 'strong', { className: 'jh-gp-title', text: `兜里 ¥${p.cash.toLocaleString()} · 体力 ${p.stamina}/100` }),
          ]),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '🍸 今夜急电特殊局',
            onClick: () => runAction(binding, 'trigger_encounter', {
              triggerType: 'nightlife_sos',
              zoneId: 'river',
              girlId: selShopGirl?.id || '',
              girlName: shopTargetGirl,
            }, rerender),
          }),
        ]),
      ]),
    );

    wrap.appendChild(
      h(doc, 'div', { className: 'jh-gp-tabs' }, [
        ['nightlife', '🌃 不夜城'],
        ['shop', '🛍️ 金河淘货'],
        ['jobs', '💼 同城委托'],
        ['games', '🎲 整活游戏'],
      ].map(([id, label]) =>
        h(doc, 'button', {
          type: 'button',
          className: `jh-gp-tab${nightTab === id ? ' is-active' : ''}`,
          text: label,
          onClick: () => { nightTab = id; rerender(); },
        }),
      )),
    );

    const body = h(doc, 'div', { className: 'jh-gp-body' });

    if (nightTab === 'nightlife') {
      body.appendChild(
        h(doc, 'div', { className: 'jh-gp-row' }, [
          h(doc, 'div', { className: 'jh-gp-pills' }, ['全部', '局子', '暗盘', '红牌', '暗市'].map((b) =>
            h(doc, 'button', {
              type: 'button',
              className: `jh-gp-pill${nightlifeBoard === b ? ' is-active' : ''}`,
              text: b,
              onClick: () => { nightlifeBoard = b; rerender(); },
            }),
          )),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            disabled: nightlifeBusy,
            text: nightlifeBusy ? '刷盘中…' : '✨ AI 刷今夜局',
            onClick: async () => {
              if (nightlifeBusy || typeof api?.phone?.generateSocialAppFeed !== 'function') return;
              nightlifeBusy = true;
              rerender();
              try {
                const res = await api.phone.generateSocialAppFeed({ appId: 'nightlife' });
                if (res?.ok && Array.isArray(res.data?.payload?.items) && res.data.payload.items.length > 0) {
                  nightlifeItems = [...res.data.payload.items, ...NIGHTLIFE_SEEDS.slice(0, 2)];
                  onToast('已刷新今夜不夜城实盘！', 'info');
                } else {
                  onToast(res?.error?.message || '未连接副模型，保留本地夜场实盘', 'warn');
                }
              } finally {
                nightlifeBusy = false;
                rerender();
              }
            },
          }),
        ]),
      );

      const filter = api?.countyControl?.getPresetFilter?.();
      const list = nightlifeItems.filter(it => !filter?.hit(JSON.stringify(it)) &&
        (nightlifeBoard === '全部' || it.board === nightlifeBoard));
      for (const it of list) {
        body.appendChild(
          h(doc, 'div', { className: 'jh-gp-card' }, [
            h(doc, 'div', { className: 'jh-gp-card-title', text: `【${it.board || '局子'}】${it.venue || '金河夜场'} · ${it.title || ''}` }),
            h(doc, 'div', { className: 'jh-gp-item-sub', text: `${it.author || '经理'} · ${it.distance || '附近'} · ${it.price || '明码标价'}` }),
            h(doc, 'p', { className: 'jh-gp-item-note', text: it.desc || '' }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: eff.prestige >= 4 ? '👑 开豪车排面赴局' : '⚡ 立即赴局入戏',
              onClick: () => {
                const prestigeLine = eff.prestige >= 4 ? `我开着「${data.activeVehicle.name}」直接停在门口最显眼的位置，气场拉满地推门进场。` : '';
                onFillInput?.(`${prestigeLine}${it.draftHint || `我前往${it.venue || '夜场'}赴今晚的「${it.title}」局子。`}`);
                onToast('已将赴局草稿填入主输入框', 'info');
              },
            }),
          ]),
        );
      }
    } else if (nightTab === 'shop') {
      // 指定送礼对象 + 命定喜好剧透提示
      body.appendChild(
        h(doc, 'div', { className: 'jh-gp-card' }, [
          h(doc, 'div', { className: 'jh-gp-row' }, [
            h(doc, 'select', {
              className: 'jh-gp-select',
              value: shopTargetGirl,
              onChange: (e) => { shopTargetGirl = e.target.value; rerender(); },
            }, girls.map((g) => h(doc, 'option', { value: g.name, text: `送礼对象：${g.name}`, selected: g.name === shopTargetGirl }))),
          ]),
          h(doc, 'div', { className: 'jh-gp-tip', text: `💘 ${shopTargetGirl}的命定心头好：${shopGirlProf.prefGiftLabel}（送对触发 +50% 好感/情动暴击 + 现场换装验收剧场！）` }),
          h(doc, 'div', { className: 'jh-gp-row' }, [
            h(doc, 'input', {
              className: 'jh-gp-input',
              value: shopKeyword,
              placeholder: '输入想找的东西（如：白丝 / 项圈 / 甜品）让AI掌柜上货…',
              onInput: (e) => { shopKeyword = e.target.value; },
            }),
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              disabled: shopBusy,
              text: shopBusy ? '上货中…' : '✨ AI上新',
              onClick: async () => {
                if (shopBusy || typeof api?.phone?.generateSocialAppFeed !== 'function') return;
                shopBusy = true;
                rerender();
                try {
                  const res = await api.phone.generateSocialAppFeed({
                    appId: 'shop',
                    targetActor: shopTargetGirl,
                    topic: shopKeyword || `${shopTargetGirl}喜欢的穿搭和约会礼物`,
                  });
                  if (res?.ok && Array.isArray(res.data?.payload?.items) && res.data.payload.items.length > 0) {
                    shopAiItems = res.data.payload.items;
                    onToast('掌柜已按你的要求上新！', 'info');
                  } else {
                    onToast(res?.error?.message || '未连接副模型', 'warn');
                  }
                } finally {
                  shopBusy = false;
                  rerender();
                }
              },
            }),
          ]),
        ]),
      );

      const allGoods = [
        ...shopAiItems.map((x, idx) => ({ ...x, id: `ai_shop_${idx}`, isAi: true })),
        ...(data.shopCatalog || []),
      ];
      for (const item of allGoods) {
        const isSig = !item.isAi && isSignatureGiftForGirl(shopTargetGirl, item.id);
        body.appendChild(
          h(doc, 'div', { className: `jh-gp-item${isSig ? ' is-sig' : ''}` }, [
            h(doc, 'div', { className: 'jh-gp-item-main' }, [
              h(doc, 'strong', { text: `${item.name} · ¥${item.price}${isSig ? ' 💘命定暴击' : ''}` }),
              h(doc, 'div', { className: 'jh-gp-item-sub', text: `${item.shop || '金河百货'} · ${item.category || '好物'} · ${item.tag || ''}` }),
              h(doc, 'div', { className: 'jh-gp-item-note', text: item.desc || '' }),
            ]),
            h(doc, 'div', { className: 'jh-gp-item-ops' }, [
              h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                disabled: !shopTargetGirl,
                  text: shopTargetGirl ? `🎁 送${shopTargetGirl}` : '暂无送礼对象',
                onClick: () => runAction(binding, 'buy_shop_item', {
                  itemId: item.isAi ? '' : item.id,
                  customItem: item.isAi ? item : null,
                  mode: 'gift',
                  targetGirlId: selShopGirl?.id || '',
                  targetGirlName: shopTargetGirl,
                }, rerender, { autoFillDraft: true }),
              }),
              h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-ghost',
                text: item.staminaBoost ? '⚡ 自用回血' : '📦 进背包',
                onClick: () => runAction(binding, 'buy_shop_item', {
                  itemId: item.isAi ? '' : item.id,
                  customItem: item.isAi ? item : null,
                  mode: 'bag',
                }, rerender),
              }),
            ]),
          ]),
        );
      }
    } else if (nightTab === 'jobs') {
      body.appendChild(h(doc, 'div', { className: 'jh-gp-tip', text: '打工真实结算进兜里！若当前座驾匹配（两轮/四轮/暗格），自动享受 +25% 奖金加成！' }));
      for (const job of data.localJobs || []) {
        const matched =
          (job.vehicleBonus === 'two_wheel' && eff.type === 'two_wheel') ||
          (job.vehicleBonus === 'car' && eff.type === 'car') ||
          (job.vehicleBonus === 'stash' && eff.hasHiddenStash);
        body.appendChild(
          h(doc, 'div', { className: `jh-gp-item${matched ? ' is-active' : ''}` }, [
            h(doc, 'div', { className: 'jh-gp-item-main' }, [
              h(doc, 'strong', { text: `${job.title} · ¥${matched ? Math.round(job.pay * 1.25) : job.pay}${matched ? ' (+25%车加成)' : ''}` }),
              h(doc, 'div', { className: 'jh-gp-item-sub', text: `耗体力 ${job.staminaCost}${job.heatGain > 0 ? ` · 风声 +${job.heatGain}` : ' · 正规无风声'}` }),
              h(doc, 'div', { className: 'jh-gp-item-note', text: job.desc }),
            ]),
            h(doc, 'div', { className: 'jh-gp-item-ops' }, [
              h(doc, 'button', {
                type: 'button',
                className: 'jh-btn jh-btn-xs jh-btn-primary',
                text: '接单完工',
                onClick: () => runAction(binding, 'complete_job', { jobId: job.id }, rerender, { autoFillDraft: true }),
              }),
            ]),
          ]),
        );
      }
    } else if (nightTab === 'games') {
      // 1. 夜色大转盘 · 三阶连环加码赌约
      const stObj = WHEEL_STAGES.find((s) => s.stage === wheelStage) || WHEEL_STAGES[0];
      body.appendChild(
        h(doc, 'div', { className: 'jh-gp-card' }, [
          h(doc, 'div', { className: 'jh-gp-card-title', text: `💘 夜色大转盘 · ${stObj.title}（${stObj.badge}）` }),
          h(doc, 'div', { className: 'jh-gp-row' }, [
            h(doc, 'select', {
              className: 'jh-gp-select',
              value: wheelTargetGirl,
              onChange: (e) => { wheelTargetGirl = e.target.value; rerender(); },
            }, girls.map((g) => h(doc, 'option', { value: g.name, text: `对手：${g.name}`, selected: g.name === wheelTargetGirl }))),
            h(doc, 'div', { className: 'jh-gp-pills' }, [1, 2, 3].map((lv) =>
              h(doc, 'button', {
                type: 'button',
                className: `jh-gp-pill${wheelStage === lv ? ' is-active' : ''}`,
                text: `${lv}阶`,
                onClick: () => { wheelStage = lv; rerender(); },
              }),
            )),
          ]),
          h(doc, 'div', { className: 'jh-gp-wheel-box', text: wheelResult || '点击下方转一圈，连环加码直达第 3 阶包厢反锁终局 🎯' }),
          h(doc, 'div', { className: 'jh-gp-action-row' }, [
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '🎲 转一圈抽惩罚',
              onClick: () => {
                const pool = stObj.prompts;
                wheelResult = pool[Math.floor(Math.random() * pool.length)];
                rerender();
              },
            }),
            wheelResult
              ? h(doc, 'button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-warn',
                  text: wheelStage < 3 ? `🔥 不怂！加码升第 ${wheelStage + 1} 阶` : '💋 带入剧情履约！',
                  onClick: () => {
                    if (wheelStage < 3) {
                      wheelStage += 1;
                      const nextPool = (WHEEL_STAGES.find((s) => s.stage === wheelStage) || WHEEL_STAGES[2]).prompts;
                      wheelResult = nextPool[Math.floor(Math.random() * nextPool.length)];
                      rerender();
                    } else {
                      onFillInput?.(`（我和${wheelTargetGirl}在包厢玩夜色大转盘一路连环加码到第 3 阶，她愿赌服输抽中了：「${wheelResult}」，我笑着把门锁一扣，凑近看她怎么履约。）`);
                      onToast('终极赌约草稿已送入主输入框！', 'info');
                    }
                  },
                })
              : null,
            wheelResult
              ? h(doc, 'button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-ghost',
                  text: '发进主聊',
                  onClick: () => {
                    onFillInput?.(`（我和${wheelTargetGirl}玩起夜色大转盘，指针稳稳停在：「${wheelResult}」——我举着手机亮到她眼前笑问：「愿赌服输，可不许赖账哦！」）`);
                    onToast('已填入主输入框', 'info');
                  },
                })
              : null,
          ]),
        ]),
      );

      // 2. 金河幸运刮刮乐（¥20 真实扣款中奖入账）
      const initScratch = () => {
        const prizeTable = [0, 0, 0, 20, 50, 100, 200, 500, 2000];
        scratchCells = Array.from({ length: 6 }, () => {
          const r = Math.random();
          if (r > 0.96) return 2000;
          if (r > 0.88) return 200;
          if (r > 0.72) return 50;
          if (r > 0.55) return 20;
          return prizeTable[0];
        });
        scratchOpened = new Set();
        scratchSettled = false;
      };
      if (scratchCells.length === 0) initScratch();
      const scratchTotal = scratchCells.reduce((s, v, idx) => (scratchOpened.has(idx) ? s + v : s), 0);

      body.appendChild(
        h(doc, 'div', { className: 'jh-gp-card' }, [
          h(doc, 'div', { className: 'jh-gp-card-title', text: `🎫 金河幸运刮刮乐（¥20/张 · 当前已刮中 ¥${scratchTotal}）` }),
          h(doc, 'div', { className: 'jh-gp-scratch-grid' }, scratchCells.map((val, idx) => {
            const opened = scratchOpened.has(idx);
            return h(doc, 'button', {
              type: 'button',
              className: `jh-gp-scratch-cell${opened ? ' is-open' : ''}${opened && val > 0 ? ' is-win' : ''}`,
              text: opened ? (val > 0 ? `¥${val}` : '谢谢惠顾') : '刮开',
              onClick: async () => {
                if (opened) return;
                scratchOpened.add(idx);
                if (scratchOpened.size === scratchCells.length && !scratchSettled) {
                  scratchSettled = true;
                  const sum = scratchCells.reduce((a, b) => a + b, 0);
                  await runAction(binding, 'scratch_ticket', { cost: 20, prize: sum }, rerender);
                } else {
                  rerender();
                }
              },
            });
          })),
          h(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '🔄 换一张新刮刮乐',
            onClick: () => { initScratch(); rerender(); },
          }),
        ]),
      );

      // 3. 今日运势签
      body.appendChild(
        h(doc, 'div', { className: 'jh-gp-card' }, [
          h(doc, 'div', { className: 'jh-gp-card-title', text: '🔮 金河县今日运势签' }),
          fortuneResult
            ? h(doc, 'div', { className: 'jh-gp-fortune' }, [
                h(doc, 'strong', { text: fortuneResult.grade }),
                h(doc, 'p', { text: fortuneResult.luck }),
                h(doc, 'span', { text: fortuneResult.tip }),
              ])
            : h(doc, 'div', { className: 'jh-gp-tip', text: '摇一签测测今晚桃花运、黑市财路与风声吉凶！' }),
          h(doc, 'div', { className: 'jh-gp-action-row' }, [
            h(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '🎋 摇一签',
              onClick: () => {
                fortuneResult = FORTUNE_POOL[Math.floor(Math.random() * FORTUNE_POOL.length)];
                rerender();
              },
            }),
            fortuneResult
              ? h(doc, 'button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-ghost',
                  text: '拿签文去搭讪',
                  onClick: () => {
                    onFillInput?.(`（我摇出一支「${fortuneResult.grade}」签递到${wheelTargetGirl}眼前逗她：「签上说今晚桃花冲天，你瞧是不是应在你身上了？」）`);
                    onToast('已填入主输入框', 'info');
                  },
                })
              : null,
          ]),
        ]),
      );
    }

    wrap.appendChild(body);
    return wrap;
  }

  return {
    renderGarageApp,
    renderUnderworldApp,
    renderNightShopApp,
  };
}
