/**
 * 金河宇宙 · 本地持久化存储层（浏览器 IndexedDB v4 · 13 张核心表 + Node 内存双驱动）
 *
 * 13 张核心表（STORE_NAMES）：
 * - stones / heads / bindings / effects / receipts / settings
 * - chronicles / vectors / ledgers / bonds / packs / events / event_receipts
 */

import { defaultAiRouterConfig, normalizeAiRouterConfig } from './ai_router.js';
import { defaultPromptBudgetCenterConfig, normalizePromptBudgetCenterConfig } from './prompt_budget_center.js';
import { decodeStoneV1, encodeStoneV1, sanitizeLoreText } from './protocol_v1.js';
import { defaultScribeConfig, normalizeScribeConfig } from './scribe_assistants.js';
import { defaultMediaHubConfig, normalizeMediaHubConfig } from './media_hub.js';

export const IDB_NAME = 'jinhe-universe-os-v1';
export const IDB_VERSION = 4;
export const IDB_V5_VERSION = 5;
export const DEFAULT_BRANCH_KEY = 'b.main';
const DRIVER_STONE_LOCKS = new WeakMap();

export const MEMORY_MODES = ['off', 'cross_era_only', 'manual_only', 'full_scribe'];
export const MEMORY_MODE_INFO = {
  off: {
    label: '完全关闭',
    desc: '金河不参与任何记忆处理（不注入跨世历史、不注入结构化记忆表、不自动补记与软收卷）',
  },
  cross_era_only: {
    label: '仅跨世历史（默认）',
    desc: '本局剧情交给其他记忆插件或只靠上下文，金河只管跨世石碑、地图与传承物（默认 0 额外模型请求）',
  },
  manual_only: {
    label: '手动记录',
    desc: '只由你手动添加/补记结构化记忆表，不自动补记、不自动软收卷、不自动注入本局记忆',
  },
  full_scribe: {
    label: '启用金河自动记忆（推荐）',
    desc: '开启完整结构化记忆闭环：MVU 0 耗自动同步、按步长自动补记近期细节、按预算分层注入与旧楼软收卷',
  },
};

export function defaultBehaviorConfig() {
  return {
    configured: false,
    memoryMode: 'cross_era_only',
    switches: {
      autoSummarize: null, // null 表示跟随记忆模式默认；显式 true/false 则独立覆盖
      autoFold: null,
      autoRecallChronicles: null,
      unifiedBubbles: true,
    },
    preserveOriginalCardUI: true, // 默认保留原卡控制台、手机、状态栏，绝不自动隐藏或强行接管
    cardOverrides: {},
    sessionOverrides: {},
  };
}

function normalizeBehaviorSwitchPatch(raw = {}, allowNull = true) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const key of ['autoSummarize', 'autoFold', 'autoRecallChronicles', 'unifiedBubbles']) {
    if (raw[key] === true || raw[key] === false) {
      out[key] = raw[key];
    } else if (allowNull && raw[key] === null) {
      out[key] = null;
    }
  }
  return out;
}

function normalizeBehaviorOverride(raw = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  if (typeof raw.memoryMode === 'string' && MEMORY_MODES.includes(raw.memoryMode)) {
    out.memoryMode = raw.memoryMode;
  }
  const sw = normalizeBehaviorSwitchPatch(raw.switches, true);
  if (Object.keys(sw).length > 0) out.switches = sw;
  if (typeof raw.preserveOriginalCardUI === 'boolean') {
    out.preserveOriginalCardUI = raw.preserveOriginalCardUI;
  }
  return Object.keys(out).length > 0 ? out : null;
}

export function normalizeBehaviorConfig(raw) {
  const base = defaultBehaviorConfig();
  if (!raw || typeof raw !== 'object') return base;
  const memoryMode =
    typeof raw.memoryMode === 'string' && MEMORY_MODES.includes(raw.memoryMode)
      ? raw.memoryMode
      : base.memoryMode;
  const switches = {
    ...base.switches,
    ...normalizeBehaviorSwitchPatch(raw.switches, true),
  };
  if (switches.unifiedBubbles === null || switches.unifiedBubbles === undefined) {
    switches.unifiedBubbles = true;
  }
  const cardOverrides = {};
  if (raw.cardOverrides && typeof raw.cardOverrides === 'object') {
    for (const [k, v] of Object.entries(raw.cardOverrides)) {
      const cleanK = String(k || '').trim();
      const norm = normalizeBehaviorOverride(v);
      if (cleanK && norm) cardOverrides[cleanK] = norm;
    }
  }
  const sessionOverrides = {};
  if (raw.sessionOverrides && typeof raw.sessionOverrides === 'object') {
    for (const [k, v] of Object.entries(raw.sessionOverrides)) {
      const cleanK = String(k || '').trim();
      const norm = normalizeBehaviorOverride(v);
      if (cleanK && norm) sessionOverrides[cleanK] = norm;
    }
  }
  return {
    configured: Boolean(raw.configured),
    memoryMode,
    switches,
    preserveOriginalCardUI:
      typeof raw.preserveOriginalCardUI === 'boolean' ? raw.preserveOriginalCardUI : true,
    cardOverrides,
    sessionOverrides,
  };
}

export function makeBehaviorSessionScopeKey(cardId = 'none', chatKey = 'standalone', branchKey = DEFAULT_BRANCH_KEY) {
  const cid = String(cardId || 'none');
  const ckey = String(chatKey || 'standalone');
  const bkey = String(branchKey || DEFAULT_BRANCH_KEY);
  return `${cid}::${ckey}::${bkey}`;
}

export function exploredScopeKey(cardId = 'none', chatKey = 'standalone', branchKey = DEFAULT_BRANCH_KEY) {
  const cid = String(cardId || 'none');
  const ckey = String(chatKey || 'standalone');
  const bkey = String(branchKey || DEFAULT_BRANCH_KEY);
  // 主分支兼容旧单聊键 `${cid}::${ckey}`；派生分支/检查点严格带 `::${bkey}` 物理隔离
  return bkey === DEFAULT_BRANCH_KEY ? `${cid}::${ckey}` : `${cid}::${ckey}::${bkey}`;
}

/**
 * 解析当前会话生效的「兼容与行为设置」（优先级：按存档/分支覆盖 > 按卡覆盖 > 全局默认）
 * - 默认推荐：memoryMode = 'cross_era_only'（不自动总结、不自动收卷、不自动检索本局卷宗）
 * - 独立开关互不捆绑：除 memoryMode === 'off' 强制静默外，四项开关均可单独启停
 * - hostMode 下仍受当前卡声明能力（chronicle.auto / bubbles）约束，绝不越权
 */
export function resolveEffectiveBehavior(
  settings,
  {
    cardId = null,
    chatKey = null,
    branchKey = DEFAULT_BRANCH_KEY,
    capabilities = null,
    hostMode = false,
  } = {},
) {
  const cfg = normalizeBehaviorConfig(settings?.behavior);
  const bkey = branchKey || DEFAULT_BRANCH_KEY;
  const cardOv = cardId ? cfg.cardOverrides[cardId] || null : null;
  const sessKey = cardId && chatKey ? makeBehaviorSessionScopeKey(cardId, chatKey, bkey) : null;
  const sessOv = sessKey ? cfg.sessionOverrides[sessKey] || null : null;

  let memoryMode = cfg.memoryMode;
  let memoryModeSource = 'global';
  if (cardOv?.memoryMode) {
    memoryMode = cardOv.memoryMode;
    memoryModeSource = 'card';
  }
  if (sessOv?.memoryMode) {
    memoryMode = sessOv.memoryMode;
    memoryModeSource = 'session';
  }

  let preserveOriginalCardUI = cfg.preserveOriginalCardUI;
  if (typeof cardOv?.preserveOriginalCardUI === 'boolean') {
    preserveOriginalCardUI = cardOv.preserveOriginalCardUI;
  }
  if (typeof sessOv?.preserveOriginalCardUI === 'boolean') {
    preserveOriginalCardUI = sessOv.preserveOriginalCardUI;
  }

  const pickSwitch = (name, modeDefault) => {
    const sessVal = sessOv?.switches?.[name];
    if (typeof sessVal === 'boolean') return sessVal;
    const cardVal = cardOv?.switches?.[name];
    if (typeof cardVal === 'boolean') return cardVal;
    const globalVal = cfg.switches[name];
    if (typeof globalVal === 'boolean') return globalVal;
    return modeDefault;
  };

  const modeAllowsAutoScribe = memoryMode === 'full_scribe';
  const rawAutoSummarize = memoryMode === 'off' ? false : pickSwitch('autoSummarize', modeAllowsAutoScribe);
  const rawAutoFold = memoryMode === 'off' ? false : pickSwitch('autoFold', modeAllowsAutoScribe);
  const rawAutoRecallChronicles =
    memoryMode === 'off' ? false : pickSwitch('autoRecallChronicles', modeAllowsAutoScribe);
  const rawUnifiedBubbles = pickSwitch('unifiedBubbles', true);

  const capList = Array.isArray(capabilities) ? capabilities : null;
  const hasChronicleAuto = !hostMode || !capList ? true : capList.includes('chronicle.auto');
  const hasBubbles = !hostMode || !capList ? true : capList.includes('bubbles');

  return {
    configured: cfg.configured || Boolean(cardOv || sessOv),
    memoryMode,
    memoryModeLabel: MEMORY_MODE_INFO[memoryMode]?.label || memoryMode,
    memoryModeSource,
    hasCardOverride: Boolean(cardOv),
    hasSessionOverride: Boolean(sessOv),
    sessionScopeKey: sessKey,
    allowCrossEraHistory: memoryMode !== 'off',
    // 玩家独立开关意图值
    switches: {
      autoSummarize: rawAutoSummarize,
      autoFold: rawAutoFold,
      autoRecallChronicles: rawAutoRecallChronicles,
      unifiedBubbles: rawUnifiedBubbles,
    },
    // 结合当前卡能力声明后的最终可执行态
    autoSummarize: rawAutoSummarize && hasChronicleAuto,
    autoFold: rawAutoFold && hasChronicleAuto,
    autoRecallChronicles: rawAutoRecallChronicles && hasChronicleAuto,
    unifiedBubbles: rawUnifiedBubbles && hasBubbles,
    preserveOriginalCardUI,
  };
}
export const STORE_NAMES = [
  'stones',
  'heads',
  'bindings',
  'effects',
  'receipts',
  'settings',
  'chronicles',
  'vectors',
  'ledgers',
  'bonds',
  'packs',
  'events',
  'event_receipts',
];

export const V5_EXTRA_STORES = [
  'phone_messages',
  'calendar_clocks',
  'social_identities',
  'divination_charts',
  'dlc_packages',
  'migration_journal',
];

export const ALL_V5_STORES = [...STORE_NAMES, ...V5_EXTRA_STORES];

export const LEGACY_COUNTY_KEYS = [
  'jinhe-ext-config-v1',
  'jinhe-universe-mods-v1',
  'jinhe-universe-dialects-v1',
  'jinhe-universe-worldviews-v1',
  'jinhe-memory-global-api-v1',
  'jinhe-phone-custom-places-v1',
];

function clone(obj) {
  return obj === undefined ? undefined : JSON.parse(JSON.stringify(obj));
}

function defaultUserSettings() {
  return {
    userSpace: 'default',
    injectEnabledByDefault: false,
    allowCrossAxisByDefault: false,
    capsuleEnabled: true,
    guestStoneHashes: [], // 异客碑池（最多 5 枚群友客串碑）
    capsules: [], // 跨世时间胶囊（本地私有，导出可选）
    director: {
      romanceMode: 'balanced', // 'monogamy' | 'balanced' | 'harem'
      conflictLevel: 'medium', // 'low' | 'medium' | 'high'
      economyStyle: 'balanced', // 'story' | 'balanced' | 'hardcore'
      proactivity: 'medium', // 'low' | 'medium' | 'high'
      tone: 'default', // 'default' | 'gritty' | 'warm' | 'dramatic'
    },
    scribeAssistants: defaultScribeConfig(), // 仅存四槽非敏感配置，绝不存 apiKey
    mediaHub: defaultMediaHubConfig(), // 仅存五渠道与路由非敏感配置，绝不存 apiKey
    aiRouter: defaultAiRouterConfig(), // 副模型预设池与分功能路由（绝不存 apiKey）
    promptBudgetCenter: defaultPromptBudgetCenterConfig(), // 全插件预算上限与多套提示词预设中枢（绝不存 apiKey）
    behavior: defaultBehaviorConfig(), // 兼容与行为设置（默认仅跨世历史、保留原卡 UI）
    timelineNodes: {}, // v1.4 平行时空树节点（存档命名、备注、封存、父子谱系）
    universes: {}, // v1.4 跨卡宇宙绑定（宇宙名、备注、各卡成员槽位、锚定石碑）
    portraitGallery: [], // v2.0.1 角色立绘与场景工坊轻量立绘库（绝不含密钥）
    achievementMetrics: {}, // v2.0.1 万世百零八刻真实行为实证计数
    mutedEntityIds: [],
    exploredNodesByChat: {}, // 按 cardId::chatKey(::branchKey) 记录玩家探索迷雾足迹
    localMapImageUrls: {}, // 按 mapId 记录玩家自定义日景图床外链（支持单卡 2.5D 局部地图覆盖）
    localMapNightImageUrls: {}, // 按 mapId 记录玩家自定义夜景图床外链
    legacyAdoptedAt: null,
    soundEnabled: false,
    luanhongGlobalUnlocked: false, // 仅存本机布尔态，绝不写入公开石碑码
    capsuleBarCollapsed: false,
    updatedAt: Date.now(),
  };
}

class MemoryDriver {
  constructor() {
    this.schemaVersion = IDB_VERSION;
    this.tables = Object.fromEntries(STORE_NAMES.map((n) => [n, new Map()]));
  }
  getSchemaVersion() {
    return this.schemaVersion;
  }
  hasTable(table) {
    return Boolean(this.tables[table]);
  }
  async ensureV5Stores() {
    for (const name of ALL_V5_STORES) {
      if (!this.tables[name]) this.tables[name] = new Map();
    }
    this.schemaVersion = IDB_V5_VERSION;
    return { ok: true, schemaVersion: this.schemaVersion, tables: Object.keys(this.tables) };
  }
  async get(table, key) {
    if (!this.tables[table]) return null;
    return clone(this.tables[table].get(key) ?? null);
  }
  async put(table, key, value) {
    if (!this.tables[table]) throw new Error(`UNKNOWN_STORE_TABLE:${table}`);
    this.tables[table].set(key, clone(value));
  }
  async delete(table, key) {
    if (!this.tables[table]) return;
    this.tables[table].delete(key);
  }
  async getAll(table) {
    if (!this.tables[table]) return [];
    return Array.from(this.tables[table].values()).map(clone);
  }
  async getAllEntries(table) {
    if (!this.tables[table]) return [];
    return Array.from(this.tables[table].entries()).map(([key, value]) => ({ key, value: clone(value) }));
  }
  async compareAndPut(table, key, checkAndBuild) {
    if (!this.tables[table]) throw new Error(`UNKNOWN_STORE_TABLE:${table}`);
    const existing = clone(this.tables[table].get(key) ?? null);
    const decision = checkAndBuild(existing);
    if (!decision.allow) return decision;
    this.tables[table].set(key, clone(decision.value));
    return decision;
  }
}

class IndexedDbDriver {
  constructor(dbName = IDB_NAME, targetVersion = IDB_VERSION) {
    this.dbName = dbName;
    this._targetVersion = targetVersion;
    this._schemaVersion = targetVersion;
    this._existingStores = null;
    this._dbPromise = null;
  }
  getSchemaVersion() {
    return this._schemaVersion;
  }
  hasTable(table) {
    if (this._existingStores) {
      return this._existingStores.has(table);
    }
    return this._schemaVersion >= IDB_V5_VERSION
      ? ALL_V5_STORES.includes(table)
      : STORE_NAMES.includes(table);
  }
  _syncDbMetadata(db) {
    if (!db) return;
    const actualVer = Number(db.version || this._schemaVersion || IDB_VERSION);
    if (Number.isFinite(actualVer) && actualVer > 0) {
      this._schemaVersion = actualVer;
      if (actualVer > this._targetVersion) {
        this._targetVersion = actualVer;
      }
    }
    try {
      if (db.objectStoreNames) {
        this._existingStores = new Set(Array.from(db.objectStoreNames));
      }
    } catch {
      // ignore
    }
  }
  async ensureV5Stores() {
    if (
      this._schemaVersion >= IDB_V5_VERSION &&
      V5_EXTRA_STORES.every((t) => this.hasTable(t)) &&
      this._dbPromise
    ) {
      return { ok: true, schemaVersion: this._schemaVersion, tables: [...ALL_V5_STORES] };
    }
    if (this._dbPromise) {
      try {
        const prevDb = await this._dbPromise;
        prevDb?.close?.();
      } catch {
        // ignore close errors before upgrade
      }
      this._dbPromise = null;
    }
    this._targetVersion = Math.max(this._targetVersion, IDB_V5_VERSION);
    const db = await this._open();
    this._syncDbMetadata(db);
    return { ok: true, schemaVersion: this._schemaVersion, tables: [...ALL_V5_STORES] };
  }
  async _open() {
    if (this._dbPromise) return this._dbPromise;
    const openVersion = this._targetVersion;
    const openOnce = (versionArg) =>
      new Promise((resolve, reject) => {
        const req =
          versionArg === undefined
            ? globalThis.indexedDB.open(this.dbName)
            : globalThis.indexedDB.open(this.dbName, versionArg);
        req.onupgradeneeded = () => {
          const db = req.result;
          const ver = Number(db?.version || versionArg || IDB_VERSION);
          const storeList = ver >= IDB_V5_VERSION ? ALL_V5_STORES : STORE_NAMES;
          for (const name of storeList) {
            if (!db.objectStoreNames.contains(name)) {
              db.createObjectStore(name, { keyPath: '_pk' });
            }
          }
        };
        req.onblocked = () => {
          const err = new Error('STORAGE_BLOCKED');
          err.code = 'STORAGE_BLOCKED';
          reject(err);
        };
        req.onsuccess = () => {
          const db = req.result;
          this._syncDbMetadata(db);
          db.onclose = () => {
            this._dbPromise = null;
          };
          db.onversionchange = () => {
            try {
              db.close();
            } catch {
              // ignore
            }
            this._dbPromise = null;
          };
          resolve(db);
        };
        req.onerror = () => {
          reject(req.error || new Error('STORAGE_DENIED'));
        };
      });

    this._dbPromise = openOnce(openVersion).catch((err) => {
      // 若浏览器磁盘库已升至 v5（或更高），刷新后以默认 v4 打开会报 VersionError：自动以现有版本无损打开
      if (err && (err.name === 'VersionError' || err.code === 'VersionError')) {
        return openOnce(undefined);
      }
      this._dbPromise = null;
      throw err;
    }).catch((err) => {
      this._dbPromise = null;
      throw err;
    });
    return this._dbPromise;
  }
  async _tx(table, mode, fn) {
    const db = await this._open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(table, mode);
      const store = tx.objectStore(table);
      let settled = false;
      let reqResult;
      const done = (val) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      const fail = (err) => {
        if (settled) return;
        settled = true;
        reject(err);
      };
      let result;
      try {
        result = fn(store);
      } catch (err) {
        fail(err);
        return;
      }
      if (result && typeof result.onsuccess !== 'undefined') {
        result.onsuccess = () => {
          reqResult = result.result ?? null;
        };
        result.onerror = () => fail(result.error || new Error('STORAGE_DENIED'));
      } else {
        reqResult = result;
      }
      tx.oncomplete = () => done(reqResult);
      tx.onerror = () => fail(tx.error || new Error('STORAGE_DENIED'));
      tx.onabort = () => fail(tx.error || new Error('STORAGE_ABORTED'));
    });
  }
  async get(table, key) {
    const rec = await this._tx(table, 'readonly', (s) => s.get(key));
    return rec ? clone(rec.value) : null;
  }
  async put(table, key, value) {
    await this._tx(table, 'readwrite', (s) => s.put({ _pk: key, value: clone(value) }));
  }
  async delete(table, key) {
    await this._tx(table, 'readwrite', (s) => s.delete(key));
  }
  async getAll(table) {
    const all = await this._tx(table, 'readonly', (s) => s.getAll());
    return (all || []).map((r) => clone(r.value));
  }
  async getAllEntries(table) {
    const all = await this._tx(table, 'readonly', (s) => s.getAll());
    return (all || []).map((r) => ({ key: r._pk, value: clone(r.value) }));
  }
  /**
   * 单读写事务内原子判重并提交，彻底杜绝 IndexedDB 并发竞态双写
   */
  async compareAndPut(table, key, checkAndBuild) {
    const db = await this._open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(table, 'readwrite');
      const store = tx.objectStore(table);
      let decision = null;
      let settled = false;
      const fail = (err) => {
        if (settled) return;
        settled = true;
        reject(err);
      };
      const getReq = store.get(key);
      getReq.onerror = () => fail(getReq.error || new Error('STORAGE_DENIED'));
      getReq.onsuccess = () => {
        const existing = getReq.result ? clone(getReq.result.value) : null;
        try {
          decision = checkAndBuild(existing);
        } catch (err) {
          try {
            tx.abort();
          } catch {
            // 忽略已中止事务的二次异常
          }
          fail(err);
          return;
        }
        if (decision && decision.allow) {
          const putReq = store.put({ _pk: key, value: clone(decision.value) });
          putReq.onerror = () => fail(putReq.error || new Error('STORAGE_DENIED'));
        }
      };
      tx.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve(decision);
      };
      tx.onerror = () => fail(tx.error || new Error('STORAGE_DENIED'));
      tx.onabort = () => fail(tx.error || new Error('STORAGE_ABORTED'));
    });
  }
  /**
   * 单跨表读写事务内原子完成 heads 冲突检查、stones 正文写入与 heads 推进
   */
  async commitStoneAtomic(headKey, stoneKey, checkAndBuild) {
    const db = await this._open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['heads', 'stones'], 'readwrite');
      const headsStore = tx.objectStore('heads');
      const stonesStore = tx.objectStore('stones');
      let decision = null;
      let settled = false;
      const fail = (err) => {
        if (settled) return;
        settled = true;
        reject(err);
      };
      const getReq = headsStore.get(headKey);
      getReq.onerror = () => fail(getReq.error || new Error('STORAGE_DENIED'));
      getReq.onsuccess = () => {
        const existing = getReq.result ? clone(getReq.result.value) : null;
        try {
          decision = checkAndBuild(existing);
        } catch (err) {
          try {
            tx.abort();
          } catch {
            // 忽略已中止事务的二次异常
          }
          fail(err);
          return;
        }
        if (decision && decision.allow) {
          const putStoneReq = stonesStore.put({ _pk: stoneKey, value: clone(decision.stoneRecord) });
          putStoneReq.onerror = () => fail(putStoneReq.error || new Error('STORAGE_DENIED'));
          if (decision.shouldWriteHead && decision.headValue) {
            const putHeadReq = headsStore.put({ _pk: headKey, value: clone(decision.headValue) });
            putHeadReq.onerror = () => fail(putHeadReq.error || new Error('STORAGE_DENIED'));
          }
        }
      };
      tx.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve(decision);
      };
      tx.onerror = () => fail(tx.error || new Error('STORAGE_DENIED'));
      tx.onabort = () => fail(tx.error || new Error('STORAGE_ABORTED'));
    });
  }
}

import { createServerLedger } from './server_ledger.js';

export class JinheStore {
  constructor({ driver = null, userSpace = 'default' } = {}) {
    this.userSpace = String(userSpace || 'default');
    this.driver =
      driver ||
      (typeof globalThis.indexedDB !== 'undefined' ? new IndexedDbDriver() : new MemoryDriver());
    this._effectLocks = new Map();
    this._ledgerLocks = new Map();
    this.serverLedger = createServerLedger(this);
  }

  _stoneKey(sha256) {
    return `${this.userSpace}::${sha256}`;
  }
  _headKey(timelineId, branchId) {
    return `${this.userSpace}::${timelineId}::${branchId}`;
  }
  _bindingKey(cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY) {
    return `${this.userSpace}::${cardId}::${chatKey}::${branchKey || DEFAULT_BRANCH_KEY}`;
  }
  _effectKey(cardId, chatKey, branchKey, effectType, entityId) {
    return `${this.userSpace}::${cardId}::${chatKey}::${branchKey || DEFAULT_BRANCH_KEY}::${effectType}::${entityId}`;
  }
  _receiptKey(requestId) {
    return `${this.userSpace}::${requestId}`;
  }
  _settingsKey() {
    return `${this.userSpace}::settings`;
  }

  async getSettings() {
    const existing = await this.driver.get('settings', this._settingsKey());
    if (!existing) {
      const fresh = defaultUserSettings();
      fresh.userSpace = this.userSpace;
      return fresh;
    }
    const base = defaultUserSettings();
    return {
      ...base,
      ...existing,
      director: { ...base.director, ...(existing.director || {}) },
      scribeAssistants: normalizeScribeConfig(existing.scribeAssistants),
      mediaHub: normalizeMediaHubConfig(existing.mediaHub),
      aiRouter: existing.aiRouter ? normalizeAiRouterConfig(existing.aiRouter) : defaultAiRouterConfig(),
      promptBudgetCenter: existing.promptBudgetCenter
        ? normalizePromptBudgetCenterConfig(existing.promptBudgetCenter)
        : defaultPromptBudgetCenterConfig(),
      behavior: normalizeBehaviorConfig(existing.behavior),
      mutedEntityIds: Array.isArray(existing.mutedEntityIds) ? existing.mutedEntityIds : [],
      exploredNodesByChat:
        existing.exploredNodesByChat && typeof existing.exploredNodesByChat === 'object'
          ? existing.exploredNodesByChat
          : {},
      localMapImageUrls:
        existing.localMapImageUrls && typeof existing.localMapImageUrls === 'object' && !Array.isArray(existing.localMapImageUrls)
          ? existing.localMapImageUrls
          : {},
      localMapNightImageUrls:
        existing.localMapNightImageUrls && typeof existing.localMapNightImageUrls === 'object' && !Array.isArray(existing.localMapNightImageUrls)
          ? existing.localMapNightImageUrls
          : {},
      luanhongGlobalUnlocked: Boolean(existing.luanhongGlobalUnlocked),
      userSpace: this.userSpace,
    };
  }

  async setLuanhongUnlocked(unlocked) {
    const flag = Boolean(unlocked);
    const updated = await this.updateSettings((s) => {
      s.luanhongGlobalUnlocked = flag;
      return s;
    });
    return { ok: true, data: { luanhongUnlocked: Boolean(updated.luanhongGlobalUnlocked) } };
  }

  async updateSettings(patchFn) {
    const prev = this._settingsWriteChain || Promise.resolve();
    const run = prev.catch(() => {}).then(async () => {
      const current = await this.getSettings();
      const next = typeof patchFn === 'function' ? patchFn(clone(current)) : { ...current, ...patchFn };
      next.userSpace = this.userSpace;
      next.updatedAt = Date.now();
      await this.driver.put('settings', this._settingsKey(), next);
      return next;
    });
    this._settingsWriteChain = run.catch(() => {});
    return run;
  }

  /**
   * 幂等动作回执检查：同 requestId + 同 payload 指纹返回缓存；同 requestId + 不同内容返回 CONFLICT
   */
  async checkReceipt(requestId, payloadFingerprint) {
    if (!requestId) return { hit: false };
    const existing = await this.driver.get('receipts', this._receiptKey(requestId));
    if (!existing) return { hit: false };
    if (existing.payloadFingerprint !== payloadFingerprint) {
      return {
        hit: true,
        conflict: true,
        error: {
          code: 'CONFLICT',
          message: `requestId(${requestId}) 已被不同请求内容占用`,
          retryable: false,
        },
      };
    }
    return { hit: true, conflict: false, response: existing.response };
  }

  async saveReceipt(requestId, payloadFingerprint, response) {
    if (!requestId) return;
    await this.driver.put('receipts', this._receiptKey(requestId), {
      requestId,
      userSpace: this.userSpace,
      payloadFingerprint,
      response,
      savedAt: Date.now(),
    });
  }

  async getStone(sha256) {
    return this.driver.get('stones', this._stoneKey(sha256));
  }

  async listStones(filter = null) {
    const all = await this.driver.getAll('stones');
    const f = filter && typeof filter === 'object' ? filter : null;
    return all
      .filter((r) => {
        if (r.userSpace !== this.userSpace) return false;
        if (f?.timelineId && r.stone?.timelineId !== f.timelineId) return false;
        if (f?.branchId && r.stone?.branchId !== f.branchId) return false;
        if (f?.includeIsolated === false && r.isolatedForeign) return false;
        return true;
      })
      .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  }

  async getHead(timelineId, branchId) {
    return this.driver.get('heads', this._headKey(timelineId, branchId));
  }

  async listHeads() {
    const all = await this.driver.getAll('heads');
    return all.filter((r) => r.userSpace === this.userSpace);
  }

  _getStoneLockMap() {
    if (this.driver && typeof this.driver === 'object') {
      let map = DRIVER_STONE_LOCKS.get(this.driver);
      if (!map) {
        map = new Map();
        DRIVER_STONE_LOCKS.set(this.driver, map);
      }
      return map;
    }
    if (!this._stoneLocks) this._stoneLocks = new Map();
    return this._stoneLocks;
  }

  async _withStoneLock(lockKey, fn) {
    const locks = this._getStoneLockMap();
    const prev = locks.get(lockKey) || Promise.resolve();
    let release;
    const next = new Promise((r) => { release = r; });
    const chain = prev.catch(() => {}).then(() => next);
    locks.set(lockKey, chain);
    await prev.catch(() => {});
    try {
      return await fn();
    } finally {
      release();
      if (locks.get(lockKey) === chain) locks.delete(lockKey);
    }
  }

  /**
   * 刻碑 / 收藏石碑（含防覆盖、版本连续性与父子谱系校验，同分支串行锁防并发覆写）
   */
  async saveStone(stoneObj, { origin = 'local', expectedParent = undefined, forceForeignSlot = false, verifySession = null } = {}) {
    const encoded = await encodeStoneV1(stoneObj);
    if (!encoded.ok) return encoded;

    const { stone, sha256, code, byteLength } = encoded.data;
    const lockKey = `${this.userSpace}::${stone.timelineId}::${stone.branchId}`;
    return this._withStoneLock(lockKey, async () => {
    const existingSameHash = await this.getStone(sha256);
    if (existingSameHash) {
      return {
        ok: true,
        data: {
          status: 'already_collected',
          record: existingSameHash,
          sha256,
          code,
        },
      };
    }

    // 检查是否与已有同 timelineId + branchId + revision 冲突（同号不同内容拒绝覆盖）
    const allStones = await this.listStones();
    const conflictRec = allStones.find(
      (r) =>
        r.stone.timelineId === stone.timelineId &&
        r.stone.branchId === stone.branchId &&
        r.stone.revision === stone.revision &&
        r.sha256 !== sha256,
    );
    if (conflictRec && !forceForeignSlot) {
      return {
        ok: false,
        error: {
          code: 'CONFLICT',
          message: `世界 ${stone.timelineId}/${stone.branchId} v${stone.revision} 已存在不同内容，已拒绝覆盖`,
          conflictWith: conflictRec.sha256,
          retryable: false,
        },
      };
    }

    // 检查父碑合法性（禁止跨世界父子关系与循环）
    let lineageIncomplete = false;
    if (stone.parent !== null) {
      if (stone.parent === sha256) {
        return {
          ok: false,
          error: { code: 'BAD_CODE', message: '石碑 parent 不能指向自身', retryable: false },
        };
      }
      const parentRec = await this.getStone(stone.parent);
      if (parentRec) {
        if (parentRec.stone.timelineId !== stone.timelineId) {
          return {
            ok: false,
            error: {
              code: 'BAD_CODE',
              message: `禁止跨世界父子关系（父碑属 ${parentRec.stone.timelineId}，当前属 ${stone.timelineId}）`,
              retryable: false,
            },
          };
        }
        if (
          parentRec.stone.branchId === stone.branchId &&
          stone.revision !== parentRec.stone.revision + 1
        ) {
          return {
            ok: false,
            error: {
              code: 'CONFLICT',
              message: `同分支续刻版本号须递增 1（父碑为 v${parentRec.stone.revision}，当前为 v${stone.revision}）`,
              retryable: false,
            },
          };
        }
      } else {
        // 缺父碑时：本地发布拒绝；外来导入允许标为“谱系不全”单份预览收藏
        if (origin === 'local') {
          return {
            ok: false,
            error: { code: 'CONFLICT', message: '本地续刻找不到对应的父碑指纹', retryable: false },
          };
        }
        lineageIncomplete = true;
      }
    }

    const headKey = this._headKey(stone.timelineId, stone.branchId);
    const stoneKey = this._stoneKey(sha256);
    const shouldAdvanceHead = !conflictRec || !forceForeignSlot;
    let head = null;

    if (typeof verifySession === 'function' && !verifySession()) {
      return {
        ok: false,
        error: { code: 'WRONG_SESSION', message: '刻碑前检测到会话或授权状态变化，已取消写入', retryable: false },
      };
    }

    const record = {
      userSpace: this.userSpace,
      sha256,
      shortHash: sha256.slice(0, 16),
      code,
      byteLength,
      stone,
      origin,
      lineageIncomplete,
      isolatedForeign: Boolean(conflictRec && forceForeignSlot),
      savedAt: Date.now(),
    };

    const evaluateHeadTransition = (currentHead) => {
      if (typeof verifySession === 'function' && !verifySession()) {
        return { allow: false, code: 'WRONG_SESSION', message: '刻碑前检测到会话已切换，已取消写入', retryable: false };
      }
      const currentHeadHash = currentHead ? currentHead.headSha256 : null;
      if (expectedParent !== undefined && currentHeadHash !== expectedParent) {
        return {
          allow: false,
          code: 'CONFLICT',
          message: '检测到并发续刻冲突：当前分支头已变化，请刷新后重试',
          retryable: true,
        };
      }
      if (origin === 'local' && currentHead && stone.revision <= currentHead.revision && currentHead.headSha256 !== sha256) {
        return {
          allow: false,
          code: 'CONFLICT',
          message: `检测到同版或旧版并发刻碑冲突（分支已有 v${currentHead.revision}），请刷新后重试`,
          retryable: true,
        };
      }
      const willAdvance = shouldAdvanceHead && (!currentHead || stone.revision > currentHead.revision);
      const nextHead = willAdvance
        ? {
            userSpace: this.userSpace,
            timelineId: stone.timelineId,
            branchId: stone.branchId,
            revision: stone.revision,
            headSha256: sha256,
            clan: stone.clan,
            updatedAt: Date.now(),
          }
        : currentHead;
      return {
        allow: true,
        value: nextHead,
        headValue: nextHead,
        shouldWriteHead: willAdvance,
        prevHead: currentHead || null,
        stoneRecord: record,
      };
    };

    // 1) 优先使用支持跨表原子事务的驱动（IndexedDB 单事务同时写 stones + heads）
    if (typeof this.driver.commitStoneAtomic === 'function') {
      const atomicDecision = await this.driver.commitStoneAtomic(headKey, stoneKey, evaluateHeadTransition);
      if (!atomicDecision?.allow) {
        return {
          ok: false,
          error: {
            code: atomicDecision?.code || 'CONFLICT',
            message: atomicDecision?.message || '检测到并发续刻冲突，请刷新后重试',
            retryable: Boolean(atomicDecision?.retryable),
          },
        };
      }
      return {
        ok: true,
        data: {
          status: 'saved',
          record,
          sha256,
          code,
        },
      };
    }

    // 2) 兼容内存驱动或自定义模拟驱动：compareAndPut 判重推进 heads，写 stones 前再验会话，失败立即回滚 heads
    let headAdvanced = false;
    let prevHeadSnapshot = null;
    const rollbackHead = async () => {
      if (!headAdvanced) return;
      try {
        if (typeof this.driver.compareAndPut === 'function') {
          await this.driver.compareAndPut('heads', headKey, (cur) => {
            if (!cur || cur.headSha256 !== sha256) return { allow: false };
            return { allow: true, value: prevHeadSnapshot };
          });
        } else if (prevHeadSnapshot) {
          await this.driver.put('heads', headKey, prevHeadSnapshot);
        }
        if (prevHeadSnapshot === null && typeof this.driver.delete === 'function') {
          const cur = await this.driver.get('heads', headKey);
          if (!cur || cur.headSha256 === sha256) {
            await this.driver.delete('heads', headKey);
          }
        }
      } catch {
        // 回滚失败不掩盖原始错误
      }
    };

    if (shouldAdvanceHead && typeof this.driver.compareAndPut === 'function') {
      const headDecision = await this.driver.compareAndPut('heads', headKey, evaluateHeadTransition);
      if (!headDecision.allow) {
        return {
          ok: false,
          error: {
            code: headDecision.code || 'CONFLICT',
            message: headDecision.message || '检测到并发续刻冲突，请刷新后重试',
            retryable: Boolean(headDecision.retryable),
          },
        };
      }
      head = headDecision.prevHead || null;
      prevHeadSnapshot = headDecision.prevHead || null;
      headAdvanced = Boolean(headDecision.shouldWriteHead);
    } else {
      head = await this.getHead(stone.timelineId, stone.branchId);
      const check = evaluateHeadTransition(head);
      if (!check.allow) {
        return {
          ok: false,
          error: {
            code: check.code || 'CONFLICT',
            message: check.message || '检测到并发续刻冲突，请刷新后重试',
            retryable: Boolean(check.retryable),
          },
        };
      }
    }

    // 写正文前最后一次会话检查：若在判重后发生切聊，立刻回滚 heads 并拒写正文
    if (typeof verifySession === 'function' && !verifySession()) {
      await rollbackHead();
      return {
        ok: false,
        error: { code: 'WRONG_SESSION', message: '刻碑写入正文前检测到会话已切换，已回滚分支头并取消写入', retryable: false },
      };
    }

    try {
      await this.driver.put('stones', stoneKey, record);
    } catch (err) {
      await rollbackHead();
      throw err;
    }

    if (shouldAdvanceHead && typeof this.driver.compareAndPut !== 'function' && (!head || stone.revision > head.revision)) {
      await this.driver.put('heads', headKey, {
        userSpace: this.userSpace,
        timelineId: stone.timelineId,
        branchId: stone.branchId,
        revision: stone.revision,
        headSha256: sha256,
        clan: stone.clan,
        updatedAt: Date.now(),
      });
    }

    return {
      ok: true,
      data: {
        status: 'saved',
        record,
        sha256,
        code,
      },
    };
    });
  }

  async importStoneCode(rawCode, options = {}) {
    const decoded = await decodeStoneV1(rawCode);
    if (!decoded.ok) return decoded;
    return this.saveStone(decoded.data.stone, { origin: 'imported', ...options });
  }

  /**
   * 绑定当前聊天到指定石碑（或选择原初金河 original: true）
   */
  async bindChat({
    cardId,
    chatKey,
    branchKey = DEFAULT_BRANCH_KEY,
    stoneSha256 = null,
    originalWorld = false,
    injectEnabled = false,
    allowCrossAxis = false,
  }) {
    if (!cardId || !chatKey) {
      return {
        ok: false,
        error: { code: 'BAD_CODE', message: '缺少 cardId 或 chatKey', retryable: false },
      };
    }
    const bkey = branchKey || DEFAULT_BRANCH_KEY;
    let stoneRec = null;
    if (!originalWorld) {
      stoneRec = await this.getStone(stoneSha256);
      if (!stoneRec) {
        return {
          ok: false,
          error: { code: 'BAD_CODE', message: '指定的石碑指纹不存在于本机收藏', retryable: false },
        };
      }
    }
    const binding = {
      userSpace: this.userSpace,
      cardId,
      chatKey,
      branchKey: bkey,
      originalWorld: Boolean(originalWorld),
      stoneSha256: originalWorld ? null : stoneRec.sha256,
      timelineId: originalWorld ? null : stoneRec.stone.timelineId,
      stoneBranchId: originalWorld ? null : stoneRec.stone.branchId,
      stoneRevision: originalWorld ? null : stoneRec.stone.revision,
      injectEnabled: Boolean(injectEnabled),
      allowCrossAxis: Boolean(allowCrossAxis),
      boundAt: Date.now(),
    };
    await this.driver.put('bindings', this._bindingKey(cardId, chatKey, bkey), binding);
    return { ok: true, data: binding };
  }

  async getBinding(cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY) {
    const bkey = branchKey || DEFAULT_BRANCH_KEY;
    const hit = await this.driver.get('bindings', this._bindingKey(cardId, chatKey, bkey));
    if (hit) return hit;
    // 兼容早期 v0.1 写入的 legacy 'main' 键，只读兜底
    if (bkey === DEFAULT_BRANCH_KEY) {
      return this.driver.get('bindings', this._bindingKey(cardId, chatKey, 'main'));
    }
    return null;
  }

  async unbindChat(cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY) {
    const bkey = branchKey || DEFAULT_BRANCH_KEY;
    await this.driver.delete('bindings', this._bindingKey(cardId, chatKey, bkey));
    if (bkey === DEFAULT_BRANCH_KEY) {
      await this.driver.delete('bindings', this._bindingKey(cardId, chatKey, 'main'));
    }
    return { ok: true, data: { unbound: true, cardId, chatKey, branchKey: bkey } };
  }

  async listBindings() {
    const all = await this.driver.getAll('bindings');
    return all.filter((b) => b.userSpace === this.userSpace);
  }

  async deleteStone(sha256) {
    const peek = await this.getStone(sha256);
    const lockKey = peek?.stone?.timelineId && peek?.stone?.branchId
      ? this._headKey(peek.stone.timelineId, peek.stone.branchId)
      : `stone_del::${this._stoneKey(sha256)}`;
    return this._withStoneLock(lockKey, async () => {
      const stoneRec = await this.getStone(sha256);
      const bindings = await this.listBindings();
      const refs = bindings.filter((b) => b.stoneSha256 === sha256);
      if (refs.length > 0) {
        return {
          ok: false,
          error: {
            code: 'CONFLICT',
            message: `该石碑仍被 ${refs.length} 个聊天存档绑定，请先解除绑定再删除`,
            references: refs.map((r) => ({ cardId: r.cardId, chatKey: r.chatKey })),
            retryable: false,
          },
        };
      }
      await this.driver.delete('stones', this._stoneKey(sha256));
      if (stoneRec?.stone?.timelineId && stoneRec?.stone?.branchId) {
        const hk = this._headKey(stoneRec.stone.timelineId, stoneRec.stone.branchId);
        const curHead = await this.driver.get('heads', hk);
        if (curHead && curHead.headSha256 === sha256) {
          const remaining = (await this.listStones({
            timelineId: stoneRec.stone.timelineId,
            branchId: stoneRec.stone.branchId,
            includeIsolated: false,
          })).sort((a, b) => (b.stone?.revision || 0) - (a.stone?.revision || 0));
          if (remaining.length > 0) {
            const prev = remaining[0];
            await this.driver.put('heads', hk, {
              ...curHead,
              headSha256: prev.sha256,
              revision: prev.stone.revision,
              updatedAt: Date.now(),
            });
          } else {
            await this.driver.delete('heads', hk);
          }
        }
      }
      const curSettings = await this.getSettings();
      if (Array.isArray(curSettings.guestStoneHashes) && curSettings.guestStoneHashes.includes(sha256)) {
        await this.updateSettings({
          guestStoneHashes: curSettings.guestStoneHashes.filter((h) => h !== sha256),
        });
      }
      return { ok: true, data: { deleted: true, sha256 } };
    });
  }

  /**
   * 效果落地回执（进程内同 key 串行互斥 + 单事务原子判重写入，彻底防 Promise.all 并发重扣）
   */
  async recordEffect({
    cardId,
    chatKey,
    branchKey = DEFAULT_BRANCH_KEY,
    effectType,
    entityId,
    status,
    txId = null,
    termsFingerprint = null,
  }) {
    const bkey = branchKey || DEFAULT_BRANCH_KEY;
    const key = this._effectKey(cardId, chatKey, bkey, effectType, entityId);

    const prevChain = this._effectLocks.get(key) || Promise.resolve();
    let releaseLock;
    const myTurn = new Promise((resolve) => {
      releaseLock = resolve;
    });
    const nextChain = prevChain.then(() => myTurn);
    this._effectLocks.set(key, nextChain);

    await prevChain;
    try {
      const buildDecision = (existing) => {
        if (existing && existing.status === 'committed') {
          const sameTerms =
            !termsFingerprint ||
            !existing.termsFingerprint ||
            existing.termsFingerprint === termsFingerprint;
          if (sameTerms) {
            return {
              allow: false,
              existing,
            };
          }
        }
        const rec = {
          userSpace: this.userSpace,
          cardId,
          chatKey,
          branchKey: bkey,
          effectType,
          entityId,
          status, // 'pending' | 'committed' | 'failed'
          txId,
          termsFingerprint: termsFingerprint || null,
          updatedAt: Date.now(),
        };
        return { allow: true, value: rec };
      };

      let decision;
      if (typeof this.driver.compareAndPut === 'function') {
        decision = await this.driver.compareAndPut('effects', key, buildDecision);
      } else {
        const existing = await this.driver.get('effects', key);
        decision = buildDecision(existing);
        if (decision.allow) {
          await this.driver.put('effects', key, decision.value);
        }
      }

      if (!decision.allow) {
        return {
          ok: false,
          error: {
            code: 'ALREADY_APPLIED',
            message: `实体 ${entityId} (${effectType}) 已在本分支落地结算，禁止重复发放`,
            existing: decision.existing,
            retryable: false,
          },
        };
      }
      return { ok: true, data: decision.value };
    } finally {
      releaseLock();
      if (this._effectLocks.get(key) === nextChain) {
        this._effectLocks.delete(key);
      }
    }
  }

  async getEffect(cardId, chatKey, branchKey, effectType, entityId) {
    return this.driver.get(
      'effects',
      this._effectKey(cardId, chatKey, branchKey || DEFAULT_BRANCH_KEY, effectType, entityId),
    );
  }

  async listEffects({ cardId = null, chatKey = null, branchKey = null, effectType = null, status = null } = {}) {
    const all = await this.driver.getAll('effects');
    return all.filter((e) => {
      if (e.userSpace !== this.userSpace) return false;
      if (cardId !== null && e.cardId !== cardId) return false;
      if (chatKey !== null && e.chatKey !== chatKey) return false;
      if (branchKey !== null && e.branchKey !== branchKey) return false;
      if (effectType !== null && e.effectType !== effectType) return false;
      if (status !== null && e.status !== status) return false;
      return true;
    });
  }

  /**
   * 异客碑池（最多挂载 5 枚群友客串碑，不影响主时间线）
   */
  async toggleGuestStone(sha256, enable) {
    const rec = await this.getStone(sha256);
    if (enable && !rec) {
      return { ok: false, error: { code: 'BAD_CODE', message: '目标石碑不在本机收藏中', retryable: false } };
    }
    const updated = await this.updateSettings((s) => {
      const set = new Set(s.guestStoneHashes || []);
      if (enable) {
        if (set.size >= 5 && !set.has(sha256)) {
          throw new Error('异客碑池最多同时挂载 5 枚客串碑');
        }
        set.add(sha256);
      } else {
        set.delete(sha256);
      }
      s.guestStoneHashes = Array.from(set);
      return s;
    });
    return { ok: true, data: updated.guestStoneHashes };
  }

  /**
   * 跨世时间胶囊（埋入某处地标的 <=100 字亲笔信 + 旧物线索）
   */
  async buryCapsule({ timelineId, siteId, siteName, authorNote, relicName = '', buriedEra = 'ancient' }) {
    const note = String(authorNote || '').trim().slice(0, 100);
    if (!timelineId || !siteId || !note) {
      return { ok: false, error: { code: 'BAD_CODE', message: '时间胶囊须填写时间线、地点与不超过 100 字的寄语', retryable: false } };
    }
    const capsule = {
      id: `cap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      timelineId,
      siteId,
      siteName: String(siteName || siteId).slice(0, 28),
      buriedEra,
      authorNote: note,
      relicName: String(relicName || '').slice(0, 28),
      openedByCards: [],
      createdAt: Date.now(),
    };
    await this.updateSettings((s) => {
      s.capsules = [capsule, ...(s.capsules || [])].slice(0, 30);
      return s;
    });
    return { ok: true, data: capsule };
  }

  async markExploredNode({ cardId = 'none', chatKey = 'standalone', branchKey = DEFAULT_BRANCH_KEY, nodeId }) {
    const cleanNode = String(nodeId || '').trim().slice(0, 48);
    if (!cleanNode) return { ok: false, error: { code: 'BAD_CODE', message: '缺少地点编号' } };
    const scopeKey = exploredScopeKey(cardId, chatKey, branchKey);
    const updated = await this.updateSettings((s) => {
      const map = s.exploredNodesByChat || {};
      const set = new Set(Array.isArray(map[scopeKey]) ? map[scopeKey] : []);
      set.add(cleanNode);
      map[scopeKey] = Array.from(set).slice(-300);
      s.exploredNodesByChat = map;
      return s;
    });
    return { ok: true, data: updated.exploredNodesByChat[scopeKey] };
  }

  async getExploredNodes({ cardId = 'none', chatKey = 'standalone', branchKey = DEFAULT_BRANCH_KEY } = {}) {
    const settings = await this.getSettings();
    const scopeKey = exploredScopeKey(cardId, chatKey, branchKey);
    return Array.isArray(settings.exploredNodesByChat?.[scopeKey])
      ? [...settings.exploredNodesByChat[scopeKey]]
      : [];
  }

  /**
   * 探测本机《金河夜市 v5.3》遗留配置（只读检查，绝不破坏旧数据）
   */
  inspectLegacyCountyStorage(storageObj = globalThis.localStorage) {
    if (!storageObj) return { detected: false, keys: [], summary: {} };
    const found = [];
    const summary = {};
    for (const key of LEGACY_COUNTY_KEYS) {
      try {
        const raw = storageObj.getItem(key);
        if (raw) {
          found.push(key);
          if (key === 'jinhe-ext-config-v1') {
            const parsed = JSON.parse(raw);
            summary.aiPresetCount = Array.isArray(parsed?.aiRouter?.presets)
              ? parsed.aiRouter.presets.length
              : 0;
            summary.imageChannelCount = parsed?.imageHub?.channels
              ? Object.keys(parsed.imageHub.channels).length
              : 0;
            summary.hasSceneSwitch = Boolean(parsed?.sceneSwitch?.enabled);
          }
        }
      } catch {
        // 忽略受限存储异常
      }
    }
    return { detected: found.length > 0, keys: found, summary };
  }

  /**
   * 太史令卷宗表（chronicles）与向量缓存表（vectors）
   */
  _chronicleKey(id) {
    return `${this.userSpace}::${id}`;
  }
  _vectorKey(textHash, modelId) {
    return `${this.userSpace}::${textHash}::${modelId}`;
  }

  async putChronicle(entry) {
    const rec = { ...entry, userSpace: this.userSpace };
    await this.driver.put('chronicles', this._chronicleKey(entry.id), rec);
    return rec;
  }

  async getChronicle(id) {
    return this.driver.get('chronicles', this._chronicleKey(id));
  }

  async listChronicles({ cardId = null, chatKey = null, branchAnchor = null, includeVoided = true } = {}) {
    const all = await this.driver.getAll('chronicles');
    return all
      .filter((r) => {
        if (r.userSpace !== this.userSpace) return false;
        // 严格跨卡隔离：凡指定 cardId，只允许读取同卡记录，旧记录缺失 cardId 时默认隔离不泄露
        if (cardId !== null && r.cardId !== cardId) return false;
        if (chatKey !== null && r.chatKey !== chatKey) return false;
        if (branchAnchor !== null && r.branchAnchor !== branchAnchor) return false;
        if (!includeVoided && r.voided) return false;
        return true;
      })
      .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  }

  /**
   * 持久化反推当前卡片+聊天已归档起居注的最大结束楼层（按 cardId 严格隔离，刷新页面绝不重复修史）
   */
  async getMaxDiaryEndFloor({ cardId = null, chatKey, branchAnchor = DEFAULT_BRANCH_KEY } = {}) {
    if (!chatKey) return 0;
    const list = await this.listChronicles({ cardId, chatKey, branchAnchor, includeVoided: false });
    let maxEnd = 0;
    for (const item of list) {
      if (item.tier === 'diary' && Array.isArray(item.floorRange)) {
        const end = Number(item.floorRange[1]) || 0;
        if (end > maxEnd) maxEnd = end;
      }
    }
    return maxEnd;
  }

  async putVector({ textHash, modelId, dims, vector }) {
    const rec = {
      userSpace: this.userSpace,
      textHash,
      modelId,
      dims,
      vector,
      savedAt: Date.now(),
    };
    await this.driver.put('vectors', this._vectorKey(textHash, modelId), rec);
    return rec;
  }

  /**
   * O(1) 主键精确查向量，彻底避免全表扫描卡顿手机端
   */
  async findVectorByHashAndModel(textHash, modelId) {
    if (!textHash || !modelId) return null;
    const direct = await this.driver.get('vectors', this._vectorKey(textHash, modelId));
    if (direct && direct.userSpace === this.userSpace) return direct;
    return null;
  }

  async listVectors() {
    const all = await this.driver.getAll('vectors');
    return all.filter((v) => v.userSpace === this.userSpace);
  }

  async clearVectorsForOtherModels(activeModelId) {
    const all = await this.listVectors();
    let removed = 0;
    for (const v of all) {
      if (v.modelId !== activeModelId) {
        await this.driver.delete('vectors', this._vectorKey(v.textHash, v.modelId));
        removed += 1;
      }
    }
    return removed;
  }

  /**
   * 通用总账（ledgers）、红颜羁绊网（bonds）与 `.jinhe-pack` 工坊表（packs）
   */
  _ledgerKey(cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY) {
    return `${this.userSpace}::${cardId}::${chatKey}::${branchKey || DEFAULT_BRANCH_KEY}`;
  }
  _bondKey(cardId, chatKey, bondId, branchKey = DEFAULT_BRANCH_KEY) {
    const bkey = branchKey || DEFAULT_BRANCH_KEY;
    // 主分支沿用旧键兼容，派生分支/检查点严格隔离
    return bkey === DEFAULT_BRANCH_KEY
      ? `${this.userSpace}::${cardId}::${chatKey}::${bondId}`
      : `${this.userSpace}::${cardId}::${chatKey}::${bkey}::${bondId}`;
  }
  _packKey(packId) {
    return `${this.userSpace}::${packId}`;
  }

  async _withLedgerLock(key, fn) {
    const prevChain = this._ledgerLocks.get(key) || Promise.resolve();
    let releaseLock;
    const myTurn = new Promise((resolve) => {
      releaseLock = resolve;
    });
    const nextChain = prevChain.then(() => myTurn);
    this._ledgerLocks.set(key, nextChain);
    await prevChain;
    try {
      return await fn();
    } finally {
      releaseLock();
      if (this._ledgerLocks.get(key) === nextChain) {
        this._ledgerLocks.delete(key);
      }
    }
  }

  _matchesLedgerScope(ledger, cardId, chatKey, branchKey) {
    const bkey = branchKey || DEFAULT_BRANCH_KEY;
    return Boolean(
      ledger &&
        typeof ledger === 'object' &&
        !ledger.r7Owner &&
        ledger.userSpace === this.userSpace &&
        ledger.cardId === cardId &&
        ledger.chatKey === chatKey &&
        (ledger.branchKey || DEFAULT_BRANCH_KEY) === bkey,
    );
  }

  async putLedger(cardId, chatKey, branchKey, ledgerObj) {
    const bkey = branchKey || DEFAULT_BRANCH_KEY;
    const rec = { ...ledgerObj, userSpace: this.userSpace, cardId, chatKey, branchKey: bkey };
    const key = this._ledgerKey(cardId, chatKey, bkey);
    return this._withLedgerLock(key, async () => {
      const decision = await this.driver.compareAndPut('ledgers', key, (current) =>
        current?.r7Owner ? { allow: false } : { allow: true, value: rec },
      );
      if (!decision.allow) throw new Error('账本已迁移或待核对，禁止覆盖本地副本');
      return rec;
    });
  }

  /**
   * 账本单一原子变更入口（同键进程内串行队列 + 底层单事务 compareAndPut）
   * 用于初始化、提交、回滚三类写操作，杜绝并发丢账、重入重置与跨标签页覆盖。
   */
  async mutateLedger(cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY, mutator) {
    if (typeof mutator !== 'function') {
      throw new Error('mutateLedger requires a synchronous mutator function');
    }
    const bkey = branchKey || DEFAULT_BRANCH_KEY;
    const key = this._ledgerKey(cardId, chatKey, bkey);

    return this._withLedgerLock(key, async () => {
      const checkAndBuild = (existing) => {
        if (existing?.r7Owner) return { allow: false, remote: existing.r7Owner };
        const outcome = mutator(existing);
        if (outcome && outcome.write && outcome.ledger) {
          const rec = { ...outcome.ledger, userSpace: this.userSpace, cardId, chatKey, branchKey: bkey };
          return { allow: true, value: rec, outcome: { ...outcome, ledger: rec } };
        }
        return { allow: false, outcome };
      };

      let decision;
      if (typeof this.driver.compareAndPut === 'function') {
        decision = await this.driver.compareAndPut('ledgers', key, checkAndBuild);
      } else {
        const existing = await this.driver.get('ledgers', key);
        decision = checkAndBuild(existing);
        if (decision && decision.allow) {
          await this.driver.put('ledgers', key, decision.value);
        }
      }
      if (decision?.remote) {
        if (decision.remote.state === 'switching' || decision.remote.state === 'reversing') {
          return {
            ok: false,
            error: {
              code: 'LEDGER_MIGRATION_IN_PROGRESS',
              message: '本局账本迁移待核对，已暂停写入，请先在诊断面板核对归属。',
            },
          };
        }
        const maxAttempts = 5;
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          try {
            const { ledger, token } = await this.serverLedger.remote(decision.remote);
            if (!this._matchesLedgerScope(ledger, cardId, chatKey, bkey)) {
              return {
                ok: false,
                error: {
                  code: 'LEDGER_SCOPE_MISMATCH',
                  message: '服务端返回的账本与当前会话分支不匹配，已拒绝写入。',
                },
              };
            }
            const result = checkAndBuild(ledger);
            if (!result.allow) return result.outcome;
            await this.serverLedger.remote(decision.remote, { ledger: result.value, token });
            return result.outcome;
          } catch (err) {
            if (err?.code === 'LEDGER_CONFLICT' && attempt < maxAttempts - 1) {
              continue;
            }
            if (
              err?.code === 'LEDGER_CONFLICT' ||
              err?.code === 'STALE_GENERATION' ||
              err?.code === 'STORAGE_OWNER_NOT_SERVER' ||
              err?.code === 'LEDGER_SCOPE_MISMATCH'
            ) {
              return { ok: false, error: { code: err.code, message: err.message } };
            }
            return { ok: false, error: { code: 'SERVER_LEDGER_UNAVAILABLE', message: err.message } };
          }
        }
      }
      return decision?.outcome;
    });
  }

  async getLedger(cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY) {
    const bkey = branchKey || DEFAULT_BRANCH_KEY;
    const row = await this.driver.get('ledgers', this._ledgerKey(cardId, chatKey, bkey));
    if (!row?.r7Owner) return row;
    if (row.r7Owner.state === 'switching' || row.r7Owner.state === 'reversing') {
      throw new Error('本局账本迁移待核对，已暂停读取本地旧副本，请先在诊断面板核对归属');
    }
    const { ledger } = await this.serverLedger.remote(row.r7Owner);
    if (!this._matchesLedgerScope(ledger, cardId, chatKey, bkey)) {
      throw new Error('服务端返回的账本与当前会话分支不匹配');
    }
    return ledger;
  }

  async putBond(bondObj) {
    const bkey = bondObj.branchKey || DEFAULT_BRANCH_KEY;
    const rec = { ...bondObj, branchKey: bkey, userSpace: this.userSpace };
    await this.driver.put('bonds', this._bondKey(rec.cardId, rec.chatKey, rec.id, bkey), rec);
    return rec;
  }

  async listBonds({ cardId = null, chatKey = null, branchKey = null } = {}) {
    const all = await this.driver.getAll('bonds');
    return all
      .filter((b) => {
        if (b.userSpace !== this.userSpace) return false;
        if (cardId !== null && b.cardId !== cardId) return false;
        if (chatKey !== null && b.chatKey !== chatKey) return false;
        if (branchKey !== null && (b.branchKey || DEFAULT_BRANCH_KEY) !== branchKey) return false;
        return true;
      })
      .sort((a, b) => (b.affection || 0) - (a.affection || 0));
  }

  async putPack(packObj) {
    const rec = { ...packObj, userSpace: this.userSpace };
    await this.driver.put('packs', this._packKey(rec.packId), rec);
    return rec;
  }

  async listPacks() {
    const all = await this.driver.getAll('packs');
    return all
      .filter((p) => p.userSpace === this.userSpace)
      .sort((a, b) => (b.installedAt || 0) - (a.installedAt || 0));
  }

  async deletePack(packId) {
    await this.driver.delete('packs', this._packKey(packId));
    return { deleted: true, packId };
  }

  /**
   * 获取旧版 v3 部分备份的诚实范围清单（绝不虚构未导出表的空数组）
   */
  getArchiveV3Scope() {
    return {
      archiveVersion: 3,
      format: 'legacy_partial_v3',
      isFullBackup: false,
      included: [
        'stones',
        'guestStoneHashes',
        'capsules',
        'director',
        'behavior',
        'timelineNodes',
        'universes',
      ],
      metadataOnly: ['scribeAssistants', 'mediaHub', 'packs', 'chronicleCount'],
      excluded: [
        'ledgers',
        'chronicles',
        'bindings',
        'effects',
        'receipts',
        'atlas',
        'bonds',
        'packPayloads',
        'mediaGallery',
        'journal',
        'tingfeng',
        'secrets',
        'chatHistory',
      ],
      includedLabels: ['石碑代码', '异客碑池', '时间胶囊', '导演偏好', '兼容行为偏好（需显式开启合并）', '平行时空节点元数据', '跨卡宇宙元数据'],
      metadataOnlyLabels: ['副手与媒体非密钥配置摘要', '创意工坊包清单摘要（不含正文）', '卷宗条数统计（不含正文）'],
      excludedLabels: ['统一账本与收支流水', '卷宗/起居注正文', '单局聊天绑定', '动作与落地回执', '万世舆图探索进度', '人物羁绊与关系', '创意工坊包正文', '本地立绘与媒体原图', '随身手账与听风回响', 'API 密钥与聊天原文'],
      summary: '旧版 v3 仅为部分备份：包含石碑、时间胶囊、偏好与时空/宇宙元数据；不包含统一账本流水、卷宗正文、聊天绑定、舆图探索、人物羁绊、工坊包正文、立绘媒体、API 密钥与聊天原文。',
    };
  }

  /**
   * 导出旧版 v3 部分安全备份（仅含石碑/胶囊/偏好/时空与宇宙元数据；绝不含密钥、聊天原文，也不含账本/卷宗正文/绑定/羁绊/媒体）
   */
  async exportArchive() {
    const stones = await this.listStones();
    const settings = await this.getSettings();
    const chronicles = await this.listChronicles({ includeVoided: true });
    const packs = await this.listPacks();
    return {
      archiveVersion: 3,
      exportedAt: new Date().toISOString(),
      manifest: this.getArchiveV3Scope(),
      stones: stones.map((s) => ({ code: s.code, origin: s.origin, savedAt: s.savedAt })),
      guestStoneHashes: settings.guestStoneHashes || [],
      capsules: settings.capsules || [],
      director: settings.director,
      behavior: normalizeBehaviorConfig(settings.behavior),
      timelineNodes: settings.timelineNodes || {},
      universes: settings.universes || {},
      scribeAssistants: normalizeScribeConfig(settings.scribeAssistants), // 无任何 apiKey 字段
      mediaHub: normalizeMediaHubConfig(settings.mediaHub), // 无任何 apiKey 字段
      aiRouter: normalizeAiRouterConfig(settings.aiRouter), // 无任何 apiKey 字段
      promptBudgetCenter: normalizePromptBudgetCenterConfig(settings.promptBudgetCenter), // 无任何 apiKey 字段
      packs: packs.map((p) => ({ packId: p.packId, title: p.title, packVersion: p.packVersion, enabled: p.enabled })),
      chronicleCount: chronicles.length,
    };
  }

  /**
   * 安全导入全宇宙备份（v2.0.0）
   * 红线：
   * 1. 严格剥离任何 apiKey / token / secret / password / authorization 字段；
   * 2. 每枚石碑必须通过 JH1 v1 协议完整校验与防注入审核，非法条目单条拒收；
   * 3. 绝不触碰 bindings 表（已有聊天的石碑锁定与原世界选择 100% 保持不动）；
   * 4. 对时间胶囊、时空节点、跨卡宇宙采用非破坏性合并（默认不覆盖本地已有条目）。
   */
  async importArchive(payload, { mergeDirector = true, mergeBehavior = false, overwriteMetadata = false } = {}) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, error: { code: 'INVALID_ARCHIVE', message: '备份数据格式无效，必须为 JSON 对象。' } };
    }
    const ver = Number(payload.archiveVersion);
    if (!Number.isInteger(ver) || ver < 1 || ver > 3) {
      return {
        ok: false,
        error: { code: 'UNSUPPORTED_ARCHIVE_VERSION', message: `不支持的备份版本：${payload.archiveVersion}` },
      };
    }

    // 递归扫描并统计/剥离任何可疑密钥字段
    const SECRET_KEY_RE = /^(?:api[_-]?key|token|access[_-]?token|secret|password|authorization|bearer)$/i;
    let strippedSecrets = 0;
    const countSecrets = (obj, depth = 0) => {
      if (!obj || typeof obj !== 'object' || depth > 8) return;
      if (Array.isArray(obj)) {
        for (const item of obj) countSecrets(item, depth + 1);
        return;
      }
      for (const [k, v] of Object.entries(obj)) {
        if (SECRET_KEY_RE.test(k)) {
          strippedSecrets += 1;
        } else if (v && typeof v === 'object') {
          countSecrets(v, depth + 1);
        }
      }
    };
    countSecrets(payload);

    // 1. 导入并校验石碑（逐枚走 decodeStoneV1 + saveStone）
    const existingStones = await this.listStones();
    const existingHashes = new Set(existingStones.map((s) => s.sha256));
    let importedStones = 0;
    let duplicateStones = 0;
    const rejectedStones = [];

    const rawStones = Array.isArray(payload.stones) ? payload.stones : [];
    const decodedEntries = [];
    for (let i = 0; i < rawStones.length; i += 1) {
      const entry = rawStones[i];
      const code = typeof entry === 'string' ? entry : typeof entry?.code === 'string' ? entry.code : '';
      if (!code.trim()) {
        rejectedStones.push({ index: i, code: 'EMPTY_CODE', message: '缺少石碑代码' });
        continue;
      }
      const decoded = await decodeStoneV1(code);
      if (!decoded.ok) {
        rejectedStones.push({
          index: i,
          code: decoded.error?.code || 'INVALID_STONE',
          message: decoded.error?.message || '石碑校验失败',
        });
        continue;
      }
      decodedEntries.push({ index: i, entry, decoded: decoded.data });
    }
    // 按 revision 升序拓扑导入，确保父碑先于续刻子碑落库
    decodedEntries.sort((a, b) => (a.decoded.stone?.revision || 0) - (b.decoded.stone?.revision || 0));
    for (const item of decodedEntries) {
      if (existingHashes.has(item.decoded.sha256)) {
        duplicateStones += 1;
        continue;
      }
      const saved = await this.saveStone(item.decoded.stone, {
        origin: item.entry?.origin === 'local' ? 'local' : 'imported',
      });
      if (saved.ok) {
        existingHashes.add(saved.data.sha256);
        importedStones += 1;
      } else {
        rejectedStones.push({
          index: item.index,
          code: saved.error?.code || 'SAVE_FAILED',
          message: saved.error?.message || '写入石碑失败',
        });
      }
    }

    // 2. 合并 settings（绝不覆盖 bindings，绝不导入任何密钥字段）
    const curSettings = await this.getSettings();
    const nextPatch = {};

    // 2a. 异客碑池（仅保留存在于本地石碑库的有效 64 位 sha256）
    if (Array.isArray(payload.guestStoneHashes)) {
      const guestSet = new Set(curSettings.guestStoneHashes || []);
      for (const h of payload.guestStoneHashes) {
        const clean = String(h || '').trim().toLowerCase();
        if (/^[0-9a-f]{64}$/.test(clean) && existingHashes.has(clean)) {
          guestSet.add(clean);
        }
      }
      nextPatch.guestStoneHashes = [...guestSet];
    }

    // 2b. 时间胶囊（按 id 去重非破坏性合并，同时兼容 buryCapsule 现行结构与旧版 title/content 结构）
    let mergedCapsules = 0;
    if (Array.isArray(payload.capsules)) {
      const existingCaps = Array.isArray(curSettings.capsules) ? [...curSettings.capsules] : [];
      const capIdSet = new Set(existingCaps.map((c) => c?.id).filter(Boolean));
      for (const rawCap of payload.capsules) {
        if (!rawCap || typeof rawCap !== 'object') continue;
        const id = sanitizeLoreText(String(rawCap.id || ''), 64);
        const siteName = sanitizeLoreText(String(rawCap.siteName || rawCap.title || ''), 48);
        const authorNote = sanitizeLoreText(String(rawCap.authorNote || rawCap.content || ''), 200);
        if (!id || !siteName || !authorNote || capIdSet.has(id)) continue;
        existingCaps.push({
          id,
          timelineId: rawCap.timelineId ? sanitizeLoreText(String(rawCap.timelineId), 64) : null,
          siteId: rawCap.siteId ? sanitizeLoreText(String(rawCap.siteId), 64) : (rawCap.placeId ? sanitizeLoreText(String(rawCap.placeId), 64) : null),
          siteName,
          authorNote,
          title: siteName,
          content: authorNote,
          unlockEra: sanitizeLoreText(String(rawCap.unlockEra || 'modern'), 32),
          placeId: rawCap.placeId ? sanitizeLoreText(String(rawCap.placeId), 64) : null,
          buriedAt: Number(rawCap.buriedAt || rawCap.createdAt) || Date.now(),
          createdAt: Number(rawCap.createdAt || rawCap.buriedAt) || Date.now(),
          opened: Boolean(rawCap.opened),
        });
        capIdSet.add(id);
        mergedCapsules += 1;
      }
      if (mergedCapsules > 0) nextPatch.capsules = existingCaps;
    }

    // 2c. 导演调音台（兼容现行枚举字段与旧版数值字段）
    if (mergeDirector && payload.director && typeof payload.director === 'object') {
      const curDir = curSettings.director || {};
      const nextDir = { ...curDir };
      for (const k of ['romanceMode', 'conflictLevel', 'economyStyle', 'proactivity', 'tone']) {
        if (typeof payload.director[k] === 'string' && payload.director[k].trim()) {
          nextDir[k] = sanitizeLoreText(payload.director[k], 32);
        }
      }
      for (const k of ['romance', 'melancholy', 'realism', 'mystery']) {
        const v = Number(payload.director[k]);
        if (Number.isFinite(v) && v >= 0 && v <= 100) nextDir[k] = Math.round(v);
      }
      nextPatch.director = nextDir;
    }

    // 2d. 兼容与行为设置（默认不覆写现有局部会话锁）
    if (mergeBehavior && payload.behavior && typeof payload.behavior === 'object') {
      const incoming = normalizeBehaviorConfig(payload.behavior);
      const curBeh = normalizeBehaviorConfig(curSettings.behavior);
      nextPatch.behavior = {
        ...incoming,
        cardOverrides: { ...incoming.cardOverrides, ...curBeh.cardOverrides },
        sessionOverrides: { ...incoming.sessionOverrides, ...curBeh.sessionOverrides },
      };
    }

    // 2e. 平行时空节点（白名单清洗 + 非破坏性合并）
    let mergedTimelines = 0;
    if (payload.timelineNodes && typeof payload.timelineNodes === 'object' && !Array.isArray(payload.timelineNodes)) {
      const nextNodes = { ...(curSettings.timelineNodes || {}) };
      for (const [k, raw] of Object.entries(payload.timelineNodes)) {
        if (!raw || typeof raw !== 'object') continue;
        const cardId = String(raw.cardId || '').trim();
        const chatKey = String(raw.chatKey || '').trim();
        const branchKey = String(raw.branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY;
        if (!cardId || !chatKey) continue;
        const scopeKey = `${cardId}::${chatKey}::${branchKey}`;
        if (!overwriteMetadata && nextNodes[scopeKey]) continue;
        nextNodes[scopeKey] = {
          scopeKey,
          cardId,
          chatKey,
          branchKey,
          rawChatId: raw.rawChatId ? sanitizeLoreText(String(raw.rawChatId), 80) : '',
          rootChatUid: String(raw.rootChatUid || chatKey).trim() || chatKey,
          parentBranchKey: raw.parentBranchKey ? String(raw.parentBranchKey).trim() : null,
          parentScopeKey: raw.parentScopeKey ? String(raw.parentScopeKey).trim() : null,
          label: raw.label ? sanitizeLoreText(String(raw.label), 32) : '',
          note: raw.note ? sanitizeLoreText(String(raw.note), 120) : '',
          archived: Boolean(raw.archived),
          forkedAt: Number(raw.forkedAt) || null,
          firstSeenAt: Number(raw.firstSeenAt) || Date.now(),
          lastSeenAt: Number(raw.lastSeenAt) || Date.now(),
        };
        mergedTimelines += 1;
      }
      if (mergedTimelines > 0) nextPatch.timelineNodes = nextNodes;
    }

    // 2f. 跨卡宇宙（白名单清洗 + 非破坏性合并）
    let mergedUniverses = 0;
    if (payload.universes && typeof payload.universes === 'object' && !Array.isArray(payload.universes)) {
      const nextUnivs = { ...(curSettings.universes || {}) };
      for (const [uid, raw] of Object.entries(payload.universes)) {
        if (!raw || typeof raw !== 'object') continue;
        const id = String(raw.id || uid || '').trim();
        const name = sanitizeLoreText(String(raw.name || ''), 28);
        if (!id || !name) continue;
        if (!overwriteMetadata && nextUnivs[id]) continue;
        const members = {};
        if (raw.members && typeof raw.members === 'object') {
          for (const [cid, m] of Object.entries(raw.members)) {
            const cleanCid = String(m?.cardId || cid || '').trim();
            const chatKey = String(m?.chatKey || '').trim();
            const branchKey = String(m?.branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY;
            if (!cleanCid || !chatKey) continue;
            members[cleanCid] = {
              cardId: cleanCid,
              chatKey,
              branchKey,
              rawChatId: m?.rawChatId ? sanitizeLoreText(String(m.rawChatId), 80) : '',
              scopeKey: `${cleanCid}::${chatKey}::${branchKey}`,
              addedAt: Number(m?.addedAt) || Date.now(),
            };
          }
        }
        nextUnivs[id] = {
          id,
          name,
          note: raw.note ? sanitizeLoreText(String(raw.note), 140) : '',
          primaryStoneSha256:
            typeof raw.primaryStoneSha256 === 'string' && /^[0-9a-f]{64}$/i.test(raw.primaryStoneSha256.trim())
              ? raw.primaryStoneSha256.trim().toLowerCase()
              : null,
          archived: Boolean(raw.archived),
          members,
          createdAt: Number(raw.createdAt) || Date.now(),
          updatedAt: Number(raw.updatedAt) || Date.now(),
        };
        mergedUniverses += 1;
      }
      if (mergedUniverses > 0) nextPatch.universes = nextUnivs;
    }

    if (Object.keys(nextPatch).length > 0) {
      await this.updateSettings(nextPatch);
    }

    const scope = this.getArchiveV3Scope();
    return {
      ok: true,
      data: {
        archiveVersion: ver,
        format: scope.format,
        isFullRestore: false,
        included: scope.included,
        excluded: scope.excluded,
        importedStones,
        duplicateStones,
        rejectedStones,
        mergedCapsules,
        mergedTimelines,
        mergedUniverses,
        strippedSecrets,
        preservedBindings: true,
      },
    };
  }

  _dossierKey(cardId, chatKey, branchKey, actorKey) {
    const cid = String(cardId || 'generic').trim() || 'generic';
    const ck = String(chatKey || 'default').trim() || 'default';
    const bk = String(branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY;
    const ak = String(actorKey || 'unknown').trim().toLowerCase();
    return `dossier::${this.userSpace}::${cid}::${ck}::${bk}::${ak}`;
  }

  async listActorDossiers({ cardId, chatKey, branchKey, actorKey }) {
    const pk = this._dossierKey(cardId, chatKey, branchKey, actorKey);
    const list = await this.driver.get('settings', pk);
    return Array.isArray(list) ? list : [];
  }

  async appendActorDossier({ cardId, chatKey, branchKey, actorKey, entry }) {
    const pk = this._dossierKey(cardId, chatKey, branchKey, actorKey);
    const prev = await this.listActorDossiers({ cardId, chatKey, branchKey, actorKey });
    const next = [...prev, clone(entry)].slice(-20);
    await this.driver.put('settings', pk, next);
    return next;
  }

  async deleteActorDossier({ cardId, chatKey, branchKey, actorKey, index }) {
    const pk = this._dossierKey(cardId, chatKey, branchKey, actorKey);
    const prev = await this.listActorDossiers({ cardId, chatKey, branchKey, actorKey });
    let next = prev;
    if (index === undefined || index === null) {
      next = [];
    } else if (Number.isInteger(index) && index >= 0 && index < prev.length) {
      next = prev.filter((_, i) => i !== index);
    } else {
      return { deleted: false, history: prev };
    }
    await this.driver.put('settings', pk, next);
    return { deleted: true, history: next };
  }

  _diaryKey(cardId, chatKey, branchKey, actorKey) {
    const cid = String(cardId || 'generic').trim() || 'generic';
    const ck = String(chatKey || 'default').trim() || 'default';
    const bk = String(branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY;
    const ak = String(actorKey || 'unknown').trim().toLowerCase();
    return `diary::${this.userSpace}::${cid}::${ck}::${bk}::${ak}`;
  }

  async listActorDiaries({ cardId, chatKey, branchKey, actorKey }) {
    const pk = this._diaryKey(cardId, chatKey, branchKey, actorKey);
    const list = await this.driver.get('settings', pk);
    return Array.isArray(list) ? list : [];
  }

  async appendActorDiary({ cardId, chatKey, branchKey, actorKey, entry }) {
    const pk = this._diaryKey(cardId, chatKey, branchKey, actorKey);
    const prev = await this.listActorDiaries({ cardId, chatKey, branchKey, actorKey });
    const next = [clone(entry), ...prev].slice(0, 30);
    await this.driver.put('settings', pk, next);
    return next;
  }

  async updateActorDiaryImage({ cardId, chatKey, branchKey, actorKey, diaryId, imageUrl }) {
    const pk = this._diaryKey(cardId, chatKey, branchKey, actorKey);
    const prev = await this.listActorDiaries({ cardId, chatKey, branchKey, actorKey });
    let updated = false;
    const next = prev.map((d) => {
      if (d && d.id === diaryId) {
        updated = true;
        return { ...d, imageUrl: String(imageUrl || '').trim() };
      }
      return d;
    });
    if (updated) await this.driver.put('settings', pk, next);
    return { updated, entries: next };
  }

  async deleteActorDiary({ cardId, chatKey, branchKey, actorKey, diaryId }) {
    const pk = this._diaryKey(cardId, chatKey, branchKey, actorKey);
    const prev = await this.listActorDiaries({ cardId, chatKey, branchKey, actorKey });
    const next = prev.filter((d) => d && d.id !== diaryId);
    await this.driver.put('settings', pk, next);
    return { deleted: next.length !== prev.length, entries: next };
  }

  _visitKey(cardId, chatKey, branchKey, actorKey) {
    const cid = String(cardId || 'generic').trim() || 'generic';
    const ck = String(chatKey || 'default').trim() || 'default';
    const bk = String(branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY;
    const ak = String(actorKey || 'unknown').trim().toLowerCase();
    return `visit::${this.userSpace}::${cid}::${ck}::${bk}::${ak}`;
  }

  async listPrivateVisitTurns({ cardId, chatKey, branchKey, actorKey }) {
    const pk = this._visitKey(cardId, chatKey, branchKey, actorKey);
    const list = await this.driver.get('settings', pk);
    return Array.isArray(list) ? list : [];
  }

  async appendPrivateVisitTurns({ cardId, chatKey, branchKey, actorKey, turns = [] }) {
    const pk = this._visitKey(cardId, chatKey, branchKey, actorKey);
    const prev = await this.listPrivateVisitTurns({ cardId, chatKey, branchKey, actorKey });
    const next = [...prev, ...clone(turns)].slice(-48);
    await this.driver.put('settings', pk, next);
    return next;
  }

  async clearPrivateVisitTurns({ cardId, chatKey, branchKey, actorKey }) {
    const pk = this._visitKey(cardId, chatKey, branchKey, actorKey);
    await this.driver.put('settings', pk, []);
    return [];
  }

  _memoryVaultKey(cardId, chatKey, branchKey) {
    const cid = String(cardId || 'generic').trim() || 'generic';
    const ck = String(chatKey || 'default').trim() || 'default';
    const bk = String(branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY;
    return `memvault::${this.userSpace}::${cid}::${ck}::${bk}`;
  }

  async getMemoryVault({ cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY }) {
    const pk = this._memoryVaultKey(cardId, chatKey, branchKey);
    const data = await this.driver.get('settings', pk);
    return data && typeof data === 'object' ? clone(data) : null;
  }

  async saveMemoryVault({ cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY, vault }) {
    const pk = this._memoryVaultKey(cardId, chatKey, branchKey);
    const saved = clone(vault);
    await this.driver.put('settings', pk, saved);
    return saved;
  }

  async clearMemoryVault({ cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY }) {
    const pk = this._memoryVaultKey(cardId, chatKey, branchKey);
    await this.driver.delete('settings', pk);
    return { cleared: true };
  }


  _illustKey(cardId, chatKey, branchKey) {
    const cid = String(cardId || 'generic').trim() || 'generic';
    const ck = String(chatKey || 'default').trim() || 'default';
    const bk = String(branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY;
    return `illust::${this.userSpace}::${cid}::${ck}::${bk}`;
  }

  async listFloorIllustrations({ cardId, chatKey, branchKey }) {
    const pk = this._illustKey(cardId, chatKey, branchKey);
    const list = await this.driver.get('settings', pk);
    return Array.isArray(list) ? list : [];
  }

  async saveFloorIllustration({ cardId, chatKey, branchKey, item }) {
    const pk = this._illustKey(cardId, chatKey, branchKey);
    const prev = await this.listFloorIllustrations({ cardId, chatKey, branchKey });
    const filtered = prev.filter((x) => x.floorId !== item.floorId);
    const next = [clone(item), ...filtered].slice(0, 30);
    await this.driver.put('settings', pk, next);
    return next;
  }

  async deleteFloorIllustration({ cardId, chatKey, branchKey, floorId }) {
    const pk = this._illustKey(cardId, chatKey, branchKey);
    const prev = await this.listFloorIllustrations({ cardId, chatKey, branchKey });
    const next = prev.filter((x) => x.floorId !== floorId);
    await this.driver.put('settings', pk, next);
    return next;
  }

  _memoKey(cardId, chatKey, branchKey) {
    const cid = String(cardId || 'generic').trim() || 'generic';
    const ck = String(chatKey || 'default').trim() || 'default';
    const bk = String(branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY;
    return `memo::${this.userSpace}::${cid}::${ck}::${bk}`;
  }

  async listCommitments({ cardId, chatKey, branchKey }) {
    const pk = this._memoKey(cardId, chatKey, branchKey);
    const list = await this.driver.get('settings', pk);
    return Array.isArray(list) ? list : [];
  }

  async addCommitment({ cardId, chatKey, branchKey, item }) {
    const pk = this._memoKey(cardId, chatKey, branchKey);
    const prev = await this.listCommitments({ cardId, chatKey, branchKey });
    const next = [clone(item), ...prev].slice(0, 60);
    await this.driver.put('settings', pk, next);
    return next;
  }

  async toggleCommitmentDone({ cardId, chatKey, branchKey, id }) {
    const pk = this._memoKey(cardId, chatKey, branchKey);
    const prev = await this.listCommitments({ cardId, chatKey, branchKey });
    const next = prev.map((c) => (c.id === id ? { ...c, done: !c.done } : c));
    await this.driver.put('settings', pk, next);
    return next;
  }

  async deleteCommitment({ cardId, chatKey, branchKey, id }) {
    const pk = this._memoKey(cardId, chatKey, branchKey);
    const prev = await this.listCommitments({ cardId, chatKey, branchKey });
    const next = prev.filter((c) => c.id !== id);
    await this.driver.put('settings', pk, next);
    return next;
  }

  _journalKey() {
    return `journal::${this.userSpace}::entries_v1`;
  }

  getJournalEntriesSync() {
    try {
      if (this.driver?.tables?.settings instanceof Map) {
        const raw = this.driver.tables.settings.get(this._journalKey());
        return Array.isArray(raw) ? clone(raw) : null;
      }
    } catch {
      // ignore
    }
    return null;
  }

  async loadJournalEntries() {
    const list = await this.driver.get('settings', this._journalKey());
    return Array.isArray(list) ? list : [];
  }

  async saveJournalEntries(items = []) {
    const next = Array.isArray(items) ? clone(items).slice(0, 80) : [];
    await this.driver.put('settings', this._journalKey(), next);
    return next;
  }

  // ========================== v5.0 万世史志 / 时代定史 / 世界书绑定（复用 settings 表，保持 IDB_VERSION = 4） ==========================

  _annalsSealsKey() {
    return `annals::${this.userSpace}::seals_v1`;
  }

  _eraCanonsKey() {
    return `eracanon::${this.userSpace}::canons_v1`;
  }

  _wbBindKey(cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY) {
    const cid = String(cardId || 'generic').trim() || 'generic';
    const ck = String(chatKey || 'default').trim() || 'default';
    const bk = String(branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY;
    return `wbbind::${this.userSpace}::${cid}::${ck}::${bk}`;
  }

  async listAnnalsSeals() {
    const list = await this.driver.get('settings', this._annalsSealsKey());
    return Array.isArray(list) ? clone(list) : [];
  }

  async getAnnalsSeal(sealId) {
    const target = String(sealId || '').trim();
    if (!target) return null;
    const list = await this.listAnnalsSeals();
    return list.find((s) => s && (s.sealId === target || s.sealSha256 === target)) || null;
  }

  async saveAnnalsSeal(seal) {
    if (!seal || typeof seal !== 'object' || !seal.sealId) {
      throw new Error('INVALID_ANNALS_SEAL');
    }
    const prev = await this.listAnnalsSeals();
    const copy = clone(seal);
    const next = [copy, ...prev.filter((s) => s && s.sealId !== copy.sealId)].slice(0, 60);
    await this.driver.put('settings', this._annalsSealsKey(), next);
    return copy;
  }

  async deleteAnnalsSeal(sealId) {
    const target = String(sealId || '').trim();
    const prev = await this.listAnnalsSeals();
    const next = prev.filter((s) => s && s.sealId !== target);
    await this.driver.put('settings', this._annalsSealsKey(), next);
    return { deleted: prev.length - next.length, remaining: next.length };
  }

  async listEraCanons() {
    const list = await this.driver.get('settings', this._eraCanonsKey());
    return Array.isArray(list) ? clone(list) : [];
  }

  async getEraCanonByUniverseEra(universeId, targetEra) {
    const uid = String(universeId || '').trim();
    const era = String(targetEra || '').trim();
    if (!uid || !era) return null;
    const list = await this.listEraCanons();
    return list.find((c) => c && c.universeId === uid && c.targetEra === era && c.locked) || null;
  }

  async getEraCanonByKey(canonKey) {
    const ck = String(canonKey || '').trim();
    if (!ck) return null;
    const list = await this.listEraCanons();
    return list.find((c) => c && c.canonKey === ck) || null;
  }

  async saveEraCanon(canon) {
    if (!canon || typeof canon !== 'object' || !canon.canonKey) {
      throw new Error('INVALID_ERA_CANON');
    }
    const prev = await this.listEraCanons();
    const copy = clone(canon);
    const next = [
      copy,
      ...prev.filter((c) => c && c.canonKey !== copy.canonKey && !(c.universeId === copy.universeId && c.targetEra === copy.targetEra)),
    ].slice(0, 60);
    await this.driver.put('settings', this._eraCanonsKey(), next);
    return copy;
  }

  async deleteEraCanon(canonKey) {
    const ck = String(canonKey || '').trim();
    const prev = await this.listEraCanons();
    const next = prev.filter((c) => c && c.canonKey !== ck);
    await this.driver.put('settings', this._eraCanonsKey(), next);
    return { deleted: prev.length - next.length, remaining: next.length };
  }

  async getWorldbookBinding({ cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY } = {}) {
    const pk = this._wbBindKey(cardId, chatKey, branchKey);
    const rec = await this.driver.get('settings', pk);
    return rec && typeof rec === 'object' ? clone(rec) : null;
  }

  async saveWorldbookBinding({ cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY, record = null } = {}) {
    const pk = this._wbBindKey(cardId, chatKey, branchKey);
    if (!record) {
      await this.driver.delete('settings', pk);
      return null;
    }
    const copy = { ...clone(record), updatedAt: Date.now() };
    await this.driver.put('settings', pk, copy);
    return copy;
  }

  async deleteWorldbookBinding({ cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY } = {}) {
    const pk = this._wbBindKey(cardId, chatKey, branchKey);
    await this.driver.delete('settings', pk);
    return true;
  }

  _annalsDirectionsKey() {
    return `annals::${this.userSpace}::custom_directions_v1`;
  }

  _annalsPromptConfigKey() {
    return `annals::${this.userSpace}::prompt_config_v1`;
  }

  async listCustomAnnalsDirections() {
    const list = await this.driver.get('settings', this._annalsDirectionsKey());
    return Array.isArray(list) ? clone(list) : [];
  }

  async saveCustomAnnalsDirection(direction) {
    if (!direction || typeof direction !== 'object' || !direction.id) {
      throw new Error('INVALID_ANNALS_DIRECTION');
    }
    const prev = await this.listCustomAnnalsDirections();
    const copy = clone(direction);
    const next = [copy, ...prev.filter((d) => d && d.id !== copy.id)];
    await this.driver.put('settings', this._annalsDirectionsKey(), next);
    return copy;
  }

  async deleteCustomAnnalsDirection(id) {
    const target = String(id || '').trim();
    const prev = await this.listCustomAnnalsDirections();
    const next = prev.filter((d) => d && d.id !== target);
    await this.driver.put('settings', this._annalsDirectionsKey(), next);
    return { deleted: prev.length - next.length, remaining: next.length };
  }

  async getAnnalsPromptConfig() {
    const cfg = await this.driver.get('settings', this._annalsPromptConfigKey());
    return cfg && typeof cfg === 'object' ? clone(cfg) : null;
  }

  async saveAnnalsPromptConfig(cfg) {
    const copy = clone(cfg && typeof cfg === 'object' ? cfg : {});
    await this.driver.put('settings', this._annalsPromptConfigKey(), copy);
    return copy;
  }

  async resetAnnalsPromptConfig() {
    await this.driver.delete('settings', this._annalsPromptConfigKey());
    return true;
  }

  // ========================== v4.0 统一事件与消费者回执 ==========================

  _eventScopePrefix(cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY) {
    const cid = String(cardId || 'generic').trim() || 'generic';
    const ck = String(chatKey || 'default').trim() || 'default';
    const bk = String(branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY;
    return `${this.userSpace}::${cid}::${ck}::${bk}`;
  }

  _eventKey({ cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY, eventId }) {
    return `${this._eventScopePrefix(cardId, chatKey, branchKey)}::${String(eventId || '').trim()}`;
  }

  _eventReceiptKey({ cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY, consumerId, eventId, eventRevision = 1 }) {
    const cid = String(consumerId || '').trim();
    const eid = String(eventId || '').trim();
    const rev = Math.max(1, Number(eventRevision) || 1);
    return `${this._eventScopePrefix(cardId, chatKey, branchKey)}::${cid}::${eid}::r${rev}`;
  }

  async putEvent(event) {
    if (!event || typeof event !== 'object' || !event.eventId) {
      throw new Error('INVALID_EVENT');
    }
    const scope = event.scope || {};
    const pk = this._eventKey({
      cardId: scope.cardId,
      chatKey: scope.chatKey,
      branchKey: scope.branchKey || DEFAULT_BRANCH_KEY,
      eventId: event.eventId,
    });
    const stored = {
      ...clone(event),
      scope: {
        userSpace: this.userSpace,
        cardId: String(scope.cardId || 'generic').trim() || 'generic',
        chatKey: String(scope.chatKey || 'default').trim() || 'default',
        branchKey: String(scope.branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY,
      },
      updatedAt: Date.now(),
    };
    await this.driver.put('events', pk, stored);
    return stored;
  }

  async getEvent({ cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY, eventId }) {
    const pk = this._eventKey({ cardId, chatKey, branchKey, eventId });
    return this.driver.get('events', pk);
  }

  async listEvents({ cardId = null, chatKey = null, branchKey = null, kind = null, includeInactive = false } = {}) {
    const all = await this.driver.getAll('events');
    return all
      .filter((e) => {
        if (!e || !e.scope) return false;
        if (e.scope.userSpace !== this.userSpace) return false;
        if (cardId && e.scope.cardId !== cardId) return false;
        if (chatKey && e.scope.chatKey !== chatKey) return false;
        if (branchKey && e.scope.branchKey !== branchKey) return false;
        if (kind && e.kind !== kind) return false;
        if (!includeInactive && (e.status === 'superseded' || e.status === 'voided')) return false;
        return true;
      })
      .sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
  }

  async putEventReceipt(receipt) {
    if (!receipt || typeof receipt !== 'object' || !receipt.consumerId || !receipt.eventId) {
      throw new Error('INVALID_EVENT_RECEIPT');
    }
    const scope = receipt.scope || {};
    const pk = this._eventReceiptKey({
      cardId: scope.cardId,
      chatKey: scope.chatKey,
      branchKey: scope.branchKey || DEFAULT_BRANCH_KEY,
      consumerId: receipt.consumerId,
      eventId: receipt.eventId,
      eventRevision: receipt.eventRevision || 1,
    });
    const stored = {
      ...clone(receipt),
      receiptKey: pk,
      scope: {
        userSpace: this.userSpace,
        cardId: String(scope.cardId || 'generic').trim() || 'generic',
        chatKey: String(scope.chatKey || 'default').trim() || 'default',
        branchKey: String(scope.branchKey || DEFAULT_BRANCH_KEY).trim() || DEFAULT_BRANCH_KEY,
      },
      updatedAt: Date.now(),
    };
    await this.driver.put('event_receipts', pk, stored);
    return stored;
  }

  async getEventReceipt({ cardId, chatKey, branchKey = DEFAULT_BRANCH_KEY, consumerId, eventId, eventRevision = 1 }) {
    const pk = this._eventReceiptKey({ cardId, chatKey, branchKey, consumerId, eventId, eventRevision });
    return this.driver.get('event_receipts', pk);
  }

  async listEventReceipts({ cardId = null, chatKey = null, branchKey = null, consumerId = null, eventId = null, status = null } = {}) {
    const all = await this.driver.getAll('event_receipts');
    return all
      .filter((r) => {
        if (!r || !r.scope) return false;
        if (r.scope.userSpace !== this.userSpace) return false;
        if (cardId && r.scope.cardId !== cardId) return false;
        if (chatKey && r.scope.chatKey !== chatKey) return false;
        if (branchKey && r.scope.branchKey !== branchKey) return false;
        if (consumerId && r.consumerId !== consumerId) return false;
        if (eventId && r.eventId !== eventId) return false;
        if (status && r.status !== status) return false;
        return true;
      })
      .sort((a, b) => (Number(a.updatedAt) || 0) - (Number(b.updatedAt) || 0));
  }

  getSchemaVersion() {
    return typeof this.driver?.getSchemaVersion === 'function'
      ? this.driver.getSchemaVersion()
      : IDB_VERSION;
  }

  hasStoreTable(table) {
    if (typeof this.driver?.hasTable === 'function') return this.driver.hasTable(table);
    return STORE_NAMES.includes(table);
  }

  async ensureV5Stores() {
    if (typeof this.driver?.ensureV5Stores === 'function') {
      return this.driver.ensureV5Stores();
    }
    return { ok: false, error: { code: 'DRIVER_UPGRADE_UNSUPPORTED', message: '当前存储驱动不支持受控升版到 v5' } };
  }

  // ========================== OS 7.0 (U1) v5 六张新域表真实持久化读写 ==========================

  async getV5DomainRecord(table, partitionKey) {
    if (!V5_EXTRA_STORES.includes(table)) {
      throw new Error(`INVALID_V5_TABLE:${table}`);
    }
    const pk = String(partitionKey || '').trim();
    if (!pk || !this.hasStoreTable(table)) return null;
    const rec = await this.driver.get(table, pk);
    return rec && typeof rec === 'object' ? rec : null;
  }

  async putV5DomainRecord(table, partitionKey, payload) {
    if (!V5_EXTRA_STORES.includes(table)) {
      throw new Error(`INVALID_V5_TABLE:${table}`);
    }
    const pk = String(partitionKey || '').trim();
    if (!pk) throw new Error('EMPTY_V5_PARTITION_KEY');
    if (!this.hasStoreTable(table)) {
      const up = await this.ensureV5Stores();
      if (!up?.ok) {
        throw new Error(up?.error?.code || 'V5_UPGRADE_FAILED');
      }
    }
    const record = {
      ...(payload && typeof payload === 'object' ? payload : { value: payload }),
      _pk: pk,
      updatedAt: Date.now(),
    };
    await this.driver.put(table, pk, record);
    return record;
  }

  async deleteV5DomainRecord(table, partitionKey) {
    if (!V5_EXTRA_STORES.includes(table)) {
      throw new Error(`INVALID_V5_TABLE:${table}`);
    }
    const pk = String(partitionKey || '').trim();
    if (!pk || !this.hasStoreTable(table)) return false;
    await this.driver.delete(table, pk);
    return true;
  }

  async listV5DomainRecords(table, { prefix = '', limit = 100, offset = 0 } = {}) {
    if (!V5_EXTRA_STORES.includes(table)) {
      throw new Error(`INVALID_V5_TABLE:${table}`);
    }
    if (!this.hasStoreTable(table)) {
      return { items: [], total: 0, hasMore: false };
    }
    const pfx = String(prefix || '');
    const entries =
      typeof this.driver.getAllEntries === 'function'
        ? await this.driver.getAllEntries(table)
        : (await this.driver.getAll(table)).map((v, i) => ({ key: String(v?._pk || i), value: v }));
    const matched = entries
      .filter((entry) => !pfx || String(entry.key || entry.value?._pk || '').startsWith(pfx))
      .sort((a, b) => String(a.key || '').localeCompare(String(b.key || '')));
    const safeOffset = Math.max(0, Number(offset) || 0);
    const safeLimit = Math.max(1, Math.min(500, Number(limit) || 100));
    const slice = matched.slice(safeOffset, safeOffset + safeLimit).map((e) => e.value);
    return {
      items: slice,
      total: matched.length,
      hasMore: safeOffset + safeLimit < matched.length,
    };
  }

  async deleteV5DomainByPrefix(table, prefix) {
    if (!V5_EXTRA_STORES.includes(table)) {
      throw new Error(`INVALID_V5_TABLE:${table}`);
    }
    const pfx = String(prefix || '').trim();
    if (!pfx || !this.hasStoreTable(table)) return { deletedCount: 0 };
    const entries =
      typeof this.driver.getAllEntries === 'function'
        ? await this.driver.getAllEntries(table)
        : [];
    let deletedCount = 0;
    for (const entry of entries) {
      const k = String(entry.key || entry.value?._pk || '');
      if (k.startsWith(pfx)) {
        await this.driver.delete(table, k);
        deletedCount += 1;
      }
    }
    return { deletedCount };
  }
}
