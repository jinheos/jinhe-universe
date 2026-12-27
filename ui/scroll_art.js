// 卷号与图集中的位置分别固定，切换筛选不改变顺序或图案。
const volumes = [
  ['jinhe.ancient.family', 0, '祖宗在上', '青石埠的灯还亮着，九号船就要离岸。'],
  ['jinhe.modern.county', 1, '精神小妹', '金水桥下，夜市的灯一盏接一盏亮起来。'],
  ['jinhe.modern.campus', 2, '金河大学', '钟楼敲过六点，晚霞染红了东舍的窗。'],
  ['jinhe.modern.carnation', 3, '康乃馨俱乐部', '夜色落在金水湾，门厅的吊灯缓缓亮起。'],
  ['jinhe.wasteland.torch', 4, '执火者', '天黑以前，得让镇上的第一盏灯重新亮起。'],
  ['jinhe.history.dynasty', 5, '金河皇朝', '宫门将启，金水河上响起第一声晨钟。'],
  ['jinhe.wuxia.jianghu', 6, '金河武侠', '竹影摇过栈桥，远处传来一声马嘶。'],
  ['jinhe.xianxia.cultivation', 7, '金河修真界', '云海间，一线金光顺着群山流向人间。'],
  ['jinhe.maritime.voyage', 8, '金河航海时代', '涨潮的钟声响了三遍，帆影掠过海面。'],
  ['jinhe.shelter.underground', 9, '金河避难所', '闸门紧闭，走廊的应急灯依次亮起。'],
  ['jinhe.occult.cult', 10, '金河邪教', '红月升起的那夜，整条街都没有开灯。'],
  ['jinhe.meta.realm', 11, '金河界', '星海尽头，十二道水流汇成一条金河。'],
];
const numerals = '一 二 三 四 五 六 七 八 九 十 十一 十二'.split(' ');
export const LOBBY_TIER_META = Object.freeze({
  recent_save: { id: 'recent_save', label: '最近档', short: '最近档' },
  installed_copy: { id: 'installed_copy', label: '已装副本', short: '已装' },
  previewable: { id: 'previewable', label: '可预览', short: '预览' },
  planned: { id: 'planned', label: '筹备', short: '筹备' },
});

export function resolveLobbyTier(card) {
  if (card?.lobbyTier && LOBBY_TIER_META[card.lobbyTier]) {
    return LOBBY_TIER_META[card.lobbyTier];
  }
  if (card?.installed) {
    return card.isActive || card.lastChatAt > 0 || Boolean(card.lastChatId)
      ? LOBBY_TIER_META.recent_save
      : LOBBY_TIER_META.installed_copy;
  }
  return card?.planned ? LOBBY_TIER_META.planned : LOBBY_TIER_META.previewable;
}

export function resolveCardCoverUrl(card, selectedCharacterIndex = null) {
  if (!card || typeof card !== 'object') return '';
  let raw = '';
  const copies = Array.isArray(card.installedCopies) ? card.installedCopies : [];
  if (selectedCharacterIndex !== null && selectedCharacterIndex !== undefined && copies.length > 0) {
    const matched = copies.find((c) => String(c?.characterIndex) === String(selectedCharacterIndex));
    if (matched?.avatar) raw = String(matched.avatar).trim();
  }
  if (!raw && card.avatar) {
    raw = String(card.avatar).trim();
  }
  if (!raw || /^(?:javascript|vbscript|file):/i.test(raw)) return '';
  if (/^(?:https?:\/\/|data:image\/|blob:|\/)/i.test(raw)) return raw;
  return `/characters/${encodeURIComponent(raw)}`;
}

export function volumeArt(card) {
  const index = volumes.findIndex(([id]) => id === card.cardId);
  const tier = resolveLobbyTier(card);
  if (index < 0) return { name: card.title, line: card.intro, label: '外卷', tile: 2, tier };
  const [, tile, name, line] = volumes[index];
  return { name, line, label: '第' + numerals[index] + '卷', tile, tier };
}

const paths = {
  story: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  people: 'M5 20c0-8 14-8 14 0M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  map: 'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15',
  phone: 'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M10 18h4',
  more: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6m-3-3h6',
  chat: 'M5 17C-2 10 4 3 12 3s11 5 9 11c-2 5-8 6-12 5l-5 2zM8 10h8m-8 4h5',
  moments: 'M2 16l6-8 8 10m-3-4 4-5 5 7M3 20q4-1 9 0t9 0M16 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  wallet: 'M21 9V7H6a2 2 0 0 1 0-4h12v4M4 5v13q0 2 2 2h15v-5m0 0h-5a2 2 0 0 1 0-5h5z',
  album: 'M3 4h18v16H3zM3 17l6-6 6 6 3-3 3 3M17 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  memo: 'M19 13v8H4V4h9M9 13 19 3l2 2-10 10-3 1z',
  wind: 'M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h9a2 2 0 1 1-2 2',
  journal: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 0-3 3V4zm0 13a3 3 0 0 1 3-3h11',
  lobby: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1z',
  exit: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3',
  settings: 'M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
};
export function inkIcon(id, fallback) {
  const key = id === 'atlas' ? 'map' : ['contacts', 'actors'].includes(id) ? 'people' : id;
  const d = Object.hasOwn(paths, key) && paths[key];
  if (!d || !document.createElementNS) return document.createTextNode(fallback || '◇');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: 22, height: 22, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.55, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'aria-hidden': true })) svg.setAttribute(key, String(value));
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  svg.appendChild(path);
  return svg;
}
