/**
 * 金河宇宙 OS 8.0 · 混合本地矢量与光影地形制图引擎（纯 Canvas 2D，0 Token，0 外网，零 innerHTML）
 *
 * 按题材提供 5 套本地程序化制图渲染器，并根据角色卡世界书地标与地貌语义反推地形、水系、路网与 2.5D 建筑群：
 * - modern_light  ：现代 3D 电子导航图（浅色 · 高密街区/三级路网/高架/2.5D楼栋/操场/河桥/地铁/比例尺）
 * - modern_dark   ：现代 3D 电子导航图（暗夜 · 深蓝底图/发光高架与街区/地铁线）
 * - ancient_scroll：古风/修仙青绿山水舆图（亮宣纸底/青绿矿石叠嶂/柔和云气/自然汇流大江/城郭/官道）
 * - fantasy_chart ：西幻羊皮纸浮雕海图（Wonderdraft 风格 · 暖羊皮纸大陆/海岸等深波纹/连绵山脉/密林/内陆河/风玫瑰）
 * - scifi_tactical：科幻/废土战术等高线沙盘（雷达经纬/真实等高线/扇区拓扑/主干航道）
 */

export const PROCEDURAL_MAP_MODES = Object.freeze([
  { id: 'proc:modern_light', label: '本地制图 · 现代电子图(浅色)' },
  { id: 'proc:modern_dark', label: '本地制图 · 现代导航图(暗夜)' },
  { id: 'proc:ancient_scroll', label: '本地制图 · 青绿山河舆图' },
  { id: 'proc:fantasy_chart', label: '本地制图 · 羊皮纸浮雕海图' },
  { id: 'proc:scifi_tactical', label: '本地制图 · 战术等高线图' },
]);

export function defaultProceduralModeForGenre(genre = 'neutral') {
  if (genre === 'modern') return 'proc:modern_light';
  if (genre === 'ancient' || genre === 'wuxia' || genre === 'xianxia') return 'proc:ancient_scroll';
  if (genre === 'fantasy' || genre === 'neutral') return 'proc:fantasy_chart';
  if (genre === 'scifi' || genre === 'waste') return 'proc:scifi_tactical';
  return 'proc:modern_light';
}

// ── 确定性伪随机与 2D 平滑噪声（fBm） ──

function hash32(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || 'jinhe');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise2D(seed) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) p[i] = i;
  const rand = mulberry32(seed);
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  for (let i = 0; i < 512; i += 1) perm[i] = p[i & 255];

  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;
  const grad = (h, x, y) => {
    switch (h & 7) {
      case 0: return x + y;
      case 1: return -x + y;
      case 2: return x - y;
      case 3: return -x - y;
      case 4: return x;
      case 5: return -x;
      case 6: return y;
      default: return -y;
    }
  };

  const n2 = (x, y) => {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = fade(xf);
    const v = fade(yf);
    const aa = perm[perm[xi] + yi];
    const ab = perm[perm[xi] + yi + 1];
    const ba = perm[perm[xi + 1] + yi];
    const bb = perm[perm[xi + 1] + yi + 1];
    const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
    const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
    return lerp(x1, x2, v);
  };

  return {
    fbm(x, y, octaves = 4) {
      let sum = 0;
      let amp = 0.5;
      let freq = 1;
      let norm = 0;
      for (let i = 0; i < octaves; i += 1) {
        sum += n2(x * freq, y * freq) * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2.03;
      }
      return sum / norm;
    },
    ridge(x, y, octaves = 4) {
      let sum = 0;
      let amp = 0.55;
      let freq = 1;
      let norm = 0;
      for (let i = 0; i < octaves; i += 1) {
        const v = 1 - Math.abs(n2(x * freq, y * freq));
        sum += v * v * amp;
        norm += amp;
        amp *= 0.48;
        freq *= 2.1;
      }
      return sum / norm;
    },
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function createOffscreen(ctx, sw, sh) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(sw, sh);
  const c = ctx.canvas.ownerDocument.createElement('canvas');
  c.width = sw;
  c.height = sh;
  return c;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawSmoothCurve(ctx, pts) {
  if (!pts || pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    return;
  }
  for (let i = 1; i < pts.length - 1; i += 1) {
    const mx = (pts[i].x + pts[i + 1].x) * 0.5;
    const my = (pts[i].y + pts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

function sampleCurvePoint(pts, t) {
  if (!pts || pts.length === 0) return { x: 0, y: 0, angle: 0 };
  if (pts.length === 1) return { x: pts[0].x, y: pts[0].y, angle: 0 };
  const seg = clamp(t, 0, 0.9999) * (pts.length - 1);
  const idx = Math.floor(seg);
  const f = seg - idx;
  const a = pts[idx];
  const b = pts[Math.min(pts.length - 1, idx + 1)];
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
  };
}

function minDistToPolyline(px, py, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const ax = pts[i].x;
    const ay = pts[i].y;
    const bx = pts[i + 1].x;
    const by = pts[i + 1].y;
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy || 1;
    const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
    const d = Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
    if (d < best) best = d;
  }
  return best;
}

function classifyUrbanPlace(p) {
  const txt = `${p?.name || ''} ${p?.note || ''}`;
  if (/学|楼|馆|校|操场|宿舍|实验|教室|公关部|社团|大学|学院|北门|南门|东门/.test(txt)) return 'campus';
  if (/城|广场|影城|商|街|店|市场|酒|咖啡|茶|餐厅|酒吧|夜|坊|百货/.test(txt)) return 'commercial';
  if (/公园|湖|河|江|海|湾|桥|滩|林|山|植物园|滨江/.test(txt)) return 'park';
  if (/医院|诊所|局|站|机场|地铁|高铁|港/.test(txt)) return 'civic';
  return 'residential';
}

// ══════════════════════════════════════════════════════════════════════════
// 引擎 1：现代 3D 电子导航图（仿高德 / 苹果地图立体模式 · 浅色 / 暗夜双主题）
// ══════════════════════════════════════════════════════════════════════════

function renderModernCityMap(ctx, { W, H, seed, places, dark = false }) {
  const rand = mulberry32(seed ^ (dark ? 0x9e3779b9 : 0x13579bdf));
  const noise = makeNoise2D(seed + 17);

  const pal = dark
    ? {
        bg: '#0d1522',
        landResidential: '#131d2e',
        landCampus: '#122539',
        landCommercial: '#1d2136',
        landPark: '#102c25',
        parkStroke: '#1a453a',
        waterDeep: '#09223d',
        waterMid: '#0e3359',
        waterEdge: '#1d5287',
        roadLocal: '#1e2c42',
        roadLocalCase: '#0b121f',
        roadMain: '#2d405e',
        roadMainCase: '#121d2e',
        roadHwy: '#b45309',
        roadHwyCore: '#f59e0b',
        bldShadow: 'rgba(2, 6, 15, 0.56)',
        bldWall: '#1a273d',
        bldRoof: '#253856',
        bldRoofLit: '#30476b',
        bldStroke: '#3b557d',
        campusRoof: '#1e3c5e',
        campusWall: '#142a42',
        mallRoof: '#353154',
        mallWall: '#25213d',
        trackFill: '#6b2c38',
        trackGrass: '#174d39',
        tree1: '#154639',
        tree2: '#1f624e',
        tree3: '#2a7c62',
        roadLabel: 'rgba(148, 163, 184, 0.84)',
        roadLabelHalo: 'rgba(11, 18, 32, 0.94)',
        zoneLabel: 'rgba(125, 211, 252, 0.32)',
        metroA: '#38bdf8',
        metroB: '#f472b6',
        hudBg: 'rgba(15, 23, 42, 0.82)',
        hudText: '#cbd5e1',
        hudLine: 'rgba(148, 163, 184, 0.45)',
      }
    : {
        bg: '#f2efe8',
        landResidential: '#ebe6dc',
        landCampus: '#e0eff4',
        landCommercial: '#f7e9d4',
        landPark: '#cce7bf',
        parkStroke: '#afd69f',
        waterDeep: '#8fc5f0',
        waterMid: '#a8d4f7',
        waterEdge: '#77b3e6',
        roadLocal: '#fbfaf7',
        roadLocalCase: '#dad4c7',
        roadMain: '#ffffff',
        roadMainCase: '#cdc6b8',
        roadHwy: '#de8716',
        roadHwyCore: '#ffd666',
        bldShadow: 'rgba(51, 65, 85, 0.16)',
        bldWall: '#d4cec3',
        bldRoof: '#f6f3ed',
        bldRoofLit: '#ffffff',
        bldStroke: '#c6bfb2',
        campusRoof: '#ecf5fa',
        campusWall: '#bed5e2',
        mallRoof: '#faeee0',
        mallWall: '#dcc4a6',
        trackFill: '#d97768',
        trackGrass: '#7bc279',
        tree1: '#8bc880',
        tree2: '#73b669',
        tree3: '#a3da96',
        roadLabel: '#5b6b80',
        roadLabelHalo: 'rgba(255, 255, 255, 0.94)',
        zoneLabel: 'rgba(71, 85, 105, 0.28)',
        metroA: '#0284c7',
        metroB: '#db2777',
        hudBg: 'rgba(255, 255, 255, 0.88)',
        hudText: '#334155',
        hudLine: 'rgba(71, 85, 105, 0.45)',
      };

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);

  const pxPlaces = (places || []).map((p) => ({
    ...p,
    px: clamp(Number(p.x ?? 0.5), 0.1, 0.9) * W,
    py: clamp(Number(p.y ?? 0.5), 0.12, 0.88) * H,
    urbanType: classifyUrbanPlace(p),
  }));

  const campusPts = pxPlaces.filter((p) => p.urbanType === 'campus');
  const commPts = pxPlaces.filter((p) => p.urbanType === 'commercial');
  const parkPts = pxPlaces.filter((p) => p.urbanType === 'park');
  const avgPt = (arr, fx, fy) =>
    arr.length > 0
      ? { x: arr.reduce((s, p) => s + p.px, 0) / arr.length, y: arr.reduce((s, p) => s + p.py, 0) / arr.length }
      : { x: fx * W, y: fy * H };

  const campusCenter = avgPt(campusPts, 0.3, 0.36);
  const commCenter = avgPt(commPts, 0.7, 0.44);
  const parkCenter = avgPt(parkPts, 0.52, 0.74);

  // 主河道（顺着自然走廊，微弯流过，不压公园湖中心）
  const riverYBase = clamp(0.66 + (campusCenter.y / H > 0.55 ? -0.32 : 0.04) + (rand() - 0.5) * 0.05, 0.24, 0.76);
  const riverPts = [];
  for (let i = 0; i <= 16; i += 1) {
    const t = i / 16;
    const x = -40 + t * (W + 80);
    const wave = Math.sin(t * Math.PI * 2.0 + seed * 0.01) * (H * 0.07) + noise.fbm(t * 2.2, seed % 50, 3) * (H * 0.065);
    riverPts.push({ x, y: clamp(riverYBase * H + wave, H * 0.14, H * 0.86) });
  }
  const riverHalfWidth = W * 0.027;

  const drawOrganicZone = (cx, cy, rx, ry, fill, stroke = null, wob = 0.16) => {
    ctx.beginPath();
    const steps = 32;
    for (let i = 0; i <= steps; i += 1) {
      const ang = (i / steps) * Math.PI * 2;
      const n = 1 + noise.fbm(Math.cos(ang) * 1.4 + cx * 0.005, Math.sin(ang) * 1.4 + cy * 0.005, 2) * wob;
      const x = cx + Math.cos(ang) * rx * n;
      const y = cy + Math.sin(ang) * ry * n;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  };

  // 功能用地地块
  for (let i = 0; i < 8; i += 1) {
    drawOrganicZone(
      (0.1 + (i % 4) * 0.27 + (rand() - 0.5) * 0.06) * W,
      (0.22 + Math.floor(i / 4) * 0.54 + (rand() - 0.5) * 0.08) * H,
      W * (0.14 + rand() * 0.05),
      H * (0.17 + rand() * 0.06),
      pal.landResidential,
      null,
      0.2,
    );
  }
  for (let i = 0; i < 4; i += 1) {
    const sp = sampleCurvePoint(riverPts, 0.16 + i * 0.23);
    const side = i % 2 === 0 ? -1 : 1;
    drawOrganicZone(sp.x, sp.y + side * (riverHalfWidth + 48), W * 0.075, H * 0.068, pal.landPark, pal.parkStroke, 0.25);
  }
  drawOrganicZone(parkCenter.x, parkCenter.y, W * 0.095, H * 0.085, pal.landPark, pal.parkStroke, 0.22);

  const hasCampus = campusPts.length > 0;
  const campusRx = W * (hasCampus ? 0.145 : 0.1);
  const campusRy = H * (hasCampus ? 0.16 : 0.11);
  drawOrganicZone(campusCenter.x, campusCenter.y, campusRx, campusRy, pal.landCampus, dark ? '#1f4163' : '#b7d6e2', 0.09);
  drawOrganicZone(commCenter.x, commCenter.y, W * 0.135, H * 0.135, pal.landCommercial, dark ? '#343b59' : '#e6d1b3', 0.12);

  // 主河道（带深浅层次）
  const strokeRiver = (pts, width, color) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    drawSmoothCurve(ctx, pts);
    ctx.stroke();
    ctx.restore();
  };
  strokeRiver(riverPts, riverHalfWidth * 2 + 6, pal.waterEdge);
  strokeRiver(riverPts, riverHalfWidth * 2, pal.waterMid);
  strokeRiver(riverPts, riverHalfWidth * 1.1, pal.waterDeep);

  // 仅当公园中心远离河道时才在公园里画生态湖（避免叠在河面上）
  if (minDistToPolyline(parkCenter.x, parkCenter.y, riverPts) > riverHalfWidth + 44) {
    drawOrganicZone(parkCenter.x + 16, parkCenter.y - 4, W * 0.032, H * 0.026, pal.waterMid, pal.waterEdge, 0.3);
  }

  // 三级城市路网骨架
  const majorRoads = [];
  const vCols = [0.15, 0.36, 0.61, 0.84];
  for (let c = 0; c < vCols.length; c += 1) {
    const bx = vCols[c] * W + (rand() - 0.5) * 24;
    const pts = [];
    for (let s = 0; s <= 8; s += 1) {
      const t = s / 8;
      pts.push({ x: bx + Math.sin(t * Math.PI * 1.3 + c) * 22, y: -20 + t * (H + 40) });
    }
    majorRoads.push({ pts, name: ['学府大道', '滨海北路', '中心大街', '东环干道'][c] });
  }
  const hRows = [0.21, 0.48, 0.8];
  for (let r = 0; r < hRows.length; r += 1) {
    const by = hRows[r] * H + (rand() - 0.5) * 20;
    const pts = [];
    for (let s = 0; s <= 10; s += 1) {
      const t = s / 10;
      pts.push({ x: -20 + t * (W + 40), y: by + Math.cos(t * Math.PI * 1.2 + r * 2) * 18 });
    }
    majorRoads.push({ pts, name: ['大学城北路', '解放西路', '南滨大道'][r] });
  }

  // 细密街区支路格网（高德标志性真实城市肌理）
  const localStreets = [];
  const stepX = Math.round(W / 20);
  const stepY = Math.round(H / 12);
  for (let gx = stepX; gx < W - stepX * 0.4; gx += stepX) {
    for (let gy = stepY; gy < H - stepY * 0.4; gy += stepY) {
      const jx = gx + (rand() - 0.5) * 10;
      const jy = gy + (rand() - 0.5) * 9;
      if (minDistToPolyline(jx, jy, riverPts) < riverHalfWidth + 16) continue;
      if (rand() < 0.78) {
        const nx = gx + stepX + (rand() - 0.5) * 10;
        if (minDistToPolyline((jx + nx) * 0.5, jy, riverPts) > riverHalfWidth + 14) {
          localStreets.push([{ x: jx, y: jy }, { x: nx, y: jy + (rand() - 0.5) * 5 }]);
        }
      }
      if (rand() < 0.74) {
        const ny = gy + stepY + (rand() - 0.5) * 8;
        if (minDistToPolyline(jx, (jy + ny) * 0.5, riverPts) > riverHalfWidth + 14) {
          localStreets.push([{ x: jx, y: jy }, { x: jx + (rand() - 0.5) * 5, y: ny }]);
        }
      }
    }
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = pal.roadLocalCase;
  ctx.lineWidth = 5.4;
  for (const seg of localStreets) {
    ctx.beginPath(); ctx.moveTo(seg[0].x, seg[0].y); ctx.lineTo(seg[1].x, seg[1].y); ctx.stroke();
  }
  ctx.strokeStyle = pal.roadLocal;
  ctx.lineWidth = 3.6;
  for (const seg of localStreets) {
    ctx.beginPath(); ctx.moveTo(seg[0].x, seg[0].y); ctx.lineTo(seg[1].x, seg[1].y); ctx.stroke();
  }
  ctx.restore();

  // 校园标准红跑道操场
  const trackX = campusCenter.x + (campusCenter.x > W * 0.5 ? -56 : 58);
  const trackY = campusCenter.y + 22;
  if (minDistToPolyline(trackX, trackY, riverPts) > riverHalfWidth + 32) {
    ctx.save();
    ctx.translate(trackX, trackY);
    ctx.rotate(-0.12);
    roundRectPath(ctx, -34, -20, 68, 40, 20);
    ctx.fillStyle = pal.trackFill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    roundRectPath(ctx, -26, -13, 52, 26, 13);
    ctx.fillStyle = pal.trackGrass;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(0, 13); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // 高密度 2.5D 立体建筑群（含普通楼栋、L形教学楼与商业综合体）
  const drawBuilding25D = (bx, by, bw, bh, heightPx, roofColor, wallColor, isLShape = false) => {
    const drawShape = (ox, oy) => {
      if (!isLShape || bw < 22 || bh < 18) {
        roundRectPath(ctx, bx + ox, by + oy, bw, bh, 2);
      } else {
        const cutW = bw * 0.45;
        const cutH = bh * 0.48;
        ctx.beginPath();
        ctx.moveTo(bx + ox, by + oy);
        ctx.lineTo(bx + ox + bw, by + oy);
        ctx.lineTo(bx + ox + bw, by + oy + bh - cutH);
        ctx.lineTo(bx + ox + bw - cutW, by + oy + bh - cutH);
        ctx.lineTo(bx + ox + bw - cutW, by + oy + bh);
        ctx.lineTo(bx + ox, by + oy + bh);
        ctx.closePath();
      }
    };
    ctx.fillStyle = pal.bldShadow;
    drawShape(heightPx * 0.72, heightPx * 0.62);
    ctx.fill();
    ctx.fillStyle = wallColor;
    drawShape(0, 0);
    ctx.fill();
    ctx.fillStyle = roofColor;
    drawShape(-heightPx * 0.25, -heightPx * 0.45);
    ctx.fill();
    ctx.strokeStyle = pal.bldStroke;
    ctx.lineWidth = 0.7;
    ctx.stroke();
  };

  // 按街区单元格整齐排布 480+ 栋 2.5D 建筑（告别散落感！）
  const placedBuildings = [];
  const tryPlaceBld = (bx, by, bw, bh) => {
    if (bx < 16 || by < 16 || bx + bw > W - 16 || by + bh > H - 16) return;
    const cx = bx + bw * 0.5;
    const cy = by + bh * 0.5;
    if (minDistToPolyline(cx, cy, riverPts) < riverHalfWidth + Math.max(bw, bh) * 0.5 + 10) return;
    if (dist(cx, cy, parkCenter.x, parkCenter.y) < W * 0.065) return;
    if (dist(cx, cy, trackX, trackY) < 46) return;
    for (const r of majorRoads) {
      if (minDistToPolyline(cx, cy, r.pts) < Math.max(bw, bh) * 0.48 + 11) return;
    }
    for (const ob of placedBuildings) {
      if (bx < ob.x + ob.w + 4 && bx + bw + 4 > ob.x && by < ob.y + ob.h + 4 && by + bh + 4 > ob.y) return;
    }
    placedBuildings.push({ x: bx, y: by, w: bw, h: bh });
    const inCampus = dist(cx, cy, campusCenter.x, campusCenter.y) < campusRx * 0.92;
    const inComm = dist(cx, cy, commCenter.x, commCenter.y) < W * 0.13;
    const elev = inComm ? 7 + rand() * 6 : inCampus ? 5 + rand() * 4 : 3 + rand() * 4;
    const roof = inComm ? pal.mallRoof : inCampus ? pal.campusRoof : rand() > 0.48 ? pal.bldRoofLit : pal.bldRoof;
    const wall = inComm ? pal.mallWall : inCampus ? pal.campusWall : pal.bldWall;
    drawBuilding25D(bx, by, bw, bh, elev, roof, wall, (inCampus || inComm) && rand() < 0.45);
  };

  // 规则街区成排排布 + 局部随机微扰，形成真城市肌理
  for (let gx = 26; gx < W - 44; gx += 34) {
    for (let gy = 24; gy < H - 40; gy += 28) {
      if (rand() > 0.62) continue;
      const inComm = dist(gx, gy, commCenter.x, commCenter.y) < W * 0.13;
      const inCampus = dist(gx, gy, campusCenter.x, campusCenter.y) < campusRx * 0.9;
      const bw = inComm ? 20 + rand() * 24 : inCampus ? 18 + rand() * 20 : 12 + rand() * 16;
      const bh = inComm ? 16 + rand() * 20 : inCampus ? 11 + rand() * 14 : 9 + rand() * 13;
      tryPlaceBld(gx + (rand() - 0.5) * 8, gy + (rand() - 0.5) * 6, bw, bh);
    }
  }

  // 公园与滨河树冠
  for (let i = 0; i < 110; i += 1) {
    let tx;
    let ty;
    if (i < 55) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * W * 0.082;
      tx = parkCenter.x + Math.cos(ang) * rad;
      ty = parkCenter.y + Math.sin(ang) * rad * 0.82;
      if (minDistToPolyline(tx, ty, riverPts) < riverHalfWidth + 6) continue;
    } else {
      const sp = sampleCurvePoint(riverPts, 0.05 + rand() * 0.9);
      const side = rand() > 0.5 ? 1 : -1;
      tx = sp.x + (rand() - 0.5) * 16;
      ty = sp.y + side * (riverHalfWidth + 8 + rand() * 18);
    }
    const r = 3.2 + rand() * 4.2;
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? pal.tree1 : i % 3 === 1 ? pal.tree2 : pal.tree3;
    ctx.fill();
  }

  // 城市主干道（双层描边）
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const r of majorRoads) {
    ctx.strokeStyle = pal.roadMainCase;
    ctx.lineWidth = 11.5;
    drawSmoothCurve(ctx, r.pts);
    ctx.stroke();
  }
  for (const r of majorRoads) {
    ctx.strokeStyle = pal.roadMain;
    ctx.lineWidth = 8.4;
    drawSmoothCurve(ctx, r.pts);
    ctx.stroke();
  }
  ctx.restore();

  // 橘黄色城市快速路 / 高架环线
  const hwyPts = [
    { x: -30, y: H * 0.14 },
    { x: W * 0.28, y: H * 0.15 },
    { x: W * 0.55, y: H * 0.29 },
    { x: W * 0.78, y: H * 0.63 },
    { x: W + 30, y: H * 0.8 },
  ];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 15;
  drawSmoothCurve(ctx, hwyPts.map((p) => ({ x: p.x + 2, y: p.y + 3 })));
  ctx.stroke();
  ctx.strokeStyle = pal.roadHwy;
  ctx.lineWidth = 12.6;
  drawSmoothCurve(ctx, hwyPts);
  ctx.stroke();
  ctx.strokeStyle = pal.roadHwyCore;
  ctx.lineWidth = 8.4;
  drawSmoothCurve(ctx, hwyPts);
  ctx.stroke();
  ctx.restore();

  // 高速标牌
  const hwyBadgePt = sampleCurvePoint(hwyPts, 0.44);
  ctx.save();
  roundRectPath(ctx, hwyBadgePt.x - 22, hwyBadgePt.y - 10, 44, 20, 5);
  ctx.fillStyle = '#16a34a';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 10.5px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('G15', hwyBadgePt.x, hwyBadgePt.y + 0.5);
  ctx.restore();

  // 地铁 3 号线（细实线 + 精致白芯站点）
  const metroPts = [
    { x: W * 0.06, y: H * 0.62 },
    { x: campusCenter.x, y: campusCenter.y + 36 },
    { x: commCenter.x - 22, y: commCenter.y + 18 },
    { x: W * 0.94, y: H * 0.26 },
  ];
  ctx.save();
  ctx.strokeStyle = pal.metroA;
  ctx.lineWidth = 2.4;
  ctx.globalAlpha = 0.82;
  drawSmoothCurve(ctx, metroPts);
  ctx.stroke();
  ctx.globalAlpha = 1;
  for (const [st, stName] of [[0.32, '大学城站'], [0.68, '中心广场站']]) {
    const mp = sampleCurvePoint(metroPts, st);
    ctx.beginPath();
    ctx.arc(mp.x, mp.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = pal.metroA;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.font = '600 10px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = pal.roadLabelHalo;
    ctx.strokeText(stName, mp.x, mp.y + 14);
    ctx.fillStyle = pal.metroA;
    ctx.fillText(stName, mp.x, mp.y + 14);
  }
  ctx.restore();

  // 沿路旋转路名 + 片区淡水印
  ctx.save();
  ctx.font = '600 11px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const r of majorRoads) {
    if (!r.name) continue;
    const sp = sampleCurvePoint(r.pts, 0.24 + rand() * 0.48);
    let ang = sp.angle;
    if (ang > Math.PI * 0.5 || ang < -Math.PI * 0.5) ang += Math.PI;
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(ang);
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = pal.roadLabelHalo;
    ctx.strokeText(r.name, 0, 0);
    ctx.fillStyle = pal.roadLabel;
    ctx.fillText(r.name, 0, 0);
    ctx.restore();
  }
  ctx.font = '700 15px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = pal.zoneLabel;
  if (hasCampus) ctx.fillText('高校园区', campusCenter.x, campusCenter.y - campusRy * 0.58);
  ctx.fillText('核心商圈', commCenter.x, commCenter.y - 56);
  ctx.fillText('滨江生态公园', parkCenter.x, parkCenter.y + 42);
  ctx.restore();

  drawCartographicHud(ctx, W, H, {
    scaleText: '500m',
    bg: pal.hudBg,
    text: pal.hudText,
    line: pal.hudLine,
    ornate: false,
  });
}

// ══════════════════════════════════════════════════════════════════════════
// 引擎 2：古风 / 武侠 / 仙侠「青绿山水舆图」（亮宣纸底 + 矿石青绿叠嶂 + 柔和云雾）
// ══════════════════════════════════════════════════════════════════════════

function renderAncientScrollMap(ctx, { W, H, seed, places }) {
  const rand = mulberry32(seed ^ 0x51a9c3d7);
  const noise = makeNoise2D(seed + 41);

  const pxPlaces = (places || []).map((p) => ({
    ...p,
    px: clamp(Number(p.x ?? 0.5), 0.1, 0.9) * W,
    py: clamp(Number(p.y ?? 0.5), 0.12, 0.88) * H,
  }));

  // 1. 亮朗温润宣纸底 + 局部青绿叠嶂海拔场（让 55% 以上为通透明亮的绢本平原，山脉集中成势！）
  const sw = Math.round(W * 0.5);
  const sh = Math.round(H * 0.5);
  const off = createOffscreen(ctx, sw, sh);
  const octx = off.getContext('2d');
  const imgData = octx.createImageData(sw, sh);
  const data = imgData.data;
  const hfield = new Float32Array(sw * sh);

  const mods = pxPlaces.map((p) => {
    const txt = `${p.name || ''} ${p.note || ''}`;
    let delta = 0;
    if (/山|峰|宗|殿|阁|崖|岳|岭|洞/.test(txt)) delta = 0.28;
    else if (/湖|海|湾|港|江|河|渡|潭/.test(txt)) delta = -0.18;
    else if (/城|镇|府|街|坊|村|庄/.test(txt)) delta = -0.1;
    return { x: (p.px / W) * sw, y: (p.py / H) * sh, delta };
  });

  for (let y = 0; y < sh; y += 1) {
    const ny = y / sh;
    for (let x = 0; x < sw; x += 1) {
      const nx = x / sw;
      const n = noise.fbm(nx * 2.8 + 1.4, ny * 2.0 + 2.2, 4) * 0.42 + 0.34;
      const ridge = Math.pow(noise.ridge(nx * 3.6 + 6.1, ny * 2.6 + 3.2, 4), 1.65);
      // 北侧与四角聚山成脉，中下平原通透明朗
      const northRange = Math.max(0, 0.48 - ny) * 0.65;
      const cornerRange = Math.max(0, Math.hypot(nx - 0.5, ny - 0.58) - 0.42) * 0.55;
      let h = n * 0.5 + ridge * 0.48 + northRange * 0.58 + cornerRange * 0.4;
      for (const m of mods) {
        const d = Math.hypot(x - m.x, y - m.y);
        if (d < 74) {
          const w = 1 - d / 74;
          h += m.delta * w * w * (3 - 2 * w);
        }
      }
      hfield[y * sw + x] = clamp(h, 0, 1.25);
    }
  }

  // 真实光影法线 + 宋画青绿矿物色阶（通透亮宣纸 -> 赭石暖麓 -> 石绿山腰 -> 石青翠峰）
  for (let y = 0; y < sh; y += 1) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < sh - 1 ? y + 1 : sh - 1;
    for (let x = 0; x < sw; x += 1) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x < sw - 1 ? x + 1 : sw - 1;
      const idx = y * sw + x;
      const h = hfield[idx];
      const dx = (hfield[y * sw + xp] - hfield[y * sw + xm]) * 6.5;
      const dy = (hfield[yp * sw + x] - hfield[ym * sw + x]) * 6.5;
      const invLen = 1 / Math.hypot(dx, dy, 1);
      // 西北向柔和日照（绝不把平原压暗！）
      const rawDot = (-dx * 0.55 - dy * 0.52 + 0.65) * invLen;
      const shade = h < 0.56 ? clamp(0.95 + (rawDot - 0.6) * 0.16, 0.9, 1.05) : clamp(0.74 + rawDot * 0.42, 0.66, 1.18);
      const grain = ((((x * 374761393 + y * 668265263) ^ seed) & 255) / 255 - 0.5) * 7;

      let r;
      let g;
      let b;
      if (h < 0.56) {
        // 温润亮宣纸底色
        const t = h / 0.56;
        r = 243 - t * 10;
        g = 235 - t * 12;
        b = 213 - t * 18;
      } else if (h < 0.72) {
        // 赭石浅金过渡山麓
        const t = (h - 0.56) / 0.16;
        r = 232 - t * 52;
        g = 220 - t * 30;
        b = 190 - t * 44;
      } else if (h < 0.9) {
        // 矿石石绿主山体
        const t = (h - 0.72) / 0.18;
        r = 166 - t * 76;
        g = 188 - t * 40;
        b = 148 - t * 14;
      } else {
        // 石青高岭 + 峰巅轻岚
        const t = clamp((h - 0.9) / 0.25, 0, 1);
        r = 86 + t * 52;
        g = 142 + t * 40;
        b = 136 + t * 42;
      }

      // 细腻山体等高线（仅在山坡出现，平原保持干净）
      const contour = h > 0.58 && Math.abs(((h * 15) % 1) - 0.5) < 0.025;
      const cMul = contour ? 0.89 : 1;

      const p4 = idx * 4;
      data[p4] = clamp(r * shade * cMul + grain, 0, 255);
      data[p4 + 1] = clamp(g * shade * cMul + grain, 0, 255);
      data[p4 + 2] = clamp(b * shade * cMul + grain, 0, 255);
      data[p4 + 3] = 255;
    }
  }
  octx.putImageData(imgData, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, 0, 0, W, H);

  // 2. 手绘青绿重峦峰线（沿真实高程山脉叠加国画叠嶂，由远及近遮挡成势）
  const peaks = [];
  for (let i = 0; i < 240; i += 1) {
    const x = 36 + rand() * (W - 72);
    const y = 32 + rand() * (H - 68);
    const h = hfield[Math.floor((y / H) * sh) * sw + Math.floor((x / W) * sw)] || 0;
    if (h > 0.61) peaks.push({ x, y, h, s: 18 + (h - 0.58) * 52 + rand() * 14 });
  }
  peaks.sort((a, b) => a.y - b.y); // 按由远及近遮挡排序！
  for (const pk of peaks) {
    const { x, y, s } = pk;
    ctx.save();
    // 远山柔雾托底
    const g = ctx.createLinearGradient(x, y - s * 0.9, x, y + s * 0.45);
    g.addColorStop(0, '#366b66');
    g.addColorStop(0.55, '#689983');
    g.addColorStop(0.86, '#c8b48a');
    g.addColorStop(1, 'rgba(238, 230, 210, 0)');
    ctx.beginPath();
    ctx.moveTo(x - s * 1.15, y + s * 0.42);
    ctx.quadraticCurveTo(x - s * 0.36, y - s * 0.25, x, y - s * 0.88);
    ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.22, x + s * 1.15, y + s * 0.42);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    // 阴坡墨韵
    ctx.beginPath();
    ctx.moveTo(x, y - s * 0.88);
    ctx.quadraticCurveTo(x + s * 0.36, y - s * 0.2, x + s * 1.05, y + s * 0.36);
    ctx.quadraticCurveTo(x + s * 0.25, y + s * 0.12, x + s * 0.05, y + s * 0.35);
    ctx.closePath();
    ctx.fillStyle = 'rgba(32, 62, 64, 0.28)';
    ctx.fill();
    // 淡墨勾勒山脊
    ctx.strokeStyle = 'rgba(38, 66, 62, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.95, y + s * 0.32);
    ctx.quadraticCurveTo(x - s * 0.32, y - s * 0.22, x, y - s * 0.88);
    ctx.quadraticCurveTo(x + s * 0.35, y - s * 0.2, x + s * 0.95, y + s * 0.32);
    ctx.stroke();
    ctx.restore();
  }

  // 3. 柔和无边云气（先缩放坐标系再画正圆径向渐变，彻底告别硬椭圆边缘！）
  for (let i = 0; i < 9; i += 1) {
    const cx = (0.1 + rand() * 0.8) * W;
    const cy = (0.16 + rand() * 0.36) * H;
    const rad = 70 + rand() * 75;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(2.1, 0.62);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
    g.addColorStop(0, 'rgba(248, 243, 232, 0.56)');
    g.addColorStop(0.55, 'rgba(248, 243, 232, 0.24)');
    g.addColorStop(1, 'rgba(248, 243, 232, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. 顺滑无断节的大江玉带（单条连续变宽多边形河道，彻底消除分段圆头节感）
  const riverPts = [];
  for (let i = 0; i <= 24; i += 1) {
    const t = i / 24;
    riverPts.push({
      x: -24 + t * (W + 48),
      y: H * (0.64 + Math.sin(t * Math.PI * 2.1 + 0.5) * 0.1 + noise.fbm(t * 2, 1.5, 2) * 0.035),
    });
  }
  const buildTaperedRiverPoly = (pts, scale = 1) => {
    const left = [];
    const right = [];
    for (let i = 0; i < pts.length; i += 1) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const t = i / (pts.length - 1);
      const halfW = (5.5 + t * 10.5) * scale;
      left.push({ x: pts[i].x + nx * halfW, y: pts[i].y + ny * halfW });
      right.push({ x: pts[i].x - nx * halfW, y: pts[i].y - ny * halfW });
    }
    ctx.beginPath();
    ctx.moveTo(left[0].x, left[0].y);
    for (let i = 1; i < left.length; i += 1) ctx.lineTo(left[i].x, left[i].y);
    for (let i = right.length - 1; i >= 0; i -= 1) ctx.lineTo(right[i].x, right[i].y);
    ctx.closePath();
  };
  ctx.save();
  buildTaperedRiverPoly(riverPts, 1.24);
  ctx.fillStyle = 'rgba(82, 122, 124, 0.52)';
  ctx.fill();
  buildTaperedRiverPoly(riverPts, 1.0);
  ctx.fillStyle = '#a7cbcb';
  ctx.fill();
  buildTaperedRiverPoly(riverPts, 0.34);
  ctx.fillStyle = 'rgba(232, 244, 242, 0.52)';
  ctx.fill();
  ctx.restore();

  // 5. 古道驿路 + 精致 2.5D 古城/宗门殿宇 + 成簇松林
  ctx.save();
  ctx.strokeStyle = 'rgba(122, 86, 52, 0.72)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([7, 5]);
  for (let i = 0; i < pxPlaces.length - 1; i += 1) {
    const a = pxPlaces[i];
    const b = pxPlaces[i + 1];
    const mx = (a.px + b.px) * 0.5 + (rand() - 0.5) * 44;
    const my = (a.py + b.py) * 0.5 + (rand() - 0.5) * 30;
    drawSmoothCurve(ctx, [{ x: a.px, y: a.py }, { x: mx, y: my }, { x: b.px, y: b.py }]);
    ctx.stroke();
  }
  ctx.restore();

  for (const p of pxPlaces) {
    const txt = `${p.name || ''} ${p.note || ''}`;
    const walled = /城|府|镇|关|京|都/.test(txt);
    ctx.save();
    ctx.translate(p.px, p.py + 16);
    if (walled) {
      // 古城四方城郭 + 城门楼
      ctx.fillStyle = 'rgba(72, 56, 38, 0.2)';
      ctx.fillRect(-24, -10, 52, 28);
      ctx.fillStyle = '#e5d8bd';
      ctx.strokeStyle = '#6f5940';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-26, -14, 52, 28);
      ctx.strokeRect(-26, -14, 52, 28);
      // 城内街巷十字
      ctx.strokeStyle = 'rgba(111, 89, 64, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(26, 0); ctx.moveTo(0, -14); ctx.lineTo(0, 14); ctx.stroke();
    }
    // 双层重檐黛瓦殿宇
    ctx.fillStyle = '#f5ebd8';
    ctx.strokeStyle = '#4f3f30';
    ctx.lineWidth = 1;
    ctx.fillRect(-10, -4, 20, 11);
    ctx.strokeRect(-10, -4, 20, 11);
    const drawRoof = (ry, halfW, h) => {
      ctx.beginPath();
      ctx.moveTo(-halfW, ry);
      ctx.quadraticCurveTo(0, ry - h * 1.4, halfW, ry);
      ctx.lineTo(halfW * 0.65, ry - h);
      ctx.lineTo(-halfW * 0.65, ry - h);
      ctx.closePath();
      ctx.fillStyle = '#334d52';
      ctx.fill();
      ctx.strokeStyle = '#1f3034';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    };
    drawRoof(-3, 16, 7);
    drawRoof(-9, 11, 6);
    ctx.restore();
  }

  // 松树林簇（3~5 棵成团，绝不零星撒点）
  for (let g = 0; g < 18; g += 1) {
    const gx = 50 + rand() * (W - 100);
    const gy = 50 + rand() * (H - 100);
    if (minDistToPolyline(gx, gy, riverPts) < 28) continue;
    for (let k = 0; k < 5; k += 1) {
      const tx = gx + (rand() - 0.5) * 26;
      const ty = gy + (rand() - 0.5) * 18;
      ctx.fillStyle = k % 2 === 0 ? 'rgba(54, 102, 78, 0.72)' : 'rgba(72, 122, 92, 0.62)';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 9); ctx.lineTo(tx - 4.5, ty + 2); ctx.lineTo(tx + 4.5, ty + 2); ctx.closePath();
      ctx.fill();
    }
  }

  // 卷轴双框 + 朱红篆印 + 比例尺
  ctx.save();
  ctx.strokeStyle = 'rgba(110, 82, 54, 0.48)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.lineWidth = 1;
  ctx.strokeRect(16, 16, W - 32, H - 32);
  roundRectPath(ctx, 28, 26, 28, 46, 3);
  ctx.fillStyle = 'rgba(182, 46, 46, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 232, 224, 0.58)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#fbeae2';
  ctx.font = '700 15px "KaiTi", "STKaiti", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('舆', 42, 41);
  ctx.fillText('图', 42, 59);
  ctx.restore();

  drawCartographicHud(ctx, W, H, {
    scaleText: '五十里',
    bg: 'rgba(248, 241, 226, 0.88)',
    text: '#4a3a28',
    line: 'rgba(110, 82, 54, 0.55)',
    ornate: true,
  });
}

// ══════════════════════════════════════════════════════════════════════════
// 引擎 3：西幻「Wonderdraft 羊皮纸浮雕海图」（暖明羊皮纸 + 连绵山链 + 密林 + 内陆河）
// ══════════════════════════════════════════════════════════════════════════

function renderFantasyParchmentMap(ctx, { W, H, seed, places }) {
  const rand = mulberry32(seed ^ 0x77b4e1a3);
  const noise = makeNoise2D(seed + 83);
  const pxPlaces = (places || []).map((p) => ({
    ...p,
    px: clamp(Number(p.x ?? 0.5), 0.12, 0.88) * W,
    py: clamp(Number(p.y ?? 0.5), 0.14, 0.86) * H,
  }));

  const sw = Math.round(W * 0.5);
  const sh = Math.round(H * 0.5);
  const off = createOffscreen(ctx, sw, sh);
  const octx = off.getContext('2d');
  const imgData = octx.createImageData(sw, sh);
  const data = imgData.data;
  const hfield = new Float32Array(sw * sh);

  for (let y = 0; y < sh; y += 1) {
    const ny = (y / sh) * 2 - 1;
    for (let x = 0; x < sw; x += 1) {
      const nx = (x / sw) * 2 - 1;
      const radial = Math.hypot(nx * 0.9, ny * 1.06);
      const continent = 1.04 - Math.pow(radial, 1.9);
      const n = noise.fbm((x / sw) * 3.3 + 4.1, (y / sh) * 2.3 + 1.9, 4) * 0.56;
      const ridge = Math.pow(noise.ridge((x / sw) * 4.5 + 1.4, (y / sh) * 3.2 + 5.7, 4), 1.4) * 0.34;
      let h = continent * 0.68 + n + ridge * 0.45;
      // 平滑加算抬升（山峰抬高起岭，城邦只保底成陆而不顶成雪山！）
      for (const p of pxPlaces) {
        const d = Math.hypot(x - (p.px / W) * sw, y - (p.py / H) * sh);
        if (d < 64) {
          const w = 1 - d / 64;
          const smooth = w * w * (3 - 2 * w);
          const isMt = /山|峰|岭|雪|崖|龙/.test(`${p.name} ${p.note || ''}`);
          if (isMt) {
            h += smooth * 0.28;
          } else if (h < 0.56) {
            h += smooth * (0.58 - h) * 0.85;
          }
        }
      }
      hfield[y * sw + x] = clamp(h, 0, 1.35);
    }
  }

  const seaLevel = 0.43;
  for (let y = 0; y < sh; y += 1) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < sh - 1 ? y + 1 : sh - 1;
    for (let x = 0; x < sw; x += 1) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x < sw - 1 ? x + 1 : sw - 1;
      const idx = y * sw + x;
      const h = hfield[idx];
      const grain = ((((x * 19349663 + y * 83492791) ^ seed) & 255) / 255 - 0.5) * 8;
      const vig = 1 - Math.pow(Math.hypot((x / sw - 0.5) * 1.38, (y / sh - 0.5) * 1.38), 2.6) * 0.13;

      let r;
      let g;
      let b;
      if (h < seaLevel) {
        // 柔和灰蓝复古海面 + 精致海岸等深波纹
        const depth = (seaLevel - h) / seaLevel;
        const ripple = depth < 0.22 && Math.abs(((depth * 26) % 1) - 0.5) < 0.065 ? -13 : 0;
        r = 178 - depth * 34 + ripple;
        g = 198 - depth * 28 + ripple;
        b = 198 - depth * 20 + ripple;
      } else {
        const dx = (hfield[y * sw + xp] - hfield[y * sw + xm]) * 6.0;
        const dy = (hfield[yp * sw + x] - hfield[ym * sw + x]) * 6.0;
        const invLen = 1 / Math.hypot(dx, dy, 1);
        // 正确西北向温和阳光：让羊皮纸保持明亮温润（0.88~1.08）！
        const dot = (-dx * 0.58 - dy * 0.52 + 0.63) * invLen;
        const shade = clamp(0.84 + dot * 0.28, 0.82, 1.12);
        const lh = h - seaLevel;
        if (lh < 0.022) {
          // 复古墨棕海岸线
          r = 122; g = 98; b = 72;
        } else if (lh < 0.34) {
          // 温润奶油羊皮纸平原 + 微绿草甸过渡
          const t = lh / 0.34;
          r = (242 - t * 18) * shade;
          g = (228 - t * 16) * shade;
          b = (194 - t * 28) * shade;
        } else if (lh < 0.58) {
          // 暖赭高地山脊
          const t = (lh - 0.34) / 0.24;
          r = (218 - t * 28) * shade;
          g = (202 - t * 30) * shade;
          b = (164 - t * 30) * shade;
        } else {
          // 亮白雪巅
          r = 240 * shade;
          g = 236 * shade;
          b = 228 * shade;
        }
      }
      const p4 = idx * 4;
      data[p4] = clamp((r + grain) * vig, 0, 255);
      data[p4 + 1] = clamp((g + grain) * vig, 0, 255);
      data[p4 + 2] = clamp((b + grain) * vig, 0, 255);
      data[p4 + 3] = 255;
    }
  }
  octx.putImageData(imgData, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, 0, 0, W, H);

  // 2. 航海风玫瑰罗盘放射线（Rhumb Lines）
  const rx = W * 0.12;
  const ry = H * 0.81;
  ctx.save();
  ctx.strokeStyle = 'rgba(104, 80, 52, 0.14)';
  ctx.lineWidth = 0.85;
  for (let i = 0; i < 16; i += 1) {
    const ang = (i / 16) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + Math.cos(ang) * W * 1.2, ry + Math.sin(ang) * W * 1.2); ctx.stroke();
  }
  ctx.restore();

  // 3. 一条从中央高地蜿蜒奔流入海的内陆主河（平滑曲线）
  const riverPts = [];
  let rcx = W * 0.52;
  let rcy = H * 0.3;
  for (let i = 0; i < 12; i += 1) {
    riverPts.push({ x: rcx, y: rcy });
    rcx += 18 + Math.sin(i * 0.9) * 18;
    rcy += 30 + Math.cos(i * 0.7) * 6;
  }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(116, 152, 160, 0.85)';
  ctx.lineWidth = 4.6;
  drawSmoothCurve(ctx, riverPts);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(210, 232, 234, 0.55)';
  ctx.lineWidth = 1.6;
  drawSmoothCurve(ctx, riverPts);
  ctx.stroke();
  ctx.restore();

  // 4. 连绵山脉脊链（Wonderdraft 风格双面排线山峰，按 y 排序实现前后自然叠压！）
  const mountains = [];
  for (let i = 0; i < 280; i += 1) {
    const x = 44 + rand() * (W - 88);
    const y = 44 + rand() * (H - 88);
    const h = hfield[Math.floor((y / H) * sh) * sw + Math.floor((x / W) * sw)] || 0;
    if (h > seaLevel + 0.28) {
      mountains.push({ x, y, s: 11 + (h - seaLevel - 0.28) * 32 + rand() * 8 });
    }
  }
  mountains.sort((a, b) => a.y - b.y);
  for (const m of mountains) {
    const { x, y, s } = m;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - s * 1.05, y + s * 0.55);
    ctx.lineTo(x, y - s * 0.78);
    ctx.lineTo(x + s * 1.05, y + s * 0.55);
    ctx.closePath();
    ctx.fillStyle = '#e5d4b2';
    ctx.fill();
    // 右侧山脊阴影 + 墨笔排线
    ctx.beginPath();
    ctx.moveTo(x, y - s * 0.78);
    ctx.lineTo(x + s * 1.05, y + s * 0.55);
    ctx.lineTo(x + s * 0.08, y + s * 0.44);
    ctx.closePath();
    ctx.fillStyle = 'rgba(108, 84, 56, 0.45)';
    ctx.fill();
    // 雪顶微亮
    if (s > 17) {
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.78);
      ctx.lineTo(x - s * 0.28, y - s * 0.36);
      ctx.lineTo(x + s * 0.22, y - s * 0.34);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 252, 245, 0.75)';
      ctx.fill();
    }
    ctx.strokeStyle = '#634c34';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x - s * 1.05, y + s * 0.55);
    ctx.lineTo(x, y - s * 0.78);
    ctx.lineTo(x + s * 1.05, y + s * 0.55);
    ctx.stroke();
    ctx.restore();
  }

  // 5. 成片密林林海（每片林区 12~18 棵紧簇树冠，自然贴合陆地平原与森林地标！）
  const forestCenters = pxPlaces
    .filter((p) => /林|森|木|原|谷|园/.test(`${p.name} ${p.note || ''}`))
    .map((p) => ({ x: p.px, y: p.py }));
  for (let i = 0; i < 8; i += 1) {
    forestCenters.push({ x: (0.2 + rand() * 0.6) * W, y: (0.22 + rand() * 0.56) * H });
  }
  for (const fc of forestCenters) {
    for (let k = 0; k < 16; k += 1) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * 44;
      const tx = fc.x + Math.cos(ang) * rad;
      const ty = fc.y + Math.sin(ang) * rad * 0.75;
      if (tx < 30 || ty < 30 || tx > W - 30 || ty > H - 30) continue;
      const h = hfield[Math.floor((ty / H) * sh) * sw + Math.floor((tx / W) * sw)] || 0;
      if (h < seaLevel + 0.05 || h > seaLevel + 0.3) continue;
      const tr = 4.5 + rand() * 4;
      ctx.beginPath();
      ctx.arc(tx + 1.5, ty + 1.5, tr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(72, 62, 42, 0.22)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(tx, ty, tr, 0, Math.PI * 2);
      ctx.fillStyle = k % 3 === 0 ? '#899c62' : k % 3 === 1 ? '#748952' : '#9bae72';
      ctx.fill();
      ctx.strokeStyle = 'rgba(66, 78, 42, 0.58)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  }

  // 6. 王国大道 + 2.5D 城堡微缩图腾
  ctx.save();
  ctx.strokeStyle = 'rgba(122, 82, 44, 0.76)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([6, 4]);
  for (let i = 0; i < pxPlaces.length - 1; i += 1) {
    const a = pxPlaces[i];
    const b = pxPlaces[i + 1];
    const mx = (a.px + b.px) * 0.5 + (rand() - 0.5) * 40;
    const my = (a.py + b.py) * 0.5 + (rand() - 0.5) * 32;
    drawSmoothCurve(ctx, [{ x: a.px, y: a.py }, { x: mx, y: my }, { x: b.px, y: b.py }]);
    ctx.stroke();
  }
  ctx.restore();

  for (const p of pxPlaces) {
    ctx.save();
    ctx.translate(p.px, p.py + 14);
    ctx.fillStyle = 'rgba(64, 48, 32, 0.22)';
    ctx.fillRect(-11, -7, 26, 14);
    ctx.fillStyle = '#efe2c7';
    ctx.strokeStyle = '#5a432c';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-10, -8, 20, 12);
    ctx.strokeRect(-10, -8, 20, 12);
    ctx.fillRect(-13, -13, 6, 17);
    ctx.strokeRect(-13, -13, 6, 17);
    ctx.fillRect(7, -13, 6, 17);
    ctx.strokeRect(7, -13, 6, 17);
    ctx.fillStyle = '#993d35';
    ctx.beginPath(); ctx.moveTo(-14, -13); ctx.lineTo(-10, -19); ctx.lineTo(-6, -13); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(6, -13); ctx.lineTo(10, -19); ctx.lineTo(14, -13); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawOrnateCompassRose(ctx, rx, ry, 34, '#5c462e', '#c6a470');
  ctx.save();
  ctx.strokeStyle = 'rgba(102, 76, 48, 0.52)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.lineWidth = 1;
  ctx.strokeRect(16, 16, W - 32, H - 32);
  ctx.restore();

  drawCartographicHud(ctx, W, H, {
    scaleText: '20 Leagues',
    bg: 'rgba(244, 234, 210, 0.9)',
    text: '#4e3b25',
    line: 'rgba(102, 76, 48, 0.6)',
    ornate: true,
  });
}

// ══════════════════════════════════════════════════════════════════════════
// 引擎 4：科幻 / 废土「战术等高线沙盘」
// ══════════════════════════════════════════════════════════════════════════

function renderScifiTacticalMap(ctx, { W, H, seed, places }) {
  const noise = makeNoise2D(seed + 131);
  const pxPlaces = (places || []).map((p) => ({
    ...p,
    px: clamp(Number(p.x ?? 0.5), 0.1, 0.9) * W,
    py: clamp(Number(p.y ?? 0.5), 0.12, 0.88) * H,
  }));

  ctx.fillStyle = '#07111e';
  ctx.fillRect(0, 0, W, H);

  const sw = Math.round(W * 0.5);
  const sh = Math.round(H * 0.5);
  const off = createOffscreen(ctx, sw, sh);
  const octx = off.getContext('2d');
  const imgData = octx.createImageData(sw, sh);
  const data = imgData.data;

  for (let y = 0; y < sh; y += 1) {
    for (let x = 0; x < sw; x += 1) {
      const h = noise.fbm((x / sw) * 3.8 + 1.2, (y / sh) * 2.5 + 4.3, 4) * 0.65 + 0.5;
      const line = Math.abs(((h * 14) % 1) - 0.5) < 0.036;
      const p4 = (y * sw + x) * 4;
      const glow = clamp(h, 0, 1);
      data[p4] = line ? 36 : 8 + glow * 10;
      data[p4 + 1] = line ? 148 : 20 + glow * 26;
      data[p4 + 2] = line ? 186 : 38 + glow * 40;
      data[p4 + 3] = 255;
    }
  }
  octx.putImageData(imgData, 0, 0);
  ctx.drawImage(off, 0, 0, W, H);

  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
  ctx.lineWidth = 1;
  for (let x = 80; x < W; x += 80) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 80; y < H; y += 80) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  for (const r of [120, 240, 360]) {
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.5, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(56, 232, 255, 0.52)';
  ctx.lineWidth = 2;
  for (let i = 0; i < pxPlaces.length - 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(pxPlaces[i].px, pxPlaces[i].py);
    ctx.lineTo(pxPlaces[i + 1].px, pxPlaces[i + 1].py);
    ctx.stroke();
  }
  ctx.restore();

  drawCartographicHud(ctx, W, H, {
    scaleText: '2.0 km',
    bg: 'rgba(7, 17, 30, 0.85)',
    text: '#7dd3fc',
    line: 'rgba(56, 189, 248, 0.55)',
    ornate: false,
  });
}

function drawOrnateCompassRose(ctx, cx, cy, r, dark, gold) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  for (let i = 0; i < 4; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.22, 0); ctx.lineTo(0, 0); ctx.closePath();
    ctx.fillStyle = dark; ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(-r * 0.22, 0); ctx.lineTo(0, 0); ctx.closePath();
    ctx.fillStyle = gold; ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = dark;
  ctx.font = '700 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', 0, -r - 8);
  ctx.restore();
}

function drawCartographicHud(ctx, W, H, { scaleText, bg, text, line, ornate = false }) {
  ctx.save();
  ctx.font = '600 10.5px "Microsoft YaHei", sans-serif';
  const tw = Math.ceil(ctx.measureText(scaleText).width);
  const pillW = Math.max(114, 72 + tw + 16);
  const bx = W - pillW - 14;
  const by = H - 38;
  roundRectPath(ctx, bx, by, pillW, 26, 8);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.strokeStyle = text;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(bx + 12, by + 13);
  ctx.lineTo(bx + 12, by + 17);
  ctx.lineTo(bx + 62, by + 17);
  ctx.lineTo(bx + 62, by + 13);
  ctx.stroke();

  ctx.fillStyle = text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(scaleText, bx + 68, by + 13.5);

  if (!ornate) {
    const nx = W - 34;
    const ny = 34;
    ctx.beginPath();
    ctx.arc(nx, ny, 15, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(nx, ny - 9);
    ctx.lineTo(nx + 4.5, ny + 5);
    ctx.lineTo(nx, ny + 2);
    ctx.lineTo(nx - 4.5, ny + 5);
    ctx.closePath();
    ctx.fillStyle = '#ef4444';
    ctx.fill();
  }
  ctx.restore();
}

export function renderProceduralMapToCanvas(
  canvas,
  {
    mode = 'proc:modern_light',
    seedStr = 'jinhe',
    places = [],
    width = 1344,
    height = 756,
  } = {},
) {
  if (!canvas || typeof canvas.getContext !== 'function') return { ok: false };
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { ok: false };

  const seed = hash32(`${seedStr}::${mode}`);
  const opts = { W: width, H: height, seed, places };

  if (mode === 'proc:modern_dark') {
    renderModernCityMap(ctx, { ...opts, dark: true });
  } else if (mode === 'proc:ancient_scroll') {
    renderAncientScrollMap(ctx, opts);
  } else if (mode === 'proc:fantasy_chart') {
    renderFantasyParchmentMap(ctx, opts);
  } else if (mode === 'proc:scifi_tactical') {
    renderScifiTacticalMap(ctx, opts);
  } else {
    renderModernCityMap(ctx, { ...opts, dark: false });
  }

  const ms = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
  return { ok: true, mode, width, height, ms };
}
