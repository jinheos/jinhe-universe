/**
 * 金河宇宙 OS 7.0 · 29 件家具 90° 正俯视写实建筑平面图元库（纯 DOM SVG，零 innerHTML）
 *
 * 彻底淘汰简陋 Emoji 方块：每一件家具都按 90° 正俯视室内设计蓝图标准绘制，
 * 具备真实木纹/丝绒/大理石/水波/光影层次，并支持 0° / 90° 旋转贴墙摆放。
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(doc, tag, attrs = {}) {
  const n = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined && v !== false) n.setAttribute(k, String(v));
  }
  return n;
}

function drawFurnitureArt(doc, g, itemId, vbW, vbH) {
  const add = (tag, attrs) => g.appendChild(el(doc, tag, attrs));
  // 统一柔和落地投影
  add('rect', { x: 4, y: 5, width: vbW - 6, height: vbH - 6, rx: 10, fill: 'rgba(0,0,0,0.42)' });

  switch (itemId) {
    case 'snooker_table': {
      // 专业黑八斯诺克球桌（胡桃木边 + 祖母绿呢绒 + 6袋口 + 彩球三角 + 双球杆）
      add('rect', { x: 8, y: 8, width: 184, height: 84, rx: 10, fill: '#4a2511', stroke: '#7c4322', 'stroke-width': 2.5 });
      add('rect', { x: 18, y: 17, width: 164, height: 66, rx: 4, fill: '#126e45', stroke: '#0c4f31', 'stroke-width': 2 });
      add('line', { x1: 58, y1: 18, x2: 58, y2: 82, stroke: 'rgba(255,255,255,0.28)', 'stroke-width': 1 });
      for (const [cx, cy] of [[18, 17], [100, 15], [182, 17], [18, 83], [100, 85], [182, 83]]) {
        add('circle', { cx, cy, r: 5.2, fill: '#0b0c10', stroke: '#a16207', 'stroke-width': 1.2 });
      }
      add('circle', { cx: 48, cy: 50, r: 3.4, fill: '#f8fafc' });
      const rack = [[132, 50, '#facc15'], [139, 46, '#ef4444'], [139, 54, '#3b82f6'], [146, 42, '#a855f7'], [146, 50, '#111827'], [146, 58, '#f97316']];
      for (const [bx, by, col] of rack) add('circle', { cx: bx, cy: by, r: 3.2, fill: col });
      add('line', { x1: 24, y1: 90, x2: 148, y2: 90, stroke: '#d6a46c', 'stroke-width': 2.6, 'stroke-linecap': 'round' });
      add('line', { x1: 24, y1: 90, x2: 46, y2: 90, stroke: '#27170e', 'stroke-width': 3.2 });
      break;
    }
    case 'mahjong_auto': {
      add('rect', { x: 12, y: 12, width: 76, height: 76, rx: 10, fill: '#3f2e21', stroke: '#8c6239', 'stroke-width': 2.5 });
      add('rect', { x: 20, y: 20, width: 60, height: 60, rx: 5, fill: '#15803d' });
      add('rect', { x: 43, y: 43, width: 14, height: 14, rx: 3, fill: '#1f2937', stroke: '#eab308', 'stroke-width': 1 });
      for (const [rx, ry, rw, rh] of [[28, 24, 44, 6], [28, 70, 44, 6], [24, 28, 6, 44], [70, 28, 6, 44]]) {
        add('rect', { x: rx, y: ry, width: rw, height: rh, rx: 1.5, fill: '#f1f5f9', stroke: '#94a3b8', 'stroke-width': 0.8 });
      }
      break;
    }
    case 'neon_bar': {
      // 弧形大理石调酒吧台 + 霓虹灯带 + 4张皮高脚凳 + 酒瓶阵列
      add('rect', { x: 10, y: 12, width: 180, height: 42, rx: 12, fill: '#1e202b', stroke: '#ff4785', 'stroke-width': 2.4 });
      add('rect', { x: 18, y: 18, width: 164, height: 16, rx: 6, fill: '#2e3142' });
      for (let i = 0; i < 8; i += 1) {
        add('circle', { cx: 30 + i * 20, cy: 26, r: 4, fill: i % 2 === 0 ? '#f59e0b' : '#38bdf8', opacity: 0.9 });
      }
      for (const sx of [38, 80, 122, 164]) {
        add('circle', { cx: sx, cy: 74, r: 12, fill: '#6b1d3a', stroke: '#fda4af', 'stroke-width': 1.8 });
        add('circle', { cx: sx, cy: 74, r: 5, fill: '#9f1239' });
      }
      break;
    }
    case 'ktv_screen': {
      add('rect', { x: 16, y: 10, width: 168, height: 18, rx: 4, fill: '#09090b', stroke: '#38bdf8', 'stroke-width': 2 });
      add('rect', { x: 24, y: 14, width: 152, height: 8, rx: 2, fill: '#0284c7', opacity: 0.75 });
      add('rect', { x: 46, y: 42, width: 108, height: 44, rx: 10, fill: '#27272a', stroke: '#a855f7', 'stroke-width': 1.8 });
      add('circle', { cx: 24, cy: 62, r: 11, fill: '#18181b', stroke: '#ec4899', 'stroke-width': 1.6 });
      add('circle', { cx: 176, cy: 62, r: 11, fill: '#18181b', stroke: '#ec4899', 'stroke-width': 1.6 });
      break;
    }
    case 'claw_arcade': {
      add('rect', { x: 12, y: 10, width: 76, height: 80, rx: 8, fill: '#3b0764', stroke: '#f472b6', 'stroke-width': 2.4 });
      add('rect', { x: 20, y: 18, width: 60, height: 46, rx: 5, fill: '#fdf2f8', opacity: 0.9 });
      for (const [px, py, col] of [[34, 34, '#fb7185'], [52, 42, '#facc15'], [66, 32, '#60a5fa'], [42, 54, '#c084fc']]) {
        add('circle', { cx: px, cy: py, r: 7, fill: col });
      }
      add('rect', { x: 22, y: 70, width: 56, height: 14, rx: 3, fill: '#ec4899' });
      break;
    }
    case 'esports_duo': {
      add('rect', { x: 10, y: 10, width: 180, height: 34, rx: 6, fill: '#18181b', stroke: '#22d3ee', 'stroke-width': 2 });
      for (const mx of [28, 114]) {
        add('rect', { x: mx, y: 15, width: 56, height: 10, rx: 2, fill: '#06b6d4' });
        add('rect', { x: mx + 10, y: 30, width: 36, height: 8, rx: 2, fill: '#3f3f46' });
      }
      for (const cx of [56, 142]) {
        add('rect', { x: cx - 22, y: 54, width: 44, height: 36, rx: 12, fill: '#be123c', stroke: '#fda4af', 'stroke-width': 1.8 });
        add('rect', { x: cx - 14, y: 60, width: 28, height: 22, rx: 6, fill: '#1f2937' });
      }
      break;
    }
    case 'velvet_booth': {
      // 弧形红丝绒卡座 + 圆大理石茶几
      add('path', { d: 'M16,14 L184,14 L184,78 Q184,90 170,90 L152,90 L152,42 L48,42 L48,90 L30,90 Q16,90 16,78 Z', fill: '#881337', stroke: '#fb7185', 'stroke-width': 2 });
      add('line', { x1: 68, y1: 15, x2: 68, y2: 41, stroke: '#4c0519', 'stroke-width': 2 });
      add('line', { x1: 132, y1: 15, x2: 132, y2: 41, stroke: '#4c0519', 'stroke-width': 2 });
      add('circle', { cx: 100, cy: 68, r: 22, fill: '#1c1917', stroke: '#f59e0b', 'stroke-width': 2 });
      add('circle', { cx: 100, cy: 68, r: 6, fill: '#fbbf24', opacity: 0.85 });
      break;
    }
    case 'leather_chaise': {
      add('rect', { x: 14, y: 18, width: 172, height: 64, rx: 18, fill: '#572a1c', stroke: '#d97706', 'stroke-width': 2 });
      add('rect', { x: 20, y: 24, width: 32, height: 52, rx: 10, fill: '#78350f' });
      add('line', { x1: 72, y1: 20, x2: 72, y2: 80, stroke: '#3b1b11', 'stroke-width': 2 });
      add('line', { x1: 122, y1: 20, x2: 122, y2: 80, stroke: '#3b1b11', 'stroke-width': 2 });
      add('ellipse', { cx: 36, cy: 50, rx: 9, ry: 18, fill: '#fef3c7', opacity: 0.85 });
      break;
    }
    case 'beanbag_cinema': {
      add('circle', { cx: 36, cy: 54, r: 24, fill: '#7e22ce', stroke: '#d8b4fe', 'stroke-width': 1.8 });
      add('circle', { cx: 68, cy: 58, r: 22, fill: '#be185d', stroke: '#fbcfe8', 'stroke-width': 1.8 });
      add('rect', { x: 22, y: 12, width: 56, height: 10, rx: 3, fill: '#f8fafc', stroke: '#38bdf8', 'stroke-width': 1.5 });
      break;
    }
    case 'marble_table': {
      add('circle', { cx: 50, cy: 50, r: 36, fill: '#1e293b', stroke: '#f5c66c', 'stroke-width': 2.5 });
      add('path', { d: 'M26,40 Q50,55 72,34', fill: 'none', stroke: 'rgba(255,255,255,0.22)', 'stroke-width': 2 });
      add('circle', { cx: 40, cy: 46, r: 6, fill: '#fde047', opacity: 0.9 });
      add('circle', { cx: 60, cy: 56, r: 5, fill: '#fb7185', opacity: 0.85 });
      break;
    }
    case 'guzheng_desk': {
      add('rect', { x: 14, y: 24, width: 172, height: 52, rx: 8, fill: '#5c341d', stroke: '#d99b52', 'stroke-width': 2.2 });
      for (let i = 0; i < 6; i += 1) {
        add('line', { x1: 26, y1: 34 + i * 6.5, x2: 174, y2: 34 + i * 6.5, stroke: '#fde68a', 'stroke-width': 1 });
      }
      add('path', { d: 'M65,32 Q105,46 142,68', fill: 'none', stroke: '#fef3c7', 'stroke-width': 2.2, 'stroke-dasharray': '4 4' });
      break;
    }
    case 'foot_spa_chair': {
      add('rect', { x: 18, y: 10, width: 64, height: 54, rx: 14, fill: '#7c2d12', stroke: '#fdba74', 'stroke-width': 2 });
      add('rect', { x: 26, y: 16, width: 48, height: 18, rx: 6, fill: '#9a3412' });
      add('rect', { x: 24, y: 68, width: 52, height: 22, rx: 8, fill: '#7c2d12', stroke: '#fdba74', 'stroke-width': 1.6 });
      break;
    }
    case 'oil_massage_bed': {
      add('rect', { x: 16, y: 18, width: 168, height: 64, rx: 12, fill: '#fef3c7', stroke: '#b45309', 'stroke-width': 2.5 });
      add('ellipse', { cx: 34, cy: 50, rx: 9, ry: 12, fill: '#451a03' });
      add('rect', { x: 96, y: 22, width: 78, height: 56, rx: 6, fill: '#fda4af', opacity: 0.72 });
      add('circle', { cx: 168, cy: 26, r: 5, fill: '#f59e0b' });
      break;
    }
    case 'round_jacuzzi': {
      // 270° 江景圆形按摩大浴缸（大理石圆台 + 蓝绿发光泡池 + 泡沫气泡 + 金属龙头）
      add('circle', { cx: 100, cy: 100, r: 88, fill: '#334155', stroke: '#e2e8f0', 'stroke-width': 3 });
      add('circle', { cx: 100, cy: 100, r: 72, fill: '#0891b2', stroke: '#67e8f9', 'stroke-width': 2.4 });
      add('circle', { cx: 100, cy: 100, r: 52, fill: '#22d3ee', opacity: 0.45 });
      for (const [bx, by, br] of [[68, 72, 10], [126, 82, 12], [90, 132, 9], [134, 124, 8], [76, 114, 6]]) {
        add('circle', { cx: bx, cy: by, r: br, fill: 'rgba(255,255,255,0.58)' });
      }
      add('rect', { x: 92, y: 14, width: 16, height: 18, rx: 4, fill: '#cbd5e1' });
      break;
    }
    case 'stone_hotspring': {
      add('ellipse', { cx: 100, cy: 100, rx: 88, ry: 80, fill: '#44403c', stroke: '#a8a29e', 'stroke-width': 4 });
      add('ellipse', { cx: 100, cy: 100, rx: 72, ry: 64, fill: '#0f766e', stroke: '#5eead4', 'stroke-width': 2 });
      add('ellipse', { cx: 92, cy: 96, rx: 46, ry: 34, fill: 'rgba(204,251,241,0.32)' });
      for (const [sx, sy] of [[28, 56], [166, 60], [162, 146], [34, 142]]) {
        add('circle', { cx: sx, cy: sy, r: 12, fill: '#57534e', stroke: '#d6d3d1', 'stroke-width': 1.2 });
      }
      add('circle', { cx: 148, cy: 44, r: 9, fill: '#15803d' });
      break;
    }
    case 'french_round_bed': {
      // 法式丝绒圆形大床（酒红丝绒底座 + 奶油丝被褶皱 + 双蓬松枕头）
      add('circle', { cx: 100, cy: 100, r: 88, fill: '#881337', stroke: '#fda4af', 'stroke-width': 3 });
      add('circle', { cx: 100, cy: 100, r: 78, fill: '#fff1f2' });
      add('path', { d: 'M24,106 Q100,72 176,106 A78,78 0 0,1 24,106 Z', fill: '#be123c', opacity: 0.92 });
      add('rect', { x: 52, y: 42, width: 42, height: 26, rx: 10, fill: '#ffe4e6', stroke: '#f43f5e', 'stroke-width': 1.4 });
      add('rect', { x: 106, y: 42, width: 42, height: 26, rx: 10, fill: '#ffe4e6', stroke: '#f43f5e', 'stroke-width': 1.4 });
      break;
    }
    case 'canopy_bed': {
      add('rect', { x: 16, y: 16, width: 168, height: 168, rx: 10, fill: '#5c3a21', stroke: '#f5c66c', 'stroke-width': 2.5 });
      add('rect', { x: 26, y: 26, width: 148, height: 148, rx: 6, fill: '#fef9c3' });
      add('rect', { x: 26, y: 84, width: 148, height: 90, rx: 6, fill: '#9f1239', opacity: 0.88 });
      add('rect', { x: 38, y: 36, width: 56, height: 32, rx: 8, fill: '#ffffff', stroke: '#e5e7eb', 'stroke-width': 1.5 });
      add('rect', { x: 106, y: 36, width: 56, height: 32, rx: 8, fill: '#ffffff', stroke: '#e5e7eb', 'stroke-width': 1.5 });
      for (const [px, py] of [[20, 20], [180, 20], [20, 180], [180, 180]]) {
        add('circle', { cx: px, cy: py, r: 7, fill: '#fde68a', stroke: '#92400e', 'stroke-width': 1.5 });
      }
      break;
    }
    case 'mirror_wall': {
      add('polygon', { points: '16,30 56,16 144,16 184,30 184,42 144,28 56,28 16,42', fill: '#e0f2fe', stroke: '#f5c66c', 'stroke-width': 2.5 });
      add('polygon', { points: '30,42 170,42 190,88 10,88', fill: 'rgba(254, 240, 138, 0.22)' });
      break;
    }
    case 'velvet_bench': {
      add('rect', { x: 14, y: 24, width: 72, height: 52, rx: 22, fill: '#9d174d', stroke: '#f9a8d4', 'stroke-width': 2.2 });
      add('circle', { cx: 36, cy: 50, r: 4, fill: '#fbcfe8' });
      add('circle', { cx: 64, cy: 50, r: 4, fill: '#fbcfe8' });
      break;
    }
    case 'soundproof_door': {
      add('rect', { x: 16, y: 16, width: 68, height: 68, rx: 10, fill: '#18181b', stroke: '#ef4444', 'stroke-width': 2.5 });
      add('circle', { cx: 50, cy: 50, r: 18, fill: '#7f1d1d', stroke: '#fca5a5', 'stroke-width': 2 });
      add('rect', { x: 46, y: 42, width: 8, height: 16, rx: 2, fill: '#fde047' });
      break;
    }
    case 'outfit_wardrobe': {
      add('rect', { x: 10, y: 12, width: 180, height: 74, rx: 8, fill: '#3b2417', stroke: '#fbbf24', 'stroke-width': 2.2 });
      add('line', { x1: 18, y1: 42, x2: 182, y2: 42, stroke: '#fef08a', 'stroke-width': 2 });
      const colors = ['#111827', '#ec4899', '#f43f5e', '#a855f7', '#f8fafc', '#38bdf8', '#111827', '#fb7185'];
      for (let i = 0; i < colors.length; i += 1) {
        add('rect', { x: 22 + i * 20, y: 24, width: 12, height: 42, rx: 4, fill: colors[i], stroke: 'rgba(255,255,255,0.28)', 'stroke-width': 1 });
      }
      break;
    }
    case 'vanity_mirror': {
      add('rect', { x: 12, y: 12, width: 76, height: 42, rx: 8, fill: '#f8fafc', stroke: '#f472b6', 'stroke-width': 2 });
      add('circle', { cx: 50, cy: 26, r: 11, fill: 'none', stroke: '#fde047', 'stroke-width': 3 });
      add('circle', { cx: 50, cy: 76, r: 14, fill: '#ec4899', stroke: '#fbcfe8', 'stroke-width': 1.8 });
      break;
    }
    case 'livestream_rig': {
      add('circle', { cx: 50, cy: 36, r: 20, fill: 'none', stroke: '#38bdf8', 'stroke-width': 4 });
      add('rect', { x: 44, y: 28, width: 12, height: 18, rx: 3, fill: '#0f172a', stroke: '#fe2c55', 'stroke-width': 1.8 });
      add('line', { x1: 50, y1: 56, x2: 26, y2: 86, stroke: '#cbd5e1', 'stroke-width': 3 });
      add('line', { x1: 50, y1: 56, x2: 74, y2: 86, stroke: '#cbd5e1', 'stroke-width': 3 });
      break;
    }
    case 'photo_backdrop': {
      add('rect', { x: 16, y: 12, width: 168, height: 14, rx: 4, fill: '#e2e8f0' });
      add('polygon', { points: '24,26 176,26 186,86 14,86', fill: 'rgba(255,255,255,0.24)', stroke: '#f472b6', 'stroke-width': 1.5 });
      add('circle', { cx: 32, cy: 68, r: 11, fill: '#fef08a' });
      add('circle', { cx: 168, cy: 68, r: 11, fill: '#fef08a' });
      break;
    }
    case 'craft_fridge': {
      add('rect', { x: 14, y: 12, width: 72, height: 76, rx: 8, fill: '#0f172a', stroke: '#38bdf8', 'stroke-width': 2.2 });
      for (const [bx, by, col] of [[32, 32, '#22c55e'], [50, 32, '#f59e0b'], [68, 32, '#ef4444'], [32, 58, '#38bdf8'], [50, 58, '#eab308'], [68, 58, '#ec4899']]) {
        add('circle', { cx: bx, cy: by, r: 6.5, fill: col });
      }
      break;
    }
    case 'bbq_counter': {
      add('rect', { x: 12, y: 16, width: 176, height: 68, rx: 8, fill: '#27272a', stroke: '#f97316', 'stroke-width': 2.2 });
      add('rect', { x: 24, y: 26, width: 96, height: 48, rx: 4, fill: '#7c2d12', stroke: '#fb923c', 'stroke-width': 1.6 });
      for (let i = 0; i < 6; i += 1) add('line', { x1: 30, y1: 33 + i * 7, x2: 114, y2: 33 + i * 7, stroke: '#fdba74', 'stroke-width': 1.5 });
      add('circle', { cx: 156, cy: 50, r: 16, fill: '#1f2937', stroke: '#facc15', 'stroke-width': 1.8 });
      break;
    }
    case 'star_ceiling': {
      add('circle', { cx: 50, cy: 50, r: 38, fill: '#1e1b4b', stroke: '#c084fc', 'stroke-width': 2.2 });
      for (const [sx, sy, sr] of [[34, 34, 3], [64, 30, 2.5], [52, 52, 4.5], [32, 66, 2.5], [68, 64, 3]]) {
        add('circle', { cx: sx, cy: sy, r: sr, fill: '#fde047' });
      }
      break;
    }
    case 'vinyl_diffuser': {
      add('rect', { x: 14, y: 14, width: 72, height: 72, rx: 10, fill: '#451a03', stroke: '#d97706', 'stroke-width': 2 });
      add('circle', { cx: 48, cy: 50, r: 26, fill: '#09090b', stroke: '#52525b', 'stroke-width': 1.5 });
      add('circle', { cx: 48, cy: 50, r: 8, fill: '#e11d48' });
      add('line', { x1: 74, y1: 24, x2: 56, y2: 52, stroke: '#e2e8f0', 'stroke-width': 2.2 });
      break;
    }
    case 'cigar_tea_bar': {
      add('rect', { x: 12, y: 14, width: 176, height: 72, rx: 10, fill: '#3f2314', stroke: '#d99b52', 'stroke-width': 2.4 });
      add('rect', { x: 24, y: 26, width: 88, height: 48, rx: 6, fill: '#1c1917', stroke: '#92400e', 'stroke-width': 1.5 });
      add('circle', { cx: 68, cy: 50, r: 12, fill: '#92400e', stroke: '#fde68a', 'stroke-width': 1.5 });
      add('rect', { x: 126, y: 26, width: 48, height: 48, rx: 6, fill: '#713f12', stroke: '#fbbf24', 'stroke-width': 1.5 });
      break;
    }
    default: {
      add('rect', { x: 12, y: 12, width: vbW - 24, height: vbH - 24, rx: 10, fill: '#334155', stroke: '#cbd5e1', 'stroke-width': 2 });
      break;
    }
  }
}

export function renderFurnitureTopdownSvg(item, { rotated = false, doc = (typeof document !== 'undefined' ? document : null) } = {}) {
  if (!doc || !item) return null;
  const baseW = (item.w || 1) * 100;
  const baseH = (item.h || 1) * 100;
  const vbW = rotated ? baseH : baseW;
  const vbH = rotated ? baseW : baseH;
  const svg = el(doc, 'svg', {
    viewBox: `0 0 ${vbW} ${vbH}`,
    class: 'jh-furn-svg',
    preserveAspectRatio: 'xMidYMid meet',
    'aria-hidden': 'true',
  });
  const g = el(doc, 'g', rotated ? { transform: `translate(${vbW}, 0) rotate(90)` } : {});
  drawFurnitureArt(doc, g, item.id, baseW, baseH);
  svg.appendChild(g);
  return svg;
}
