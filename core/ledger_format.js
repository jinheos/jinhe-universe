/**
 * 金河宇宙 OS · 账本币制模板、定点换算与近期落账摘要（轻量模块）
 * 从 core/ledger_engine.js 剥离，避免首屏加载整套 46 KiB 账本状态机。
 */

import { sanitizeLoreText } from './protocol_v1.js';

export const CURRENCY_TEMPLATES = {
  ancient_wen: { id: 'ancient_wen', majorName: '两', minorName: '文', ratio: 1000 },
  modern_fen: { id: 'modern_fen', majorName: '元', minorName: '分', ratio: 100 },
  wasteland_order: { id: 'wasteland_order', majorName: '秩序点', minorName: '秩序点', ratio: 1 },
  xianxia_stone: { id: 'xianxia_stone', majorName: '灵石', minorName: '碎灵', ratio: 100 },
};

export function formatMinorAmount(minor, currencyId = 'ancient_wen') {
  const tpl = CURRENCY_TEMPLATES[currencyId] || CURRENCY_TEMPLATES.ancient_wen;
  const val = Math.round(Number(minor) || 0);
  if (tpl.ratio <= 1) return `${val} ${tpl.majorName}`;
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val);
  const major = Math.floor(abs / tpl.ratio);
  const rem = abs % tpl.ratio;
  if (rem === 0) return `${sign}${major} ${tpl.majorName}`;
  return `${sign}${major} ${tpl.majorName} ${rem} ${tpl.minorName}`;
}

/**
 * 金额定点适配：将主单位（如元/两）按币制严格十进制定点换算为最小整数单位（如分/文）
 * 仅在适配边界转换一次；拒绝空值、负数、无穷值、非数字、超精度与超安全整数范围。
 */
export function parseMajorAmountToMinor(rawMajor, currencyId = 'modern_fen') {
  const tpl = CURRENCY_TEMPLATES[currencyId];
  if (!tpl) {
    return { ok: false, error: { code: 'UNKNOWN_CURRENCY', message: `未知币制：${currencyId}` } };
  }
  if (rawMajor === null || rawMajor === undefined || rawMajor === '' || typeof rawMajor === 'boolean') {
    return { ok: false, error: { code: 'INVALID_AMOUNT', message: '金额不能为空' } };
  }
  if (typeof rawMajor === 'number' && (!Number.isFinite(rawMajor) || rawMajor < 0)) {
    return { ok: false, error: { code: 'INVALID_AMOUNT', message: '金额必须为非负有限数' } };
  }
  const str = String(rawMajor).trim();
  if (!/^\d+(?:\.\d+)?$/.test(str)) {
    return { ok: false, error: { code: 'INVALID_AMOUNT', message: `金额格式无效：${str}` } };
  }
  const maxDecimals = Math.round(Math.log10(tpl.ratio));
  const [intPart, fracPart = ''] = str.split('.');
  if (fracPart.length > maxDecimals) {
    return {
      ok: false,
      error: {
        code: 'PRECISION_EXCEEDED',
        message: `金额小数位数超出 ${tpl.id} 精度上限（最多 ${maxDecimals} 位）`,
      },
    };
  }
  const paddedFrac = fracPart.padEnd(maxDecimals, '0');
  const combined = BigInt(intPart) * BigInt(tpl.ratio) + (paddedFrac ? BigInt(paddedFrac) : 0n);
  if (combined > BigInt(Number.MAX_SAFE_INTEGER)) {
    return { ok: false, error: { code: 'AMOUNT_OUT_OF_RANGE', message: '金额超出安全整数范围' } };
  }
  return { ok: true, amountMinor: Number(combined), currencyId: tpl.id };
}

/**
 * OS 6.2 防重复扣款摘要：提取近期已落账的交易，供随身机与主剧情上下文注入共用。
 * 提示主模型以下款项已通过确定性账本完成扣款或入账，主剧情叙事只需自然承接，切勿重复扣款。
 */
export function getRecentLedgerSummary(
  ledger,
  { limit = 6, sinceTs = 0, excludeReversed = true } = {},
) {
  if (!ledger || typeof ledger !== 'object' || !Array.isArray(ledger.journal)) {
    return { items: [], promptBlock: '', count: 0 };
  }
  const maxItems = Math.max(1, Math.min(20, Number(limit) || 6));
  const currencyId = ledger.currencyId || 'modern_fen';
  const reversed = ledger.reversedActionIds && typeof ledger.reversedActionIds === 'object'
    ? ledger.reversedActionIds
    : {};
  const minTs = Number(sinceTs) || 0;

  const filtered = [];
  for (let i = ledger.journal.length - 1; i >= 0; i -= 1) {
    const entry = ledger.journal[i];
    if (!entry || typeof entry !== 'object') continue;
    if (entry.kind === 'reverse' || entry.kind === 'reversal') continue;
    if (excludeReversed && entry.actionId && reversed[entry.actionId]) continue;
    if (minTs > 0 && Number(entry.ts || 0) < minTs) continue;
    const amtText = formatMinorAmount(entry.amountMinor || 0, currencyId);
    filtered.push({
      actionId: String(entry.actionId || ''),
      kind: String(entry.kind || ''),
      amountMinor: Number(entry.amountMinor) || 0,
      amountText: amtText,
      payerId: entry.payerId || null,
      payeeId: entry.payeeId || null,
      memo: sanitizeLoreText(entry.memo || entry.kind || '记账', 60),
      ts: Number(entry.ts) || 0,
    });
    if (filtered.length >= maxItems) break;
  }

  if (filtered.length === 0) {
    return { items: [], promptBlock: '', count: 0 };
  }

  const lines = filtered.map((it) => {
    const dir = it.kind === 'income' ? '+' : it.kind === 'expense' ? '-' : '';
    const note = it.memo ? `（${it.memo}）` : '';
    return `- [${it.actionId}] ${dir}${it.amountText}${note}`;
  });
  const promptBlock = [
    '【已落账交易防重扣提示】以下款项已在金河账本/随身机完成确定性结算，主剧情只需自然提及结果，严禁重复扣款：',
    ...lines,
  ].join('\n');

  return {
    items: filtered,
    promptBlock,
    count: filtered.length,
  };
}
