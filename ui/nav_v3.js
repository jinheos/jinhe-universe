/**
 * 金河宇宙 OS · v3.0.1 顶部 5 主入口导航映射
 * （世界启动器[首页] / 此刻与听风 / 万世留痕 / 万世舆图 / 工具与设置）
 *
 * 设计原则：
 * 1. 打开插件默认直达「世界启动器」首页，一眼看到金河卡带、当前会话、平行时空与跨卡宇宙；
 * 2. 顶部一级主导航 + 轻量二级子导航（仅子项 >= 2 时显示），消除底部导航与顶部子栏上下割裂感；
 * 3. 对全部既有页签 ID（overview / wanxiang / tingfeng / stones / journal / scroll / atlas / chronicle / media / workshop / settings / doctor / pawnshop）保持 100% 向后兼容。
 */

export const hints = {
  overview:'开始故事、继续旧档，或管理不同结局和跨时代传承。下方三个栏目各管一件事。',
  launcher:'开启新档后，直接进入角色卡的开场。继续旧档会保留原有进度。',
  timelines:'同一张卡的不同走向。可给分支起名或收起暂时不玩的路线，封存不会删除酒馆聊天。',
  universes:'把不同卡的指定存档编入同一宇宙。只共享允许流传的历史，不合并人物私事或账本。',
  wanxiang:'查看此刻在场的人。点细察看人物档案，私访另聊，不推进主线。',
  tingfeng:'从本局公开事件中挑选话题。记忆来源可在这里切换，传闻不会改写事实。',
  stones:'选择后世可以认领的公开历史。选择原初金河就不继承外来历史。',
  annals:'封存本局八大史志（含《浮生录》），在后世推演时代定史并生成蓝绿灯世界书。',
  journal:'收藏想记住的原话、图片和约定。手账不会自动变成公开历史。',
  scroll:'回看本局成就与重要经历，可以保存长卷。',
  atlas:'按地点看历史和今昔变化，查一处地标经历过什么。',
  chronicle:'管理本局记事、摘要和文房副手。副手可以润色听风和细察，使用模型可能产生费用。',
  media:'管理人物立绘和场景图片，也可设置生图方式。',
  workshop:'管理自定义内容包，先检查适用范围再启用。',
  settings:'选择记忆方式、调整玩法偏好和其他插件协作选项。',
  doctor:'检查识别、记忆和性能问题。排查故障时可复制诊断报告。',
  pawnshop:'此处只展示当前卡开启的专属剧情。'
};

export const PRIMARY_NAV_V3 = Object.freeze([
  {
    id: 'home',
    label: '世界启动器',
    shortLabel: '启动器',
    icon: '启',
    defaultTab: 'overview',
    subTabs: [
      { id: 'overview', label: '世界启动器' },
    ],
  },
  {
    id: 'now',
    label: '此刻与听风',
    shortLabel: '此刻',
    icon: '刻',
    defaultTab: 'wanxiang',
    subTabs: [
      { id: 'wanxiang', label: '此刻状态栏' },
      { id: 'media', label: '人物与立绘' },
      { id: 'tingfeng', label: '世间听风' },
      { id: 'pawnshop', label: '本卡剧情', feature: 'pawnshop' },
    ],
  },
  {
    id: 'archive',
    label: '万世留痕',
    shortLabel: '留痕',
    icon: '痕',
    defaultTab: 'stones',
    subTabs: [
      { id: 'chronicle', label: '本局记忆（太史令）' },
      { id: 'annals', label: '万世史志' },
      { id: 'stones', label: '石碑与胶囊' },
      { id: 'journal', label: '随身手账' },
      { id: 'scroll', label: '成就与列传' },
    ],
  },
  {
    id: 'world',
    label: '万世舆图',
    shortLabel: '舆图',
    icon: '图',
    defaultTab: 'atlas',
    subTabs: [
      { id: 'atlas', label: '万世舆图' },
    ],
  },
  {
    id: 'more',
    label: '工具与设置',
    shortLabel: '工具',
    icon: '工',
    defaultTab: 'settings',
    subTabs: [
      { id: 'settings', label: '通用设置' },
      { id: 'workshop', label: '创意工坊' },
      { id: 'doctor', label: '诊断与维修' },
    ],
  },
]);

export function resolvePrimaryForTab(tabId) {
  const id = String(tabId || '').trim();
  if (id === 'wind') {
    return PRIMARY_NAV_V3.find((g) => g.id === 'now') || PRIMARY_NAV_V3[0];
  }
  if (id === 'heritage') {
    return PRIMARY_NAV_V3.find((g) => g.id === 'archive') || PRIMARY_NAV_V3[0];
  }
  for (const group of PRIMARY_NAV_V3) {
    if (group.id === id) return group;
    if (group.subTabs.some((s) => s.id === id)) return group;
  }
  return PRIMARY_NAV_V3[0];
}

export function resolveVisibleSubTabs(primaryId, capabilities = []) {
  const group = PRIMARY_NAV_V3.find((g) => g.id === primaryId) || PRIMARY_NAV_V3[0];
  return group.subTabs.filter((s) => !s.feature || capabilities.includes(s.feature));
}

export function normalizeActiveTabV3(tabId, capabilities = []) {
  const raw = String(tabId || '').trim();
  if (!raw) return 'overview';
  if (raw === 'wind') return 'tingfeng';
  if (raw === 'heritage') return 'stones';
  const directGroup = PRIMARY_NAV_V3.find((g) => g.id === raw);
  if (directGroup) return directGroup.defaultTab;
  const owner = resolvePrimaryForTab(raw);
  const visible = resolveVisibleSubTabs(owner.id, capabilities);
  if (visible.some((s) => s.id === raw)) return raw;
  return visible[0]?.id || 'overview';
}
