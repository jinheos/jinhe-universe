import { estimateTokens } from './lobby_card_manager.js';

export const COPY_MODULES = [
  { id:'quests', label:'任务簿', start:'接取', end:'完成', states:['进行中','已完成'], content:'只有玩家明确接受任务时才在正文末尾另起一行写【任务簿·接取】任务名。完成后写【任务簿·完成】同一任务名。不得代玩家接取，不得修改资产。' },
  { id:'promises', label:'约定簿', start:'约定', end:'兑现', states:['待兑现','已兑现'],
    content:'只在玩家明确同意约定时，另起一行写【约定簿·约定】对象与事项。剧情实际履约后写【约定簿·兑现】相同对象与事项。不替玩家答应，不自行扣款。' },
  { id:'places', label:'足迹簿', start:'到达', end:'离开', states:['已到达','已离开'],
    content:'只在玩家确已抵达地点后，另起一行写【足迹簿·到达】地点名。实际离开后写【足迹簿·离开】相同地点名。计划或传闻不记，不替玩家移动。' },
];

export function describeModules(ids = ['quests']) {
  const chosen = COPY_MODULES.filter(m => Array.isArray(ids) && ids.includes(m.id));
  if (!chosen.length || chosen.length !== ids.length) throw Error('请选择有效的记录簿');
  const content = chosen.map(m => m.content).join('\n');
  return { modules: chosen.map(m => m.id), titleText: chosen.map(m => m.label).join('、'), content, tokens: estimateTokens(content) };
}

// 只重放当前回答的独立标记行。标签块和代码块中的示范不记为玩家行动。
export function moduleRecords(messages = [], id = 'quests') {
  const spec = COPY_MODULES.find(m => m.id === id);
  if (!spec) return [];
  const rows = new Map();
  for (const [floor, m] of messages.entries()) {
    if (!m || m.is_user || m.is_system || m.is_hidden || m.extra?.is_hidden) continue;
    const body = String(m.mes || '').replace(/(```|~~~)[\s\S]*?(?:\1|$)/g, '')
      .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
      .replace(/<([\w:.-]+)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '');
    for (const hit of body.matchAll(/^【([^·】]+)·([^】\r\n]+)】([^<>\n\r]{1,72})$/gm)) {
      const title = hit[3].trim();
      if (hit[1] !== spec.label || !title) continue;
      const done = hit[2] === spec.end;
      if (done ? !rows.has(title) : hit[2] !== spec.start) continue;
      rows.set(title, {title, done, floor:floor+1});
    }
  }
  return [...rows.values()];
}
