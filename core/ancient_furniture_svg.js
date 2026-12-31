/**
 * 金河宇宙 OS 7.6 · 24 件古风 90° 正俯视家具纯 DOM SVG 构建器（零 innerHTML，纯 createElementNS）
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(doc, tag, attrs = {}, children = []) {
  const node = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  for (const c of children) if (c) node.appendChild(c);
  return node;
}

export function createAncientFurnitureSvg(doc, itemId, { w = 1, h = 1 } = {}) {
  const vw = Math.max(1, w) * 48;
  const vh = Math.max(1, h) * 48;
  const shapes = [];
  const rect = (x, y, rw, rh, fill, stroke = '#2a180d', rx = 3, sw = 1.5) =>
    svgEl(doc, 'rect', { x, y, width: rw, height: rh, rx, fill, stroke, 'stroke-width': sw });
  const circ = (cx, cy, r, fill, stroke = '#2a180d', sw = 1.4) =>
    svgEl(doc, 'circle', { cx, cy, r, fill, stroke, 'stroke-width': sw });
  const line = (x1, y1, x2, y2, stroke = '#e6c280', sw = 1.5) =>
    svgEl(doc, 'line', { x1, y1, x2, y2, stroke, 'stroke-width': sw });

  switch (itemId) {
    case 'banquet_table':
      shapes.push(
        circ(48, 48, 28, '#6e341c', '#d9ad64', 2),
        circ(48, 48, 19, '#854224', '#c7974d', 1),
        circ(48, 12, 7, '#4e2412'), circ(48, 84, 7, '#4e2412'),
        circ(12, 48, 7, '#4e2412'), circ(84, 48, 7, '#4e2412'),
        circ(48, 48, 5, '#e8dfc8', '#9b7b44', 1),
      );
      break;
    case 'taishi_pair':
      shapes.push(
        rect(6, 8, 28, 30, '#5c2916', '#d8ae66', 4),
        rect(11, 13, 18, 20, '#8f3924', '#421a0d', 2),
        rect(38, 12, 20, 22, '#73381e', '#d8ae66', 2),
        rect(62, 8, 28, 30, '#5c2916', '#d8ae66', 4),
        rect(67, 13, 18, 20, '#8f3924', '#421a0d', 2),
      );
      break;
    case 'landscape_screen':
      shapes.push(
        rect(6, 16, 84, 16, '#4d2312', '#e0b86c', 2),
        rect(10, 19, 76, 10, '#6a9680', '#395a4c', 1),
        line(28, 18, 28, 30), line(48, 18, 48, 30), line(68, 18, 68, 30),
      );
      break;
    case 'ancestral_altar':
      shapes.push(
        rect(6, 8, 84, 30, '#4f1e14', '#e5be6d', 3, 2),
        rect(24, 12, 10, 16, '#2b120b', '#f0cf7b', 1),
        rect(43, 10, 12, 18, '#2b120b', '#f0cf7b', 1.2),
        rect(64, 12, 10, 16, '#2b120b', '#f0cf7b', 1),
        circ(49, 32, 4, '#c79748', '#2a180d'),
      );
      break;
    case 'canopy_bed':
      shapes.push(
        rect(6, 6, 84, 84, '#5a2414', '#e0b565', 5, 2),
        rect(12, 12, 72, 72, '#9e3336', '#611c1f', 4),
        rect(18, 16, 26, 14, '#f0e2c4', '#b8945e', 4),
        rect(52, 16, 26, 14, '#f0e2c4', '#b8945e', 4),
        rect(16, 36, 64, 42, '#c8504b', '#752524', 3),
        circ(10, 10, 4, '#e6bd6b'), circ(86, 10, 4, '#e6bd6b'),
        circ(10, 86, 4, '#e6bd6b'), circ(86, 86, 4, '#e6bd6b'),
      );
      break;
    case 'vanity_table':
      shapes.push(
        rect(8, 8, 80, 26, '#69301a', '#deb56a', 3),
        circ(48, 16, 8, '#d4e2e6', '#d8ae66', 1.5),
        circ(22, 20, 4, '#d97074'), circ(74, 20, 4, '#e5cf9a'),
        circ(48, 40, 6, '#5c2916', '#d8ae66'),
      );
      break;
    case 'embroider_frame':
      shapes.push(
        rect(8, 8, 32, 32, '#784122', '#d9b168', 3),
        rect(12, 12, 24, 24, '#f0d7cf', '#9c5a5a', 2),
        circ(24, 24, 6, '#d9606c', '#7a2c38', 1),
      );
      break;
    case 'bath_tub':
      shapes.push(
        circ(48, 48, 34, '#8a5328', '#d9b066', 3),
        circ(48, 48, 28, '#5da6a3', '#3e7370', 1.5),
        circ(36, 40, 4, '#f4a4b4', 'none'), circ(58, 52, 4, '#f4a4b4', 'none'),
        circ(52, 36, 3, '#f7c4ce', 'none'),
      );
      break;
    case 'rosewood_desk':
      shapes.push(
        rect(6, 8, 84, 30, '#4f2213', '#d9ae64', 3, 2),
        rect(28, 13, 38, 20, '#f3ebd4', '#b89f6d', 1),
        rect(72, 14, 10, 14, '#242424', '#857766', 1),
        circ(16, 18, 4, '#b82e2e', '#e6c280'),
      );
      break;
    case 'bookshelf_wall':
      shapes.push(
        rect(6, 10, 84, 26, '#592916', '#dbb167', 2, 2),
        rect(11, 14, 16, 18, '#3d6370'), rect(30, 14, 16, 18, '#875132'),
        rect(49, 14, 16, 18, '#4e6e58'), rect(68, 14, 17, 18, '#9c783c'),
      );
      break;
    case 'guqin_table':
      shapes.push(
        rect(8, 12, 80, 24, '#5a2b17', '#d8ae66', 3),
        rect(16, 18, 64, 12, '#2d150c', '#e6c280', 4),
        line(20, 22, 76, 22, '#f0d89e', 1), line(20, 26, 76, 26, '#f0d89e', 1),
      );
      break;
    case 'academy_desks':
      shapes.push(
        rect(8, 8, 36, 20, '#7c4a26', '#d4aa63', 2),
        rect(52, 8, 36, 20, '#7c4a26', '#d4aa63', 2),
        rect(14, 12, 18, 12, '#f2e8cf'), rect(58, 12, 18, 12, '#f2e8cf'),
        rect(18, 32, 16, 10, '#5a2e16'), rect(62, 32, 16, 10, '#5a2e16'),
      );
      break;
    case 'stone_tea_set':
      shapes.push(
        circ(48, 48, 22, '#9ba39e', '#49524d', 2),
        rect(38, 38, 20, 20, '#d9cfa8', '#5c533f', 1),
        circ(48, 16, 8, '#87918b'), circ(48, 80, 8, '#87918b'),
        circ(16, 48, 8, '#87918b'), circ(80, 48, 8, '#87918b'),
      );
      break;
    case 'lotus_vat':
      shapes.push(
        circ(24, 24, 18, '#3b6482', '#d7e3eb', 2),
        circ(24, 24, 14, '#2f6b5c'),
        circ(20, 22, 5, '#599c62', '#2c5933', 1),
        circ(29, 27, 4, '#f08ea2', '#9e3e52', 1),
      );
      break;
    case 'taihu_rock':
      shapes.push(
        circ(44, 48, 24, '#7d8784', '#3f4745', 2),
        circ(60, 42, 16, '#8f9995', '#49524f', 1.5),
        circ(36, 36, 12, '#517a54', '#2d4d30', 1.2),
        circ(58, 60, 10, '#446b47', '#264228', 1.2),
      );
      break;
    case 'bamboo_planter':
      shapes.push(
        rect(8, 8, 32, 32, '#7d7a6f', '#3d3b34', 4),
        circ(18, 18, 8, '#4e8a4c', '#264f25', 1),
        circ(30, 22, 8, '#5ea15b', '#264f25', 1),
        circ(22, 30, 7, '#3f783d', '#264f25', 1),
      );
      break;
    case 'abacus_counter':
      shapes.push(
        rect(6, 10, 84, 26, '#5c2d16', '#dbb167', 2, 2),
        rect(14, 15, 28, 16, '#2e160a', '#d9ad60', 1),
        line(16, 20, 40, 20, '#e8c47a', 1.5), line(16, 25, 40, 25, '#e8c47a', 1.5),
        rect(52, 14, 28, 18, '#efe3c6', '#8a734a', 1),
      );
      break;
    case 'treasure_chest':
      shapes.push(
        rect(7, 10, 34, 28, '#6b2016', '#e8be66', 3, 2),
        line(7, 24, 41, 24, '#e8be66', 2),
        rect(20, 20, 8, 8, '#f0cc75', '#42260d', 1),
      );
      break;
    case 'weapon_rack':
      shapes.push(
        rect(8, 14, 80, 20, '#4a2915', '#b59259', 2),
        line(14, 18, 82, 18, '#cfd9de', 2),
        line(14, 24, 82, 24, '#d9ae64', 2),
        line(14, 30, 82, 30, '#cfd9de', 2),
      );
      break;
    case 'stele_stand':
      shapes.push(
        rect(10, 14, 28, 68, '#7a8280', '#343b39', 4, 2),
        rect(14, 22, 20, 52, '#5a6361', '#c7b07c', 2, 1.2),
        line(24, 30, 24, 66, '#e6d3a3', 1.5),
      );
      break;
    case 'palace_lantern':
      shapes.push(
        circ(24, 24, 16, 'rgba(255, 198, 92, 0.32)', 'none'),
        circ(24, 24, 10, '#ffcb6b', '#b54a24', 2),
        circ(24, 24, 4, '#fff4cc', 'none'),
      );
      break;
    case 'bronze_censer':
      shapes.push(
        circ(24, 24, 14, '#5a6b5e', '#d6b065', 2),
        circ(24, 24, 8, '#382a24', '#8f7245', 1),
        circ(24, 24, 3, '#ff9852', 'none'),
      );
      break;
    case 'stone_lantern':
      shapes.push(
        circ(24, 24, 16, 'rgba(255, 214, 130, 0.25)', 'none'),
        rect(12, 12, 24, 24, '#8d948f', '#424744', 4, 1.5),
        circ(24, 24, 6, '#ffe099', '#a67b37', 1),
      );
      break;
    case 'wine_jars':
      shapes.push(
        circ(16, 18, 9, '#7a4526', '#3b1e0e'), circ(16, 18, 4, '#c73a32', 'none'),
        circ(32, 22, 9, '#7a4526', '#3b1e0e'), circ(32, 22, 4, '#c73a32', 'none'),
        circ(22, 33, 8, '#7a4526', '#3b1e0e'), circ(22, 33, 3.5, '#c73a32', 'none'),
      );
      break;
    default:
      shapes.push(rect(6, 6, vw - 12, vh - 12, '#734224', '#d9ae64', 4));
  }

  return svgEl(
    doc,
    'svg',
    {
      viewBox: `0 0 ${vw} ${vh}`,
      width: '100%',
      height: '100%',
      'aria-hidden': 'true',
      class: 'jh-anc-furni-svg',
    },
    shapes,
  );
}
