/**
 * 金河宇宙 OS 8.3 · 四套原生程序化主题壁纸与矢量图标引擎（纯 Canvas + SVG，零图片文件，零 Base64，零 rAF 循环）
 *
 * 包含四套完整主题（严格按尺寸与主题缓存，绘制一次复用，切卡/低功耗自动降级）：
 * - blue_river    : 蓝调金河（默认推荐 · 深蓝夜景、星空明月、远山桥灯水影、原彩图标）
 * - celadon_mist  : 远山青瓷（浅色古风 · 青绿水墨远山、薄雾飞鸟暖阳、青瓷圆标）
 * - twilight_glass: 暮光琉璃（深色夜间 · 紫粉流光曲面、透光玻璃图标、待办胶囊）
 * - sunset_paper  : 日落留白（极简暖白 · 抽象几何日落、黑/白/朱橙三色体系）
 */

export const OS83_THEMES = Object.freeze([
  {
    id: 'blue_river',
    artIndex: 0,
    name: '蓝调金河',
    desc: '夜景 · 原彩图标',
    badge: '默认推荐',
    isLight: true, // 内页为清晰浅色
    desktopDark: true, // 桌面壁纸为深蓝夜景，桌面时钟/图标字为白色
    ink: '#ffffff',
    accent: '#1378ca',
    paper: '#f4f5f8',
    tile: '#ffffff',
    text: '#142531',
    sub: '#536271',
    frameBg: '#121a28',
    frameBorder: 'rgba(134, 178, 232, 0.34)',
    dockBg: 'linear-gradient(150deg, rgba(255,255,255,0.29), rgba(255,255,255,0.18))',
    dockSolid: 'rgba(15, 32, 62, 0.92)',
    iconStyle: 'vivid',
    iconShape: 'squircle',
    clockStyle: 'modern_left',
    frameRadius: 34,
  },
  {
    id: 'celadon_mist',
    artIndex: 1,
    name: '远山青瓷',
    desc: '浅色 · 青瓷圆标',
    badge: '古风阅读',
    isLight: true,
    desktopDark: false,
    ink: '#203f37',
    accent: '#24624f',
    paper: '#eff2e8',
    tile: '#fffcf3',
    text: '#20362d',
    sub: '#5d6d62',
    frameBg: '#dfe7dc',
    frameBorder: 'rgba(36, 98, 79, 0.28)',
    dockBg: 'rgba(255, 248, 224, 0.68)',
    dockSolid: 'rgba(244, 240, 225, 0.95)',
    iconStyle: 'celadon',
    iconShape: 'circle',
    clockStyle: 'classic_center',
    frameRadius: 34,
  },
  {
    id: 'twilight_glass',
    artIndex: 2,
    name: '暮光琉璃',
    desc: '深色 · 透明玻璃',
    badge: '夜间护眼',
    isLight: false,
    desktopDark: true,
    ink: '#ffffff',
    accent: '#e6b2fb',
    paper: '#221a30',
    tile: '#362b47',
    text: '#fff6ff',
    sub: '#c9b8d2',
    frameBg: '#181026',
    frameBorder: 'rgba(230, 178, 251, 0.34)',
    dockBg: 'rgba(240, 167, 231, 0.16)',
    dockSolid: 'rgba(42, 24, 58, 0.94)',
    iconStyle: 'glass',
    iconShape: 'rounded',
    clockStyle: 'twilight_todo',
    frameRadius: 34,
  },
  {
    id: 'sunset_paper',
    artIndex: 3,
    name: '日落留白',
    desc: '暖白 · 黑橙双色',
    badge: '极简轻盈',
    isLight: true,
    desktopDark: false,
    ink: '#191c21',
    accent: '#ca4920',
    paper: '#f5f2ed',
    tile: '#ffffff',
    text: '#181818',
    sub: '#635f5a',
    frameBg: '#e8e5dc',
    frameBorder: 'rgba(25, 28, 33, 0.22)',
    dockBg: 'rgba(255, 255, 255, 0.72)',
    dockSolid: 'rgba(247, 244, 238, 0.96)',
    iconStyle: 'minimal',
    iconShape: 'rounded',
    clockStyle: 'editorial_bold',
    frameRadius: 34,
  },
]);

export const OS83_THEME_MAP = Object.freeze(
  Object.fromEntries(OS83_THEMES.map((t) => [t.id, t])),
);

export const OS83_CLOCK_STYLES = Object.freeze([
  { id: 'auto', label: '跟随主题' },
  { id: 'modern_left', label: '轻盈左排' },
  { id: 'classic_center', label: '古典居中' },
  { id: 'twilight_todo', label: '厚字待办' },
  { id: 'editorial_bold', label: '极简大字' },
]);

export function getOs83Theme(id) {
  return OS83_THEME_MAP[String(id || '')] || null;
}

export function isOs83ArtWallpaper(wpId) {
  return Object.prototype.hasOwnProperty.call(OS83_THEME_MAP, String(wpId || ''));
}

export function isWallpaperDarkSurface(wpId, fallbackDark = true) {
  const hit = getOs83Theme(wpId);
  if (hit) return hit.desktopDark;
  if (wpId === 'warm_paper' || wpId === 'ios_light') return false;
  return Boolean(fallbackDark);
}

export function detectLowPowerDevice() {
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    }
    if (typeof navigator !== 'undefined') {
      const cores = Number(navigator.hardwareConcurrency || 0);
      const mem = Number(navigator.deviceMemory || 0);
      if ((cores > 0 && cores <= 2) || (mem > 0 && mem <= 2)) return true;
    }
  } catch {}
  return false;
}

// 缓存绘制好的壁纸画布（按 themeId + sizeBucket + lowPower 缓存，上限 8 份，绝不使用 rAF 循环重绘）
const artCache = new Map();
const MAX_CACHE = 8;

function paintArtCanvas(artIndex, width = 780, height = 1688, lowPower = false) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const can = document.createElement('canvas');
  can.width = width;
  can.height = height;
  const g = typeof can.getContext === 'function' ? can.getContext('2d') : null;
  if (!g) return can;

  const sx = width / 390;
  const sy = height / 844;
  g.save();
  g.scale(sx, sy);

  let seed = 831;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const fill = (color, x = 0, y = 0, w = 390, h = 844) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const grad = (y, h, stops, x = 0, w = 0) => {
    const q = g.createLinearGradient(x, y, x + w, y + h);
    for (const [a, c] of stops) q.addColorStop(a, c);
    return q;
  };
  const dot = (x, y, r, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  const fillPath = (d, c) => {
    g.fillStyle = c;
    if (typeof Path2D === 'function') g.fill(new Path2D(d));
  };
  const strokePath = (d, c, lw = 1) => {
    g.strokeStyle = c;
    g.lineWidth = lw;
    if (typeof Path2D === 'function') g.stroke(new Path2D(d));
  };
  const halo = (x, y, r, col) => {
    const q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, col);
    q.addColorStop(1, `${col.slice(0, 7)}00`);
    dot(x, y, r, q);
  };
  const ridge = (base, amp, color, shift, rough = 1) => {
    let y = base;
    g.beginPath();
    g.moveTo(-1, 900);
    const step = lowPower ? 2 : 0.5;
    for (let x = -1; x <= 392; x += step) {
      const f = x + shift;
      const v =
        base +
        amp * (
          0.6 * Math.sin(f / 70) +
          0.34 * Math.cos(f / 37) +
          0.15 * Math.sin(f / 13) +
          0.09 * Math.sin(f / 5) +
          0.04 * Math.cos(f / 2.5)
        ) +
        (rnd() - 0.5) * rough;
      y = y * 0.3 + v * 0.7;
      g.lineTo(x, y);
    }
    g.lineTo(392, 900);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };

  if (artIndex === 0) {
    // 主题一：蓝调金河
    fill(grad(0, 844, [[0, '#0A2260'], [0.24, '#19588e'], [0.373, '#718ebc'], [0.43, '#c597ad'], [0.515, '#ffba87'], [0.63, '#243e72'], [1, '#081836']]));
    halo(78, 382, 175, '#ff937c94');
    const starCount = lowPower ? 90 : 210;
    for (let i = 0; i < starCount; i++) {
      dot(rnd() * 390, rnd() * 277, 0.15 + rnd() * 0.65, `rgba(255,255,255,${0.16 + rnd() * 0.5})`);
    }
    halo(317, 224, 64, '#ffecd543');
    halo(317, 224, 27, '#fff8d969');
    dot(317, 224, 13, '#fff8df');
    const cloudCount = lowPower ? 14 : 34;
    for (let i = 0; i < cloudCount; i++) {
      const x = rnd() * 390;
      const y = rnd() * 78 + 259;
      g.save();
      g.translate(x, y);
      g.scale(12 + rnd() * 18, 1);
      halo(0, 0, 2 + rnd() * 4, '#ffd1cc27');
      g.restore();
    }
    ridge(375, 45, '#7c7a9e', 39);
    ridge(391, 49, '#505e8c', -4);
    ridge(399, 31, '#364975', 399, 2);
    ridge(437, 43, '#162d59', 311, 3);
    for (let i = 0; i < 79; i++) {
      const x = i * 5.2 - 4;
      const dy = 415 + rnd() * 26 + 25 * Math.cos((x - 154) / 95);
      const w = 5 + rnd() * 18;
      const h = 487 - dy;
      fill(['#18335a', '#162c52', '#102348', '#16264b'][i % 4], x, dy, w, h);
      for (let u = x + 1; u < x + w - 1; u += 3.6) {
        for (let v = dy + 3; v < 481; v += 4.8) {
          if (rnd() < 0.27) fill(rnd() < 0.3 ? '#ffdfa2' : '#fbaf6688', u, v, 1.65, 1.95);
        }
      }
      if (i % 6 === 0) fill('#182b50', x + 4, dy - 4, 1, 6);
    }
    fill(grad(462, 382, [[0, '#4d6181'], [0.19, '#223e62'], [0.58, '#102748'], [1, '#071634']]), 0, 462);
    const streakCount = lowPower ? 24 : 75;
    for (let i = 0; i < 17; i++) {
      const x = i * 25 + 3;
      const y = 461 - rnd() * 4;
      halo(x, y, 10, '#ff8b2799');
      dot(x, y, 1.6, '#ffe3ac');
      for (let j = 0; j < streakCount; j++) {
        const d = rnd() ** 2;
        const b = d * 195 + 464;
        fill(`rgba(255,186,105,${(1 - d) * rnd() * 0.8})`, x + (rnd() - 0.5) * (3 + d * 20), b, rnd() * (3 + d * 5), 0.35 + rnd() * 0.9);
      }
    }
    const rippleCount = lowPower ? 420 : 1900;
    for (let i = 0; i < rippleCount; i++) {
      fill(rnd() < 0.5 ? '#b4d4ff17' : '#03174422', rnd() * 390, 463 + rnd() * 360, 2 + rnd() * 23, 0.65);
    }
    fillPath('M-5 450 Q145 435 395 452 L395 477 Q340 446 290 476 L282 476 Q221 439 159 476 L152 476 Q64 442 -5 483Z', '#0d2142');
    strokePath('M-5 451 Q145 436 395 453', '#ffc782', 1.5);
    fill(grad(356, 323, [[0, '#04183c00'], [0.4, '#061a3b51'], [1, '#06152e77']]), 0, 356);
  } else if (artIndex === 1) {
    // 主题二：远山青瓷
    fill(grad(0, 790, [[0, '#bcd8ce'], [0.23, '#e1e9d7'], [0.441, '#fff0cf'], [0.74, '#b7cfc2'], [1, '#e8e9cd']]));
    halo(278, 322, 131, '#ffeeb9e0');
    dot(278, 322, 30, '#e69053');
    for (let j = 0; j < 4; j++) {
      g.save();
      g.translate(80 + j * 21, 279 + Math.sin(j * 1.5) * 12 - j * 6);
      const z = 0.7 + rnd() * 0.32;
      g.scale(z, z);
      g.rotate(-0.2);
      fillPath('M-10 -3 Q-3 -4 0 0 Q4 -7 11 -6 Q4 -5 0 2 Q-4 -2 -10 -3', '#4e685d');
      g.restore();
    }
    const colors = ['#adc3ac', '#86a899', '#699589', '#55847a', '#427668', '#305d52', '#194838'];
    const mistPerLayer = lowPower ? 4 : 11;
    for (let j = 0; j < 7; j++) {
      const y = 371 + j * 54;
      ridge(y, 34 + j * 6, grad(y - 58, 139, [[0, colors[j]], [1, '#e4edd8']]), j * 167 + 74, 1.3);
      for (let i = 0; i < mistPerLayer; i++) {
        g.save();
        g.translate(rnd() * 390, y + 39 + rnd() * 30);
        g.scale(4, 1);
        halo(0, 0, 25, '#fffbe75a');
        g.restore();
      }
    }
    fill(grad(392, 452, [[0, '#eff3df00'], [0.28, '#eff3e0a8'], [0.7, '#eff3e18c'], [1, '#23463b34']]), 0, 392);
  } else if (artIndex === 2) {
    // 主题三：暮光琉璃
    fill(grad(0, 844, [[0, '#180e30'], [0.4, '#4f1c62'], [0.78, '#270932'], [1, '#180c26']]));
    halo(70, 335, 255, '#b14aac89');
    halo(355, 570, 220, '#725eff93');
    const ribbons = [
      [[-60, 350, 163, 170, 225, 585, 465, 170], [-60, 650, 139, 235, 291, 621, 465, 256], ['#fbeaff', '#c289eb', '#634bac', '#401955', '#b2549f']],
      [[-60, 536, 165, 560, 196, 156, 465, 292], [-60, 705, 161, 602, 235, 279, 465, 488], ['#ffe5af', '#ffb2a1', '#e96ba9', '#aa508c', '#612167']],
      [[-60, 517, 187, 698, 210, 235, 465, 379], [-60, 708, 243, 594, 220, 365, 465, 612], ['#fdf0ff', '#c695ff', '#925de7', '#4e2b89', '#321248']],
      [[-60, 639, 102, 806, 321, 376, 465, 477], [-60, 710, 143, 887, 316, 534, 465, 764], ['#ffb1da', '#cf5ac5', '#882a79', '#50205b', '#220927']],
    ];
    const steps = lowPower ? 64 : 320;
    for (const [a, b, p] of ribbons) {
      g.save();
      const curve = (k) => `M${k[0]} ${k[1]} C${k.slice(2).join(' ')}`;
      const d = `${curve(a)} L${b[6]} ${b[7]} C${[b[4], b[5], b[2], b[3], b[0], b[1]].join(' ')}Z`;
      if (typeof Path2D === 'function') g.clip(new Path2D(d));
      fill(grad(277, 300, [[0, p[2]], [1, p[4]]]));
      const strokeGrad = grad(0, 0, [[0, p[2]], [0.23, p[0]], [0.55, p[1]], [0.9, p[0]], [1, p[2]]], 0, 390);
      for (let i = steps; i >= 0; i--) {
        const u = i / steps;
        const v = u ** 1.85;
        const m = a.map((q, j) => q * (1 - v) + b[j] * v);
        g.lineWidth = lowPower ? 5 : 3;
        g.strokeStyle = strokeGrad;
        g.globalAlpha = 0.03 + 0.97 * (1 - u) ** 16;
        if (typeof Path2D === 'function') g.stroke(new Path2D(curve(m)));
      }
      g.globalAlpha = 1;
      strokePath(curve(a), p[0], 1);
      g.restore();
    }
    fill(grad(304, 480, [[0, '#20063500'], [0.38, '#1c0a3d62'], [1, '#21073050']]), 0, 304);
  } else {
    // 主题四：日落留白
    fill('#f1efe8');
    dot(288, 352, 111, '#f35c36');
    fillPath('M-5 282 Q66 266 142 345 T400 365 V864 H-5Z', '#cac8bc');
    fillPath('M-5 344 C132 479 286 230 400 344 L400 860 H-5Z', '#242827');
    fillPath('M-5 330 Q52 443 219 378 T400 409 V864 H-5Z', '#eae7dc');
    fillPath('M-4 606 Q139 668 244 623 T402 659 V844 H-4Z', '#dedbd0');
    for (let i = 0; i < 19; i++) {
      strokePath(`M-4 ${620 + i * 5} Q139 ${682 + i * 6} 244 ${637 + i * 6} T402 ${673 + i * 6}`, '#20252718', 0.8);
    }
  }

  g.restore();

  // 纸纹/细腻颗粒（低功耗模式自动跳过逐像素循环）
  if (!lowPower && width <= 780 && height <= 1688) {
    try {
      const data = g.getImageData(0, 0, width, height);
      const v = data.data;
      const amp = [9, 13, 5, 10][artIndex] || 8;
      for (let i = 0; i < v.length; i += 4) {
        const n = (rnd() - 0.5) * amp;
        v[i] += n;
        v[i + 1] += n;
        v[i + 2] += n;
      }
      g.putImageData(data, 0, 0);
    } catch {}
  }

  return can;
}

export function getCachedArtCanvas(themeId, { thumb = false, lowPower = detectLowPowerDevice() } = {}) {
  const theme = getOs83Theme(themeId) || OS83_THEMES[0];
  const width = thumb ? 220 : (lowPower ? 320 : 390);
  const height = thumb ? 476 : (lowPower ? 692 : 844);
  const key = `${theme.id}:${width}x${height}:${lowPower ? 'lp' : 'hq'}`;
  if (artCache.has(key)) return artCache.get(key);
  const painted = paintArtCanvas(theme.artIndex, width, height, lowPower);
  if (painted) {
    if (artCache.size >= MAX_CACHE) {
      const oldest = artCache.keys().next().value;
      if (oldest) artCache.delete(oldest);
    }
    artCache.set(key, painted);
  }
  return painted;
}

export function createArtWallpaperCanvas(themeId, opts = {}) {
  const src = getCachedArtCanvas(themeId, opts);
  if (!src || typeof document === 'undefined') return null;
  const clone = document.createElement('canvas');
  clone.width = src.width;
  clone.height = src.height;
  clone.className = opts.className || 'jh-os83-wp-canvas';
  clone.setAttribute('aria-hidden', 'true');
  const ctx = typeof clone.getContext === 'function' ? clone.getContext('2d') : null;
  if (ctx) ctx.drawImage(src, 0, 0);
  return clone;
}

export function clearArtWallpaperCache() {
  artCache.clear();
}

// =========================================================================
// 原生矢量 SVG 图标集（严格零图片文件，零 innerHTML，适配四套主题图标风格）
// =========================================================================

const SVG_NS = 'http://www.w3.org/2000/svg';

export function createSvgGlyph(pathD, viewBox = '0 0 48 48', fill = 'currentColor') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (pathD) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', pathD);
    p.setAttribute('fill', fill);
    p.setAttribute('fill-rule', 'evenodd');
    svg.appendChild(p);
  }
  return svg;
}

export const OS83_SVG_GLYPHS = Object.freeze({
  sun: 'M21 4h4v6h-4ZM21 37h4v6h-4ZM4 21h6v4H4ZM37 21h6v4h-6ZM8 10l3-3 5 5-3 3ZM31 34l3-3 5 5-3 3ZM8 36l5-5 3 3-5 5ZM31 12l5-5 3 3-5 5ZM12 23a11 11 0 1 0 22 0a11 11 0 1 0 -22 0',
  moon: 'M28 6C13 6 6 14 6 25C6 44 36 50 42 30Q20 35 28 6 M36 7L38 13L44 15L38 17L36 23L34 17L28 15L34 13Z',
  signal: 'M0 16v-4h3v4ZM5 16V9H8v7ZM10 16V6h3v10ZM15 16V3h3v13ZM22 7Q31-2 40 7L38 9Q31 2 24 9ZM25 10Q31 4 37 10L35 12Q31 8 27 12ZM28.5 13.5Q31 11 33.5 13.5L31 16ZM47 4H65Q68 4 68 7V13Q68 16 65 16H47Q44 16 44 13V7Q44 4 47 4ZM47 5H65Q67 5 67 7V13Q67 15 65 15H47Q45 15 45 13V7Q45 5 47 5ZM46.5 6.4H62V13.6H46.5ZM69 8Q72 10 69 12Z',
});

const APP_ICON_DEFS = Object.freeze({
  camera: { a:'#b9c1ce', b:'#596477', d:'M5 14H13L17 8H31L35 14H43V39H5Z M14 25A10 10 0 1 0 34 25A10 10 0 1 0 14 25 M17 25A7 7 0 1 0 31 25A7 7 0 1 0 17 25' },
  video: { a:'#37405c', b:'#070915', d:'M22 6H29Q30 15 40 16V23Q33 22 29 19V31A11 11 0 1 1 18 20V27A4.5 4.5 0 1 0 22 31Z' },
  network: { a:'#32343b', b:'#05060a', d:'M6 7H17L26 19L37 7H41L28 22L42 41H31L21 28L10 41H6L19 25Z M12 10L33 38H36L15 10Z' },
  photoGrid: { a:'#984bea', b:'#fc573e', d:'M16 6H32Q42 6 42 16V32Q42 42 32 42H16Q6 42 6 32V16Q6 6 16 6 M16 10Q10 10 10 16V32Q10 38 16 38H32Q38 38 38 32V16Q38 10 32 10Z M14 24A10 10 0 1 0 34 24A10 10 0 1 0 14 24 M18 24A6 6 0 1 0 30 24A6 6 0 1 0 18 24 M31 15A2 2 0 1 0 35 15A2 2 0 1 0 31 15' },
  cinema: { a:'#fa9744', b:'#ac4514', d:'M5 11H43V37H5Z M19 16V32L33 24Z' },
  bolt: { a:'#6657a6', b:'#2d183f', d:'M25 4H36L26 20H39L14 45L21 27H9Z' },
  weibo: { a: '#ff9242', b: '#f53c28', d: 'M24 41C-3 41 8 22 23 15Q29 13 28 19Q39 18 37 25C49 35 34 41 24 41 M11 31a12 7 -10 1 0 24 -4a12 7 -10 1 0 -24 4M18 31a5 4 0 1 0 10 -2a5 4 0 1 0 -10 2M29 6Q43 5 43 19H40Q40 8 29 9Z M29 12Q37 11 37 19H34Q34 14 29 15Z' },
  xhs: { a: '#ff5782', b: '#f01539', d: 'text', text: '小红书' },
  forum: { a: '#5acbff', b: '#2062f2', d: 'M10 10H38Q43 10 43 16V30Q43 35 38 35H24L13 42V35H10Q5 35 5 30V15Q5 10 10 10 M13 17V20H34V17Z M13 25V28H26V25Z' },
  shop: { a: '#ffdf53', b: '#ffb526', lightInk: '#222222', d: 'M10 16H38L41 39Q24 43 7 39Z M14 16C14 3 34 3 34 16H31C31 8 17 8 17 16Z M15 26Q24 39 33 26L30 25Q24 33 18 25Z' },
  portrait: { a: '#ffaf6e', b: '#ef558c', d: 'photo' },
  wardrobe: { a: '#f69ddd', b: '#a448c8', d: 'M16 8Q24 18 32 8L45 15L39 25L35 23V40H13V23L9 25L3 15Z M20 20L23 26L30 18L23 30Z' },
  scout: { a: '#3983e8', b: '#133470', d: 'M20 4Q22 19 36 22Q22 24 20 40Q18 24 4 22Q18 19 20 4 M36 4Q36 10 43 11Q36 12 36 18Q35 12 29 11Q35 10 36 4 M35 29L37 34L42 36L37 38L35 44L33 38L28 36L33 34Z' },
  peek: { a: '#7b6cf6', b: '#38258a', d: 'M15 5H33Q37 5 37 9V39Q37 43 33 43H15Q11 43 11 39V9Q11 5 15 5 M15 9V35H33V9Z M21 38H27V40H21Z M24 16C18 16 15.5 22 15.5 22C15.5 22 18 28 24 28C30 28 32.5 22 32.5 22C32.5 22 30 16 24 16 M24 19A3 3 0 1 0 24 25A3 3 0 1 0 24 19' },
  theme: { a: '#9e9aff', b: '#6144d2', d: 'M24 5L45 16L24 28L3 16Z M3 23L7 21L24 31L41 21L45 23L24 35Z M3 30L7 28L24 38L41 28L45 30L24 42Z' },
  status: { a: '#ff806a', b: '#ed3842', d: 'M24 42Q1 25 6 14Q11 3 24 14Q37 3 42 14Q47 25 24 42 M9 25H17L21 21L25 32L29 24H39V21H28L26 25L22 15L16 22H9Z' },
  bag: { a: '#dca471', b: '#945028', d: 'M8 40V22Q8 10 19 10V6H29V10Q40 10 40 22V40Z M13 26V36H35V26Z M16 29H32V33H16Z M18 17V20H30V17Z' },
  workshop: { a: '#8189ab', b: '#373850', d: 'M24 4L42 14V34L24 44L6 34V14Z M24 9L12 16L24 22L36 16Z M21 37V26L10 20V31Z M27 37L38 31V20L27 26Z' },
  assistant: { a: '#6cccf7', b: '#5450ec', d: 'M11 13H22V10A4 4 0 1 1 26 10V13H37Q42 13 42 23V30Q42 39 34 39H14Q6 39 6 30V22Q6 13 11 13 M12 26Q12 20 18 20H30Q36 20 36 26Q36 32 30 32H18Q12 32 12 26 M18 23V29H21V23Z M27 23V29H30V23Z' },
  chat: { a: '#61e57e', b: '#09b44b', d: 'M14 33Q3 30 4 20C5 5 30 3 35 18C19 14 10 30 23 34H15L10 38L11 32Z M13 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M24 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M39 37L40 41L35 38C15 42 12 21 30 19C44 17 50 30 39 37 M25 27a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0 M35 27a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0' },
  map: { a: '#57c1fd', b: '#1b71ee', d: 'M6 39L23 6Q24 4 25 6L42 39L24 31Z M24 14V27L34 32Z' },
  notes: { a: '#ffdb4d', b: '#f9a213', d: 'M11 6H37Q40 6 40 10V38Q40 42 36 42H12Q8 42 8 38V10Q8 6 11 6M14 16H34V13H14Z M14 24H34V21H14Z M14 32H27V29H14Z' },
  settings: { a: '#afbbce', b: '#5d6a80', d: 'M20 4H28L30 10L34 12L40 11L44 18L39 23V26L44 30L40 37L34 36L30 38L28 44H20L18 38L14 36L8 37L4 30L9 26V22L4 18L8 11L14 12L18 10Z M14 24a10 10 0 1 0 20 0a10 10 0 1 0 -20 0 M18 24a6 6 0 1 0 12 0a6 6 0 1 0 -20 0'.replace('a6 6 0 1 0 -20 0', 'a6 6 0 1 0 -12 0') },
});

const APP_ID_TO_ICON_KEY = Object.freeze({
  app_camera: 'camera', app_douyin: 'video', app_twitter: 'network',
  app_ins: 'photoGrid', app_porn: 'cinema', app_jianghu: 'bolt', app_var_console: 'status',
  u8_weibo: 'weibo',
  app_weibo: 'weibo',
  u8_xhs: 'xhs',
  app_xhs: 'xhs',
  u8_forum: 'forum',
  app_tieba: 'forum',
  u8_shop: 'shop',
  app_meituan: 'shop',
  u8_portrait: 'portrait',
  album: 'portrait',
  u8_wardrobe: 'wardrobe',
  u8_scout: 'scout',
  u8_peek: 'peek',
  theme_studio: 'theme',
  wallpaper: 'theme',
  u8_status: 'status',
  u8_bag: 'bag',
  u8_workshop: 'workshop',
  os7_store: 'workshop',
  u8_copy: 'workshop',
  u8_assistant: 'assistant',
  u8_chat: 'chat',
  chat: 'chat',
  u8_feed: 'weibo',
  u8_places: 'map',
  map: 'map',
  u8_notes: 'notes',
  u8_settings: 'settings',
  settings: 'settings',
});

export function getAppIconColors(appId) {
  const key = APP_ID_TO_ICON_KEY[String(appId || '')] || 'workshop';
  const def = APP_ICON_DEFS[key] || APP_ICON_DEFS.workshop;
  return { a: def.a, b: def.b, lightInk: def.lightInk || '' };
}

export function createOs83AppIconNode(appId, { iconStyle = 'vivid', label = '' } = {}) {
  const key = APP_ID_TO_ICON_KEY[String(appId || '')] || '';
  const def = APP_ICON_DEFS[key];
  const wrap = document.createElement('span');
  wrap.className = 'jh-os83-icon-glyph';
  if (!def) {
    wrap.textContent = String(label || '✦').slice(0, 2);
    return wrap;
  }
  const isVivid = iconStyle === 'vivid';
  if (def.d === 'text') {
    wrap.className = 'jh-os83-icon-glyph is-wordmark';
    wrap.textContent = (label && label.length <= 4) ? label : (def.text || '小红书');
    return wrap;
  }
  if (def.d === 'photo') {
    const svg = createSvgGlyph('');
    const palette = ['#ffb314', '#f98419', '#f54d59', '#c93194', '#735bdf', '#348bf9', '#35cbbd', '#96c72d'];
    for (let i = 0; i < 8; i++) {
      const el = document.createElementNS(SVG_NS, 'ellipse');
      el.setAttribute('cx', '24');
      el.setAttribute('cy', '13');
      el.setAttribute('rx', '6.3');
      el.setAttribute('ry', '10.6');
      el.setAttribute('fill', isVivid ? palette[i] : 'currentColor');
      el.setAttribute('opacity', '0.78');
      el.setAttribute('transform', `rotate(${i * 45} 24 24)`);
      svg.appendChild(el);
    }
    wrap.appendChild(svg);
    if (isVivid) wrap.dataset.whiteBg = '1';
    return wrap;
  }
  wrap.appendChild(createSvgGlyph(def.d));
  if (isVivid && def.lightInk) wrap.dataset.ink = def.lightInk;
  return wrap;
}
