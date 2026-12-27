/**
 * 金河宇宙 OS 7.5 · 通用本地应用工坊适配层（纯数据，零 DOM）
 *
 * 作用：
 * 1. 当角色卡已声明 6.1 万象工坊生态（model.countyPhone.market 存在）时，100% 沿用原卡内核与 dispatch；
 * 2. 当角色卡为普通 6.0 / 6.1 县城卡或其他未声明 appEcosystem 的现代卡时，按局持久化提供完整的自由应用工坊，
 *    让所有现代卡都能在桌面直接打开「应用工坊」：AI 自由设计任意类 App、开关 16 项权限、一键克隆并安装到桌面。
 */

import { OPEN_PERMISSIONS, blankMarket, setApp } from './market.js';

const LOCAL_MARKET_KEY_PREFIX = 'jinhe_local_market_v1:';

export const LOCAL_MARKET_FEATURES = Object.freeze([
  'library',
  'studio',
  'local',
  'world',
  'map',
  'friends',
  'story',
  'economy',
  'food',
  'pool',
  'publish',
  ...OPEN_PERMISSIONS,
]);

function storageKey(scopeKey) {
  return `${LOCAL_MARKET_KEY_PREFIX}${String(scopeKey || 'default').slice(0, 160)}`;
}

export function loadLocalMarket(scopeKey) {
  const base = blankMarket();
  base.features = [...LOCAL_MARKET_FEATURES];
  try {
    if (typeof localStorage === 'undefined') return base;
    const raw = localStorage.getItem(storageKey(scopeKey));
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      ...base,
      ...parsed,
      apps: Array.isArray(parsed.apps) ? parsed.apps : [],
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
      events: Array.isArray(parsed.events) ? parsed.events : [],
      companies: parsed.companies && typeof parsed.companies === 'object' ? parsed.companies : {},
      features: [...LOCAL_MARKET_FEATURES],
      rev: Number(parsed.rev) || 0,
    };
  } catch {
    return base;
  }
}

export function saveLocalMarket(scopeKey, market) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(storageKey(scopeKey), JSON.stringify(market));
    return true;
  } catch {
    return false;
  }
}

export function dispatchLocalMarket(scopeKey, payload = {}, validFn = () => true) {
  if (payload?.type === 'market-ideas') {
    return {
      ok: true,
      data: ['金河夜宵打卡榜', '赛博塔罗占卜', '霓虹手速挑战', '私人任务盲盒'],
    };
  }
  const market = loadLocalMarket(scopeKey);
  try {
    const id = setApp(
      market,
      {
        ...payload,
        rev: market.rev,
      },
      {
        features: LOCAL_MARKET_FEATURES,
        valid: validFn,
        now: Math.floor(Date.now() / 60000),
      },
    );
    saveLocalMarket(scopeKey, market);
    return { ok: true, data: { id, rev: market.rev, market } };
  } catch (err) {
    return { ok: false, error: { code: 'LOCAL_MARKET_ERROR', message: err?.message || '保存应用失败' } };
  }
}

export function buildEffectiveMarketModel(model, scopeKey) {
  if (model?.countyPhone?.market) {
    return { model, isLocalFallback: false, stamp: model?.countyScope?.stamp || '' };
  }
  const stamp = `local:${scopeKey || 'default'}`;
  const market = loadLocalMarket(scopeKey);
  const nextModel = {
    ...(model || {}),
    countyScope: {
      ...(model?.countyScope || {}),
      key: scopeKey || 'default',
      stamp,
    },
    countyPhone: {
      ...(model?.countyPhone || {}),
      market,
      people: Array.isArray(model?.countyPhone?.people) ? model.countyPhone.people : [],
      day: Number(model?.countyPhone?.day) || 1,
      minute: Number(model?.countyPhone?.minute) || 1260,
    },
  };
  return { model: nextModel, isLocalFallback: true, stamp };
}
