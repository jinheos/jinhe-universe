/**
 * 金河宇宙 · 世界树注册表、卡片身份证与空间锚点目录
 *
 * 二维坐标：axis（世界线轴） × epoch（轴内纪元）
 * 同轴按白名单顺序传承；跨轴默认静默，仅在玩家开启平行异闻后按主题转换。
 */

export const CARD_REGISTRY = {
  'jinhe.ancient.family': {
    cardId: 'jinhe.ancient.family',
    title: '古代 · 祖宗在上',
    era: 'ancient',
    axis: 'history',
    epoch: 100,
    skin: 'ancient',
    atlasWorldKey: 'ancient',
    defaultAtlasLayer: 'county',
    canPublish: true,
    canBindHistory: false, // 初版只发碑不读未来
    acceptsFromEras: [],
    legacyTakeover: false,
    shellDefaults: {
      supportsGlobalHud: true,
      suppressFloorHudInImmersive: true,
      preferredDevice: 'ledger',
    },
    nameHints: ['祖宗在上', '金河旧谱', '金河·祖宗在上'],
  },
  'jinhe.modern.county': {
    cardId: 'jinhe.modern.county',
    title: '现代 · 金河县的精神小妹们',
    era: 'modern',
    axis: 'history',
    epoch: 200,
    skin: 'modern',
    atlasWorldKey: 'county',
    defaultAtlasLayer: 'county',
    canPublish: true,
    canBindHistory: true,
    acceptsFromEras: ['ancient', 'modern'],
    legacyTakeover: true, // 支持无缝接管《金河县的精神小妹们》旧控制台与配置
    shellDefaults: {
      supportsGlobalHud: true,
      suppressFloorHudInImmersive: true,
      preferredDevice: 'ninebot_phone',
    },
    nameHints: ['金河县的精神小妹们', '金河夜市'],
  },
  'jinhe.modern.campus': {
    cardId: 'jinhe.modern.campus',
    title: '现代 · 金河大学',
    era: 'modern',
    axis: 'history',
    epoch: 205,
    skin: 'modern',
    atlasWorldKey: 'campus',
    defaultAtlasLayer: 'county',
    canPublish: true,
    canBindHistory: true,
    acceptsFromEras: ['ancient', 'modern'],
    legacyTakeover: false,
    protectedUniPhone: true, // 严禁改动 UniPhone 六个受保护官方脚本
    luanhongStrictGate: true, // 0 阶段严禁泄密乱红真名
    shellDefaults: {
      supportsGlobalHud: true,
      suppressFloorHudInImmersive: true,
      preferredDevice: 'uniphone',
    },
    nameHints: ['金河大学', '浮世绘', '天意欲网'],
  },
  'jinhe.modern.carnation': {
    cardId: 'jinhe.modern.carnation',
    title: '现代 · 康乃馨俱乐部',
    era: 'modern',
    axis: 'history',
    epoch: 206,
    skin: 'modern',
    atlasWorldKey: 'carnation',
    defaultAtlasLayer: 'county',
    canPublish: true,
    canBindHistory: true,
    acceptsFromEras: ['ancient', 'modern'],
    legacyTakeover: false,
    shellDefaults: {
      supportsGlobalHud: true,
      suppressFloorHudInImmersive: true,
      preferredDevice: 'phone',
    },
    nameHints: ['康乃馨俱乐部', '缘染之京'],
  },
  'jinhe.wasteland.torch': {
    cardId: 'jinhe.wasteland.torch',
    title: '废土 · 执火者',
    era: 'wasteland',
    axis: 'history',
    epoch: 300,
    skin: 'wasteland',
    atlasWorldKey: 'torch',
    defaultAtlasLayer: 'surface',
    canPublish: true,
    canBindHistory: true,
    acceptsFromEras: ['ancient', 'modern'],
    legacyTakeover: false,
    preserveFeiyuanKey: true, // 绝不篡改 stat_data.角色.绯鸢
    shellDefaults: {
      supportsGlobalHud: true,
      suppressFloorHudInImmersive: true,
      preferredDevice: 'terminal',
    },
    nameHints: ['执火者', '金河锈镇', '第99任镇长', '后启示录'],
  },
  // 未来七大主企划预留坐标
  'jinhe.history.dynasty': {
    cardId: 'jinhe.history.dynasty',
    title: '金河皇朝',
    era: 'ancient',
    axis: 'history',
    epoch: 150,
    skin: 'ancient',
    atlasWorldKey: 'dynasty',
    defaultAtlasLayer: 'world',
    canPublish: true,
    canBindHistory: true,
    acceptsFromEras: ['ancient'],
    planned: true,
    nameHints: ['金河皇朝'],
  },
  'jinhe.wuxia.jianghu': {
    cardId: 'jinhe.wuxia.jianghu',
    title: '金河武侠',
    era: 'ancient',
    axis: 'wuxia_xianxia',
    epoch: 120,
    skin: 'ancient',
    atlasWorldKey: 'wuxia',
    defaultAtlasLayer: 'world',
    canPublish: true,
    canBindHistory: true,
    acceptsFromEras: ['ancient'],
    planned: true,
    nameHints: ['金河武侠'],
  },
  'jinhe.xianxia.cultivation': {
    cardId: 'jinhe.xianxia.cultivation',
    title: '金河修真界',
    era: 'ancient',
    axis: 'wuxia_xianxia',
    epoch: 200,
    skin: 'ancient',
    atlasWorldKey: 'xianxia',
    defaultAtlasLayer: 'world',
    canPublish: true,
    canBindHistory: true,
    acceptsFromEras: ['ancient'],
    planned: true,
    nameHints: ['金河修真界'],
  },
  'jinhe.maritime.voyage': {
    cardId: 'jinhe.maritime.voyage',
    title: '金河航海时代',
    era: 'ancient',
    axis: 'maritime',
    epoch: 140,
    skin: 'ancient',
    atlasWorldKey: 'voyage',
    defaultAtlasLayer: 'planet',
    canPublish: true,
    canBindHistory: true,
    acceptsFromEras: ['ancient'],
    planned: true,
    nameHints: ['金河航海时代', '九号船以东'],
  },
  'jinhe.shelter.underground': {
    cardId: 'jinhe.shelter.underground',
    title: '金河避难所',
    era: 'wasteland',
    axis: 'shelter',
    epoch: 260,
    skin: 'wasteland',
    atlasWorldKey: 'shelter',
    defaultAtlasLayer: 'underground',
    canPublish: true,
    canBindHistory: true,
    acceptsFromEras: ['ancient', 'modern'],
    planned: true,
    nameHints: ['金河避难所'],
  },
  'jinhe.occult.cult': {
    cardId: 'jinhe.occult.cult',
    title: '金河邪教',
    era: 'modern',
    axis: 'occult',
    epoch: 210,
    skin: 'occult',
    atlasWorldKey: 'cult',
    defaultAtlasLayer: 'county',
    canPublish: true,
    canBindHistory: true,
    acceptsFromEras: ['ancient', 'modern'],
    planned: true,
    nameHints: ['金河邪教'],
  },
  'jinhe.meta.realm': {
    cardId: 'jinhe.meta.realm',
    title: '金河界',
    era: 'wasteland',
    axis: 'meta',
    epoch: 999,
    skin: 'cosmos',
    atlasWorldKey: 'realm',
    defaultAtlasLayer: 'planet',
    canPublish: true,
    canBindHistory: true,
    acceptsFromEras: ['ancient', 'modern', 'wasteland'],
    planned: true,
    nameHints: ['金河界'],
  },
};

// 县内六类永恒空间检索锚点（与 00_系列共用/金河母地图/地图沿革与使用说明.md 对齐）
export const ANCHOR_CLASSES = {
  river: {
    label: '河 · 金水河',
    modernIds: ['river_walk', 'jinshui_cruise_pier', 'river_sandbar_beach'],
    keywords: ['金水河', '南岸步道', '画舫码头', '沙洲'],
  },
  ferry: {
    label: '渡 · 西河渡口',
    modernIds: ['xihe_dyke', 'xihe_ancient_wharf'],
    keywords: ['西河', '西河渡口', '西河石桥', '西河桥', '西河堤', '青石码头'],
  },
  street: {
    label: '街 · 长明街 / 解放路',
    modernIds: ['night_market', 'pawn_shop', 'old_wet_market'],
    keywords: ['长明街', '解放路', '夜市', '鬼火黑市', '信诚典当', '典当行'],
  },
  bay: {
    label: '湾 · 金水湾',
    modernIds: ['resort_bay', 'jinshui_resort'],
    keywords: ['金水湾', '半山温泉', '金水湾堡垒'],
  },
  academy: {
    label: '学 · 书院 / 大学',
    modernIds: ['university_town_gate', 'county_library'],
    keywords: ['金河书院', '义学', '金河大学', '高教园', '图书馆', '校史'],
  },
  hill: {
    label: '岭 · 南岗',
    modernIds: ['south_town', 'nangang_orchard', 'south_ridge_overlook'],
    keywords: ['南岗', '果园', '岭脚', '南岭'],
  },
};

// 远洋航线精简内嵌表（用于离线试算；完整地图点位在浏览器按需读取大地图 JSON）
export const PLANET_ROUTES = [
  { a: '金河', b: '潮生港', mode: '河运', seasons: ['春', '夏', '秋', '冬'], days: 3 },
  { a: '金河', b: '西麓港', mode: '陆驿', seasons: ['春', '夏', '秋', '冬'], days: 9 },
  { a: '潮生港', b: '听雪群岛', mode: '北海', seasons: ['春', '夏'], days: 5 },
  { a: '听雪群岛', b: '白昼港', mode: '北海', seasons: ['春', '夏'], days: 6 },
  { a: '白昼港', b: '鲸骨湾', mode: '北海', seasons: ['夏'], days: 7 },
  { a: '鲸骨湾', b: '万灯津', mode: '北海', seasons: ['夏', '秋'], days: 6 },
  { a: '潮生港', b: '风信群岛', mode: '信风', seasons: ['春', '夏', '秋', '冬'], days: 7 },
  { a: '听雪群岛', b: '风信群岛', mode: '信风', seasons: ['春', '夏', '秋', '冬'], days: 6 },
  { a: '风信群岛', b: '万灯津', mode: '信风', seasons: ['春', '夏'], days: 9 },
  { a: '风信群岛', b: '镜潮港', mode: '信风', seasons: ['秋', '冬'], days: 8 },
  { a: '万灯津', b: '镜潮港', mode: '岛链', seasons: ['春', '夏', '秋', '冬'], days: 5 },
  { a: '潮生港', b: '千帆市', mode: '南洋', seasons: ['春', '夏', '秋', '冬'], days: 6 },
  { a: '千帆市', b: '百香河口', mode: '南洋', seasons: ['春', '夏', '秋', '冬'], days: 5 },
  { a: '千帆市', b: '沉月列岛', mode: '南洋', seasons: ['春', '夏'], days: 8 },
  { a: '沉月列岛', b: '雾海书港', mode: '南洋', seasons: ['春', '夏', '秋', '冬'], days: 7 },
  { a: '镜潮港', b: '雾海书港', mode: '岛链', seasons: ['春', '夏', '秋', '冬'], days: 9 },
  { a: '赤陶港', b: '百香河口', mode: '南洋', seasons: ['春', '夏', '秋', '冬'], days: 10 },
  { a: '西麓港', b: '赤陶港', mode: '西航', seasons: ['春', '夏', '秋', '冬'], days: 6 },
  { a: '西麓港', b: '归帆礁', mode: '西航', seasons: ['春', '夏', '秋', '冬'], days: 4 },
  { a: '归帆礁', b: '日出岬', mode: '环球', seasons: ['春', '夏', '秋', '冬'], days: 16 },
  { a: '日出岬', b: '无夜湾', mode: '环球', seasons: ['春', '夏', '秋', '冬'], days: 8 },
  { a: '无夜湾', b: '雾海书港', mode: '环球', seasons: ['春', '夏', '秋', '冬'], days: 11 },
];

export function getCardMeta(cardId) {
  return typeof cardId === 'string' && Object.hasOwn(CARD_REGISTRY, cardId) ? CARD_REGISTRY[cardId] : null;
}

/**
 * 识别当前酒馆角色卡对应的固定 cardId
 * 优先读 data.extensions.jinhe.cardId；缺省时按角色名启发式只读识别（供旁读模式，不做写操作）
 */
export function detectCardId(characterObj) {
  const declared = characterObj?.data?.extensions?.jinhe?.cardId;
  if (getCardMeta(declared)) {
    return { cardId: declared, source: 'declared', meta: CARD_REGISTRY[declared] };
  }
  const name = String(characterObj?.name || characterObj?.data?.name || '').trim();
  if (!name) return { cardId: null, source: 'unknown', meta: null };
  for (const meta of Object.values(CARD_REGISTRY)) {
    if (meta.nameHints.some((hint) => name.includes(hint))) {
      return { cardId: meta.cardId, source: 'heuristic', meta };
    }
  }
  return { cardId: null, source: 'unknown', meta: null };
}

/**
 * 判断来源卡历史是否允许被目标卡继承
 */
export function evaluateInheritancePolicy(sourceCardId, targetCardId, { allowCrossAxis = false } = {}) {
  const src = getCardMeta(sourceCardId);
  const dst = getCardMeta(targetCardId);
  if (!src || !dst) {
    return { allowed: false, mode: 'denied', reason: 'UNKNOWN_CARD' };
  }
  if (!dst.canBindHistory) {
    return { allowed: false, mode: 'denied', reason: 'WRONG_ERA' };
  }
  if (src.cardId === dst.cardId) {
    return { allowed: false, mode: 'denied', reason: 'SAME_CARD' };
  }
  // 同轴正史：同代全面互通（如现代三卡互相认读）或顺向纪元传承（未来史料不得逆向进入古代）
  if (src.axis === dst.axis) {
    if (src.era === dst.era && dst.acceptsFromEras.includes(src.era)) {
      return { allowed: true, mode: 'same_era_mutual', reason: 'OK' };
    }
    if (src.epoch < dst.epoch && dst.acceptsFromEras.includes(src.era)) {
      return { allowed: true, mode: 'same_axis', reason: 'OK' };
    }
    return { allowed: false, mode: 'denied', reason: 'WRONG_ERA' };
  }
  // 万界中枢金河界可读取全部世界线
  if (dst.axis === 'meta') {
    return { allowed: true, mode: 'meta_hub', reason: 'OK' };
  }
  // 跨轴默认静默，仅玩家显式开启平行异闻时允许主题线索（仍严禁未来时代逆向流入古代卡）
  if (allowCrossAxis) {
    if (dst.era === 'ancient' && src.era !== 'ancient') {
      return { allowed: false, mode: 'denied', reason: 'WRONG_ERA' };
    }
    return { allowed: true, mode: 'cross_axis_motif', reason: 'OK' };
  }
  return { allowed: false, mode: 'cross_axis_blocked', reason: 'CROSS_AXIS_DISABLED' };
}

/**
 * v4.0 R3.8 同代跨卡独立双向只读旁读授权（现代三卡：夜市 / 大学 / 康乃馨）
 * 规则：必须双方显式同意、仅限公开条目、只读旁读、随时退出立即失效；
 * 隐私锁死卡（canPublish === false）永不允许对外开放；康乃馨仅限公开街区旧志，私密记录严格隔离。
 */
export function createSameEraAuthorization({
  sourceCardId,
  targetCardId,
  sourceOptIn = false,
  targetOptIn = false,
  nowFn = () => Date.now(),
} = {}) {
  const src = getCardMeta(sourceCardId);
  const dst = getCardMeta(targetCardId);
  if (!src || !dst) return { ok: false, code: 'UNKNOWN_CARD', message: '未知卡片标识' };
  if (src.cardId === dst.cardId) return { ok: false, code: 'SAME_CARD', message: '同一张卡无需同代授权' };
  if (src.era !== dst.era) return { ok: false, code: 'NOT_SAME_ERA', message: '仅限同代作品建立独立同代旁读授权' };
  if (!src.canPublish) {
    return { ok: false, code: 'SOURCE_CARD_PUBLISH_FORBIDDEN', message: '来源卡受隐私硬锁限制，禁止对外共享资料' };
  }
  if (!sourceOptIn || !targetOptIn) {
    return { ok: false, code: 'SAME_ERA_OPT_IN_INCOMPLETE', message: '同代旁读必须经过双方独立授权同意' };
  }
  return {
    ok: true,
    authorization: {
      authId: `same_era_${src.cardId}_${dst.cardId}_${nowFn().toString(36)}`,
      sourceCardId: src.cardId,
      targetCardId: dst.cardId,
      era: src.era,
      sourceOptIn: true,
      targetOptIn: true,
      accessMode: 'readonly_public_preview',
      allowedScopes: ['public'],
      revoked: false,
      createdAt: nowFn(),
      revokedAt: null,
      revokedBy: null,
    },
  };
}

export function revokeSameEraAuthorization(auth, { revokedBy = 'user', nowFn = () => Date.now() } = {}) {
  if (!auth || typeof auth !== 'object') return null;
  return {
    ...auth,
    revoked: true,
    revokedAt: nowFn(),
    revokedBy: String(revokedBy || 'user'),
  };
}

export function evaluateSameEraReadAccess(auth, { sourceCardId, targetCardId, scope = 'public' } = {}) {
  const src = getCardMeta(sourceCardId);
  const dst = getCardMeta(targetCardId);
  if (!src || !dst) return { allowed: false, reason: 'UNKNOWN_CARD' };
  if (!src.canPublish) return { allowed: false, reason: 'SOURCE_CARD_PUBLISH_FORBIDDEN' };
  if (!auth || typeof auth !== 'object') return { allowed: false, reason: 'NO_SAME_ERA_AUTH' };
  if (auth.revoked) return { allowed: false, reason: 'SAME_ERA_REVOKED' };
  if (!auth.sourceOptIn || !auth.targetOptIn) return { allowed: false, reason: 'SAME_ERA_OPT_IN_INCOMPLETE' };
  if (auth.sourceCardId !== src.cardId || auth.targetCardId !== dst.cardId) {
    return { allowed: false, reason: 'SAME_ERA_CARD_MISMATCH' };
  }
  if (scope !== 'public') return { allowed: false, reason: 'SAME_ERA_NON_PUBLIC_BLOCKED' };
  return { allowed: true, mode: 'same_era_readonly_preview', reason: 'OK' };
}

/**
 * 零 Token 远洋航季最短天数试算（Dijkstra）
 */
export function computeVoyageRoute(from, to, season = '不限') {
  if (!from || !to) return null;
  if (from === to) return { days: 0, path: [from], legs: [] };
  const graph = new Map();
  for (const r of PLANET_ROUTES) {
    if (season !== '不限' && !r.seasons.includes(season)) continue;
    if (!graph.has(r.a)) graph.set(r.a, []);
    if (!graph.has(r.b)) graph.set(r.b, []);
    graph.get(r.a).push({ to: r.b, days: r.days, mode: r.mode, seasons: r.seasons });
    graph.get(r.b).push({ to: r.a, days: r.days, mode: r.mode, seasons: r.seasons });
  }
  const dist = new Map([[from, 0]]);
  const prev = new Map();
  const visited = new Set();

  while (true) {
    let best = null;
    let bestD = Infinity;
    for (const [node, d] of dist.entries()) {
      if (!visited.has(node) && d < bestD) {
        best = node;
        bestD = d;
      }
    }
    if (best === null || best === to) break;
    visited.add(best);
    for (const edge of graph.get(best) || []) {
      const nd = bestD + edge.days;
      if (nd < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, nd);
        prev.set(edge.to, { from: best, edge });
      }
    }
  }
  if (!dist.has(to)) return null;
  const path = [to];
  const legs = [];
  let cur = to;
  while (cur !== from) {
    const step = prev.get(cur);
    if (!step) break;
    path.unshift(step.from);
    legs.unshift({ from: step.from, to: cur, days: step.edge.days, mode: step.edge.mode });
    cur = step.from;
  }
  return { days: dist.get(to), path, legs };
}

// 卡片可选择的能力。声明只用于接入协商，不授予跨卡读取或绕过剧情封印的权限。
export const CARD_FEATURES = new Set([
  'sandbox', 'relationship', 'economy', 'pawnshop', 'bubbles', 'chronicle.auto',
  'heritage.preview', 'heritage.publish', 'heritage.export', 'heritage.read',
  'landmarks.resolve', 'relics.query', 'history.append', 'history.read',
]);

export const AUTHORITY_DOMAINS = Object.freeze(['clock', 'economy', 'relationships', 'memory', 'gallery', 'phone', 'physiology']);
export const DEFAULT_RUNTIME_AUTHORITY = Object.freeze({
  clock: 'card',
  economy: 'card',
  relationships: 'card',
  memory: 'card',
  gallery: 'plugin',
});

const KNOWN_DECLARATION_KEYS = new Set([
  'universe',
  'protocolVersion',
  'schemaVersion',
  'cardId',
  'era',
  'optional',
  'wanxiangPreset',
  'os7',
  'capabilities',
  'runtimeV4',
  'placeDirectory',
  'actorPlaces',
  'localMaps',
  'mediaPacks',
]);

const KNOWN_RUNTIME_V4_KEYS = new Set([
  'version',
  'level',
  'authority',
  'simulation',
  'currency',
  'fields',
  'actorFields',
  'shell',
  'phone',
]);

const KNOWN_RUNTIME_SHELL_KEYS = new Set([
  'globalHud', 'suppressFloorHud', 'preferredTheme', 'backdropAsset',
  'supportsGlobalHud',
  'suppressFloorHudInImmersive',
  'preferredDevice',
]);

const KNOWN_RUNTIME_PHONE_KEYS = new Set([
  'enabled',
  'deviceType',
  'deviceTitle',
  'domains',
  'customApps',
]);

export const DEFAULT_PHONE_DOMAINS = Object.freeze([
  'chat',
  'moments',
  'contacts',
  'wallet',
  'album',
  'map',
  'memo',
  'settings',
]);

export const CARD_PHONE_DEFAULTS = Object.freeze({
  'jinhe.ancient.family': {
    enabled: true,
    deviceType: 'ledger',
    deviceTitle: '族务锦匣 · 飞鸽传书',
    domains: ['chat', 'moments', 'contacts', 'wallet', 'album', 'map', 'memo', 'settings'],
  },
  'jinhe.modern.county': {
    enabled: true,
    deviceType: 'ninebot_phone',
    deviceTitle: '九号随身机',
    domains: ['chat', 'moments', 'contacts', 'wallet', 'album', 'map', 'memo', 'settings'],
  },
  'jinhe.modern.campus': {
    enabled: true,
    deviceType: 'uniphone',
    deviceTitle: '校园智能手机',
    domains: ['chat', 'moments', 'contacts', 'wallet', 'album', 'map', 'memo', 'settings'],
  },
  'jinhe.modern.carnation': {
    enabled: true,
    deviceType: 'phone',
    deviceTitle: '私人定制机',
    domains: ['chat', 'moments', 'contacts', 'wallet', 'album', 'map', 'memo', 'settings'],
  },
  'jinhe.wasteland.torch': {
    enabled: true,
    deviceType: 'terminal',
    deviceTitle: '93.7 FM 废土终端',
    domains: ['chat', 'moments', 'contacts', 'wallet', 'album', 'map', 'memo', 'settings'],
  },
});

const ALLOWED_ACTOR_FIELD_KEYS = new Set([
  'name',
  'identity',
  'age',
  'gender',
  'location',
  'innerThought',
  'currentStatus',
  'bodyState',
  'intention',
  'relationLabel',
  'intimacyStage',
  'privateAsset',
  'avatarUrl',
  'outfit',
  'outerWear',
  'innerWear',
  'outfitState',
  'frequentPlaces',
]);

const SAFE_SEGMENT_RE = /^[A-Za-z0-9_\u4e00-\u9fa5]{1,32}$/;

function sanitizeMapUrl(raw) {
  const s = String(raw || '').trim().replace(/\\/g, '/').slice(0, 600);
  if (!s) return '';
  if (s.startsWith('//') || /(?:^|\/)\.\.(?:\/|$)/.test(s)) return '';
  if (/^(?:javascript|vbscript|file):/i.test(s) || /\.svg(?:[?#]|$)/i.test(s) || /svg\+xml/i.test(s)) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^\/(?!\/)/.test(s)) return s;
  if (/^assets\/[A-Za-z0-9_.\-\/]+\.(?:png|jpe?g|webp|avif|gif)$/i.test(s)) return s;
  return '';
}

const SAFE_FIELD_PATH_RE = /^[A-Za-z0-9_\u4e00-\u9fa5]+(?:\.[A-Za-z0-9_\u4e00-\u9fa5]+)*$/;

function isSafeFieldPath(p) {
  if (typeof p !== 'string') return false;
  const trimmed = p.trim();
  if (!trimmed || !SAFE_FIELD_PATH_RE.test(trimmed)) return false;
  const parts = trimmed.split('.');
  return !parts.some((seg) => seg === '__proto__' || seg === 'constructor' || seg === 'prototype');
}

/**
 * 解析卡片静态/动态声明（兼容旧版与古代卡 schemaVersion: "2.0"，并支持设计 B 的 runtimeV4 扩展字段）
 */
export function parseCardDeclaration(config, cardId) {
  const meta = getCardMeta(cardId);
  const empty = {
    valid: false,
    reason: meta ? 'NO_DECLARATION' : 'UNKNOWN_CARD',
    cardId: meta ? meta.cardId : null,
    protocolVersion: 1,
    schemaVersion: null,
    level: meta ? 'L1' : 'L0',
    capabilities: [],
    authority: { ...DEFAULT_RUNTIME_AUTHORITY },
    simulation: null,
    currency: null,
    fields: null,
    actorFields: null,
    placeDirectory: [],
    actorPlaces: {},
    localMaps: [],
    unknownCapabilities: [],
    unknownFields: [],
    invalidFields: [],
    disabledReasons: [],
    hasRuntimeV4: false,
  };

  if (!meta) return empty;
  if (!config || typeof config !== 'object' || Array.isArray(config)) return empty;
  if (config.cardId !== cardId) {
    return { ...empty, reason: 'CARD_ID_MISMATCH' };
  }
  if (config.universe !== undefined && config.universe !== 'jinhe') {
    return { ...empty, reason: 'UNSUPPORTED_UNIVERSE' };
  }
  // 注意：schemaVersion（如古代卡 "2.0"）是单卡自身结构版本，绝不与 protocolVersion 混淆
  if (config.protocolVersion !== undefined && config.protocolVersion !== 1) {
    return { ...empty, reason: 'UNSUPPORTED_PROTOCOL_VERSION' };
  }

  const schemaVersion =
    config.schemaVersion !== undefined && config.schemaVersion !== null && String(config.schemaVersion).trim() !== ''
      ? String(config.schemaVersion).trim()
      : null;

  const unknownCapabilities = [];
  const unknownFields = [];
  const invalidFields = [];
  const disabledReasons = [];

  for (const key of Object.keys(config)) {
    if (!KNOWN_DECLARATION_KEYS.has(key)) {
      unknownFields.push(key);
    }
  }

  const acceptedCaps = [];
  const seenCaps = new Set();
  const flags = config.capabilities;
  if (Array.isArray(flags)) {
    for (const raw of flags) {
      if (typeof raw !== 'string' || !raw.trim()) {
        invalidFields.push('capabilities');
        continue;
      }
      const name = raw.trim();
      if (!CARD_FEATURES.has(name)) {
        if (!unknownCapabilities.includes(name)) unknownCapabilities.push(name);
        continue;
      }
      if (name === 'heritage.publish' && meta.canPublish !== true) {
        disabledReasons.push({ target: name, code: 'FORBIDDEN_PUBLISH', reason: '该卡片已锁定隐私红线，禁止公开刻碑' });
        continue;
      }
      if (!seenCaps.has(name)) {
        seenCaps.add(name);
        acceptedCaps.push(name);
      }
    }
  } else if (flags && typeof flags === 'object') {
    for (const [rawKey, rawVal] of Object.entries(flags)) {
      const name = String(rawKey || '').trim();
      if (!CARD_FEATURES.has(name)) {
        if (name && !unknownCapabilities.includes(name)) unknownCapabilities.push(name);
        continue;
      }
      if (rawVal === true) {
        if (name === 'heritage.publish' && meta.canPublish !== true) {
          disabledReasons.push({ target: name, code: 'FORBIDDEN_PUBLISH', reason: '该卡片已锁定隐私红线，禁止公开刻碑' });
          continue;
        }
        if (!seenCaps.has(name)) {
          seenCaps.add(name);
          acceptedCaps.push(name);
        }
      } else if (rawVal !== false) {
        invalidFields.push(`capabilities.${name}`);
      }
    }
  } else if (flags !== undefined) {
    invalidFields.push('capabilities');
  }

  // 解析可选 runtimeV4：不合规时仅关闭对应新增扩展，不破坏既有 L2 卡片
  const authority = { ...DEFAULT_RUNTIME_AUTHORITY };
  let level = 'L2';
  let simulation = null;
  let currency = null;
  let fields = null;
  let actorFields = null;
  let hasRuntimeV4 = false;
  let shell = null;
  let phone = null;
  let explicitEconomyAuthority = null;

  if (config.runtimeV4 !== undefined) {
    const rawRuntime = config.runtimeV4;
    const rv4 = rawRuntime && typeof rawRuntime === 'object' && !Array.isArray(rawRuntime)
      ? { ...rawRuntime } : rawRuntime;
    if (rv4?.shell && typeof rv4.shell === 'object' && !Array.isArray(rv4.shell)) {
      rv4.shell = { ...rv4.shell };
      rv4.shell.supportsGlobalHud ??= rv4.shell.globalHud;
      rv4.shell.suppressFloorHudInImmersive ??= rv4.shell.suppressFloorHud;
    }
    if (!rv4 || typeof rv4 !== 'object' || Array.isArray(rv4)) {
      invalidFields.push('runtimeV4');
    } else if (rv4.version !== 1) {
      invalidFields.push('runtimeV4.version');
      disabledReasons.push({
        target: 'runtimeV4',
        code: 'UNSUPPORTED_VERSION',
        reason: `不支持的 runtimeV4 版本：${String(rv4.version)}`,
      });
    } else {
      hasRuntimeV4 = true;
      for (const k of Object.keys(rv4)) {
        if (!KNOWN_RUNTIME_V4_KEYS.has(k)) {
          unknownFields.push(`runtimeV4.${k}`);
        }
      }

      if (rv4.level !== undefined) {
        if (['L0', 'L1', 'L2', 'L3'].includes(rv4.level)) {
          level = rv4.level;
        } else {
          invalidFields.push('runtimeV4.level');
        }
      }

      if (rv4.authority !== undefined) {
        if (!rv4.authority || typeof rv4.authority !== 'object' || Array.isArray(rv4.authority)) {
          invalidFields.push('runtimeV4.authority');
        } else {
          for (const [domain, owner] of Object.entries(rv4.authority)) {
            if (!AUTHORITY_DOMAINS.includes(domain)) {
              unknownFields.push(`runtimeV4.authority.${domain}`);
              continue;
            }
            if (owner !== 'card' && owner !== 'plugin') {
              invalidFields.push(`runtimeV4.authority.${domain}`);
              continue;
            }
            if (domain === 'economy') {
              explicitEconomyAuthority = owner;
              if (owner === 'plugin' && !acceptedCaps.includes('economy')) {
                disabledReasons.push({
                  target: 'authority.economy',
                  code: 'AUTHORITY_CONFLICT',
                  reason: '声明经济归插件但未启用 economy 能力，已回退为卡侧管理（card）',
                });
                authority.economy = 'card';
              } else {
                authority.economy = owner;
              }
            } else {
              authority[domain] = owner;
            }
          }
        }
      }

      if (rv4.simulation !== undefined) {
        if (rv4.simulation && typeof rv4.simulation === 'object' && !Array.isArray(rv4.simulation)) {
          const mode = ['assisted', 'manual', 'auto'].includes(rv4.simulation.mode)
            ? rv4.simulation.mode
            : null;
          const stepUnit =
            typeof rv4.simulation.stepUnit === 'string' && rv4.simulation.stepUnit.trim()
              ? rv4.simulation.stepUnit.trim().slice(0, 24)
              : null;
          if (mode || stepUnit) {
            simulation = { ...(mode ? { mode } : {}), ...(stepUnit ? { stepUnit } : {}) };
          } else {
            invalidFields.push('runtimeV4.simulation');
          }
        } else {
          invalidFields.push('runtimeV4.simulation');
        }
      }

      if (rv4.currency !== undefined) {
        if (rv4.currency && typeof rv4.currency === 'object' && !Array.isArray(rv4.currency)) {
          const id = typeof rv4.currency.id === 'string' && rv4.currency.id.trim() ? rv4.currency.id.trim().slice(0, 32) : null;
          const cardUnit =
            typeof rv4.currency.cardUnit === 'string' && rv4.currency.cardUnit.trim()
              ? rv4.currency.cardUnit.trim().slice(0, 24)
              : null;
          if (id || cardUnit) {
            currency = { ...(id ? { id } : {}), ...(cardUnit ? { cardUnit } : {}) };
          } else {
            invalidFields.push('runtimeV4.currency');
          }
        } else {
          invalidFields.push('runtimeV4.currency');
        }
      }

      if (rv4.fields !== undefined) {
        if (rv4.fields && typeof rv4.fields === 'object' && !Array.isArray(rv4.fields)) {
          const parsedFields = {};
          for (const [fk, fPaths] of Object.entries(rv4.fields)) {
            if (!['clock', 'placeName', 'placeId', 'cash', 'stamina', 'heat'].includes(fk)) {
              unknownFields.push(`runtimeV4.fields.${fk}`);
              continue;
            }
            const list = Array.isArray(fPaths) ? fPaths : typeof fPaths === 'string' ? [fPaths] : null;
            if (!list) {
              invalidFields.push(`runtimeV4.fields.${fk}`);
              continue;
            }
            const safeList = [];
            for (const p of list) {
              if (isSafeFieldPath(p)) safeList.push(p.trim());
              else invalidFields.push(`runtimeV4.fields.${fk}`);
            }
            if (safeList.length > 0) parsedFields[fk] = safeList;
          }
          if (Object.keys(parsedFields).length > 0) fields = parsedFields;
        } else {
          invalidFields.push('runtimeV4.fields');
        }
      }

      if (rv4.actorFields !== undefined) {
        if (rv4.actorFields && typeof rv4.actorFields === 'object' && !Array.isArray(rv4.actorFields)) {
          const af = rv4.actorFields;
          const parsedAF = {};
          const parsePathList = (rawSpec, fieldLabel, limit = 6) => {
            const list = Array.isArray(rawSpec) ? rawSpec : typeof rawSpec === 'string' ? [rawSpec] : null;
            if (!list) {
              invalidFields.push(fieldLabel);
              return [];
            }
            const out = [];
            for (const p of list) {
              if (out.length >= limit) break;
              if (isSafeFieldPath(p)) out.push(p.trim());
              else invalidFields.push(fieldLabel);
            }
            return out;
          };
          if (af.poolPath !== undefined) {
            const p = parsePathList(af.poolPath, 'runtimeV4.actorFields.poolPath', 4);
            if (p.length > 0) parsedAF.poolPath = p;
          }
          if (af.rosterPath !== undefined) {
            const p = parsePathList(af.rosterPath, 'runtimeV4.actorFields.rosterPath', 4);
            if (p.length > 0) parsedAF.rosterPath = p;
          }
          if (af.rosterSnapshotKey !== undefined) {
            const sk = String(af.rosterSnapshotKey || '').trim();
            if (SAFE_SEGMENT_RE.test(sk) && sk !== '__proto__' && sk !== 'constructor' && sk !== 'prototype') {
              parsedAF.rosterSnapshotKey = sk;
            } else {
              invalidFields.push('runtimeV4.actorFields.rosterSnapshotKey');
            }
          }
          if (af.maxOffStage !== undefined) {
            const n = Number(af.maxOffStage);
            if (Number.isFinite(n) && n >= 1) {
              parsedAF.maxOffStage = Math.max(6, Math.min(60, Math.floor(n)));
            } else {
              invalidFields.push('runtimeV4.actorFields.maxOffStage');
            }
          }
          if (af.fields !== undefined) {
            if (af.fields && typeof af.fields === 'object' && !Array.isArray(af.fields)) {
              const fm = {};
              for (const [fk, fPaths] of Object.entries(af.fields)) {
                if (!ALLOWED_ACTOR_FIELD_KEYS.has(fk)) {
                  unknownFields.push(`runtimeV4.actorFields.fields.${fk}`);
                  continue;
                }
                const safeList = parsePathList(fPaths, `runtimeV4.actorFields.fields.${fk}`, 6);
                if (safeList.length > 0) fm[fk] = safeList;
              }
              if (Object.keys(fm).length > 0) parsedAF.fields = fm;
            } else {
              invalidFields.push('runtimeV4.actorFields.fields');
            }
          }
          if (af.meters !== undefined) {
            if (Array.isArray(af.meters)) {
              const meters = [];
              for (const rawM of af.meters) {
                if (meters.length >= 6) break;
                if (!rawM || typeof rawM !== 'object' || Array.isArray(rawM)) {
                  invalidFields.push('runtimeV4.actorFields.meters');
                  continue;
                }
                const label = String(rawM.label || '').trim().slice(0, 12);
                const paths = parsePathList(rawM.path, 'runtimeV4.actorFields.meters.path', 4);
                const rawMax = rawM.max !== undefined ? Number(rawM.max) : 100;
                const max = Number.isFinite(rawMax) && rawMax > 0 ? Math.min(100000, rawMax) : 100;
                if (!label || paths.length === 0) {
                  invalidFields.push('runtimeV4.actorFields.meters');
                  continue;
                }
                meters.push({ label, path: paths, max });
              }
              if (meters.length > 0) parsedAF.meters = meters;
            } else {
              invalidFields.push('runtimeV4.actorFields.meters');
            }
          }
          if (af.portraitMap !== undefined) {
            if (af.portraitMap && typeof af.portraitMap === 'object' && !Array.isArray(af.portraitMap)) {
              const pm = {};
              let cnt = 0;
              for (const [rawName, rawUrl] of Object.entries(af.portraitMap)) {
                if (cnt >= 60) break;
                const actorName = String(rawName || '').trim().slice(0, 24);
                if (!actorName || actorName === '__proto__' || actorName === 'constructor' || actorName === 'prototype') continue;
                const safeUrl = sanitizeMapUrl(rawUrl);
                if (safeUrl) {
                  pm[actorName] = safeUrl;
                  cnt += 1;
                } else {
                  invalidFields.push('runtimeV4.actorFields.portraitMap');
                }
              }
              if (Object.keys(pm).length > 0) parsedAF.portraitMap = pm;
            } else {
              invalidFields.push('runtimeV4.actorFields.portraitMap');
            }
          }
          if (Object.keys(parsedAF).length > 0) actorFields = parsedAF;
        } else {
          invalidFields.push('runtimeV4.actorFields');
        }
      }

      if (rv4.shell !== undefined) {
        if (rv4.shell && typeof rv4.shell === 'object' && !Array.isArray(rv4.shell)) {
          const parsedShell = {};
          for (const sk of Object.keys(rv4.shell)) {
            if (!KNOWN_RUNTIME_SHELL_KEYS.has(sk)) {
              unknownFields.push(`runtimeV4.shell.${sk}`);
            }
          }
          if (rv4.shell.supportsGlobalHud !== undefined) {
            if (typeof rv4.shell.supportsGlobalHud === 'boolean') {
              parsedShell.supportsGlobalHud = rv4.shell.supportsGlobalHud;
            } else {
              invalidFields.push('runtimeV4.shell.supportsGlobalHud');
            }
          }
          if (rv4.shell.suppressFloorHudInImmersive !== undefined) {
            if (typeof rv4.shell.suppressFloorHudInImmersive === 'boolean') {
              parsedShell.suppressFloorHudInImmersive = rv4.shell.suppressFloorHudInImmersive;
            } else {
              invalidFields.push('runtimeV4.shell.suppressFloorHudInImmersive');
            }
          }
          if (rv4.shell.preferredDevice !== undefined) {
            const dev = typeof rv4.shell.preferredDevice === 'string' ? rv4.shell.preferredDevice.trim() : '';
            if (dev && SAFE_SEGMENT_RE.test(dev)) {
              parsedShell.preferredDevice = dev;
            } else {
              invalidFields.push('runtimeV4.shell.preferredDevice');
            }
          }
          if (/^[a-z0-9_-]{1,50}$/i.test(rv4.shell.preferredTheme || '')) parsedShell.preferredTheme = rv4.shell.preferredTheme;
          if (/^assets\/[a-z0-9_\/-]+\.(webp|png|jpg)$/i.test(rv4.shell.backdropAsset || '')) parsedShell.backdropAsset = rv4.shell.backdropAsset;
          if (Object.keys(parsedShell).length > 0) shell = parsedShell;
        } else {
          invalidFields.push('runtimeV4.shell');
        }
      }

      if (rv4.phone !== undefined) {
        if (rv4.phone && typeof rv4.phone === 'object' && !Array.isArray(rv4.phone)) {
          const parsedPhone = {};
          for (const pk of Object.keys(rv4.phone)) {
            if (!KNOWN_RUNTIME_PHONE_KEYS.has(pk)) {
              unknownFields.push(`runtimeV4.phone.${pk}`);
            }
          }
          if (rv4.phone.enabled !== undefined) {
            if (typeof rv4.phone.enabled === 'boolean') {
              parsedPhone.enabled = rv4.phone.enabled;
            } else {
              invalidFields.push('runtimeV4.phone.enabled');
            }
          }
          if (rv4.phone.deviceType !== undefined) {
            const dt = typeof rv4.phone.deviceType === 'string' ? rv4.phone.deviceType.trim() : '';
            if (dt && SAFE_SEGMENT_RE.test(dt)) {
              parsedPhone.deviceType = dt;
            } else {
              invalidFields.push('runtimeV4.phone.deviceType');
            }
          }
          if (rv4.phone.deviceTitle !== undefined) {
            const title = typeof rv4.phone.deviceTitle === 'string' ? rv4.phone.deviceTitle.trim().slice(0, 32) : '';
            if (title) {
              parsedPhone.deviceTitle = title;
            } else {
              invalidFields.push('runtimeV4.phone.deviceTitle');
            }
          }
          if (rv4.phone.domains !== undefined) {
            if (Array.isArray(rv4.phone.domains)) {
              const domains = [];
              const seen = new Set();
              for (const d of rv4.phone.domains) {
                const seg = typeof d === 'string' ? d.trim() : '';
                if (!seg || !SAFE_SEGMENT_RE.test(seg) || seen.has(seg)) continue;
                seen.add(seg);
                domains.push(seg);
                if (domains.length >= 16) break;
              }
              parsedPhone.domains = domains;
            } else {
              invalidFields.push('runtimeV4.phone.domains');
            }
          }
          if (rv4.phone.customApps !== undefined) {
            if (Array.isArray(rv4.phone.customApps)) {
              const customApps = [];
              const seenAppIds = new Set();
              for (const rawApp of rv4.phone.customApps) {
                if (customApps.length >= 8) break;
                if (!rawApp || typeof rawApp !== 'object' || Array.isArray(rawApp)) continue;
                const appId = typeof rawApp.id === 'string' ? rawApp.id.trim() : '';
                const appTitle = typeof rawApp.title === 'string' ? rawApp.title.trim().slice(0, 20) : '';
                if (!appId || !SAFE_SEGMENT_RE.test(appId) || !appTitle || seenAppIds.has(appId)) continue;
                seenAppIds.add(appId);
                customApps.push({
                  id: appId,
                  title: appTitle,
                  icon: typeof rawApp.icon === 'string' ? rawApp.icon.trim().slice(0, 8) : '✦',
                  domain: typeof rawApp.domain === 'string' && SAFE_SEGMENT_RE.test(rawApp.domain.trim()) ? rawApp.domain.trim() : 'custom',
                  description: typeof rawApp.description === 'string' ? rawApp.description.trim().slice(0, 80) : '',
                  promptTemplate: typeof rawApp.promptTemplate === 'string' ? rawApp.promptTemplate.trim().slice(0, 200) : '',
                });
              }
              parsedPhone.customApps = customApps;
            } else {
              invalidFields.push('runtimeV4.phone.customApps');
            }
          }
          if (Object.keys(parsedPhone).length > 0) phone = parsedPhone;
        } else {
          invalidFields.push('runtimeV4.phone');
        }
      }
    }
  }

  // 未声明 runtimeV4.authority.economy 时，沿用旧版行为：若卡片显式声明了 economy 能力，允许插件账本；否则默认归卡
  if (explicitEconomyAuthority === null) {
    authority.economy = acceptedCaps.includes('economy') ? 'plugin' : 'card';
  }

  const placeDirectory = [];
  if (Array.isArray(config.placeDirectory)) {
    const seenPlaceNames = new Set();
    for (const rawPlace of config.placeDirectory) {
      if (placeDirectory.length >= 60) break;
      if (!rawPlace || typeof rawPlace !== 'object' || Array.isArray(rawPlace)) continue;
      const name = String(rawPlace.name || '').trim().slice(0, 48);
      if (!name || seenPlaceNames.has(name)) continue;
      seenPlaceNames.add(name);
      const frequentActors = Array.isArray(rawPlace.frequentActors)
        ? rawPlace.frequentActors.map((a) => String(a || '').trim().slice(0, 24)).filter(Boolean).slice(0, 24)
        : [];
      placeDirectory.push({
        id: String(rawPlace.id || `place_${placeDirectory.length + 1}`).trim().slice(0, 48),
        name,
        zone: String(rawPlace.zone || '其他区域').trim().slice(0, 24),
        desc: String(rawPlace.desc || '').trim().slice(0, 140),
        atlasNodeId: String(rawPlace.atlasNodeId || '').trim().slice(0, 48),
        frequentActors,
      });
    }
  } else if (config.placeDirectory !== undefined) {
    invalidFields.push('placeDirectory');
  }

  const actorPlaces = {};
  if (config.actorPlaces && typeof config.actorPlaces === 'object' && !Array.isArray(config.actorPlaces)) {
    let cnt = 0;
    for (const [rawActor, rawList] of Object.entries(config.actorPlaces)) {
      if (cnt >= 60) break;
      const actorName = String(rawActor || '').trim().slice(0, 24);
      if (!actorName || actorName === '__proto__' || actorName === 'constructor' || actorName === 'prototype') continue;
      const places = Array.isArray(rawList)
        ? rawList.map((p) => String(p || '').trim().slice(0, 48)).filter(Boolean).slice(0, 8)
        : [];
      if (places.length > 0) {
        actorPlaces[actorName] = places;
        cnt += 1;
      }
    }
  } else if (config.actorPlaces !== undefined) {
    invalidFields.push('actorPlaces');
  }

  const localMaps = [];
  if (Array.isArray(config.localMaps)) {
    const seenMapIds = new Set();
    for (const rawMap of config.localMaps) {
      if (localMaps.length >= 12) break;
      if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) continue;
      const id = String(rawMap.id || '').trim().slice(0, 48);
      const title = String(rawMap.title || '').trim().slice(0, 48);
      if (!id || !title || seenMapIds.has(id)) continue;
      seenMapIds.add(id);
      const spots = [];
      if (Array.isArray(rawMap.spots)) {
        for (const sp of rawMap.spots) {
          if (spots.length >= 80) break;
          if (!sp || typeof sp !== 'object' || Array.isArray(sp)) continue;
          const spName = String(sp.name || '').trim().slice(0, 48);
          const x = Number(sp.x);
          const y = Number(sp.y);
          if (!spName || !Number.isFinite(x) || !Number.isFinite(y)) continue;
          spots.push({
            placeId: String(sp.placeId || sp.id || `spot_${spots.length + 1}`).trim().slice(0, 48),
            name: spName,
            zone: String(sp.zone || '其他区域').trim().slice(0, 24),
            x: Math.max(1, Math.min(99, Math.round(x * 10) / 10)),
            y: Math.max(1, Math.min(99, Math.round(y * 10) / 10)),
            desc: String(sp.desc || '').trim().slice(0, 140),
          });
        }
      }
      localMaps.push({
        id,
        title,
        parentLayer: String(rawMap.parentLayer || 'county').trim().slice(0, 24),
        parentNodeId: String(rawMap.parentNodeId || '').trim().slice(0, 48),
        aspectRatio: /^\d+(?:\.\d+)?\/\d+(?:\.\d+)?$/.test(String(rawMap.aspectRatio || '').trim())
          ? String(rawMap.aspectRatio).trim()
          : '16/9',
        imageUrl: sanitizeMapUrl(rawMap.imageUrl),
        localFallbackUrl: sanitizeMapUrl(rawMap.localFallbackUrl),
        nightImageUrl: sanitizeMapUrl(rawMap.nightImageUrl),
        localNightFallbackUrl: sanitizeMapUrl(rawMap.localNightFallbackUrl),
        defaultOpen: Boolean(rawMap.defaultOpen),
        spots,
      });
    }
  } else if (config.localMaps !== undefined) {
    invalidFields.push('localMaps');
  }

  return {
    valid: true,
    reason: 'OK',
    cardId: meta.cardId,
    protocolVersion: 1,
    schemaVersion,
    level,
    ...(config.os7?.version === 1 ? { os7: {
      version: 1, cardRelease: String(config.os7.cardRelease || '').slice(0, 20),
      presetVisibility: config.os7.presetVisibility === 1, ejsVariableRules: config.os7.ejsVariableRules === true,
    } } : {}),
    capabilities: acceptedCaps,
    authority,
    simulation,
    currency,
    fields,
    actorFields,
    shell,
    phone,
    placeDirectory,
    actorPlaces,
    localMaps,
    unknownCapabilities,
    unknownFields,
    invalidFields,
    disabledReasons,
    hasRuntimeV4,
  };
}

export function cardCapabilities(config, cardId) {
  const parsed = parseCardDeclaration(config, cardId);
  return parsed.valid ? [...parsed.capabilities] : [];
}

/**
 * 解析卡片沉浸壳层契约（OS 6.1）：
 * - 显式 runtimeV4.shell 优先；
 * - 未显式声明时回退到 CARD_REGISTRY 内置默认契约；
 * - 第三方未知卡默认不支持全局状态栏接管（绝不误藏第三方原卡状态栏）。
 */
export function resolveCardShellContract(cardId, parsedDeclaration = null) {
  const meta = getCardMeta(cardId);
  const defaults = meta?.shellDefaults || null;
  const declared = parsedDeclaration && typeof parsedDeclaration === 'object' ? parsedDeclaration.shell || null : null;
  if (!defaults && !declared) {
    return {
      supportsGlobalHud: false,
      suppressFloorHudInImmersive: false,
      preferredDevice: null,
      source: 'none',
    };
  }
  const supportsGlobalHud =
    typeof declared?.supportsGlobalHud === 'boolean'
      ? declared.supportsGlobalHud
      : Boolean(defaults?.supportsGlobalHud);
  const suppressFloorHudInImmersive =
    typeof declared?.suppressFloorHudInImmersive === 'boolean'
      ? declared.suppressFloorHudInImmersive
      : Boolean(defaults?.suppressFloorHudInImmersive);
  const preferredDevice = declared?.preferredDevice || defaults?.preferredDevice || null;
  return {
    supportsGlobalHud,
    suppressFloorHudInImmersive,
    preferredDevice,
    source: declared ? 'declared' : 'registry_default',
  };
}

/**
 * 解析卡片随身设备/手机契约（OS 6.2）：
 * - 显式 runtimeV4.phone 优先；
 * - 未显式声明时回退到 CARD_PHONE_DEFAULTS 及 shellDefaults.preferredDevice；
 * - 第三方未知卡默认提供通用现代随身机能力（domains: 8 大通用域），但绝不强行隐藏原卡自带手机。
 */
export function resolveCardPhoneContract(cardId, parsedDeclaration = null) {
  const meta = getCardMeta(cardId);
  const defaults = (cardId && Object.hasOwn(CARD_PHONE_DEFAULTS, cardId)) ? CARD_PHONE_DEFAULTS[cardId] : null;
  const declared = parsedDeclaration && typeof parsedDeclaration === 'object' ? parsedDeclaration.phone || null : null;
  const shellDevice = parsedDeclaration?.shell?.preferredDevice || meta?.shellDefaults?.preferredDevice || null;

  const enabled =
    typeof declared?.enabled === 'boolean'
      ? declared.enabled
      : defaults
        ? Boolean(defaults.enabled)
        : true;
  const deviceType = declared?.deviceType || defaults?.deviceType || shellDevice || 'phone';
  const deviceTitle = declared?.deviceTitle || defaults?.deviceTitle || '随身手机';
  const domains =
    Array.isArray(declared?.domains) && declared.domains.length > 0
      ? [...declared.domains]
      : defaults?.domains
        ? [...defaults.domains]
        : [...DEFAULT_PHONE_DOMAINS];
  const customApps = Array.isArray(declared?.customApps) ? declared.customApps.map((a) => ({ ...a })) : [];

  return {
    enabled,
    deviceType,
    deviceTitle,
    era: meta?.era || 'modern',
    protectedUniPhone: Boolean(meta?.protectedUniPhone),
    luanhongStrictGate: Boolean(meta?.luanhongStrictGate),
    domains,
    customApps,
    source: declared ? 'declared' : defaults ? 'registry_default' : 'generic_fallback',
  };
}
