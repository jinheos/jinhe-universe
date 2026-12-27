/**
 * 金河宇宙 OS · 名器 / 胸型 / 宫腔代谢视觉映射与 Cloud 图床外链槽位引擎（纯浏览器 ESM，零 DOM / 零 innerHTML）
 *
 * 设计原则：
 * 1. 插件本地不夹带大体积或露骨图包，内置高辨识度状态样式与视觉刻度条作为零破图兜底；
 * 2. 预留标准 Cloud 图床 HTTPS 外链槽位（localStorage 轻量保存，支持单槽填写或整份 JSON 导入/导出）；
 * 3. 根据当前人物真实的 meiki / body_tags / womb 数值，确定性解析出对应槽位键、展示标签与最终图片地址。
 */

export const PHYSIOLOGY_CLOUD_STORAGE_KEY = 'jinhe_physiology_cloud_urls_v1';
export const PHYSIOLOGY_ACTOR_STORAGE_KEY = 'jinhe_physiology_actor_urls_v1';

export const PHYSIOLOGY_VISUAL_SLOTS = Object.freeze([
  // 名器表现样式（按形态/开发阶段区分）
  { key: 'meiki.novice', group: '名器样式', label: '生涩期 · 紧致初启', desc: '开发度 0~29% 的默认名器视觉槽位' },
  { key: 'meiki.familiar', group: '名器样式', label: '熟稔期 · 温润贴合', desc: '开发度 30~69% 的名器视觉槽位' },
  { key: 'meiki.devoted', group: '名器样式', label: '专属性器期 · 彻底塑形', desc: '开发度 70~100% 的名器视觉槽位' },
  { key: 'meiki.butterfly', group: '名器样式', label: '名器细分 · 蝴蝶/一线天型', desc: '命中外阴形态含「一线」「蝴蝶」「嫩」时优先展示' },
  { key: 'meiki.ring', group: '名器样式', label: '名器细分 · 紧吸/褶皱名器型', desc: '命中内壁特征含「褶」「环」「吸」「名器」时优先展示' },
  // 胸型表现样式
  { key: 'bust.petite', group: '胸型样式', label: '纤巧玲珑型（A~B）', desc: '小巧匀称或青涩挺翘胸型槽位' },
  { key: 'bust.balanced', group: '胸型样式', label: '饱满挺拔型（C~D）', desc: '手掌刚好盈握的匀称饱满胸型槽位' },
  { key: 'bust.voluptuous', group: '胸型样式', label: '丰腴深沟型（E+）', desc: '傲人饱满、深邃乳沟的性感胸型槽位' },
  // 子宫与精液代谢阶段样式
  { key: 'womb.empty', group: '宫腔代谢', label: '宫腔安稳 · 已清空（0ml）', desc: '无留存或跨天/洗澡已代谢清空' },
  { key: 'womb.trace', group: '宫腔代谢', label: '代谢尾声 · 浅留存（1~18ml）', desc: '少量温热留存正在吸收排出' },
  { key: 'womb.warming', group: '宫腔代谢', label: '温热充盈 · 吸收中（19~45ml）', desc: '明显宫腔温热与缓慢代谢阶段' },
  { key: 'womb.full', group: '宫腔代谢', label: '深度灌满 · 高留存（46ml+）', desc: '高充盈度、小腹发沉与高受孕窗口' },
]);

const SAFE_LOCAL_DATA_IMAGE_RE = /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=\s]+$/i;

function resolveLocalAssetUrl(relPath) {
  try {
    return new URL(`../${relPath}`, import.meta.url).href;
  } catch {
    return `/${relPath}`;
  }
}

export const PHYSIOLOGY_BUILTIN_VISUALS = Object.freeze({
  'meiki.novice': resolveLocalAssetUrl('assets/scenes/phys_meiki_novice.webp'),
  'meiki.familiar': resolveLocalAssetUrl('assets/scenes/phys_meiki_familiar.webp'),
  'meiki.devoted': resolveLocalAssetUrl('assets/scenes/phys_meiki_devoted.webp'),
  'meiki.butterfly': resolveLocalAssetUrl('assets/scenes/phys_meiki_butterfly.webp'),
  'meiki.ring': resolveLocalAssetUrl('assets/scenes/phys_meiki_ring.webp'),
  'womb.empty': resolveLocalAssetUrl('assets/scenes/phys_womb_empty.webp'),
  'womb.trace': resolveLocalAssetUrl('assets/scenes/phys_womb_trace.webp'),
  'womb.warming': resolveLocalAssetUrl('assets/scenes/phys_womb_warming.webp'),
  'womb.full': resolveLocalAssetUrl('assets/scenes/phys_womb_full.webp'),
});

/**
 * 估算按 v6.0 生理代谢引擎（每小时自然消化约 22%）清空宫腔留存所需的参考时长
 */
export function estimateSemenDigestionHours(semenVolume = 0) {
  const v = Number(semenVolume) || 0;
  if (v <= 0) return 0;
  // 每小时剩 0.78，降至 <= 1ml 所需小时数
  const hrs = Math.log(1 / Math.max(1.2, v)) / Math.log(0.78);
  return Math.max(0.5, Math.round(hrs * 10) / 10);
}

/**
 * 为未自定义上传图的生理槽位生成高质感专属 SVG 动态视觉仪表（彻底消灭默认撞图！）
 * - 名器：三阶同心光环与开发度仪；
 * - 胸型：纤巧/饱满/丰腴体态曲线比例仪；
 * - 宫腔：真实液位波浪容器 + 排卵红警光晕 + 代谢速率波纹。
 */
export function buildPhysiologyDynamicSvg(kind, item = {}) {
  if (typeof document === 'undefined') return null;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 240 120');
  svg.setAttribute('class', `jh-phys-svg is-${kind}`);
  const add = (tag, attrs = {}, txt = '') => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (txt) n.textContent = txt;
    svg.appendChild(n);
    return n;
  };

  if (kind === 'meiki') {
    const pct = Math.max(0, Math.min(100, Number(item.percent) || 0));
    const col = pct >= 70 ? '#ff3d8b' : pct >= 30 ? '#f472b6' : '#fda4af';
    add('rect', { x: 0, y: 0, width: 240, height: 120, rx: 10, fill: '#190d1b' });
    for (let i = 0; i < 4; i += 1) {
      add('circle', {
        cx: 120,
        cy: 60,
        r: 14 + i * 11,
        fill: 'none',
        stroke: col,
        'stroke-opacity': String(Math.max(0.16, 0.75 - i * 0.16)),
        'stroke-width': i === 0 ? 3 : 1.5,
      });
    }
    const r = 42;
    const circ = 2 * Math.PI * r;
    add('circle', {
      cx: 120,
      cy: 60,
      r,
      fill: 'none',
      stroke: col,
      'stroke-width': 5,
      'stroke-dasharray': `${((pct / 100) * circ).toFixed(1)} ${circ.toFixed(1)}`,
      transform: 'rotate(-90 120 60)',
    });
    add('text', { x: 120, y: 58, fill: '#fff', 'font-size': 18, 'font-weight': 800, 'text-anchor': 'middle' }, `${pct}%`);
    add('text', { x: 120, y: 76, fill: '#fbcfe8', 'font-size': 10, 'text-anchor': 'middle' }, pct >= 70 ? '专属性器 · 深度塑形' : pct >= 30 ? '熟稔温润 · 渐入佳境' : '生涩紧致 · 初启阶段');
    return svg;
  }

  if (kind === 'bust') {
    const tone = item.tone || 'balanced';
    const arcR = tone === 'voluptuous' ? 30 : tone === 'petite' ? 18 : 24;
    add('rect', { x: 0, y: 0, width: 240, height: 120, rx: 10, fill: '#1a1120' });
    add('circle', { cx: 92, cy: 64, r: arcR, fill: '#ff7eb3', 'fill-opacity': '0.24', stroke: '#ff9bc3', 'stroke-width': 2 });
    add('circle', { cx: 148, cy: 64, r: arcR, fill: '#ff7eb3', 'fill-opacity': '0.24', stroke: '#ff9bc3', 'stroke-width': 2 });
    add('text', { x: 120, y: 22, fill: '#fde6b0', 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle' }, item.label || '饱满匀称');
    add('text', { x: 120, y: 108, fill: '#e4e4e7', 'font-size': 10, 'text-anchor': 'middle' }, '支持点击下方「📤 传图 / 🎨 现画」绑定真图');
    return svg;
  }

  // womb 宫腔真实液位波浪容器 + 代谢速率指示
  const fillRate = Math.max(0, Math.min(100, Number(item.fillRate) || 0));
  const semenVol = Math.max(0, Number(item.semenVolume) || 0);
  const con = Math.max(0, Math.min(100, Number(item.conceptionChance) || 0));
  const isRisk = con >= 30 || /排卵|易孕/.test(String(item.cycleStage || ''));
  add('rect', { x: 0, y: 0, width: 240, height: 120, rx: 10, fill: isRisk ? '#260d18' : '#131324' });
  // 宫腔轮廓容器
  add('rect', { x: 34, y: 16, width: 76, height: 88, rx: 22, fill: '#0b0c18', stroke: isRisk ? '#fb7185' : '#818cf8', 'stroke-width': 2 });
  if (fillRate > 0) {
    const hPx = Math.max(8, Math.round((fillRate / 100) * 80));
    const yTop = 100 - hPx;
    add('rect', { x: 38, y: yTop, width: 68, height: hPx, rx: 14, fill: isRisk ? '#f43f5e' : '#fbcfe8', 'fill-opacity': '0.78' });
    add('circle', { cx: 56, cy: Math.min(94, yTop + 10), r: 3, fill: '#fff', 'fill-opacity': '0.6' });
    add('circle', { cx: 82, cy: Math.min(94, yTop + 16), r: 2.2, fill: '#fff', 'fill-opacity': '0.5' });
  }
  add('text', { x: 72, y: 65, fill: '#fff', 'font-size': 13, 'font-weight': 800, 'text-anchor': 'middle' }, `${semenVol}ml`);
  const hrs = estimateSemenDigestionHours(semenVol);
  add('text', { x: 126, y: 36, fill: isRisk ? '#fda4af' : '#e0e7ff', 'font-size': 12, 'font-weight': 700 }, `${item.cycleStage || '安全期'}`);
  add('text', { x: 126, y: 56, fill: '#f4f4f5', 'font-size': 11 }, `灌满度 ${fillRate}% · 受孕 ${con}%`);
  add('text', { x: 126, y: 76, fill: '#fde68a', 'font-size': 10.5 }, semenVol > 0 ? `自然代谢约 ${hrs}h 清空` : '当前宫腔洁净安稳');
  add('text', { x: 126, y: 95, fill: '#a1a1aa', 'font-size': 9.5 }, '22%/h 自动消化 · 洗澡速清');
  return svg;
}

export function isSafeCloudImageUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return false;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return true;
  if (/^\/[^\s"'<>]+$/.test(s)) return true;
  if (s.length <= 900000 && SAFE_LOCAL_DATA_IMAGE_RE.test(s)) return true;
  return false;
}

export function loadPhysiologyCloudUrls(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const out = {};
  if (!storage || typeof storage.getItem !== 'function') return out;
  try {
    const parsed = JSON.parse(storage.getItem(PHYSIOLOGY_CLOUD_STORAGE_KEY) || '{}');
    if (parsed && typeof parsed === 'object') {
      for (const slot of PHYSIOLOGY_VISUAL_SLOTS) {
        const val = parsed[slot.key];
        if (isSafeCloudImageUrl(val)) out[slot.key] = String(val).trim();
      }
    }
  } catch {
    // 忽略损坏缓存
  }
  return out;
}

export function savePhysiologyCloudUrls(map, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const clean = {};
  if (map && typeof map === 'object') {
    for (const slot of PHYSIOLOGY_VISUAL_SLOTS) {
      const val = map[slot.key];
      if (isSafeCloudImageUrl(val)) clean[slot.key] = String(val).trim();
    }
  }
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(PHYSIOLOGY_CLOUD_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // 忽略无痕配额异常
    }
  }
  return clean;
}

export function loadActorPhysiologyUrls(actorKey, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const key = String(actorKey || '').trim();
  const out = {};
  if (!key || !storage || typeof storage.getItem !== 'function') return out;
  try {
    const all = JSON.parse(storage.getItem(PHYSIOLOGY_ACTOR_STORAGE_KEY) || '{}');
    const row = all && typeof all === 'object' ? all[key] : null;
    if (row && typeof row === 'object') {
      for (const slot of PHYSIOLOGY_VISUAL_SLOTS) {
        const val = row[slot.key];
        if (val === '__NONE__' || isSafeCloudImageUrl(val)) out[slot.key] = String(val).trim();
      }
    }
  } catch {}
  return out;
}

export function saveActorPhysiologyUrl(actorKey, slotKey, value, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const key = String(actorKey || '').trim();
  if (!key || !slotKey || !storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') return false;
  try {
    const all = JSON.parse(storage.getItem(PHYSIOLOGY_ACTOR_STORAGE_KEY) || '{}') || {};
    const row = all[key] && typeof all[key] === 'object' ? { ...all[key] } : {};
    if (!value) {
      delete row[slotKey];
    } else if (value === '__NONE__' || isSafeCloudImageUrl(value)) {
      row[slotKey] = String(value).trim();
    } else {
      return false;
    }
    if (Object.keys(row).length === 0) delete all[key];
    else all[key] = row;
    storage.setItem(PHYSIOLOGY_ACTOR_STORAGE_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

export function buildPhysiologyImagePrompt(actor, kind, item = {}) {
  const name = String(actor?.name || '角色').trim();
  const profile = actor?.profile || {};
  const phys = profile.physiology || {};
  const fig = profile.bodyProfile?.figureSummary || profile.bodyProfile?.figure || '';
  if (kind === 'bust') {
    const cupHint = item.slotKey === 'bust.voluptuous'
      ? 'lush voluptuous E+ cup curves, crimson silk & gold filigree'
      : item.slotKey === 'bust.petite'
        ? 'delicate petite A-B cup curves, sheer ivory silk & rose-gold filigree'
        : 'balanced shapely C-D cup curves, burgundy satin & lace filigree';
    return `exquisite Japanese visual novel UI art illustration of ${name}'s bust contour (${fig || item.label}), ${cupHint}, artistic translucent rose-quartz crystal & velvet aesthetic, NO face, NO head, centered luxury dark velvet studio lighting, ultra detailed, zero text`;
  }
  if (kind === 'meiki') {
    const trait = [phys.meikiName, phys.outerShape, phys.innerTexture].filter(Boolean).join(', ');
    return `exquisite Japanese visual novel UI status art for ${name} (${item.label}${trait ? `, ${trait}` : ''}), luxury velvet rose & pearlescent silk artistic macro painting, dark obsidian-crimson background, luminous dew highlights, ultra detailed, zero text`;
  }
  return `exquisite Japanese RPG UI translucent rose-crystal uterus cross-section art (${item.label}, fill ${item.fillRate || 0}%, ${item.cycleStage || '常期'}), glowing pearlescent essence and golden filigree veins on dark velvet starry background, ultra detailed, zero text`;
}

export function resolveActorPhysiologyVisuals(actor, cloudUrls = null, actorUrlsOverride = null) {
  const urls = cloudUrls && typeof cloudUrls === 'object' ? cloudUrls : loadPhysiologyCloudUrls();
  const actorKey = String(actor?.actorId || actor?.name || '').trim();
  const actorUrls = actorUrlsOverride && typeof actorUrlsOverride === 'object'
    ? actorUrlsOverride
    : (actorKey ? loadActorPhysiologyUrls(actorKey) : {});
  const resolveSlotUrl = (slotKey) => {
    const aVal = actorUrls[slotKey];
    if (aVal === '__NONE__') return { url: '', isBuiltin: false, isActorCustom: true, hiddenByUser: true };
    if (aVal) return { url: aVal, isBuiltin: false, isActorCustom: true, hiddenByUser: false };
    if (urls[slotKey]) return { url: urls[slotKey], isBuiltin: false, isActorCustom: false, hiddenByUser: false };
    const built = PHYSIOLOGY_BUILTIN_VISUALS[slotKey] || '';
    return { url: built, isBuiltin: Boolean(built), isActorCustom: false, hiddenByUser: false };
  };
  const profile = actor?.profile || {};
  const phys = profile.physiology || {};

  // 1. 名器样式判定
  const devDeg = Math.max(0, Math.min(100, Number(phys.devDegree ?? 0) || 0));
  const devStage = String(phys.devStage || (devDeg >= 70 ? '专属性器期' : devDeg >= 30 ? '熟稔期' : '生涩期'));
  const shapeText = `${phys.meikiName || ''} ${phys.outerShape || ''} ${phys.innerTexture || ''} ${phys.cervixTrait || ''} ${(Array.isArray(phys.perkTags) ? phys.perkTags.join(' ') : '')}`;
  let meikiKey = devDeg >= 70 ? 'meiki.devoted' : devDeg >= 30 ? 'meiki.familiar' : 'meiki.novice';
  if (/褶|环|吸|咬|螺|绞/.test(shapeText)) meikiKey = 'meiki.ring';
  else if (/一线|蝴蝶|白虎|玉扣/.test(shapeText)) meikiKey = 'meiki.butterfly';
  const meikiLabel = phys.meikiName
    ? `${phys.meikiName}${phys.meikiGrade ? `·${phys.meikiGrade}` : ''}（${devDeg}%）`
    : phys.outerShape || phys.innerTexture
      ? `${devStage} · ${String(phys.outerShape || phys.innerTexture).slice(0, 12)}`
      : `${devStage}（${devDeg}%）`;

  // 2. 胸型样式判定（显式罩杯声明绝对优先，避免 C+杯 因外衣描述被误判成 E+）
  const bodyBlob = [
    profile.bodyProfile?.figureSummary || '',
    profile.bodyProfile?.figure || '',
    Array.isArray(profile.bodyTags) ? profile.bodyTags.join(' ') : '',
    profile.appearance || '',
    profile.currentStatus || '',
    profile.outerWear || '',
    profile.innerWear || '',
    Array.isArray(profile.tags) ? profile.tags.join(' ') : '',
  ].join(' ');
  let bustKey = 'bust.balanced';
  let bustLabel = '饱满挺拔（C~D）';
  const explicitCup = bodyBlob.match(/(?:\b\d{2}\s*)?([A-G])\s*\+?\s*(?:罩杯?|杯)|\b\d{2}([A-G])\+?\b/i);
  const cupLetter = explicitCup ? String(explicitCup[1] || explicitCup[2] || '').toUpperCase() : '';
  if (cupLetter) {
    if (['E', 'F', 'G'].includes(cupLetter)) {
      bustKey = 'bust.voluptuous';
      bustLabel = '丰腴深沟（E+）';
    } else if (['A', 'B'].includes(cupLetter)) {
      bustKey = 'bust.petite';
      bustLabel = '纤巧玲珑（A~B）';
    } else {
      bustKey = 'bust.balanced';
      bustLabel = '饱满挺拔（C~D）';
    }
  } else if (/巨乳|爆乳|深沟|浑圆|波涛|傲人|丰腴|撑得满满/.test(bodyBlob)) {
    bustKey = 'bust.voluptuous';
    bustLabel = '丰腴深沟（E+）';
  } else if (/娇小|青涩|微隆|小巧|平胸|玲珑|纤巧/.test(bodyBlob)) {
    bustKey = 'bust.petite';
    bustLabel = '纤巧玲珑（A~B）';
  }

  // 3. 子宫与精液代谢阶段判定
  const semenVol = Math.max(0, Number(phys.semenVolume ?? 0) || 0);
  const fillRate = Math.max(0, Math.min(100, Number(phys.fillRate ?? (semenVol > 0 ? Math.min(100, Math.round(semenVol * 1.15)) : 0)) || 0));
  const conception = Math.max(0, Math.min(100, Number(phys.conceptionChance ?? 0) || 0));
  let wombKey = 'womb.empty';
  let wombTierLabel = '已清空 · 宫腔安稳';
  if (semenVol >= 46 || fillRate >= 60) {
    wombKey = 'womb.full';
    wombTierLabel = `深度灌满 · 余 ${semenVol}ml`;
  } else if (semenVol >= 19 || fillRate >= 25) {
    wombKey = 'womb.warming';
    wombTierLabel = `温热吸收中 · 余 ${semenVol}ml`;
  } else if (semenVol > 0) {
    wombKey = 'womb.trace';
    wombTierLabel = `代谢尾声 · 余 ${semenVol}ml`;
  }

  const meikiRes = resolveSlotUrl(meikiKey);
  const bustRes = resolveSlotUrl(bustKey);
  const wombRes = resolveSlotUrl(wombKey);

  return {
    meiki: {
      slotKey: meikiKey,
      title: '名器形态',
      label: meikiLabel,
      percent: devDeg,
      tone: devDeg >= 70 ? 'devoted' : devDeg >= 30 ? 'familiar' : 'novice',
      imageUrl: meikiRes.url,
      isBuiltinVisual: meikiRes.isBuiltin,
      isActorCustom: meikiRes.isActorCustom,
      hiddenByUser: meikiRes.hiddenByUser,
    },
    bust: {
      slotKey: bustKey,
      title: '胸型体态',
      label: bustLabel,
      figureSummary: String(profile.bodyProfile?.figureSummary || profile.bodyProfile?.figure || '').trim(),
      percent: bustKey === 'bust.voluptuous' ? 92 : bustKey === 'bust.petite' ? 42 : 68,
      tone: bustKey.split('.')[1],
      imageUrl: '',
      isBuiltinVisual: false,
      isActorCustom: false,
      hiddenByUser: true,
      textOnly: true,
    },
    womb: {
      slotKey: wombKey,
      title: '宫腔代谢',
      label: wombTierLabel,
      cycleStage: String(phys.cycleStage || '常期'),
      semenVolume: semenVol,
      fillRate,
      conceptionChance: conception,
      digestionHours: estimateSemenDigestionHours(semenVol),
      react: String(phys.wombReact || ''),
      tone: wombKey.split('.')[1],
      imageUrl: wombRes.url,
      isBuiltinVisual: wombRes.isBuiltin,
      isActorCustom: wombRes.isActorCustom,
      hiddenByUser: wombRes.hiddenByUser,
    },
  };
}
