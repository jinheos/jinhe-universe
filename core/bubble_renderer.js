/**
 * 金河宇宙 OS · 统一气泡卡解析器与场记微指令（Mini-DSL）引擎
 *
 * 严格边界：
 * 1. 纯文本解析，零 innerHTML、零脚本执行、零直接篡改卡内余额；
 * 2. 绝不干涉《执火者》既有局部正则标签（<JinheDecree> / <JinhePress>），只处理 OS 统一协议标签：
 *    - <JinheProposal ...> : 落印确认卡（须玩家点击落印并经幂等回执校验才生效）
 *    - <JinheEnvelope ...> / <JinheLetter ...> : 未拆火漆信封（拆封前 0 Token）
 *    - <JinheEdict ...> : 统一契书 / 拜帖 / 邸报卡
 *    - <JH>...</JH> : 极简场记微指令（可转为落印草案、记忆线索，并在历史提示词中干净剥离）
 */

import { sanitizeLoreText } from './protocol_v1.js';

const ATTR_RE = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

function parseAttrs(attrString) {
  const out = {};
  if (!attrString) return out;
  ATTR_RE.lastIndex = 0;
  let m;
  while ((m = ATTR_RE.exec(attrString)) !== null) {
    const key = m[1];
    const val = m[2] !== undefined ? m[2] : m[3] || '';
    out[key] = sanitizeLoreText(val, 120);
  }
  return out;
}

function stableFallbackId(prefix, seedText, idx) {
  let h = 2166136261;
  const str = `${prefix}:${idx}:${seedText}`;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${prefix}.${(h >>> 0).toString(36)}`;
}

/**
 * 计算任意字符串的 64 位双通道确定性指纹（用于检测等长编辑与条款核对）
 */
export function computeTextFingerprint(text) {
  const str = String(text ?? '');
  let h1 = 2166136261;
  let h2 = 33554467;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619);
    h2 ^= ch + (i & 255);
    h2 = Math.imul(h2, 2246822519);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function computeProposalFingerprint(prop) {
  if (!prop || typeof prop !== 'object') return '';
  return computeTextFingerprint(
    [
      prop.id || '',
      prop.action || '',
      prop.entityId || '',
      prop.title || '',
      prop.amount || '',
      prop.currency || '',
      prop.terms || '',
      prop.body || '',
    ].join('\x1f'),
  );
}

/**
 * 解析 <JH>...</JH> 极简场记微指令
 * 示例：
 *   PROPOSE: buy_boat(chunshui, 30000, "购置春水号")
 *   REL: npc.role_a(trust+2, hook+"交出私账")
 *   MEM: "初航分红落袋，双方立契合作。"
 */
export function parseMicroDslBlock(rawBody) {
  const proposals = [];
  const relations = [];
  const memories = [];
  const lines = String(rawBody || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  lines.forEach((line, idx) => {
    if (/^PROPOSE\s*:/i.test(line)) {
      const rest = line.replace(/^PROPOSE\s*:/i, '').trim();
      const fnMatch = rest.match(/^([a-zA-Z0-9_.-]+)\s*\((.*)\)$/);
      if (fnMatch) {
        const action = fnMatch[1];
        const args = fnMatch[2]
          .split(',')
          .map((s) => s.trim().replace(/^["'「]|["'」]$/g, ''))
          .filter(Boolean);
        const entityId = args[0] || `item_${idx + 1}`;
        const amount = args[1] && /^\d+$/.test(args[1]) ? Number(args[1]) : null;
        const label = sanitizeLoreText(args[2] || `${action} · ${entityId}`, 60);
        const prop = {
          id: stableFallbackId('prop', `${action}:${entityId}:${amount ?? ''}`, idx),
          action,
          entityId,
          title: label,
          amount: amount !== null ? String(amount) : '',
          currency: amount !== null ? '文' : '',
          terms: sanitizeLoreText(rest, 120),
          body: label,
          fromMicroDsl: true,
        };
        prop.termsFingerprint = computeProposalFingerprint(prop);
        proposals.push(prop);
      }
    } else if (/^REL\s*:/i.test(line)) {
      const rest = line.replace(/^REL\s*:/i, '').trim();
      const m = rest.match(/^([^\s(]+)\s*\((.*)\)$/);
      if (m) {
        relations.push({
          actor: sanitizeLoreText(m[1], 32),
          deltaExpr: sanitizeLoreText(m[2], 100),
        });
      }
    } else if (/^MEM\s*:/i.test(line)) {
      const rest = line
        .replace(/^MEM\s*:/i, '')
        .trim()
        .replace(/^["'「]|["'」]$/g, '');
      const clean = sanitizeLoreText(rest, 160);
      if (clean) memories.push(clean);
    }
  });

  return { proposals, relations, memories };
}

/**
 * 从单条 AI 气泡文本中提取全部 OS 统一气泡卡片
 */
export function parseJinheBubbleCards(rawText) {
  const text = String(rawText || '');
  const proposals = [];
  const envelopes = [];
  const edicts = [];
  const dslBlocks = [];

  // 1. <JinheProposal ...>...</JinheProposal>
  const propRe = /<JinheProposal\b([^>]*)>([\s\S]*?)<\/JinheProposal>/gi;
  let m;
  let idx = 0;
  while ((m = propRe.exec(text)) !== null) {
    const attrs = parseAttrs(m[1]);
    const body = sanitizeLoreText(m[2], 240);
    const prop = {
      id: attrs.id || stableFallbackId('prop', `${attrs.action || ''}:${attrs.title || body}`, idx),
      action: attrs.action || 'confirm_action',
      entityId: attrs.entityId || attrs.target || '',
      title: attrs.title || '待核对契书草案',
      amount: attrs.amount || '',
      currency: attrs.currency || '',
      terms: attrs.terms || '',
      body,
      fromMicroDsl: false,
    };
    prop.termsFingerprint = computeProposalFingerprint(prop);
    proposals.push(prop);
    idx += 1;
  }

  // 2. <JinheEnvelope ...>...</JinheEnvelope> 或 <JinheLetter ...>...</JinheLetter>
  const envRe = /<Jinhe(?:Envelope|Letter)\b([^>]*)>([\s\S]*?)<\/Jinhe(?:Envelope|Letter)>/gi;
  let envIdx = 0;
  while ((m = envRe.exec(text)) !== null) {
    const attrs = parseAttrs(m[1]);
    const body = sanitizeLoreText(m[2], 600);
    envelopes.push({
      id: attrs.id || stableFallbackId('env', `${attrs.from || ''}:${attrs.subject || body}`, envIdx),
      from: attrs.from || '匿名来信人',
      origin: attrs.origin || '金河外埠',
      urgency: attrs.urgency === '急' ? '急' : '常',
      subject: attrs.subject || '火漆密函',
      sealedBody: body, // 为空时表示懒加载信封（0 Token，拆封后填入行动语请 AI 现场写信）
      lazy: body.length === 0,
    });
    envIdx += 1;
  }

  // 3. <JinheEdict ...>...</JinheEdict>
  const edictRe = /<JinheEdict\b([^>]*)>([\s\S]*?)<\/JinheEdict>/gi;
  let edIdx = 0;
  while ((m = edictRe.exec(text)) !== null) {
    const attrs = parseAttrs(m[1]);
    const body = sanitizeLoreText(m[2], 420);
    edicts.push({
      id: attrs.id || stableFallbackId('edict', `${attrs.title || ''}:${body}`, edIdx),
      kind: attrs.kind || '契书',
      seal: attrs.seal || '金河',
      title: attrs.title || '金河文书',
      body,
    });
    edIdx += 1;
  }

  // 4. <JH>...</JH> 场记微指令
  const jhRe = /<JH>([\s\S]*?)<\/JH>/gi;
  while ((m = jhRe.exec(text)) !== null) {
    const parsed = parseMicroDslBlock(m[1]);
    dslBlocks.push(parsed);
    for (const p of parsed.proposals) {
      if (!proposals.some((x) => x.id === p.id)) proposals.push(p);
    }
  }

  return {
    hasCards: proposals.length > 0 || envelopes.length > 0 || edicts.length > 0 || dslBlocks.length > 0,
    proposals,
    envelopes,
    edicts,
    dslBlocks,
  };
}

/**
 * 清理发给模型的历史文本中的 <JH> 与协议控制标签（零代码污染，保护正文）
 */
export function stripJinheMetaBlocks(rawText) {
  return String(rawText || '')
    .replace(/<JH>[\s\S]*?<\/JH>/gi, '')
    .replace(/<JinheProposal\b[^>]*>[\s\S]*?<\/JinheProposal>/gi, '')
    .trim();
}
