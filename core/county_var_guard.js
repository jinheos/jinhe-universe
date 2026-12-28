/**
 * 金河宇宙 OS 7.5 · 6.1 统一经济 MVU 全量变量安全守卫（纯 ESM，零 DOM）
 *
 * 职责：
 * 1. 严格对齐《金河县的精神小妹们 v6.1 统一经济版》Zod Schema 的字段类型、数值区间与枚举约束；
 * 2. 隔离底层自动对账区（player.phone_book / group_payments / phone_gifts / account_history / receipt 等），
 *    杜绝误改导致手机经济内核或下一轮 MVU Zod 校验报错；
 * 3. 提供「全量变量树」递归提取 + 逐路径类型安全写入 + JSON 覆写保护，做到「能改一切安全变量，且绝不改错」。
 */

export const COUNTY_RETURN_PROFILE_FIELDS = Object.freeze([
  { key: 'identity', label: '身份或称呼', limit: 60 },
  { key: 'gender', label: '性别或称谓', limit: 30 },
  { key: 'work', label: '职业或谋生方式', limit: 80 },
  { key: 'appearance', label: '外形特征', limit: 100 },
  { key: 'outfit', label: '日常穿着', limit: 90 },
  { key: 'personality', label: '性格与习惯', limit: 90 },
  { key: 'speech', label: '说话方式', limit: 60 },
  { key: 'reason', label: '回乡缘由', limit: 100 },
  { key: 'away', label: '离县经历', limit: 100 },
  { key: 'housing', label: '住处', limit: 80 },
  { key: 'vehicle', label: '交通工具', limit: 60 },
  { key: 'ties', label: '在金河的熟人', limit: 120 },
  { key: 'details', label: '其他背景', limit: 100 },
  { key: 'limits', label: '希望避开的情节', limit: 100 },
]);

export const UNLOCKED_DIALECT_KEYS = Object.freeze([
  { key: 'dongbei', label: '东北话' },
  { key: 'zhongyuan', label: '中原河南话' },
  { key: 'beijing', label: '京腔' },
  { key: 'sichuan', label: '川渝话' },
  { key: 'cantonese', label: '粤语' },
  { key: 'guangxi', label: '广西口音' },
  { key: 'mandarin', label: '普通话' },
]);

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// 底层结算账本、交易凭据与系统元数据：自动锁定只读，避免误删误改导致 6.1 经济对账与 Zod 失败
export const PROTECTED_MVU_PREFIXES = Object.freeze([
  'player.phone_book',
  'player.group_payments',
  'player.phone_gifts',
  'player.life_jobs',
  'player.account_history',
  'player.market_transactions',
  'player.receipt',
  'player.custom_property_offers',
  'collection.profile_locks',
  '$meta',
]);

const PATH_LABEL_MAP = Object.freeze({
  'scene.county_name': '所在县城名称',
  'scene.location_id': '当前地点 ID',
  'scene.location_name': '当前地点名称',
  'scene.zone_id': '当前片区 ID',
  'scene.spot': '具体角落位置',
  'scene.day': '当前天数',
  'scene.date': '当前日期 (YYYY-MM-DD)',
  'scene.time_slot': '当前时间段',
  'scene.vibe_note': '当前现场氛围',
  'scene.space_level': '空间私密等级 (L1/L2/L3)',
  'scene.content_mode': '内容尺度模式 (SFW/NSFW)',
  'scene.encounter_lock': '在场互动锁',
  'scene.mode_participants': '当前模式参与人列表',
  'player.cash': '主角现金 (元)',
  'player.stamina': '主角精力体力 (0-100)',
  'player.heat_level': '通缉风声星级 (0-5)',
  'player.black_market_rep': '地下黑市信誉 (0-100)',
  'player.items': '随身背包道具',
  'collection.total_encountered': '累计邂逅人数',
  'collection.recent_styles': '近期相处风格',
  'collection.removed_presets': '已屏蔽预设人物 ID',
});

const LEAF_KEY_LABELS = Object.freeze({
  name: '姓名/称号',
  present: '是否在场',
  affinity: '好感度',
  dialect: '方言代码',
  dialect_override: '单人方言覆写',
  dialect_label: '方言名称',
  hometown: '籍贯',
  archetype: '职业流派',
  inner_voice: '此刻心声',
  personality_contrast: '性格反差',
  interaction_style: '互动风格',
  style_name: '穿搭流派',
  outer_wear: '外层穿搭',
  inner_secret: '内里私密穿搭',
  strip_stage: '衣着剥离阶段',
  arousal: '发情情欲 (0-100)',
  shame: '羞耻刺激 (0-100)',
  fetish_xp: '专属 XP',
  current_react: '实时生理反应',
  posture: '当前姿势',
  grade: '名器品阶',
  dev_degree: '开发度 (0-100)',
  dev_stage: '开发阶段',
  tightness: '紧致度 (0-100)',
  suction: '吸附度 (0-100)',
  wetness: '湿润度 (0-100)',
  orgasm_count: '累计高潮次数',
  creampie_count: '累计内射次数',
  today_orgasm_count: '今日高潮次数',
  today_creampie_count: '今日内射次数',
  outer_shape: '外鲍形态',
  inner_texture: '内壁纹理',
  cervix_trait: '宫口特性',
  climax_reflex: '高潮痉挛机制',
  perk_tags: '名器被动词条',
  max_insert_size: '最大插入尺寸',
  cycle_stage: '生理周期',
  womb_temp: '宫温与宫口',
  semen_volume: '宫腔精液量 (ml)',
  fill_rate: '宫腔灌满度 (%)',
  conception_chance: '受孕概率 (%)',
  pregnancy_state: '受孕状态',
  womb_react: '宫腔实时体感',
  figure_summary: '身高体重罩杯简表',
  figure: '身材胸型手感详描',
  tattoo_piercing: '纹身穿环细节',
  sex_exp: '过往性经验概述',
  experience_summary: '过往经验概况',
  sensitivity_profile: '稳定敏感体质',
  fertility_state: '生育/避孕状态',
  dating_count: '恋爱次数',
  partner_count: '伴侣人数',
  spouse_or_partner: '配偶/现任',
  debt_status: '欠债/经济处境',
  work: '职业/排班',
  income: '收入水平',
  routine: '日常作息',
  availability: '可约状态',
  location: '常在地点',
  basic: '基础开发记录',
  advanced: '进阶开发记录',
  extreme: '极限开发记录',
  special: '特殊玩法记录',
  monthly_cost: '月租 (元)',
  due_day: '下次交租日',
  purchase_price: '买断价格',
  occupants: '入住人物',
  property: '物业名称',
});

// 字段级防错约束（严格对齐 v6.1 Zod Schema）
const NUMERIC_CLAMP_RULES = Object.freeze({
  cash: [0, 999999999999],
  stamina: [0, 100],
  heat_level: [0, 5],
  black_market_rep: [0, 100],
  day: [1, 999999],
  affinity: [0, 100],
  arousal: [0, 100],
  shame: [0, 100],
  dev_degree: [0, 100],
  tightness: [0, 100],
  suction: [0, 100],
  wetness: [0, 100],
  orgasm_count: [0, 9999],
  creampie_count: [0, 9999],
  today_orgasm_count: [0, 999],
  today_creampie_count: [0, 999],
  semen_volume: [0, 500],
  fill_rate: [0, 100],
  conception_chance: [0, 100],
  dating_count: [0, 999],
  partner_count: [0, 999],
  total_encountered: [0, 999],
  qty: [1, 9999],
  risk: [0, 5],
  value: [0, 999999999],
  monthly_cost: [0, 999999999],
  due_day: [1, 999999],
  purchase_price: [1, 999999999999],
});

const ENUM_RULES = Object.freeze({
  'scene.space_level': ['L1', 'L2', 'L3'],
  'scene.content_mode': ['SFW', 'NSFW'],
  'player.active_heist.stage': ['scout', 'prepare', 'hit', 'escape', 'done'],
});

export function isProtectedMvuPath(pathStrOrArr) {
  const pathStr = Array.isArray(pathStrOrArr) ? pathStrOrArr.join('.') : String(pathStrOrArr || '');
  if (!pathStr) return true;
  const parts = pathStr.split('.');
  if (parts.some((seg) => FORBIDDEN_KEYS.has(seg) || seg.startsWith('$') || seg.startsWith('__'))) {
    return true;
  }
  return PROTECTED_MVU_PREFIXES.some((prefix) => pathStr === prefix || pathStr.startsWith(`${prefix}.`));
}

function getFriendlyLabel(pathArr, statData) {
  const pathStr = pathArr.join('.');
  if (PATH_LABEL_MAP[pathStr]) return PATH_LABEL_MAP[pathStr];
  const last = pathArr[pathArr.length - 1];
  const rpHit = COUNTY_RETURN_PROFILE_FIELDS.find((f) => pathStr === `player.return_profile.${f.key}`);
  if (rpHit) return `主角档案 · ${rpHit.label}`;
  const dlHit = UNLOCKED_DIALECT_KEYS.find((d) => pathStr === `collection.unlocked_dialects.${d.key}`);
  if (dlHit) return `方言解锁 · ${dlHit.label}`;
  if (pathArr[0] === 'active_girls' && pathArr.length >= 3) {
    const gid = pathArr[1];
    const gName = statData?.active_girls?.[gid]?.name || gid;
    const leafLbl = LEAF_KEY_LABELS[last] || last;
    return `${gName} · ${leafLbl}`;
  }
  if (pathArr[0] === 'collection' && pathArr[1] === 'roster' && pathArr.length >= 4) {
    const rid = pathArr[2];
    const rName = statData?.collection?.roster?.[rid]?.name || rid;
    const leafLbl = LEAF_KEY_LABELS[last] || last;
    return `名录 ${rName} · ${leafLbl}`;
  }
  return LEAF_KEY_LABELS[last] || pathStr;
}

function getSectionName(pathArr, statData) {
  const top = pathArr[0] || 'other';
  if (top === 'scene') return '🎬 世界与场景 (scene)';
  if (top === 'player') {
    if (pathArr[1] === 'return_profile') return '🪪 主角回乡档案 (player.return_profile)';
    if (pathArr[1] === 'properties') return '🏢 已购物业产权 (player.properties)';
    if (pathArr[1] === 'contraband' || pathArr[1] === 'active_heist') return '🕶 违禁品与劫案';
    return '👤 主角属性 (player)';
  }
  if (top === 'active_girls') {
    const gid = pathArr[1];
    const gName = statData?.active_girls?.[gid]?.name || gid;
    return `💗 人物 · ${gName}`;
  }
  if (top === 'collection') {
    if (pathArr[1] === 'roster') return '📖 熟人名录 (collection.roster)';
    return '🏅 收藏与解锁 (collection)';
  }
  return `📦 其他字段 (${top})`;
}

/**
 * 递归扫描整份 stat_data，返回按分组归类好的全量安全编辑条目（自动标注系统只读区）
 */
export function collectEditableMvuEntries(statData) {
  const entries = [];
  if (!statData || typeof statData !== 'object' || Array.isArray(statData)) return entries;

  const walk = (node, pathArr, depth) => {
    if (depth > 8 || node === undefined) return;
    if (pathArr.length > 0 && isProtectedMvuPath(pathArr)) {
      entries.push({
        path: [...pathArr],
        pathStr: pathArr.join('.'),
        section: '🔒 系统自动对账区（只读防崩保护）',
        label: `${pathArr.join('.')}（内核自动维护）`,
        type: 'readonly',
        value: '',
        readOnly: true,
        reason: '6.2 手机账本/收据/系统元数据由内核自动同步，锁定防误改崩溃',
      });
      return;
    }

    if (node === null) {
      if (pathArr.length > 0) {
        entries.push({
          path: [...pathArr],
          pathStr: pathArr.join('.'),
          section: getSectionName(pathArr, statData),
          label: getFriendlyLabel(pathArr, statData),
          type: 'nullable_string',
          value: '',
          readOnly: false,
          enumOptions: ENUM_RULES[pathArr.join('.')] || null,
        });
      }
      return;
    }

    if (typeof node === 'number' || typeof node === 'boolean' || typeof node === 'string') {
      const pathStr = pathArr.join('.');
      const lastKey = pathArr[pathArr.length - 1];
      const range = typeof node === 'number' ? (NUMERIC_CLAMP_RULES[lastKey] || null) : null;
      entries.push({
        path: [...pathArr],
        pathStr,
        section: getSectionName(pathArr, statData),
        label: getFriendlyLabel(pathArr, statData),
        type: typeof node,
        value: node,
        min: range ? range[0] : undefined,
        max: range ? range[1] : undefined,
        enumOptions: ENUM_RULES[pathStr] || null,
        readOnly: false,
      });
      return;
    }

    if (Array.isArray(node)) {
      const allPrimitives = node.every((x) => typeof x === 'string' || typeof x === 'number');
      if (allPrimitives) {
        entries.push({
          path: [...pathArr],
          pathStr: pathArr.join('.'),
          section: getSectionName(pathArr, statData),
          label: getFriendlyLabel(pathArr, statData),
          type: 'string_array',
          value: node.map((x) => String(x)),
          readOnly: false,
        });
        return;
      }
      // 对象数组（如 contraband）：逐项展开叶子
      node.forEach((item, idx) => {
        if (item && typeof item === 'object') {
          walk(item, [...pathArr, String(idx)], depth + 1);
        }
      });
      return;
    }

    if (typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        if (FORBIDDEN_KEYS.has(k)) continue;
        walk(v, [...pathArr, k], depth + 1);
      }
    }
  };

  walk(statData, [], 0);
  return entries;
}

function getByPath(obj, pathArr) {
  let cur = obj;
  for (const seg of pathArr) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
    cur = cur[seg];
  }
  return cur;
}

function setByPath(obj, pathArr, value) {
  let cur = obj;
  for (let i = 0; i < pathArr.length - 1; i += 1) {
    const seg = pathArr[i];
    if (FORBIDDEN_KEYS.has(seg)) return false;
    if (cur[seg] === null || cur[seg] === undefined || typeof cur[seg] !== 'object') {
      cur[seg] = {};
    }
    cur = cur[seg];
  }
  const last = pathArr[pathArr.length - 1];
  if (FORBIDDEN_KEYS.has(last)) return false;
  cur[last] = value;
  return true;
}

/**
 * 逐路径类型安全写入（全量防错 + Zod 范围对齐），返回 { ok, applied, errors }
 */
export function applySafePathPatches(statData, patches = []) {
  if (!statData || typeof statData !== 'object' || Array.isArray(statData)) {
    return { ok: false, applied: 0, errors: ['根 stat_data 必须是对象'] };
  }
  if (!Array.isArray(patches) || patches.length === 0) {
    return { ok: true, applied: 0, errors: [] };
  }

  const errors = [];
  let applied = 0;

  for (const item of patches) {
    const pathArr = Array.isArray(item?.path)
      ? item.path.map(String)
      : String(item?.path || '').split('.').filter(Boolean);
    const pathStr = pathArr.join('.');
    if (pathArr.length === 0) continue;
    if (isProtectedMvuPath(pathArr)) {
      errors.push(`路径「${pathStr}」属于系统自动对账保护区，已跳过防崩溃`);
      continue;
    }

    const prevVal = getByPath(statData, pathArr);
    const lastKey = pathArr[pathArr.length - 1];
    const targetType = item.type || (Array.isArray(prevVal) ? 'string_array' : prevVal === null ? 'nullable_string' : typeof prevVal);
    const rawVal = item.value;

    // 枚举校验
    if (ENUM_RULES[pathStr]) {
      const sVal = String(rawVal ?? '').trim();
      if (!ENUM_RULES[pathStr].includes(sVal)) {
        errors.push(`「${pathStr}」仅允许取值：${ENUM_RULES[pathStr].join(' / ')}`);
        continue;
      }
      setByPath(statData, pathArr, sVal);
      applied += 1;
      continue;
    }

    if (pathStr === 'scene.date') {
      const sVal = String(rawVal ?? '').trim();
      if (sVal && !/^\d{4}-\d{2}-\d{2}$/.test(sVal)) {
        errors.push('「scene.date」日期格式必须为 YYYY-MM-DD（如 2026-05-01）');
        continue;
      }
      if (sVal) {
        setByPath(statData, pathArr, sVal);
        applied += 1;
      }
      continue;
    }

    if (targetType === 'number') {
      const n = Number(rawVal);
      if (rawVal === '' || rawVal === null || rawVal === undefined || !Number.isFinite(n)) {
        errors.push(`「${pathStr}」必须是合法数字`);
        continue;
      }
      const range = NUMERIC_CLAMP_RULES[lastKey];
      const cleanNum = range
        ? Math.max(range[0], Math.min(range[1], Math.round(n)))
        : Math.round(n * 100) / 100;
      setByPath(statData, pathArr, cleanNum);
      // 联动同步：改开发度自动同步开发阶段
      if (lastKey === 'dev_degree' && pathArr.length >= 3) {
        const parentObj = getByPath(statData, pathArr.slice(0, -1));
        if (parentObj && typeof parentObj === 'object') {
          parentObj.dev_stage = cleanNum >= 70 ? '专属性器期' : cleanNum >= 30 ? '熟稔期' : '生涩期';
        }
      }
      applied += 1;
      continue;
    }

    if (targetType === 'boolean') {
      const b = rawVal === true || rawVal === 1 || ['true', '1', 'on', 'yes'].includes(String(rawVal).trim().toLowerCase());
      setByPath(statData, pathArr, b);
      applied += 1;
      continue;
    }

    if (targetType === 'string_array') {
      const arr = Array.isArray(rawVal)
        ? rawVal.map((x) => String(x || '').trim()).filter(Boolean)
        : String(rawVal || '').split(/[\r\n,，、]+/).map((x) => x.trim()).filter(Boolean);
      setByPath(statData, pathArr, arr.slice(0, 60));
      applied += 1;
      continue;
    }

    if (targetType === 'nullable_string') {
      const s = String(rawVal ?? '').trim();
      setByPath(statData, pathArr, s ? s.slice(0, 400) : null);
      applied += 1;
      continue;
    }

    // 默认 string 安全裁剪
    const rpHit = COUNTY_RETURN_PROFILE_FIELDS.find((f) => pathStr === `player.return_profile.${f.key}`);
    const maxLen = rpHit ? rpHit.limit : 400;
    setByPath(statData, pathArr, String(rawVal ?? '').trim().slice(0, maxLen));
    applied += 1;
  }

  return { ok: errors.length === 0, applied, errors };
}

/**
 * 高级 JSON 整份覆写保护：确保系统对账核心（phone_book 等）绝不被误删或改坏类型
 */
export function preserveProtectedBranches(nextStatData, prevStatData) {
  if (!nextStatData || typeof nextStatData !== 'object' || Array.isArray(nextStatData)) return nextStatData;
  if (!prevStatData || typeof prevStatData !== 'object') return nextStatData;

  const cloneSafe = (v) => {
    try { return JSON.parse(JSON.stringify(v)); } catch { return v; }
  };

  for (const prefix of PROTECTED_MVU_PREFIXES) {
    const parts = prefix.split('.');
    const prevBranch = getByPath(prevStatData, parts);
    if (prevBranch !== undefined) {
      setByPath(nextStatData, parts, cloneSafe(prevBranch));
    }
  }
  return nextStatData;
}
