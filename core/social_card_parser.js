/**
 * 金河宇宙 OS 7.0 · 现代社交与媒介卡片懒加载解析内核（S2.5）
 *
 * 授权复用自 changkaishe-hue/sillytavern-social-renderer（v3.1.2）语法与 30 平台体系，
 * 保留原始项目署名；采用纯 ESM 零依赖重写，支持单次解析双消费（正文卡片 + S3.1 随身机），
 * 并接入乱红防剧透门控（luanhong_gate）与纯展示红包/转账隔离。
 */

import { evaluateLuanhongVisibility, scrubLuanhongLeak } from './luanhong_gate.js';

export const SOCIAL_PARSER_ATTRIBUTION = Object.freeze({
  source: 'changkaishe-hue/sillytavern-social-renderer',
  url: 'https://github.com/changkaishe-hue/sillytavern-social-renderer',
  baseVersion: '3.1.2',
});

export const SOCIAL_PLATFORMS = Object.freeze([
  // 1. 即时通讯（5）
  { id: 'qq', category: 'im', label: 'QQ', aliases: ['QQ聊天', 'QQ', 'QQ群', 'QQ私聊'] },
  { id: 'wechat', category: 'im', label: '微信', aliases: ['微信', '微信聊天', '微信群', '微信私聊', 'WeChat'] },
  { id: 'line', category: 'im', label: 'LINE', aliases: ['LINE', 'LINE聊天', 'LINE群', '连我'] },
  { id: 'sms', category: 'im', label: '短信', aliases: ['短信', '手机短信', 'iMessage', 'SMS'] },
  { id: 'email', category: 'im', label: '邮件', aliases: ['邮件', '邮箱', 'Email'] },
  // 2. 社区贴子（4）
  { id: 'tieba', category: 'community', label: '百度贴吧', aliases: ['百度贴吧', '贴吧', 'tieba'] },
  { id: 'forum', category: 'community', label: '论坛', aliases: ['论坛', 'NGA', '校园墙', '表白墙', '匿名版', 'BBS'] },
  { id: 'zhihu', category: 'community', label: '知乎', aliases: ['知乎', 'zhihu'] },
  { id: 'douban', category: 'community', label: '豆瓣小组', aliases: ['豆瓣', '豆瓣小组', 'douban'] },
  // 3. 社交动态（5）
  { id: 'moments', category: 'feed', label: '朋友圈', aliases: ['朋友圈', '微信朋友圈', 'moments'] },
  { id: 'weibo', category: 'feed', label: '微博', aliases: ['微博', '新浪微博', 'weibo'] },
  { id: 'hotsearch', category: 'feed', label: '热搜榜', aliases: ['热搜', '热搜榜', '微博热搜'] },
  { id: 'x', category: 'feed', label: 'X', aliases: ['X', '推特', 'Twitter'] },
  { id: 'xhs', category: 'feed', label: '小红书', aliases: ['小红书', 'RED', 'xiaohongshu'] },
  // 4. 视频 / 直播 / 音乐（6）
  { id: 'douyin', category: 'media', label: '抖音', aliases: ['抖音', '短视频', 'TikTok', 'douyin'] },
  { id: 'bilibili', category: 'media', label: 'B站', aliases: ['B站', '哔哩哔哩', 'bilibili'] },
  { id: 'youtube', category: 'media', label: 'YouTube', aliases: ['YouTube', 'YT', '油管'] },
  { id: 'live', category: 'media', label: '直播间', aliases: ['直播', '直播间', '弹幕直播'] },
  { id: 'pornhub', category: 'media', label: '视频站', aliases: ['Pornhub', 'PH', 'P站视频'] },
  { id: 'music', category: 'media', label: '网易云音乐', aliases: ['网易云', '网易云音乐', '音乐', '歌曲'] },
  // 5. 创作者订阅（4）
  { id: 'pixiv', category: 'creator', label: 'Pixiv', aliases: ['Pixiv', 'P站', 'P站插画'] },
  { id: 'fanbox', category: 'creator', label: 'Fanbox', aliases: ['Fanbox', 'Pixiv Fanbox'] },
  { id: 'fantia', category: 'creator', label: 'Fantia', aliases: ['Fantia', 'ファンティア'] },
  { id: 'onlyfans', category: 'creator', label: 'OnlyFans', aliases: ['OnlyFans', 'OF'] },
  // 6. 电商 / 资讯 / 评分（6）
  { id: 'taobao', category: 'commerce', label: '淘宝', aliases: ['淘宝', '天猫', 'taobao'] },
  { id: 'xianyu', category: 'commerce', label: '闲鱼', aliases: ['闲鱼', '二手', '商品卡'] },
  { id: 'order', category: 'commerce', label: '订单账单', aliases: ['外卖', '订单', '支付', '账单'] },
  { id: 'news', category: 'commerce', label: '新闻快讯', aliases: ['新闻', '快讯', '公告'] },
  { id: 'police', category: 'commerce', label: '警情通报', aliases: ['警情通报', '通告'] },
  { id: 'douban_media', category: 'commerce', label: '豆瓣评分', aliases: ['豆瓣电影', '豆瓣读书', '豆瓣图书', '豆瓣评分'] },
]);

const PLATFORM_BY_ID = new Map(SOCIAL_PLATFORMS.map((p) => [p.id, p]));

function normalizePlatformKey(rawKey) {
  return String(rawKey ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

// 查找表从平台清单统一派生：id > 显示名 label > 兼容别名 aliases。
const ALIAS_LOOKUP = new Map();
export const PLATFORM_NAME_CONFLICTS = [];

function registerPlatformKey(rawKey, platform, kind) {
  const key = normalizePlatformKey(rawKey);
  if (!key) return;
  const prev = ALIAS_LOOKUP.get(key);
  if (prev && prev.id !== platform.id) {
    PLATFORM_NAME_CONFLICTS.push({ key, kind, platformId: platform.id, keptId: prev.id });
    return;
  }
  ALIAS_LOOKUP.set(key, platform);
}

for (const platform of SOCIAL_PLATFORMS) registerPlatformKey(platform.id, platform, 'id');
for (const platform of SOCIAL_PLATFORMS) registerPlatformKey(platform.label, platform, 'label');
for (const platform of SOCIAL_PLATFORMS) {
  for (const alias of platform.aliases) registerPlatformKey(alias, platform, 'alias');
}

export function resolvePlatformMeta(rawName) {
  const key = normalizePlatformKey(rawName);
  if (!key) return null;
  return ALIAS_LOOKUP.get(key) || null;
}

export function getPlatformById(id) {
  return PLATFORM_BY_ID.get(String(id || '').trim().toLowerCase()) || null;
}

const HEADER_LINE_RE = /^\s*[\[【]\s*([^\]】]+?)\s*[\]】]\s*$/;
const XML_OPEN_RE = /^\s*<([^/\s<>][^<>]*?)>\s*$/;
const XML_CLOSE_RE = /^\s*<\/([^/\s<>][^<>]*?)>\s*$/;
const STATS_LINE_RE = /^\s*\{([^}]+)\}\s*$/;
const DIVIDER_LINE_RE = /^\s*(?:---|———)\s*$/;
const HEART_LIKE_LINE_RE = /^\s*[♡♥❤]\s*(.+)$/;
const SELF_MARKER_RE = /(?:（我）|\(我\))/;
const TRAILING_LIKE_RE = /\s*(?:[｜|]\s*)?(?:👍|♥|❤|赞)\s*(\d+(?:\.\d+)?[万kKmM]?)\s*$/;
const INLINE_TOKEN_RE = /[\[【](图片|视频|语音|红包|转账|文件|位置|弹幕|章节|折叠|解锁|锁定|时间|系统|表情包|链接)\s*[：:]\s*([^\]】]*?)[\]】]/g;

const TOKEN_KIND_MAP = Object.freeze({
  图片: 'image',
  视频: 'video',
  语音: 'voice',
  红包: 'redpacket',
  转账: 'transfer',
  文件: 'file',
  位置: 'location',
  弹幕: 'danmaku',
  章节: 'chapter',
  折叠: 'fold',
  解锁: 'unlock',
  锁定: 'lock',
  时间: 'time',
  系统: 'system',
  表情包: 'sticker',
  链接: 'link',
});

const DECORATIVE_PAYMENT_KINDS = new Set(['redpacket', 'transfer']);

function safeScrub(text, visibility) {
  return scrubLuanhongLeak(String(text ?? ''), visibility);
}

function parseXmlTitleLine(line) {
  const m = HEADER_LINE_RE.exec(String(line || ''));
  if (!m) return null;
  const inner = m[1].trim();
  if (!inner) return null;
  // 若是行内富组件标记（如 [时间：22:35] / [图片：...]），不算标题行
  if (/^(?:图片|视频|语音|红包|转账|文件|位置|弹幕|章节|折叠|解锁|锁定|时间|系统|表情包|链接)\s*[：:]/.test(inner)) {
    return null;
  }
  const parts = inner.split(/\s*[｜|]\s*/).map((s) => s.trim()).filter(Boolean);
  return {
    title: parts[0] || inner,
    subtitle: parts.slice(1).join(' · '),
  };
}

function parseHeaderLine(line) {
  const m = HEADER_LINE_RE.exec(String(line || ''));
  if (!m) return null;
  const inner = m[1].trim();
  if (!inner) return null;
  // 普通方括号正文（无平台分隔符，如 `[X]` / `[今天安排]`）不当作社交媒体卡片头。
  if (!/[｜|：:\-—]/.test(inner)) return null;

  // 分隔符优先级：｜ / | / ： / : / - / —
  const parts = inner.split(/\s*[｜|]\s*/).map((s) => s.trim()).filter(Boolean);
  let platform = resolvePlatformMeta(parts[0]);
  let title = '';
  let subtitle = '';

  if (platform) {
    title = parts[1] || '';
    subtitle = parts.slice(2).join(' · ');
    return { platform, title, subtitle, rawHeader: inner };
  }

  // 兼容 `[微信：班级群]` 或 `[小红书 - 穿搭分享]`
  const colonMatch = inner.match(/^([^：:\-—]+?)\s*[：:\-—]\s*(.+)$/);
  if (colonMatch) {
    platform = resolvePlatformMeta(colonMatch[1]);
    if (platform) {
      title = colonMatch[2].trim();
      subtitle = parts.slice(1).join(' · ');
      return { platform, title, subtitle, rawHeader: inner };
    }
  }

  return null;
}

export function parseInlineTokens(text, visibility = null) {
  const scrubbed = safeScrub(text, visibility);
  const tokens = [];
  let plainParts = [];
  let lastIndex = 0;

  INLINE_TOKEN_RE.lastIndex = 0;
  let match = INLINE_TOKEN_RE.exec(scrubbed);
  while (match) {
    if (match.index > lastIndex) {
      plainParts.push(scrubbed.slice(lastIndex, match.index));
    }
    const rawKind = match[1];
    const kind = TOKEN_KIND_MAP[rawKind] || 'badge';
    const rawPayload = String(match[2] || '').trim();
    const segments = rawPayload.split(/\s*[｜|]\s*/).map((s) => s.trim()).filter(Boolean);
    const isDecorativePayment = DECORATIVE_PAYMENT_KINDS.has(kind);

    tokens.push({
      kind,
      rawKind,
      label: segments[0] || rawPayload || rawKind,
      extra: segments.slice(1).join(' · '),
      raw: match[0],
      decorativeOnly: isDecorativePayment,
      ledgerMutationAllowed: false,
    });

    lastIndex = match.index + match[0].length;
    match = INLINE_TOKEN_RE.exec(scrubbed);
  }

  if (lastIndex < scrubbed.length) {
    plainParts.push(scrubbed.slice(lastIndex));
  }

  return {
    plainText: plainParts.join('').trim(),
    tokens,
  };
}

function parseStatsLine(line, visibility) {
  const m = STATS_LINE_RE.exec(String(line || ''));
  if (!m) return null;
  const pairs = m[1]
    .split(/\s*[｜|]\s*/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const idx = item.search(/[：:]/);
      if (idx < 0) {
        return { key: '', value: safeScrub(item, visibility) };
      }
      return {
        key: safeScrub(item.slice(0, idx).trim(), visibility),
        value: safeScrub(item.slice(idx + 1).trim(), visibility),
      };
    });
  return pairs.length > 0 ? pairs : null;
}

function parseEntryLine(rawLine, visibility) {
  const trimmed = String(rawLine || '').trim();
  if (!trimmed) return null;

  if (DIVIDER_LINE_RE.test(trimmed)) {
    return { type: 'divider' };
  }

  const heartMatch = HEART_LIKE_LINE_RE.exec(trimmed);
  if (heartMatch) {
    return {
      type: 'stats',
      stats: [{ key: '♡', value: safeScrub(heartMatch[1].trim(), visibility) }],
    };
  }

  const stats = parseStatsLine(trimmed, visibility);
  if (stats) {
    return { type: 'stats', stats };
  }

  let replyLevel = 0;
  let bodyLine = trimmed;
  if (bodyLine.startsWith('++')) {
    replyLevel = 2;
    bodyLine = bodyLine.slice(2).trim();
  } else if (bodyLine.startsWith('+')) {
    replyLevel = 1;
    bodyLine = bodyLine.slice(1).trim();
  }

  let likeCount = null;
  const likeMatch = bodyLine.match(TRAILING_LIKE_RE);
  if (likeMatch) {
    likeCount = likeMatch[1];
    bodyLine = bodyLine.slice(0, likeMatch.index).trim();
  }

  // 解析 `发言人：内容`（但跳过以 `[图片：` 等内联标记开头的整行）
  let sender = '';
  let isSelf = false;
  let contentPart = bodyLine;

  if (!bodyLine.startsWith('[') && !bodyLine.startsWith('【')) {
    const colonIdx = bodyLine.search(/[：:]/);
    if (colonIdx > 0 && colonIdx <= 36) {
      const candidateSender = bodyLine.slice(0, colonIdx).trim();
      const afterColon = bodyLine.slice(colonIdx + 1).trim();
      if (candidateSender && !/^https?$/i.test(candidateSender)) {
        isSelf = SELF_MARKER_RE.test(candidateSender);
        sender = safeScrub(candidateSender.replace(SELF_MARKER_RE, '').trim(), visibility);
        if (!sender && isSelf) sender = '我';
        contentPart = afterColon;
      }
    }
  }

  const { plainText, tokens } = parseInlineTokens(contentPart, visibility);

  return {
    type: 'entry',
    replyLevel,
    sender,
    isSelf,
    text: plainText,
    tokens,
    likeCount,
  };
}

/**
 * 解析文本中的全部现代社交与媒介卡片块。
 * 单次解析，双端消费：同时返回 `blocks`（供正文纯 DOM 卡片渲染）和 `phoneItems`（供 S3.1 随身机消费）。
 */
export function parseSocialCardBlocks(rawText, options = {}) {
  const sourceText = String(rawText || '');
  const visibility = options.luanhongVisibility
    || evaluateLuanhongVisibility(options.luanhong || {
      cardId: options.cardId || '',
      campusStage: options.campusStage ?? 0,
      explicitlyUnlocked: Boolean(options.explicitlyUnlocked),
    });

  const lines = sourceText.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let current = null;
  let blankStreak = 0;

  const finalizeCurrent = () => {
    if (!current) return;
    if (current.entries.length > 0 || current.metaStats.length > 0 || current.title) {
      delete current._xmlTag;
      delete current._hasCustomTitle;
      blocks.push(current);
    }
    current = null;
    blankStreak = 0;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // 1. 若当前正处于 `<平台>...</平台>` 世界书闭合标签块内
    if (current && current._xmlTag) {
      const closeM = XML_CLOSE_RE.exec(line);
      if (closeM) {
        const closeTag = closeM[1].trim().toLowerCase();
        const closePlat = resolvePlatformMeta(closeTag);
        if (closeTag === current._xmlTag || (closePlat && closePlat.id === current.platformId)) {
          current.endLine = i;
          current.rawLines.push(line);
          finalizeCurrent();
          continue;
        }
      }
      if (!line.trim()) {
        current.rawLines.push(line);
        continue;
      }
      // 闭合块首行 `[群名]` 或 `[联系人 | 状态]` 自动提取为卡片标题/副标题
      if (!current._hasCustomTitle && current.entries.length === 0 && current.metaStats.length === 0) {
        const titleInfo = parseXmlTitleLine(line);
        if (titleInfo) {
          current.title = safeScrub(titleInfo.title, visibility);
          current.subtitle = safeScrub(titleInfo.subtitle, visibility);
          current._hasCustomTitle = true;
          current.endLine = i;
          current.rawLines.push(line);
          continue;
        }
      }
      const parsed = parseEntryLine(line, visibility);
      if (!parsed) continue;
      current.endLine = i;
      current.rawLines.push(line);
      if (parsed.type === 'stats') {
        current.metaStats.push(...parsed.stats);
      } else {
        current.entries.push(parsed);
      }
      continue;
    }

    // 2. 检测 `<平台>` 世界书闭合标签起点（与 data/dlc_modern_social_media.json 100% 对齐）
    const xmlOpenM = XML_OPEN_RE.exec(line);
    if (xmlOpenM) {
      const rawTag = xmlOpenM[1].trim();
      const xmlPlatform = resolvePlatformMeta(rawTag);
      if (xmlPlatform) {
        // 向前确认存在对应闭合标签，避免误吞未闭合的孤立标签
        const openLower = rawTag.toLowerCase();
        let hasClose = false;
        for (let j = i + 1; j < lines.length; j += 1) {
          const cm = XML_CLOSE_RE.exec(lines[j]);
          if (cm) {
            const cTag = cm[1].trim().toLowerCase();
            const cPlat = resolvePlatformMeta(cTag);
            if (cTag === openLower || (cPlat && cPlat.id === xmlPlatform.id)) {
              hasClose = true;
              break;
            }
          }
        }
        if (hasClose) {
          finalizeCurrent();
          current = {
            id: `sc_${blocks.length + 1}_${xmlPlatform.id}`,
            platformId: xmlPlatform.id,
            platformLabel: xmlPlatform.label,
            category: xmlPlatform.category,
            title: safeScrub(xmlPlatform.label, visibility),
            subtitle: '',
            entries: [],
            metaStats: [],
            startLine: i,
            endLine: i,
            rawLines: [line],
            _xmlTag: openLower,
            _hasCustomTitle: false,
          };
          blankStreak = 0;
          continue;
        }
      }
    }

    // 3. 检测 `[平台 | 标题]` 方括号卡片头（向下兼容 S2.5 / U2 写法）
    const header = parseHeaderLine(line);
    if (header) {
      finalizeCurrent();
      current = {
        id: `sc_${blocks.length + 1}_${header.platform.id}`,
        platformId: header.platform.id,
        platformLabel: header.platform.label,
        category: header.platform.category,
        title: safeScrub(header.title || header.platform.label, visibility),
        subtitle: safeScrub(header.subtitle || '', visibility),
        entries: [],
        metaStats: [],
        startLine: i,
        endLine: i,
        rawLines: [line],
        _xmlTag: null,
        _hasCustomTitle: true,
      };
      blankStreak = 0;
      continue;
    }

    if (!current) continue;

    // 遇到单行旧式 XML 通讯块或协议标签时立即结束当前方括号社交卡片（多行世界书 <平台> 块已在上方步骤 2 处理）
    if (/^\s*<(?:微信群|微信私聊|微信|短信|私信|飞鸽|电报|JinheProposal|JinheEnvelope|JinheEdict|JH)[\s>]/i.test(line)) {
      finalizeCurrent();
      continue;
    }

    if (!line.trim()) {
      blankStreak += 1;
      // 连续两个空行结束当前卡片，避免吞掉后续正文叙述
      if (blankStreak >= 2) {
        finalizeCurrent();
      } else {
        current.rawLines.push(line);
      }
      continue;
    }

    blankStreak = 0;
    const parsed = parseEntryLine(line, visibility);
    if (!parsed) continue;
    current.endLine = i;
    current.rawLines.push(line);

    if (parsed.type === 'stats') {
      current.metaStats.push(...parsed.stats);
    } else {
      current.entries.push(parsed);
    }
  }

  finalizeCurrent();

  let messageCount = 0;
  let decorativePaymentCount = 0;
  const phoneItems = [];

  for (const block of blocks) {
    block.rawText = safeScrub(block.rawLines.join('\n').trim(), visibility);
    delete block.rawLines;

    const previewLines = [];
    for (const entry of block.entries) {
      if (entry.type === 'entry') {
        messageCount += 1;
        for (const tok of entry.tokens || []) {
          if (tok.decorativeOnly) decorativePaymentCount += 1;
        }
        const piece = entry.sender
          ? `${entry.isSelf ? '我' : entry.sender}：${entry.text || (entry.tokens[0]?.raw || '')}`
          : (entry.text || (entry.tokens[0]?.raw || ''));
        if (piece) previewLines.push(piece);
      }
    }

    phoneItems.push({
      id: block.id,
      platformId: block.platformId,
      platformLabel: block.platformLabel,
      category: block.category,
      title: block.title,
      subtitle: block.subtitle,
      preview: previewLines.slice(0, 2).join(' / ').slice(0, 120),
      entryCount: block.entries.filter((e) => e.type === 'entry').length,
      metaStats: block.metaStats,
    });
  }

  return {
    ok: true,
    attribution: SOCIAL_PARSER_ATTRIBUTION,
    luanhongVisibility: visibility,
    blocks,
    platforms: [...new Set(blocks.map((b) => b.platformId))],
    phoneItems,
    stats: {
      blockCount: blocks.length,
      messageCount,
      decorativePaymentCount,
    },
  };
}
