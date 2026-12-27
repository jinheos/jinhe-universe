import { OFFICIAL_PURCHASABLE_PROPERTIES } from '../../core/county_purchasable_properties.js';
/**
 * 金河宇宙 OS 7.0 · 金河江湖全联动玩法懒加载服务模块
 *
 * 按需加载，避免增加 SillyTavern 启动静态入口体积；
 * 统一桥接卡内实时 __jinheUniverseEngine、MVU stat_data 与本地/内存持久化，
 * 完整支持 28 车 + 14 改装 + 6 天气 + 13 片区风声 + 6 暗货 + 4 奇物 + 4 劫案 + 12 大特殊剧场 + 全城舆情回响。
 */

import {
  BASE_VEHICLES,
  COUNTY_WEATHERS,
  COUNTY_ZONE_DEFAULTS,
  HEIST_BLUEPRINTS,
  LOCAL_JOBS,
  SHOP_CATALOG,
  VEHICLE_COLORS,
  VEHICLE_MODS,
  computeEffectiveVehicleStats,
  computePatrolCheckRisk,
  getWeatherById,
  gtaHeatStars,
  rollContrabandMarketPrices,
} from '../../core/county_gameplay_engine.js';
import {
  DARK_MARKET_ARTIFACTS,
  buildSpecialEncounter,
  isSignatureGiftForGirl,
} from '../../core/county_story_events.js';

function cloneJson(obj) {
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch {
    return null;
  }
}

function getLiveUniverseEngine() {
  try {
    if (globalThis?.__jinheUniverseEngine && typeof globalThis.__jinheUniverseEngine.getSnapshot === 'function') {
      return globalThis.__jinheUniverseEngine;
    }
    if (typeof window !== 'undefined' && window.parent?.__jinheUniverseEngine) {
      return window.parent.__jinheUniverseEngine;
    }
  } catch {}
  return null;
}

function defaultZones() {
  const out = {};
  for (const [zid, z] of Object.entries(COUNTY_ZONE_DEFAULTS)) {
    out[zid] = { ...z };
  }
  return out;
}

function createBaseLocalState() {
  return {
    activeVehicleId: 'ebike_mod',
    ownedVehicleIds: ['walk', 'ebike_stock', 'ebike_mod'],
    vehicleMods: {},
    vehicleMeta: {},
    customVehicles: [],
    weatherId: 'clear_breeze',
    zones: defaultZones(),
    marketSeed: 1,
    localCash: 1280,
    localStamina: 90,
    localHeatLevel: 0,
    localBlackMarketRep: 0,
    localItems: [],
    localContraband: [],
    localActiveHeist: null,
    darkArtifacts: { ownedIds: [], jammerCharges: 0, grayDeedAvailable: false },
    echoRumors: [],
  };
}

export function createCountyGameplayService({ writes, getPresetFilter, memStore, okResp, errResp }) {
  const storeMap = memStore || new Map();

  function loadLocal(gpKey, strict = false) {
    const base = createBaseLocalState();
    try {
      const raw = typeof localStorage !== 'undefined'
        ? localStorage.getItem(gpKey)
        : storeMap.get(gpKey) || null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return {
            ...base,
            ...parsed,
            zones: { ...defaultZones(), ...(parsed.zones || {}) },
            ownedVehicleIds: Array.isArray(parsed.ownedVehicleIds) && parsed.ownedVehicleIds.length
              ? parsed.ownedVehicleIds
              : base.ownedVehicleIds,
          };
        }
      }
      if (strict && raw != null) return null;
    } catch {
      if (strict) return null;
    }
    return base;
  }

  function saveLocal(gpKey, st) {
    const encoded = JSON.stringify(st);
    const storage = typeof localStorage === 'undefined' ? null : localStorage;
    const before = storage ? storage.getItem(gpKey) : storeMap.get(gpKey);
    if (storage) storage.setItem(gpKey, encoded);
    else storeMap.set(gpKey, encoded);
    return () => {
      if ((storage ? storage.getItem(gpKey) : storeMap.get(gpKey)) !== encoded) return false;
      if (storage) {
        if (before == null) storage.removeItem(gpKey);
        else storage.setItem(gpKey, before);
      } else if (before == null) storeMap.delete(gpKey);
      else storeMap.set(gpKey, before);
      return true;
    };
  }

  function getGameplayState({ scopeKey, requestId = null } = {}, draft = null) {
    const gpKey = 'jinhe_county_gameplay_v1:' + (scopeKey ?? writes.capture().key);
    const local = draft?.local ?? loadLocal(gpKey);
    const engine = getLiveUniverseEngine();
    let engSnap = null;
    try {
      engSnap = engine ? (engine.getSnapshot?.() || engine.getPhoneWorldSnapshot?.() || null) : null;
    } catch {}

    const engStore = engSnap?.world || engSnap?.store || engSnap || null;
    const activeVehicleId = String(engStore?.activeVehicleId || engSnap?.activeVehicle?.id || local.activeVehicleId || 'ebike_mod');
    const ownedSet = new Set([
      'walk',
      'ebike_stock',
      'ebike_mod',
      ...(Array.isArray(local.ownedVehicleIds) ? local.ownedVehicleIds : []),
      ...(Array.isArray(engStore?.ownedVehicleIds) ? engStore.ownedVehicleIds : []),
    ]);
    const vehicleMods = { ...(local.vehicleMods || {}), ...(engStore?.vehicleMods || {}) };
    const vehicleMeta = { ...(local.vehicleMeta || {}), ...(engStore?.vehicleMeta || {}) };
    const customVehicles = Array.isArray(engStore?.customVehicles) && engStore.customVehicles.length > 0
      ? engStore.customVehicles
      : Array.isArray(local.customVehicles) ? local.customVehicles : [];

    const catalogVehicles = [
      ...BASE_VEHICLES.map((v) => ({
        ...v,
        source: 'core',
        owned: Boolean(v.defaultOwned || ownedSet.has(v.id)),
        installedMods: Array.isArray(vehicleMods[v.id]) ? vehicleMods[v.id] : [],
        meta: vehicleMeta[v.id] || { nickname: '', plate: '', color: '原厂色' },
      })),
      ...customVehicles.map((cv) => ({
        ...cv,
        source: 'custom',
        owned: true,
        installedMods: Array.isArray(vehicleMods[cv.id]) ? vehicleMods[cv.id] : [],
        meta: vehicleMeta[cv.id] || { nickname: '', plate: '', color: '原厂色' },
      })),
    ].map((v) => ({
      ...v,
      effective: computeEffectiveVehicleStats(v, v.installedMods),
    }));

    const activeVehicle = catalogVehicles.find((v) => v.id === activeVehicleId && v.owned)
      || catalogVehicles.find((v) => v.id === 'ebike_mod')
      || catalogVehicles[0];

    const rawWeatherId = engStore?.weather?.id || engSnap?.weather?.id || local.weatherId || 'clear_breeze';
    const weather = getWeatherById(rawWeatherId);

    const zones = {};
    const engZones = engStore?.zones || engSnap?.zones || {};
    for (const [zid, def] of Object.entries(COUNTY_ZONE_DEFAULTS)) {
      const localZ = local.zones?.[zid] || {};
      const engZ = engZones?.[zid] || {};
      const heat = Math.max(0, Math.min(100, Math.round(Number(engZ.heat ?? localZ.heat ?? def.heat) || 0)));
      zones[zid] = {
        ...def,
        ...localZ,
        ...engZ,
        heat,
        stars: gtaHeatStars(heat),
      };
    }

    const filter = getPresetFilter();
    const sd = filter.view(draft?.sd ?? writes.locate().statData);
    const mvuAvailable = Boolean(sd && typeof sd === 'object');
    const pl = mvuAvailable && sd.player && typeof sd.player === 'object' ? sd.player : {};
    const cash = mvuAvailable && pl.cash !== undefined ? Number(pl.cash) || 0 : Number(local.localCash) || 1280;
    const stamina = mvuAvailable && pl.stamina !== undefined ? Number(pl.stamina) || 0 : Number(local.localStamina) || 90;
    const heatLevel = mvuAvailable && pl.heat_level !== undefined ? Number(pl.heat_level) || 0 : Number(local.localHeatLevel) || 0;
    const blackMarketRep = mvuAvailable && pl.black_market_rep !== undefined
      ? Number(pl.black_market_rep) || 0
      : Number(local.localBlackMarketRep) || 0;
    const items = mvuAvailable && Array.isArray(pl.items) ? [...pl.items] : [...(local.localItems || [])];
    const contraband = mvuAvailable && Array.isArray(pl.contraband)
      ? cloneJson(pl.contraband) || []
      : cloneJson(local.localContraband) || [];
    const activeHeist = mvuAvailable && pl.active_heist !== undefined
      ? cloneJson(pl.active_heist)
      : cloneJson(local.localActiveHeist);

    const contrabandCount = contraband.reduce((sum, it) => sum + Math.max(1, Number(it?.qty) || 1), 0);
    const cargoCap = Math.max(2, (Number(activeVehicle?.effective?.cargo) || 0) * 2 + 2);
    const overallCheckRisk = computePatrolCheckRisk({
      vehicle: activeVehicle,
      installedModIds: activeVehicle?.installedMods || [],
      zoneHeat: zones.old?.heat ?? 25,
      wantedLevel: heatLevel,
      contrabandCount,
      weatherId: weather.id,
    });
    const marketPrices = rollContrabandMarketPrices(local.marketSeed || 1, zones);

    const activeGirls = mvuAvailable && sd.active_girls && typeof sd.active_girls === 'object'
      ? Object.entries(sd.active_girls).map(([gid, g]) => ({
          id: gid,
          name: String(g?.name || gid),
          favor: Number(g?.affinity ?? g?.favor ?? g?.affection ?? 0) || 0,
          lust: Number(g?.body_status?.arousal ?? g?.lust ?? 0) || 0,
          present: g?.present !== false,
        }))
      : [];

    return okResp(requestId, {
      writeRevision: draft ? undefined : writes.capture().revision,
      engineLive: Boolean(engine),
      mvuAvailable,
      activeVehicleId: activeVehicle.id,
      activeVehicle,
      ownedVehicleIds: [...ownedSet],
      catalogVehicles,
      modsCatalog: VEHICLE_MODS,
      colorsCatalog: VEHICLE_COLORS,
      weathersCatalog: COUNTY_WEATHERS,
      weather,
      zones,
      marketSeed: local.marketSeed || 1,
      marketPrices,
      heistBlueprints: HEIST_BLUEPRINTS,
      shopCatalog: SHOP_CATALOG,
      localJobs: LOCAL_JOBS.filter(job => !filter.hit(JSON.stringify(job))),
      overallCheckRisk,
      darkArtifacts: {
        ownedIds: Array.isArray(local.darkArtifacts?.ownedIds) ? local.darkArtifacts.ownedIds : [],
        jammerCharges: Math.max(0, Number(local.darkArtifacts?.jammerCharges) || 0),
        grayDeedAvailable: Boolean(local.darkArtifacts?.grayDeedAvailable),
        catalog: DARK_MARKET_ARTIFACTS,
      },
      echoRumors: Array.isArray(local.echoRumors) ? local.echoRumors.filter(post => !filter.hit(JSON.stringify(post))).slice(0, 8) : [],
      player: {
        cash,
        stamina,
        heatLevel,
        blackMarketRep,
        items,
        contraband,
        contrabandCount,
        cargoCap,
        activeHeist,
      },
      activeGirls,
    });
  }

  async function mutateGameplay(options = {}) {
    const target = writes.capture();
    const error = writes.check(target, options);
    if (error) return error;
    const { action = '', scopeKey = target.key, payload = {}, requestId = null } = options;
    const gpKey = 'jinhe_county_gameplay_v1:' + scopeKey;
    const local = loadLocal(gpKey, true);
    if (!local) return errResp(requestId, 'LOCAL_UNREADABLE', '无法读取本地玩法记录，已取消操作以保留原数据。');
    const engine = getLiveUniverseEngine();
    let snapshot;
    try { snapshot = engine?.getSnapshot?.(); } catch {
      return errResp(requestId, 'WORLD_UNAVAILABLE', '卡内世界尚未就绪，请稍后重试。');
    }
    const live = snapshot?.world || snapshot?.store || snapshot;
    if (snapshot?.activeCountyCard === false || (snapshot?.scopeKey && target.stCtx?.getCurrentChatId?.() &&
        snapshot.scopeKey !== target.stCtx.getCurrentChatId())) {
      return errResp(requestId, 'STALE_TARGET', '卡内世界正在切换，请稍后重试。');
    }
    if (live?.weather?.id) local.weatherId = live.weather.id;
    for (const [id, zone] of Object.entries(local.zones)) {
      if (live?.zones?.[id]?.heat != null) zone.heat = live.zones[id].heat;
    }
    const beforeWeather = local.weatherId;
    const beforeHeat = Object.fromEntries(Object.entries(local.zones).map(([id,z]) => [id,z.heat]));
    let notifyEngine;
    const sd = JSON.parse(target.raw);
    const filter = getPresetFilter();
    if (filter.hit(JSON.stringify(payload)) || filter.blocked(sd.active_girls?.[payload.targetGirlId]) ||
        filter.blocked(sd.active_girls?.[payload.effects?.girlId])) {
      return errResp(requestId, 'HIDDEN_PRESET', '这位人物已隐藏，操作已取消。');
    }
    if (action === 'buy_shop_item' && payload.mode === 'gift' && !payload.targetGirlId && !payload.targetGirlName)
      return errResp(requestId, 'NO_TARGET', '请先选择可见人物。');
    const encounter = (type, context) => {
      if (filter.active && !context.girlName && !context.activeGirls?.length) return null;
      const event = buildSpecialEncounter(type, context);
      return filter.hit(JSON.stringify(event)) ? null : event;
    };
    if (!sd.player || typeof sd.player !== 'object' || Array.isArray(sd.player)) {
      return errResp(requestId, 'MVU_NOT_FOUND', '当前回答缺少玩家变量，请等待加载后刷新。');
    }

    const getCash = () => (Number(sd.player.cash ?? 0) || 0);
    const setCash = (v) => {
      const next = Math.max(0, Math.round(Number(v) || 0));
      sd.player.cash = next;
      local.localCash = next;
    };
    const getStamina = () => (Number(sd.player.stamina ?? 90) || 0);
    const setStamina = (v) => {
      const next = Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
      sd.player.stamina = next;
      local.localStamina = next;
    };
    const getHeatLevel = () => (Number(sd.player.heat_level ?? 0) || 0);
    const setHeatLevel = (v) => {
      const next = Math.max(0, Math.min(5, Math.round(Number(v) || 0)));
      sd.player.heat_level = next;
      local.localHeatLevel = next;
    };
    const getRep = () => (Number(sd.player.black_market_rep ?? 0) || 0);
    const setRep = (v) => {
      const next = Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
      sd.player.black_market_rep = next;
      local.localBlackMarketRep = next;
    };
    const getContraband = () => (Array.isArray(sd.player.contraband)
      ? sd.player.contraband
      : Array.isArray(local.localContraband) ? local.localContraband : []);
    const setContraband = (arr) => {
      const next = Array.isArray(arr) ? arr : [];
      sd.player.contraband = next;
      local.localContraband = next;
    };
    const getActiveHeist = () => (sd.player.active_heist !== undefined
      ? sd.player.active_heist
      : local.localActiveHeist);
    const setActiveHeist = (obj) => {
      sd.player.active_heist = obj;
      local.localActiveHeist = obj;
    };
    const bumpZoneHeat = (zid, delta) => {
      if (!zid || !local.zones[zid]) return;
      local.zones[zid].heat = Math.max(0, Math.min(100, Math.round((Number(local.zones[zid].heat) || 0) + delta)));
    };

    let mvuDirty = false;
    let message = '';
    let draftPrompt = '';
    let triggeredEncounter = null;
    if (!local.darkArtifacts || typeof local.darkArtifacts !== 'object') {
      local.darkArtifacts = { ownedIds: [], jammerCharges: 0, grayDeedAvailable: false };
    }
    if (!Array.isArray(local.darkArtifacts.ownedIds)) local.darkArtifacts.ownedIds = [];
    if (!Array.isArray(local.echoRumors)) local.echoRumors = [];

    const pushEchoRumor = (text) => {
      const clean = String(text || '').trim().slice(0, 140);
      if (!clean) return;
      local.echoRumors = [
        { id: `echo_${Date.now()}`, text: clean, at: new Date().toISOString() },
        ...local.echoRumors.filter((r) => r && r.text !== clean),
      ].slice(0, 8);
    };

    const consumeJammerIfAny = () => {
      if ((Number(local.darkArtifacts?.jammerCharges) || 0) > 0) {
        local.darkArtifacts.jammerCharges -= 1;
        return true;
      }
      return false;
    };

    const findGirl = (gid, name) => {
      const pool = sd.active_girls || {};
      if (gid) {
        const entry = Object.hasOwn(pool, gid) && pool[gid];
        return entry && (!name || name === gid || name === entry.name) ? [gid, entry] : null;
      }
      const matches = Object.entries(pool).filter(([, g]) => name && g?.name === name);
      return matches.length === 1 ? matches[0] : null;
    };
    const applyGirlDelta = (gid, girlName, favorDelta = 0, lustDelta = 0) => {
      const found = findGirl(gid, girlName);
      if (!found || filter.blocked(found[1]) || filter.hit(found[0])) return null;
      const [id, entry] = found;
      const old = Number(entry.affinity ?? entry.favor ?? entry.affection ?? 0) || 0;
      const next = Math.max(0, Math.min(100, old + favorDelta));
      if (favorDelta) {
        const record = sd.collection?.roster?.[id];
        for (const ref of [entry, record, record?.snapshot]) {
          if (!ref || typeof ref !== 'object') continue;
          ref.affinity = next;
          for (const legacy of ['favor', 'affection']) if (Object.hasOwn(ref, legacy)) ref[legacy] = next;
        }
      }
      if (lustDelta) {
        if (!entry.body_status || typeof entry.body_status !== 'object') entry.body_status = {};
        entry.body_status.arousal = Math.max(0, Math.min(100, (Number(entry.body_status.arousal) || 0) + lustDelta));
      }
      return next - old;
    };

    const findVehicle = (vid) =>
      BASE_VEHICLES.find((v) => v.id === vid) ||
      (local.customVehicles || []).find((v) => v.id === vid) ||
      null;

    if (action === 'set_vehicle') {
      const vid = String(payload.vehicleId || '');
      const target = findVehicle(vid);
      if (!target) return errResp(requestId, 'NOT_FOUND', '未找到该座驾');
      const owned = target.defaultOwned || local.ownedVehicleIds.includes(vid) || (local.customVehicles || []).some((c) => c.id === vid);
      if (!owned) return errResp(requestId, 'NOT_OWNED', '请先在金河车行提车');
      local.activeVehicleId = vid;
      notifyEngine = () => { engine?.setVehicle?.(vid); };
      message = `已切换出车座驾：${target.name}`;
    } else if (action === 'buy_vehicle') {
      const vid = String(payload.vehicleId || '');
      const target = findVehicle(vid);
      if (!target) return errResp(requestId, 'NOT_FOUND', '车行没有这辆车');
      const charge = payload.chargeCash !== false;
      const price = Math.max(0, Number(target.price) || 0);
      if (charge && !local.ownedVehicleIds.includes(vid) && !target.defaultOwned) {
        if (getCash() < price) {
          return errResp(requestId, 'INSUFFICIENT_CASH', `手头现金 ¥${getCash().toLocaleString()} 不足，提车需要 ¥${price.toLocaleString()}`);
        }
        setCash(getCash() - price);
        mvuDirty = true;
      }
      if (!local.ownedVehicleIds.includes(vid)) local.ownedVehicleIds.push(vid);
      local.activeVehicleId = vid;
      notifyEngine = () => { engine?.buyVehicle?.(vid); };
      message = `喜提新车「${target.name}」${charge && price > 0 ? `（实付 ¥${price.toLocaleString()}）` : ''}，已设为当前座驾！`;
      draftPrompt = `（我去金河车行拍板提了辆「${target.name}」，拿到车钥匙发动试了一圈，直接把爱车开上街。）`;
    } else if (action === 'sell_vehicle') {
      const vid = String(payload.vehicleId || '');
      const target = BASE_VEHICLES.find((v) => v.id === vid);
      if (!target || target.defaultOwned || !local.ownedVehicleIds.includes(vid)) {
        return errResp(requestId, 'CANNOT_SELL', '默认座驾或未拥有车辆不支持二手回收');
      }
      const refund = Math.round((Number(target.price) || 0) * 0.7);
      local.ownedVehicleIds = local.ownedVehicleIds.filter((id) => id !== vid);
      delete local.vehicleMods[vid];
      delete local.vehicleMeta[vid];
      if (local.activeVehicleId === vid) local.activeVehicleId = 'ebike_mod';
      setCash(getCash() + refund);
      mvuDirty = true;
      notifyEngine = () => { engine?.sellVehicle?.(vid); };
      message = `已七折回收「${target.name}」，回款 ¥${refund.toLocaleString()}`;
    } else if (action === 'toggle_mod') {
      const vid = String(payload.vehicleId || local.activeVehicleId || '');
      const modId = String(payload.modId || '');
      const install = payload.install !== false;
      const target = findVehicle(vid);
      const mod = VEHICLE_MODS.find((m) => m.id === modId);
      if (!target || !mod || target.type !== mod.target) {
        return errResp(requestId, 'INVALID_MOD', '该改装件不适配当前车型');
      }
      const cur = new Set(Array.isArray(local.vehicleMods[vid]) ? local.vehicleMods[vid] : []);
      const charge = payload.chargeCash !== false;
      if (install && !cur.has(modId)) {
        if (charge && getCash() < mod.price) {
          return errResp(requestId, 'INSUFFICIENT_CASH', `现金不足，安装「${mod.name}」需 ¥${mod.price.toLocaleString()}`);
        }
        if (charge) {
          setCash(getCash() - mod.price);
          mvuDirty = true;
        }
        cur.add(modId);
        message = `已为「${target.name}」加装【${mod.tag}】${charge ? `（-¥${mod.price.toLocaleString()}）` : ''}`;
      } else if (!install && cur.has(modId)) {
        cur.delete(modId);
        const refund = Math.round(mod.price * 0.5);
        if (charge) {
          setCash(getCash() + refund);
          mvuDirty = true;
        }
        message = `已拆除【${mod.tag}】${charge ? `，折价退回 ¥${refund.toLocaleString()}` : ''}`;
      }
      local.vehicleMods[vid] = [...cur];
      notifyEngine = () => { engine?.toggleVehicleMod?.(vid, modId, install); };
    } else if (action === 'update_vehicle_meta') {
      const vid = String(payload.vehicleId || local.activeVehicleId || '');
      const prev = local.vehicleMeta[vid] || {};
      const nextMeta = {
        nickname: payload.nickname !== undefined ? String(payload.nickname).trim().slice(0, 20) : (prev.nickname || ''),
        plate: payload.plate !== undefined ? String(payload.plate).trim().slice(0, 14) : (prev.plate || ''),
        color: VEHICLE_COLORS.includes(payload.color) ? payload.color : (prev.color || '原厂色'),
      };
      local.vehicleMeta[vid] = nextMeta;
      notifyEngine = () => { engine?.updateVehicleMeta?.(vid, nextMeta); };
      message = '已更新爱车昵称、车牌与漆色';
    } else if (action === 'add_custom_vehicle') {
      const name = String(payload.name || '').trim().slice(0, 24);
      if (!name) return errResp(requestId, 'MISSING_NAME', '请填写自定义车型名称');
      const vType = payload.type === 'two_wheel' ? 'two_wheel' : 'car';
      const cv = {
        id: `custom_veh_${Date.now()}`,
        brand: String(payload.brand || '定制').trim().slice(0, 12) || '定制',
        name,
        category: vType === 'two_wheel' ? 'moto' : 'luxury',
        type: vType,
        price: Math.max(0, Math.round(Number(payload.price) || 0)),
        speed: Math.max(1, Math.min(6, Number(payload.speed) || (vType === 'car' ? 4.2 : 3.5))),
        seats: Math.max(1, Math.min(8, Math.round(Number(payload.seats) || (vType === 'car' ? 4 : 2)))),
        rainCover: vType === 'car',
        checkRisk: Math.max(0, Math.min(4, Math.round(Number(payload.checkRisk) || 1))),
        prestige: Math.max(1, Math.min(5, Math.round(Number(payload.prestige) || 4))),
        privacy: Math.max(1, Math.min(5, Math.round(Number(payload.privacy) || (vType === 'car' ? 3 : 1)))),
        cargo: Math.max(0, Math.min(4, Math.round(Number(payload.cargo) || 2))),
        note: String(payload.note || '玩家定制入库座驾').trim().slice(0, 80),
        source: 'custom',
        owned: true,
      };
      local.customVehicles = [cv, ...(local.customVehicles || [])].slice(0, 30);
      local.activeVehicleId = cv.id;
      notifyEngine = () => { engine?.addCustomVehicle?.(cv); };
      message = `自定义新车「${cv.name}」已入库并设为当前座驾！`;
    } else if (action === 'remove_custom_vehicle') {
      const vid = String(payload.vehicleId || '');
      local.customVehicles = (local.customVehicles || []).filter((c) => c.id !== vid);
      if (local.activeVehicleId === vid) local.activeVehicleId = 'ebike_mod';
      notifyEngine = () => { engine?.removeCustomVehicle?.(vid); };
      message = '已移除该自建载具';
    } else if (action === 'set_weather') {
      const w = getWeatherById(String(payload.weatherId || 'clear_breeze'));
      local.weatherId = w.id;
      message = `金河县实时气象已切为：${w.icon} ${w.name}`;
    } else if (action === 'adjust_zone_heat') {
      const zid = String(payload.zoneId || 'old');
      if (!local.zones[zid]) return errResp(requestId, 'INVALID_ZONE', '未找到该片区');
      if (payload.exactHeat !== undefined) {
        local.zones[zid].heat = Math.max(0, Math.min(100, Math.round(Number(payload.exactHeat) || 0)));
      } else {
        bumpZoneHeat(zid, Number(payload.delta) || 0);
      }
      message = `${local.zones[zid].short}片区风声调整为 ${local.zones[zid].heat}（${gtaHeatStars(local.zones[zid].heat)}星）`;
    } else if (action === 'lay_low') {
      const mode = payload.mode === 'bribe' ? 'bribe' : 'hideout';
      const zid = String(payload.zoneId || '');
      if (mode === 'bribe') {
        const cost = 2500;
        if (getCash() < cost) return errResp(requestId, 'INSUFFICIENT_CASH', `暗门打点疏通需要 ¥${cost.toLocaleString()}`);
        setCash(getCash() - cost);
        setHeatLevel(Math.max(0, getHeatLevel() - 1));
        setRep(getRep() + 3);
        for (const k of Object.keys(local.zones)) {
          if (local.zones[k].heat >= 24 || k === zid) bumpZoneHeat(k, -18);
        }
        mvuDirty = true;
        message = '已花 ¥2,500 走暗门打点疏通：高风声片区大幅降温，通缉 -1 星，黑市信誉 +3！';
        draftPrompt = '（我给滨河暗门中间人塞了 ¥2,500 烟茶费打点关系，没过半小时街面卡口的风声明显松了下来。）';
      } else {
        if (getStamina() < 15) return errResp(requestId, 'LOW_STAMINA', '体力不足 15 点，先喝瓶红牛/东鹏回体力吧');
        setStamina(getStamina() - 15);
        setHeatLevel(Math.max(0, getHeatLevel() - 1));
        if (zid && local.zones[zid]) {
          bumpZoneHeat(zid, -16);
        } else {
          const hottest = Object.values(local.zones).sort((a, b) => b.heat - a.heat)[0];
          if (hottest) bumpZoneHeat(hottest.id, -14);
        }
        mvuDirty = true;
        message = '已在偏僻窝点避风头歇息：体力 -15，通缉 -1 星，高危片区风声回落！';
        draftPrompt = '（我把车藏进西河/桥北偏僻巷尾，关掉手机定位稳稳避了阵风头，等街面警灯散去才重新露面。）';
      }
    } else if (action === 'refresh_market') {
      local.marketSeed = (Number(local.marketSeed) || 1) + 1;
      message = '暗市行情已刷新，快看哪条片区溢价急收！';
    } else if (action === 'trade_contraband') {
      const mode = payload.mode === 'sell' ? 'sell' : 'buy';
      const itemId = String(payload.itemId || '');
      const qty = Math.max(1, Math.min(20, Math.round(Number(payload.qty) || 1)));
      const prices = rollContrabandMarketPrices(local.marketSeed || 1, local.zones);
      const spec = prices.find((it) => it.id === itemId);
      if (!spec) return errResp(requestId, 'INVALID_ITEM', '暗市没有这批货');
      const bag = cloneJson(getContraband()) || [];
      const activeVeh = findVehicle(local.activeVehicleId) || BASE_VEHICLES[2];
      const eff = computeEffectiveVehicleStats(activeVeh, local.vehicleMods[activeVeh.id] || []);
      const cargoCap = Math.max(2, eff.cargo * 2 + 2);
      const curTotal = bag.reduce((s, x) => s + Math.max(1, Number(x?.qty) || 1), 0);

      if (mode === 'buy') {
        if (curTotal + qty > cargoCap) {
          return errResp(requestId, 'CARGO_FULL', `当前座驾载货上限 ${cargoCap} 件（已有 ${curTotal} 件），去车库加装【隐藏暗格】或换四轮吧！`);
        }
        const totalCost = spec.buyPrice * qty;
        if (getCash() < totalCost) {
          return errResp(requestId, 'INSUFFICIENT_CASH', `现金不足，进货 ${qty} 件需 ¥${totalCost.toLocaleString()}`);
        }
        setCash(getCash() - totalCost);
        const existing = bag.find((x) => x.id === itemId);
        if (existing) existing.qty = (Number(existing.qty) || 1) + qty;
        else bag.push({ id: spec.id, name: spec.name, qty, risk: spec.risk, value: spec.buyPrice });
        setContraband(bag);
        const jammed = consumeJammerIfAny();
        if (!jammed) bumpZoneHeat(spec.hotZone, Math.min(10, spec.risk * 2));
        mvuDirty = true;
        message = `暗市进货成功：${spec.name} ×${qty}（-¥${totalCost.toLocaleString()}）${jammed ? ' · 📵干扰器生效 0风声' : ''}，已藏入车舱！`;
        draftPrompt = `（我趁夜在暗市收进 ${qty} 批「${spec.name}」塞进座驾夹层，发动车子准备转去${spec.hotZoneName}高价出货。）`;
        if (spec.id === 'cb_usb_dossier') {
          const curSnap = getGameplayState({ scopeKey }, { local, sd })?.data || {};
          triggeredEncounter = encounter('usb_leverage', {
            ...curSnap,
            zone: local.zones[spec.hotZone],
            girlName: payload.targetGirlName || curSnap.activeGirls?.[0]?.name || (filter.active ? '' : '林雅琪'),
            girlId: payload.targetGirlId || curSnap.activeGirls?.[0]?.id || '',
          });
        }
      } else {
        const idx = bag.findIndex((x) => x.id === itemId);
        if (idx < 0) return errResp(requestId, 'NO_STOCK', '车上没有这批违禁品');
        const have = Math.max(1, Number(bag[idx].qty) || 1);
        const sellQty = Math.min(have, qty);
        const revenue = spec.sellPrice * sellQty;
        setCash(getCash() + revenue);
        setRep(getRep() + 4 * sellQty);
        if (have <= sellQty) bag.splice(idx, 1);
        else bag[idx].qty = have - sellQty;
        setContraband(bag);
        const jammed = consumeJammerIfAny();
        if (!jammed) {
          bumpZoneHeat(spec.hotZone, Math.min(14, spec.risk * 3));
          if ((local.zones[spec.hotZone]?.heat || 0) >= 65) setHeatLevel(Math.min(5, getHeatLevel() + 1));
        }
        mvuDirty = true;
        pushEchoRumor(`昨晚${spec.hotZoneName}暗门有人一口气出掉一批「${spec.name}」，现钞结得贼利索。`);
        message = `销赃成交！卖出「${spec.name}」×${sellQty}，净收 ¥${revenue.toLocaleString()}，黑市信誉 +${4 * sellQty}${jammed ? '（📵干扰器生效 0风声）' : ''}！`;
        draftPrompt = `（我把「${spec.name}」×${sellQty} 准点送到${spec.hotZoneName}暗门线人手里，当场点清 ¥${revenue.toLocaleString()} 现钞收进兜里。）`;
        if (spec.risk >= 3 || (local.zones[spec.hotZone]?.heat || 0) >= 34) {
          const curSnap = getGameplayState({ scopeKey }, { local, sd })?.data || {};
          triggeredEncounter = encounter('accomplice_caught', {
            ...curSnap,
            zone: local.zones[spec.hotZone],
            girlName: payload.targetGirlName || curSnap.activeGirls?.[0]?.name || (filter.active ? '' : '陈梦瑶'),
            girlId: payload.targetGirlId || curSnap.activeGirls?.[0]?.id || '',
          });
        }
      }
    } else if (action === 'heist_start') {
      const bp = HEIST_BLUEPRINTS.find((h) => h.id === String(payload.blueprintId || ''));
      if (!bp) return errResp(requestId, 'INVALID_HEIST', '未找到该高危行动');
      if (getRep() < bp.minRep) {
        return errResp(requestId, 'LOW_REP', `黑市信誉需达到 ${bp.minRep} 才能接这单（当前 ${getRep()}）`);
      }
      setActiveHeist({ id: bp.id, kind: bp.kind, stage: 'scout', target: bp.title, zoneId: bp.zoneId, note: bp.stages.scout });
      mvuDirty = true;
      message = `已立案高危行动：【${bp.title}】，当前阶段：踩点侦察！`;
      draftPrompt = `（我从暗市接下高危委托「${bp.title}」，第一步准备先摸去外围踩点：${bp.stages.scout}。）`;
    } else if (action === 'heist_advance') {
      const cur = getActiveHeist();
      if (!cur || !cur.id) return errResp(requestId, 'NO_HEIST', '当前没有进行中的高危行动');
      const bp = HEIST_BLUEPRINTS.find((h) => h.id === cur.id) || HEIST_BLUEPRINTS[0];
      const order = ['scout', 'prepare', 'hit', 'escape', 'done'];
      const idx = order.indexOf(String(cur.stage || 'scout'));
      const nextStage = order[Math.min(order.length - 1, Math.max(0, idx) + 1)];
      const stepStamina = Math.max(5, Math.round((bp.staminaCost || 20) / 4));
      if (getStamina() < stepStamina) {
        return errResp(requestId, 'LOW_STAMINA', `推进此阶段需 ${stepStamina} 点体力，请先补充精力`);
      }
      setStamina(getStamina() - stepStamina);
      if (nextStage === 'done') {
        const activeVeh = findVehicle(local.activeVehicleId) || BASE_VEHICLES[2];
        const eff = computeEffectiveVehicleStats(activeVeh, local.vehicleMods[activeVeh.id] || []);
        const bonus = eff.hasHiddenStash ? Math.round(bp.rewardCash * 0.15) : 0;
        const totalPay = bp.rewardCash + bonus;
        setCash(getCash() + totalPay);
        setRep(getRep() + bp.rewardRep);
        const jammed = consumeJammerIfAny();
        if (!jammed) {
          bumpZoneHeat(bp.zoneId, bp.heatGain);
          if (bp.heatGain >= 20) setHeatLevel(Math.min(5, getHeatLevel() + 1));
        }
        setActiveHeist(null);
        mvuDirty = true;
        pushEchoRumor(`金河地下圈子都在疯传：昨晚「${bp.title}」那票大活被一位神秘狠人滴水不漏地干成了！`);
        message = `行动圆满脱身！「${bp.title}」结算入账 ¥${totalPay.toLocaleString()}${bonus > 0 ? '（含暗格完美加成+15%）' : ''}${jammed ? ' · 📵干扰器生效 0风声' : ''}，黑市信誉 +${bp.rewardRep}！`;
        draftPrompt = `（高危行动「${bp.title}」彻底收尾脱身！我清点完到手的 ¥${totalPay.toLocaleString()} 报酬，趁着夜色迅速离开现场。）`;
      } else {
        const nextNote = bp.stages[nextStage] || '继续推进';
        setActiveHeist({ ...cur, stage: nextStage, note: nextNote });
        const jammed = consumeJammerIfAny();
        if (!jammed) bumpZoneHeat(bp.zoneId, Math.round(bp.heatGain / 4));
        mvuDirty = true;
        const stageLabels = { prepare: '筹备装备', hit: '正式下手', escape: '甩尾脱身' };
        message = `已推进至【${stageLabels[nextStage] || nextStage}】${jammed ? '（📵干扰器 0风声）' : ''}：${nextNote}`;
        draftPrompt = `（围绕「${bp.title}」的行动进入【${stageLabels[nextStage] || nextStage}】环节：${nextNote}。）`;
        if ((nextStage === 'hit' || nextStage === 'escape') && !jammed) {
          const curSnap = getGameplayState({ scopeKey }, { local, sd })?.data || {};
          triggeredEncounter = encounter('heist_crisis_rescue', {
            ...curSnap,
            zone: local.zones[bp.zoneId],
            heistTitle: bp.title,
          });
        }
      }
    } else if (action === 'heist_abort') {
      setActiveHeist(null);
      mvuDirty = true;
      message = '已及时叫停并撤销当前高危行动';
    } else if (action === 'buy_shop_item') {
      const spec = payload.customItem && typeof payload.customItem === 'object'
        ? {
            id: `custom_${Date.now()}`,
            name: String(payload.customItem.name || '金河好物'),
            price: Math.max(0, Math.round(Number(payload.customItem.price) || 68)),
            favorBoost: 5,
            lustBoost: 4,
            staminaBoost: 0,
            selfUseText: String(payload.customItem.selfUseText || '收进随身包备用'),
            draftMsg: String(payload.customItem.draftMsg || `我买下了「${payload.customItem.name || '金河好物'}」顺手送给她。`),
          }
        : SHOP_CATALOG.find((s) => s.id === String(payload.itemId || ''));
      if (!spec) return errResp(requestId, 'INVALID_ITEM', '货架上没找到这件商品');
      if (getCash() < spec.price) {
        return errResp(requestId, 'INSUFFICIENT_CASH', `余额不足，买「${spec.name}」需要 ¥${spec.price.toLocaleString()}`);
      }
      const gift = payload.mode === 'gift';
      const recipient = gift && findGirl(payload.targetGirlId, payload.targetGirlName);
      if (gift && !recipient) return errResp(requestId, 'NO_TARGET', '收礼人不在当前人物表中或重名，请刷新后重新选择。');
      setCash(getCash() - spec.price);
      mvuDirty = true;
      if (gift) {
        const [gid, girl] = recipient;
        const girlName = girl.name;
        const isSig = isSignatureGiftForGirl(girlName, spec.id);
        const favorGain = Math.round((spec.favorBoost || 5) * (isSig ? 1.5 : 1));
        const lustGain = Math.round((spec.lustBoost || 0) * (isSig ? 1.5 : 1));
        const actualGain = applyGirlDelta(gid, girlName, favorGain, lustGain);
        if (actualGain == null) return errResp(requestId, 'NO_TARGET', '收礼人已不可用。');
        message = `${isSig ? '💘 命定专属礼暴击(+50%)！' : ''}已购入「${spec.name}」送给 ${girlName}（-¥${spec.price}，好感 +${actualGain}${lustGain ? ` · 情动 +${lustGain}` : ''}）！`;
        draftPrompt = spec.draftMsg.replace(/她/g, girlName);
        if (isSig) {
          const curSnap = getGameplayState({ scopeKey }, { local, sd })?.data || {};
          triggeredEncounter = encounter('signature_gift_tryon', {
            ...curSnap,
            girlId: gid,
            girlName,
            itemName: spec.name,
          });
        }
      } else {
        const itemsArr = Array.isArray(sd.player.items) ? sd.player.items : local.localItems;
        if (spec.staminaBoost > 0) {
          setStamina(getStamina() + spec.staminaBoost);
          message = `已购入并饮用「${spec.name}」（-¥${spec.price}，体力 +${spec.staminaBoost}）！`;
        } else {
          const nextItems = [...itemsArr, spec.name];
          sd.player.items = nextItems;
          local.localItems = nextItems;
          message = `已购入「${spec.name}」（-¥${spec.price}），放入随身背包！`;
        }
        draftPrompt = `（${spec.selfUseText}）`;
      }
    } else if (action === 'complete_job') {
      const job = LOCAL_JOBS.find(j => j.id === String(payload.jobId || '') && !filter.hit(JSON.stringify(j)));
      if (!job) return errResp(requestId, 'INVALID_JOB', '未找到该同城委托');
      if (getStamina() < job.staminaCost) {
        return errResp(requestId, 'LOW_STAMINA', `接这单需消耗 ${job.staminaCost} 点体力（当前仅剩 ${getStamina()}）`);
      }
      const activeVeh = findVehicle(local.activeVehicleId) || BASE_VEHICLES[2];
      const eff = computeEffectiveVehicleStats(activeVeh, local.vehicleMods[activeVeh.id] || []);
      const hasBonus =
        (job.vehicleBonus === 'two_wheel' && eff.type === 'two_wheel') ||
        (job.vehicleBonus === 'car' && eff.type === 'car') ||
        (job.vehicleBonus === 'stash' && eff.hasHiddenStash);
      const bonusPay = hasBonus ? Math.round(job.pay * 0.25) : 0;
      const totalPay = job.pay + bonusPay;
      setStamina(getStamina() - job.staminaCost);
      setCash(getCash() + totalPay);
      if (job.heatGain > 0) bumpZoneHeat(job.zoneId, job.heatGain);
      mvuDirty = true;
      message = `委托完工！赚得 ¥${totalPay.toLocaleString()}${bonusPay > 0 ? '（含座驾匹配加成+25%）' : ''}，体力 -${job.staminaCost}`;
      draftPrompt = job.prompt;
    } else if (action === 'scratch_ticket') {
      const cost = Math.max(0, Math.round(Number(payload.cost) || 20));
      const prize = Math.max(0, Math.round(Number(payload.prize) || 0));
      if (getCash() < cost) return errResp(requestId, 'INSUFFICIENT_CASH', `买张刮刮乐需要 ¥${cost}`);
      setCash(getCash() - cost + prize);
      mvuDirty = true;
      message = prize > 0 ? `🎉 刮中 ¥${prize}！已实时入账兜里！` : '手气差了一点点，下次再来刮一张～';
    } else if (action === 'buy_artifact') {
      const art = DARK_MARKET_ARTIFACTS.find((a) => a.id === String(payload.artifactId || ''));
      if (!art) return errResp(requestId, 'INVALID_ARTIFACT', '暗市没有这件稀有奇物');
      if (getRep() < art.minRep) {
        return errResp(requestId, 'LOW_REP', `需要黑市信誉 ≥ ${art.minRep} 才能购入「${art.name}」（当前 ${getRep()}）`);
      }
      if (art.kind === 'single' && local.darkArtifacts.grayDeedAvailable)
        return errResp(requestId, 'ALREADY_OWNED', '还有一张未使用的暗契，未重复扣款。');
      if (art.kind === 'permanent' && local.darkArtifacts.ownedIds.includes(art.id)) {
        return errResp(requestId, 'ALREADY_OWNED', `你已经拥有「${art.name}」了`);
      }
      if (getCash() < art.price) {
        return errResp(requestId, 'INSUFFICIENT_CASH', `手头现金不足，买「${art.name}」需要 ¥${art.price.toLocaleString()}`);
      }
      setCash(getCash() - art.price);
      mvuDirty = true;
      if (art.kind === 'charges') {
        local.darkArtifacts.jammerCharges = (Number(local.darkArtifacts.jammerCharges) || 0) + (art.charges || 2);
      } else if (art.kind === 'single') {
        local.darkArtifacts.grayDeedAvailable = true;
      }
      if (!local.darkArtifacts.ownedIds.includes(art.id)) local.darkArtifacts.ownedIds.push(art.id);
      message = `已从暗市拍下奇物「${art.icon} ${art.name}」（-¥${art.price.toLocaleString()}），特效即刻生效！`;
      draftPrompt = `（我在地下暗市秘密拍下了稀有奇物「${art.name}」，不动声色揣进怀里。）`;
    } else if (action === 'buy_property_with_deed') {
      if (!local.darkArtifacts.grayDeedAvailable) return errResp(requestId, 'NO_DEED', '当前没有可用的暗契。');
      const offer = OFFICIAL_PURCHASABLE_PROPERTIES.find(o => o.assetKey === payload.assetKey);
      if (!offer || payload.amount !== Math.round(offer.price * 0.75))
        return errResp(requestId, 'STALE_PRICE', '价格已变化，请重新核对。');
      if (sd.player.properties?.[offer.assetKey]) return errResp(requestId, 'ALREADY_OWNED', '已登记产权。');
      if (sd.player.cash < payload.amount) return errResp(requestId, 'INSUFFICIENT_CASH', '余额不足，未使用暗契。');
      const buy = globalThis.__jinhePhoneKernel142?.purchaseWithDeed;
      if (!buy) return errResp(requestId, 'NO_KERNEL', '请等待 6.1 卡内结算脚本加载，暗契未消耗。');
      let player;
      try { player = buy(structuredClone(sd), offer.assetKey)?.player; } catch {}
      if (player?.properties?.[offer.assetKey]?.purchase_price !== payload.amount ||
          player.cash !== sd.player.cash - payload.amount || player.receipt?.spent !== payload.amount)
        return errResp(requestId, 'PURCHASE_DENIED', player?.receipt?.reason || '产权未确认，未扣款。');
      sd.player = player;
      mvuDirty = true;
      local.darkArtifacts.grayDeedAvailable = false;
      bumpZoneHeat(offer.zone, 20);
      pushEchoRumor('听说有人用暗契买下了「' + offer.propertyName + '」。');
      message = '已买断' + offer.propertyName + '，实付 ¥' + payload.amount + '。';
    } else if (action === 'trigger_encounter') {
      const curSnap = getGameplayState({ scopeKey }, { local, sd })?.data || {};
      const zid = String(payload.zoneId || 'old');
      triggeredEncounter = encounter(String(payload.triggerType || 'patrol_ambush'), {
        ...curSnap,
        zone: local.zones[zid] || curSnap.zones?.[zid],
        placeName: payload.placeName || local.zones[zid]?.name,
        girlId: payload.girlId || '',
        girlName: payload.girlName || '',
        propertyName: payload.propertyName || '',
        itemName: payload.itemName || '',
        heistTitle: payload.heistTitle || '',
      });
      message = triggeredEncounter ? `⚡ 触发特殊剧场：${triggeredEncounter.title}` : '当前条件平稳，未触发特殊遭遇';
    } else if (action === 'resolve_encounter') {
      const eff = payload.effects && typeof payload.effects === 'object' ? payload.effects : {};
      if (eff.cashDelta) {
        if (eff.cashDelta < 0 && getCash() < Math.abs(eff.cashDelta)) {
          return errResp(requestId, 'INSUFFICIENT_CASH', `手头现金不足 ¥${Math.abs(eff.cashDelta).toLocaleString()}，换个选项吧`);
        }
        setCash(getCash() + Number(eff.cashDelta));
        mvuDirty = true;
      }
      if (eff.staminaDelta) {
        setStamina(getStamina() + Number(eff.staminaDelta));
        mvuDirty = true;
      }
      if (eff.repDelta) {
        setRep(getRep() + Number(eff.repDelta));
        mvuDirty = true;
      }
      if (eff.zoneId && eff.zoneHeatDelta) bumpZoneHeat(String(eff.zoneId), Number(eff.zoneHeatDelta));
      if (eff.spaceLevel) {
        if (!sd.scene || typeof sd.scene !== 'object') sd.scene = {};
        sd.scene.space_level = String(eff.spaceLevel);
        mvuDirty = true;
      }
      if (eff.favorDelta || eff.lustDelta) {
        if (applyGirlDelta(eff.girlId, eff.girlName, Number(eff.favorDelta) || 0, Number(eff.lustDelta) || 0) == null)
          return errResp(requestId, 'NO_TARGET', '人物已不在当前名单，未结算。');
        mvuDirty = true;
      }
      if (payload.echoText) pushEchoRumor(payload.echoText);
      draftPrompt = String(payload.draftPrompt || '').trim();
      message = String(payload.summaryMessage || '已执行江湖抉择并写入存档！');
    } else if (action === 'record_echo_rumor') {
      pushEchoRumor(payload.text);
      message = '已记录至全城江湖传闻池';
    } else {
      return errResp(requestId, 'UNKNOWN_ACTION', `未知玩法操作：${action}`);
    }

    const heat = Object.fromEntries(Object.entries(local.zones)
      .filter(([id,z]) => z.heat !== beforeHeat[id]).map(([id,z]) => [id,z.heat]));
    const weatherId = beforeWeather === local.weatherId ? undefined : local.weatherId;
    const syncWorld = engine && (weatherId || Object.keys(heat).length);
    if (syncWorld && !engine.setCountyConditions)
      return errResp(requestId, 'NO_WORLD_SYNC', '当前卡不支持同步天气和风声，操作已取消。');
    const persistGameplay = () => {
      const restoreLocal = saveLocal(gpKey, local);
      if (!syncWorld) return restoreLocal;
      try {
        const restoreWorld = engine.setCountyConditions({scopeKey:snapshot.scopeKey, weatherId, heat});
        return () => {
          const restored = restoreLocal();
          return restoreWorld() && restored;
        };
      } catch (error) { restoreLocal(); throw error; }
    };
    const failed = await writes.commit(target, mvuDirty ? sd : null, {
      requestId, kind: 'gameplay', saveLocal: persistGameplay,
    });
    if (failed) return failed;
    if (!writes.isCurrent(target)) {
      return errResp(requestId, 'STALE_TARGET', '已切换聊天，请回原聊天核对操作。');
    }
    try { notifyEngine?.(); } catch { /* 可选的卡内展示同步 */ }
    const refreshed = getGameplayState({ scopeKey, requestId });
    return okResp(requestId, {
      ...(refreshed?.data || {}),
      message,
      draftPrompt,
      triggeredEncounter,
    });
  }

  return {
    getGameplayState,
    mutateGameplay,
  };
}
