/**
 * 金河宇宙 OS · 统一资产与确定性结算核（整数最小单位记账 · 公私分账 · 分支回退 · v4.0 完整交易生命周期）
 *
 * 铁律：
 * 1. 全整数最小单位运算（古代 1 两 = 1000 文、现代 1 元 = 100 分、废土 1 秩序点 = 1 点），杜绝浮点误差；
 * 2. 公账与各人物私产彻底分户，婚姻/合作绝不自动吞并任何一方私产；
 * 3. 每笔扣款/过户携带 actionId 严格幂等防重扣，同号异内容报 ID_REUSE_MISMATCH，余额不足整笔拒绝；
 * 4. 每次提交递增 revision 并支持按 revision 生成不可变快照，配合酒馆删楼/切分支无损回退；
 * 5. 支持 R3.1 完整生命周期：金额定点适配、资产购入/过户/赠与、合同定金与尾款、卡侧补登记对账、借贷与租赁、周期薪酬/分红、有界退款与不可变冲正。
 */

import { sanitizeLoreText } from './protocol_v1.js';

export const CURRENCY_TEMPLATES = {
  ancient_wen: { id: 'ancient_wen', majorName: '两', minorName: '文', ratio: 1000 },
  modern_fen: { id: 'modern_fen', majorName: '元', minorName: '分', ratio: 100 },
  wasteland_order: { id: 'wasteland_order', majorName: '秩序点', minorName: '秩序点', ratio: 1 },
  xianxia_stone: { id: 'xianxia_stone', majorName: '灵石', minorName: '碎灵', ratio: 100 },
};

const NON_CONFIRMED_INTENTS = new Set([
  'inquiry',
  'quote',
  'unpaid_contract',
  'third_party_purchase',
  'unmatured_installment',
  'rumor',
]);

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function ensureExtendedState(ledger) {
  if (!ledger.contracts || typeof ledger.contracts !== 'object') ledger.contracts = {};
  if (!ledger.debts || typeof ledger.debts !== 'object') ledger.debts = {};
  if (!ledger.leases || typeof ledger.leases !== 'object') ledger.leases = {};
  if (!ledger.paidPeriods || typeof ledger.paidPeriods !== 'object') ledger.paidPeriods = {};
  if (!ledger.refundTotals || typeof ledger.refundTotals !== 'object') ledger.refundTotals = {};
  if (!ledger.reversedActionIds || typeof ledger.reversedActionIds !== 'object') ledger.reversedActionIds = {};
  return ledger;
}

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
 * 创建一份新账本（默认公私分离，含初始快照）
 */
export function createLedger({
  worldId,
  branchId = 'b.main',
  currencyId = 'ancient_wen',
  initialAccounts = {},
  initialAssets = [],
} = {}) {
  const accounts = {};
  for (const [accId, acc] of Object.entries(initialAccounts)) {
    accounts[accId] = {
      id: accId,
      ownerId: String(acc.ownerId || 'house'),
      scope: acc.scope === 'private' ? 'private' : 'public',
      label: sanitizeLoreText(acc.label || accId, 28),
      balanceMinor: Math.max(0, Math.round(Number(acc.balanceMinor) || 0)),
    };
  }
  const assets = (initialAssets || []).map((a) => ({
    id: String(a.id),
    name: sanitizeLoreText(a.name || a.id, 32),
    kind: String(a.kind || 'property'),
    source: String(a.source || 'preset'),
    ownerId: String(a.ownerId || 'house'),
    scope: a.scope === 'private' ? 'private' : 'public',
    bookValueMinor: Math.max(0, Math.round(Number(a.bookValueMinor) || 0)),
    sellable: a.sellable !== false,
    notes: sanitizeLoreText(a.notes || '', 80),
  }));

  const state = {
    worldId: String(worldId || 'w.local'),
    branchId: String(branchId || 'b.main'),
    currencyId: CURRENCY_TEMPLATES[currencyId] ? currencyId : 'ancient_wen',
    revision: 1,
    accounts,
    assets,
    contracts: {},
    debts: {},
    leases: {},
    paidPeriods: {},
    refundTotals: {},
    reversedActionIds: {},
    journal: [],
    appliedActionIds: {},
    snapshots: [],
  };
  state.snapshots.push({
    revision: 1,
    accounts: clone(accounts),
    assets: clone(assets),
    contracts: {},
    debts: {},
    leases: {},
    paidPeriods: {},
    refundTotals: {},
    reversedActionIds: {},
    journalLen: 0,
  });
  return state;
}

function normalizeIdOrNull(v) {
  if (v === undefined || v === null || v === '') return null;
  return String(v);
}

function parseSafeNonNegativeInt(raw) {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') {
    return null;
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num) || !Number.isSafeInteger(num) || num < 0) {
    return null;
  }
  return num;
}

function resolveActionAmountMinor(action = {}, currencyId = 'ancient_wen') {
  if (action.amountMinor !== undefined && action.amountMinor !== null) {
    const parsed = parseSafeNonNegativeInt(action.amountMinor);
    if (parsed === null) {
      return { ok: false, error: { code: 'BAD_CODE', message: '记账数额必须为非负安全整数' } };
    }
    return { ok: true, amountMinor: parsed };
  }
  if (action.amountMajor !== undefined && action.amountMajor !== null) {
    return parseMajorAmountToMinor(action.amountMajor, currencyId);
  }
  if (action.kind === 'pay_payroll' || action.kind === 'distribute_dividend') {
    if (Array.isArray(action.recipients) && action.recipients.length > 0) {
      let sum = 0;
      for (const r of action.recipients) {
        const amt = parseSafeNonNegativeInt(r?.amountMinor);
        if (amt === null) return { ok: true, amountMinor: 0 };
        sum += amt;
      }
      return { ok: true, amountMinor: sum };
    }
    return { ok: true, amountMinor: 0 };
  }
  if (action.kind === 'gift_asset' || action.kind === 'reconcile_asset') {
    return { ok: true, amountMinor: 0 };
  }
  return { ok: false, error: { code: 'BAD_CODE', message: '记账数额必须为非负安全整数' } };
}

function extractActionBusinessSummary(action = {}, resolvedAmountMinor = null) {
  const hasAsset = Boolean(action.asset && typeof action.asset === 'object');
  const amt =
    resolvedAmountMinor !== null && resolvedAmountMinor !== undefined
      ? resolvedAmountMinor
      : parseSafeNonNegativeInt(action.amountMinor);
  return {
    kind: String(action.kind || ''),
    amountMinor: amt,
    payerId: normalizeIdOrNull(action.payerId),
    payeeId: normalizeIdOrNull(action.payeeId),
    assetId: hasAsset ? normalizeIdOrNull(action.asset.id) : normalizeIdOrNull(action.assetId),
    assetOwnerId: hasAsset && action.asset.ownerId !== undefined ? normalizeIdOrNull(action.asset.ownerId) : undefined,
    assetScope:
      hasAsset && action.asset.scope !== undefined
        ? action.asset.scope === 'private'
          ? 'private'
          : 'public'
        : undefined,
    contractId: action.contractId !== undefined ? normalizeIdOrNull(action.contractId) : undefined,
    debtId: action.debtId !== undefined ? normalizeIdOrNull(action.debtId) : undefined,
    leaseId: action.leaseId !== undefined ? normalizeIdOrNull(action.leaseId) : undefined,
    periodKey: action.periodKey !== undefined ? normalizeIdOrNull(action.periodKey) : undefined,
    originalActionId: action.originalActionId !== undefined ? normalizeIdOrNull(action.originalActionId) : undefined,
  };
}

function extractReceiptBusinessSummary(receipt = {}) {
  const saved = receipt.businessSummary && typeof receipt.businessSummary === 'object' ? receipt.businessSummary : null;
  return {
    kind: String(saved?.kind ?? receipt.kind ?? ''),
    amountMinor: parseSafeNonNegativeInt(saved?.amountMinor ?? receipt.amountMinor),
    payerId: normalizeIdOrNull(saved?.payerId ?? receipt.payerId),
    payeeId: normalizeIdOrNull(saved?.payeeId ?? receipt.payeeId),
    assetId: normalizeIdOrNull(saved?.assetId ?? receipt.assetId),
    assetOwnerId: saved?.assetOwnerId !== undefined ? normalizeIdOrNull(saved.assetOwnerId) : undefined,
    assetScope: saved?.assetScope !== undefined ? saved.assetScope : undefined,
    contractId: saved?.contractId !== undefined ? normalizeIdOrNull(saved.contractId) : undefined,
    debtId: saved?.debtId !== undefined ? normalizeIdOrNull(saved.debtId) : undefined,
    leaseId: saved?.leaseId !== undefined ? normalizeIdOrNull(saved.leaseId) : undefined,
    periodKey: saved?.periodKey !== undefined ? normalizeIdOrNull(saved.periodKey) : undefined,
    originalActionId: saved?.originalActionId !== undefined ? normalizeIdOrNull(saved.originalActionId) : undefined,
  };
}

function isSameActionBusinessContent(existingSummary, incomingSummary) {
  if (existingSummary.kind !== incomingSummary.kind) return false;
  if (existingSummary.amountMinor !== incomingSummary.amountMinor) return false;
  if (existingSummary.payerId !== incomingSummary.payerId) return false;
  if (existingSummary.payeeId !== incomingSummary.payeeId) return false;
  if (incomingSummary.assetId !== undefined && incomingSummary.assetId !== null && existingSummary.assetId !== incomingSummary.assetId) {
    return false;
  }
  for (const field of ['assetOwnerId', 'assetScope', 'contractId', 'debtId', 'leaseId', 'periodKey', 'originalActionId']) {
    if (
      incomingSummary[field] !== undefined &&
      existingSummary[field] !== undefined &&
      existingSummary[field] !== incomingSummary[field]
    ) {
      return false;
    }
  }
  return true;
}

function registerNewAsset(next, asset, { ownerId, scope, bookValueMinor }) {
  if (!asset || !asset.id) {
    return { ok: false, error: { code: 'BAD_CODE', message: '购置资产缺少 asset.id' } };
  }
  if (asset.buyable === false) {
    return { ok: false, error: { code: 'ASSET_NOT_BUYABLE', message: `资产「${asset.name || asset.id}」不可买断` } };
  }
  if (asset.ambiguous === true) {
    return { ok: false, error: { code: 'AMBIGUOUS_ASSET', message: `存在同名未决资产，请先选定唯一资产编号` } };
  }
  if (next.assets.some((a) => a.id === String(asset.id))) {
    return { ok: false, error: { code: 'ALREADY_APPLIED', message: `资产编号已存在：${asset.id}` } };
  }
  const created = {
    id: String(asset.id),
    name: sanitizeLoreText(asset.name || asset.id, 32),
    kind: String(asset.kind || 'property'),
    source: String(asset.source || 'preset'),
    ownerId: String(asset.ownerId || ownerId),
    scope: asset.scope === 'private' ? 'private' : scope,
    bookValueMinor: Math.max(0, Number(bookValueMinor) || 0),
    sellable: asset.sellable !== false,
    notes: sanitizeLoreText(asset.notes || '', 80),
  };
  next.assets.push(created);
  return { ok: true, asset: created };
}

/**
 * 查询指定业务号的历史回执（只读）
 */
export function lookupLedgerReceipt(ledger, actionId) {
  if (!ledger || typeof ledger !== 'object') return null;
  const aid = String(actionId || '').trim();
  if (!aid) return null;
  return ledger.appliedActionIds?.[aid] ? clone(ledger.appliedActionIds[aid]) : null;
}

/**
 * 确定性提交一笔账目/资产变更
 * 支持：
 * - 基础：expense / income / transfer / acquire_asset
 * - 资产流转：transfer_asset / gift_asset / reconcile_asset
 * - 合同定金尾款：pay_deposit / pay_installment / pay_final
 * - 借贷与租赁：borrow_loan / repay_loan / sign_lease / end_lease
 * - 周期分配与退款：pay_payroll / distribute_dividend / refund
 */
export function commitLedgerAction(ledger, action = {}) {
  if (!ledger || typeof ledger !== 'object') {
    return { ok: false, error: { code: 'BAD_CODE', message: '账本对象无效' } };
  }
  const actionId = String(action.actionId || '').trim();
  if (!actionId) {
    return { ok: false, error: { code: 'BAD_CODE', message: '每笔账目变更必须提供唯一 actionId' } };
  }

  // 语义意图前置拦截：询价/报价/未签约/第三人购买/未到期分期绝不扣款或过户
  const intent = String(action.intent || '').trim().toLowerCase();
  if (intent && NON_CONFIRMED_INTENTS.has(intent)) {
    return {
      ok: false,
      error: {
        code: 'NOT_A_CONFIRMED_TRANSACTION',
        message: `当前仅为非成交意图（${intent}），不得变更资金、债务或产权`,
        retryable: false,
      },
    };
  }
  if (action.signed === false) {
    return {
      ok: false,
      error: {
        code: 'CONTRACT_NOT_SIGNED',
        message: '合同尚未正式签约，不得扣款或过户',
        retryable: false,
      },
    };
  }

  // 金额解析（兼容 amountMinor 与 amountMajor 定点适配）
  const amtResolved = resolveActionAmountMinor(action, ledger.currencyId || 'ancient_wen');

  // 严格幂等（先于 baseRevision 检查）：同业务号同内容返回原回执；同号异内容拒绝并保留双方摘要
  const existingReceipt = ledger.appliedActionIds?.[actionId];
  if (existingReceipt) {
    const existingSummary = extractReceiptBusinessSummary(existingReceipt);
    const incomingSummary = extractActionBusinessSummary(
      action,
      amtResolved.ok ? amtResolved.amountMinor : null,
    );
    if (!isSameActionBusinessContent(existingSummary, incomingSummary)) {
      return {
        ok: false,
        error: {
          code: 'ID_REUSE_MISMATCH',
          message: `业务号 ${actionId} 已被不同交易内容占用，拒绝重复提交`,
          retryable: false,
          actionId,
          existingSummary,
          incomingSummary,
        },
      };
    }
    return {
      ok: true,
      idempotentHit: true,
      ledger,
      receipt: existingReceipt,
    };
  }

  // 乐观锁：如指定 baseRevision 须严格匹配当前版本
  if (action.baseRevision !== undefined && action.baseRevision !== null && Number(action.baseRevision) !== ledger.revision) {
    return {
      ok: false,
      error: {
        code: 'CONFLICT',
        message: `账本版本冲突（期望 v${action.baseRevision}，当前 v${ledger.revision}）`,
        retryable: true,
        expectedRevision: Number(action.baseRevision),
        currentRevision: ledger.revision,
      },
    };
  }

  if (!amtResolved.ok) return amtResolved;
  let amountMinor = amtResolved.amountMinor;

  const next = ensureExtendedState(clone(ledger));
  const kind = String(action.kind || '');
  const memo = sanitizeLoreText(action.memo || action.note || kind, 80);
  let resolvedAssetId = action.asset?.id || action.assetId || null;
  let extraReceiptFields = {};

  if (kind === 'expense' || kind === 'acquire_asset') {
    const payer = next.accounts[action.payerId];
    if (!payer) {
      return { ok: false, error: { code: 'BAD_CODE', message: `付款账户不存在：${action.payerId}` } };
    }
    if (kind === 'acquire_asset' && amountMinor === 0) {
      return {
        ok: false,
        error: { code: 'ZERO_AMOUNT_FORBIDDEN', message: '零金额不能自动变成免费过户，赠与请使用 gift_asset' },
      };
    }
    if (payer.balanceMinor < amountMinor) {
      return {
        ok: false,
        error: {
          code: 'INSUFFICIENT_FUNDS',
          message: `账户「${payer.label}」余额不足（需 ${formatMinorAmount(amountMinor, next.currencyId)}，余 ${formatMinorAmount(payer.balanceMinor, next.currencyId)}）`,
          retryable: false,
        },
      };
    }
    if (kind === 'acquire_asset') {
      const reg = registerNewAsset(next, action.asset, {
        ownerId: payer.ownerId,
        scope: payer.scope,
        bookValueMinor: amountMinor,
      });
      if (!reg.ok) return reg;
      resolvedAssetId = reg.asset.id;
    }
    payer.balanceMinor -= amountMinor;
    if (action.payeeId && next.accounts[action.payeeId]) {
      next.accounts[action.payeeId].balanceMinor += amountMinor;
    }
  } else if (kind === 'income') {
    const payee = next.accounts[action.payeeId];
    if (!payee) {
      return { ok: false, error: { code: 'BAD_CODE', message: `收款账户不存在：${action.payeeId}` } };
    }
    payee.balanceMinor += amountMinor;
  } else if (kind === 'transfer') {
    const payer = next.accounts[action.payerId];
    const payee = next.accounts[action.payeeId];
    if (!payer || !payee) {
      return { ok: false, error: { code: 'BAD_CODE', message: '转账双方账户必须存在' } };
    }
    if (payer.balanceMinor < amountMinor) {
      return { ok: false, error: { code: 'INSUFFICIENT_FUNDS', message: `转出账户「${payer.label}」余额不足` } };
    }
    payer.balanceMinor -= amountMinor;
    payee.balanceMinor += amountMinor;
  } else if (kind === 'transfer_asset' || kind === 'gift_asset') {
    const targetId = String(action.assetId || action.asset?.id || '').trim();
    const existingAsset = next.assets.find((a) => a.id === targetId);
    if (!existingAsset) {
      return { ok: false, error: { code: 'ASSET_NOT_FOUND', message: `找不到待过户资产：${targetId}` } };
    }
    if (existingAsset.sellable === false && kind === 'transfer_asset') {
      return { ok: false, error: { code: 'ASSET_NOT_SELLABLE', message: `资产「${existingAsset.name}」不可出售` } };
    }
    if (action.fromOwnerId && existingAsset.ownerId !== String(action.fromOwnerId)) {
      return { ok: false, error: { code: 'OWNER_MISMATCH', message: '当前资产所有人与转出方不符' } };
    }
    const toOwnerId = String(action.toOwnerId || action.asset?.ownerId || '').trim();
    if (!toOwnerId) {
      return { ok: false, error: { code: 'BAD_CODE', message: '过户/赠与缺少目标持有人 toOwnerId' } };
    }
    if (kind === 'gift_asset') {
      if (amountMinor !== 0) {
        return { ok: false, error: { code: 'BAD_CODE', message: '赠与动作金额必须为 0' } };
      }
    } else {
      if (amountMinor === 0) {
        return { ok: false, error: { code: 'ZERO_AMOUNT_FORBIDDEN', message: '零金额过户请使用显式 gift_asset' } };
      }
      const payer = next.accounts[action.payerId];
      if (!payer) return { ok: false, error: { code: 'BAD_CODE', message: `付款账户不存在：${action.payerId}` } };
      if (payer.balanceMinor < amountMinor) {
        return { ok: false, error: { code: 'INSUFFICIENT_FUNDS', message: `付款账户「${payer.label}」余额不足` } };
      }
      payer.balanceMinor -= amountMinor;
      if (action.payeeId && next.accounts[action.payeeId]) {
        next.accounts[action.payeeId].balanceMinor += amountMinor;
      }
    }
    const prevOwnerId = existingAsset.ownerId;
    existingAsset.ownerId = toOwnerId;
    if (action.toScope === 'private' || action.toScope === 'public') {
      existingAsset.scope = action.toScope;
    }
    resolvedAssetId = existingAsset.id;
    extraReceiptFields = { prevOwnerId, toOwnerId };
  } else if (kind === 'reconcile_asset') {
    // 卡侧已扣款但产权未确认的对账补登记：绝不再扣款，必须提供卡侧原付款证明
    const cardReceiptRef = String(action.cardReceiptRef || '').trim();
    if (!cardReceiptRef || action.verifiedOriginalPayment !== true) {
      return {
        ok: false,
        error: {
          code: 'RECONCILIATION_PROOF_REQUIRED',
          message: '补登记资产产权必须核实原卡付款流水与回执，无证据不得自动赠送资产',
        },
      };
    }
    if (amountMinor !== 0) {
      return {
        ok: false,
        error: { code: 'DOUBLE_CHARGE_FORBIDDEN', message: '对账补登记不得再次扣款（amountMinor 须为 0）' },
      };
    }
    const reg = registerNewAsset(next, action.asset, {
      ownerId: String(action.ownerId || 'player'),
      scope: action.scope === 'private' ? 'private' : 'public',
      bookValueMinor: parseSafeNonNegativeInt(action.bookValueMinor) || 0,
    });
    if (!reg.ok) return reg;
    resolvedAssetId = reg.asset.id;
    extraReceiptFields = { cardReceiptRef, reconciledOnly: true };
  } else if (kind === 'pay_deposit') {
    const contractId = String(action.contractId || '').trim();
    if (!contractId) return { ok: false, error: { code: 'BAD_CODE', message: '定金支付缺少 contractId' } };
    const totalMinor = parseSafeNonNegativeInt(action.totalMinor);
    if (totalMinor === null || totalMinor <= 0) {
      return { ok: false, error: { code: 'BAD_CODE', message: '合同总价 totalMinor 必须为正整数' } };
    }
    if (amountMinor <= 0 || amountMinor > totalMinor) {
      return { ok: false, error: { code: 'BAD_CODE', message: '定金金额须大于 0 且不超过合同总价' } };
    }
    if (next.contracts[contractId]) {
      return { ok: false, error: { code: 'CONTRACT_EXISTS', message: `合同已存在：${contractId}` } };
    }
    const payer = next.accounts[action.payerId];
    if (!payer) return { ok: false, error: { code: 'BAD_CODE', message: `付款账户不存在：${action.payerId}` } };
    if (payer.balanceMinor < amountMinor) {
      return { ok: false, error: { code: 'INSUFFICIENT_FUNDS', message: `账户「${payer.label}」余额不足以支付定金` } };
    }
    if (action.asset?.buyable === false) {
      return { ok: false, error: { code: 'ASSET_NOT_BUYABLE', message: '目标资产不可买断' } };
    }
    if (action.asset?.ambiguous === true) {
      return { ok: false, error: { code: 'AMBIGUOUS_ASSET', message: '同名资产未决，不能签约定金' } };
    }

    payer.balanceMinor -= amountMinor;
    if (action.payeeId && next.accounts[action.payeeId]) {
      next.accounts[action.payeeId].balanceMinor += amountMinor;
    }

    const remainingMinor = totalMinor - amountMinor;
    const transferCondition = String(action.transferCondition || 'on_full_payment');
    const contract = {
      contractId,
      payerId: action.payerId,
      payeeId: action.payeeId || null,
      asset: action.asset ? clone(action.asset) : null,
      totalMinor,
      paidMinor: amountMinor,
      remainingMinor,
      transferCondition,
      ownershipTransferred: false,
      status: remainingMinor === 0 ? 'settled' : 'deposit_paid',
      payments: [{ actionId, kind, amountMinor, ts: Date.now() }],
    };

    // 只有付清全款时才登记全产权；仅付定金绝不送产权
    if (remainingMinor === 0 && contract.asset) {
      const reg = registerNewAsset(next, contract.asset, {
        ownerId: payer.ownerId,
        scope: payer.scope,
        bookValueMinor: totalMinor,
      });
      if (!reg.ok) return reg;
      contract.ownershipTransferred = true;
      resolvedAssetId = reg.asset.id;
    }
    next.contracts[contractId] = contract;
    extraReceiptFields = { contractId, paidMinor: contract.paidMinor, remainingMinor, ownershipTransferred: contract.ownershipTransferred };
  } else if (kind === 'pay_installment' || kind === 'pay_final') {
    const contractId = String(action.contractId || '').trim();
    const contract = next.contracts[contractId];
    if (!contract) return { ok: false, error: { code: 'CONTRACT_NOT_FOUND', message: `找不到合同：${contractId}` } };
    if (contract.status === 'settled') {
      return { ok: false, error: { code: 'CONTRACT_ALREADY_SETTLED', message: `合同 ${contractId} 已结清` } };
    }
    if (action.due === false) {
      return { ok: false, error: { code: 'INSTALLMENT_NOT_DUE', message: '该期分期/尾款尚未到期，不得提前扣款' } };
    }
    if (amountMinor <= 0) {
      return { ok: false, error: { code: 'BAD_CODE', message: '尾款/分期金额必须大于 0' } };
    }
    if (amountMinor > contract.remainingMinor) {
      return {
        ok: false,
        error: {
          code: 'OVERPAYMENT_REJECTED',
          message: `支付金额超出合同剩余应付额（剩余 ${contract.remainingMinor}）`,
        },
      };
    }
    if (kind === 'pay_final' && amountMinor !== contract.remainingMinor) {
      return {
        ok: false,
        error: {
          code: 'FINAL_AMOUNT_MISMATCH',
          message: `尾款金额须等于合同剩余应付额（${contract.remainingMinor}）`,
        },
      };
    }
    const payerId = action.payerId || contract.payerId;
    const payer = next.accounts[payerId];
    if (!payer) return { ok: false, error: { code: 'BAD_CODE', message: `付款账户不存在：${payerId}` } };
    if (payer.balanceMinor < amountMinor) {
      return { ok: false, error: { code: 'INSUFFICIENT_FUNDS', message: `账户「${payer.label}」余额不足` } };
    }

    payer.balanceMinor -= amountMinor;
    const payeeId = action.payeeId || contract.payeeId;
    if (payeeId && next.accounts[payeeId]) {
      next.accounts[payeeId].balanceMinor += amountMinor;
    }
    contract.paidMinor += amountMinor;
    contract.remainingMinor -= amountMinor;
    contract.payments.push({ actionId, kind, amountMinor, ts: Date.now() });

    if (contract.remainingMinor === 0) {
      contract.status = 'settled';
      if (contract.asset && !contract.ownershipTransferred) {
        const reg = registerNewAsset(next, contract.asset, {
          ownerId: payer.ownerId,
          scope: payer.scope,
          bookValueMinor: contract.totalMinor,
        });
        if (!reg.ok) return reg;
        contract.ownershipTransferred = true;
        resolvedAssetId = reg.asset.id;
      }
    }
    extraReceiptFields = {
      contractId,
      paidMinor: contract.paidMinor,
      remainingMinor: contract.remainingMinor,
      ownershipTransferred: contract.ownershipTransferred,
    };
  } else if (kind === 'borrow_loan') {
    const debtId = String(action.debtId || '').trim();
    if (!debtId) return { ok: false, error: { code: 'BAD_CODE', message: '借款缺少 debtId' } };
    if (next.debts[debtId]) return { ok: false, error: { code: 'DEBT_EXISTS', message: `借据已存在：${debtId}` } };
    const borrower = next.accounts[action.payeeId || action.borrowerId];
    if (!borrower) return { ok: false, error: { code: 'BAD_CODE', message: '借款入账账户不存在' } };
    const interestMinor = parseSafeNonNegativeInt(action.interestMinor ?? 0);
    if (interestMinor === null || amountMinor <= 0) {
      return { ok: false, error: { code: 'BAD_CODE', message: '借款本金须为正整数且利息须为非负整数' } };
    }
    borrower.balanceMinor += amountMinor;
    next.debts[debtId] = {
      debtId,
      borrowerId: borrower.id,
      creditorId: String(action.creditorId || 'creditor'),
      principalMinor: amountMinor,
      interestMinor,
      remainingPrincipalMinor: amountMinor,
      remainingInterestMinor: interestMinor,
      status: 'active',
    };
    extraReceiptFields = { debtId };
  } else if (kind === 'repay_loan') {
    const debtId = String(action.debtId || '').trim();
    const debt = next.debts[debtId];
    if (!debt) return { ok: false, error: { code: 'DEBT_NOT_FOUND', message: `找不到借据：${debtId}` } };
    if (debt.status === 'settled') return { ok: false, error: { code: 'DEBT_ALREADY_SETTLED', message: '该笔借款已结清' } };
    const totalRemaining = debt.remainingPrincipalMinor + debt.remainingInterestMinor;
    if (amountMinor <= 0 || amountMinor > totalRemaining) {
      return { ok: false, error: { code: 'OVERPAYMENT_REJECTED', message: `还款额无效或超出剩余应还额（${totalRemaining}）` } };
    }
    const payer = next.accounts[action.payerId || debt.borrowerId];
    if (!payer) return { ok: false, error: { code: 'BAD_CODE', message: '还款账户不存在' } };
    if (payer.balanceMinor < amountMinor) {
      return { ok: false, error: { code: 'INSUFFICIENT_FUNDS', message: '还款账户余额不足' } };
    }
    payer.balanceMinor -= amountMinor;
    // 默认先息后本
    const interestPaid = Math.min(amountMinor, debt.remainingInterestMinor);
    const principalPaid = amountMinor - interestPaid;
    debt.remainingInterestMinor -= interestPaid;
    debt.remainingPrincipalMinor -= principalPaid;
    if (debt.remainingInterestMinor === 0 && debt.remainingPrincipalMinor === 0) {
      debt.status = 'settled';
    }
    extraReceiptFields = { debtId, interestPaid, principalPaid, remainingTotal: debt.remainingInterestMinor + debt.remainingPrincipalMinor };
  } else if (kind === 'sign_lease') {
    const leaseId = String(action.leaseId || '').trim();
    if (!leaseId) return { ok: false, error: { code: 'BAD_CODE', message: '租赁缺少 leaseId' } };
    if (next.leases[leaseId]) return { ok: false, error: { code: 'LEASE_EXISTS', message: `租约已存在：${leaseId}` } };
    const tenant = next.accounts[action.payerId];
    if (!tenant) return { ok: false, error: { code: 'BAD_CODE', message: '租客付款账户不存在' } };
    const depositMinor = parseSafeNonNegativeInt(action.depositMinor ?? 0);
    if (depositMinor === null) return { ok: false, error: { code: 'BAD_CODE', message: '押金必须为非负整数' } };
    const totalDue = amountMinor + depositMinor;
    if (tenant.balanceMinor < totalDue) {
      return { ok: false, error: { code: 'INSUFFICIENT_FUNDS', message: '余额不足以支付首期租金与押金' } };
    }
    tenant.balanceMinor -= totalDue;
    // 房东仅收到租金收入，押金单独托管在租约上（押金与收入分开，租住权与产权分开）
    if (action.payeeId && next.accounts[action.payeeId] && amountMinor > 0) {
      next.accounts[action.payeeId].balanceMinor += amountMinor;
    }
    next.leases[leaseId] = {
      leaseId,
      assetId: String(action.assetId || action.asset?.id || leaseId),
      tenantId: tenant.id,
      landlordId: action.payeeId || null,
      rentMinor: amountMinor,
      depositMinor,
      refundedDepositMinor: 0,
      status: 'active',
    };
    extraReceiptFields = { leaseId, rentMinor: amountMinor, depositMinor };
  } else if (kind === 'end_lease') {
    const leaseId = String(action.leaseId || '').trim();
    const lease = next.leases[leaseId];
    if (!lease) return { ok: false, error: { code: 'LEASE_NOT_FOUND', message: `找不到租约：${leaseId}` } };
    if (lease.status === 'ended') return { ok: false, error: { code: 'LEASE_ALREADY_ENDED', message: '租约已解除' } };
    const refundable = lease.depositMinor - lease.refundedDepositMinor;
    if (amountMinor > refundable) {
      return { ok: false, error: { code: 'REFUND_EXCEEDS_LIMIT', message: `退押金超出可退上限（${refundable}）` } };
    }
    const tenant = next.accounts[lease.tenantId];
    if (tenant && amountMinor > 0) tenant.balanceMinor += amountMinor;
    lease.refundedDepositMinor += amountMinor;
    lease.status = 'ended';
    extraReceiptFields = { leaseId, refundedDepositMinor: amountMinor };
  } else if (kind === 'pay_payroll' || kind === 'distribute_dividend') {
    const periodKey = String(action.periodKey || '').trim();
    if (!periodKey) return { ok: false, error: { code: 'MISSING_PERIOD_KEY', message: '薪酬/分红必须指定周期 periodKey' } };
    const recipients = Array.isArray(action.recipients) ? action.recipients : [];
    if (recipients.length === 0) return { ok: false, error: { code: 'BAD_CODE', message: '缺少收款人明细 recipients' } };
    const payer = next.accounts[action.payerId];
    if (!payer) return { ok: false, error: { code: 'BAD_CODE', message: `发放账户不存在：${action.payerId}` } };

    let totalPayout = 0;
    const periodLocks = [];
    const batchLockKeys = new Set();
    for (const r of recipients) {
      const accId = String(r?.accountId || '').trim();
      const amt = parseSafeNonNegativeInt(r?.amountMinor);
      if (!accId || !next.accounts[accId] || amt === null || amt <= 0) {
        return { ok: false, error: { code: 'BAD_CODE', message: `发放明细无效：${accId}` } };
      }
      const lockKey = `${kind}::${periodKey}::${accId}`;
      if (next.paidPeriods[lockKey] || batchLockKeys.has(lockKey)) {
        return {
          ok: false,
          error: {
            code: 'DUPLICATE_PERIOD_PAYOUT',
            message: `周期 ${periodKey} 内 ${accId} 已完成发放或同批重复，禁止重复发放`,
          },
        };
      }
      batchLockKeys.add(lockKey);
      periodLocks.push({ lockKey, accId, amt });
      totalPayout += amt;
    }
    if (payer.balanceMinor < totalPayout) {
      return { ok: false, error: { code: 'INSUFFICIENT_FUNDS', message: '发放账户余额不足' } };
    }
    payer.balanceMinor -= totalPayout;
    for (const item of periodLocks) {
      next.accounts[item.accId].balanceMinor += item.amt;
      next.paidPeriods[item.lockKey] = actionId;
    }
    amountMinor = totalPayout;
    extraReceiptFields = { periodKey, recipientCount: periodLocks.length, totalPayout };
  } else if (kind === 'refund') {
    const originalActionId = String(action.originalActionId || '').trim();
    const orig = next.appliedActionIds[originalActionId];
    if (!orig) return { ok: false, error: { code: 'ORIGINAL_RECEIPT_NOT_FOUND', message: `找不到原交易回执：${originalActionId}` } };
    if (amountMinor <= 0) return { ok: false, error: { code: 'BAD_CODE', message: '退款金额必须大于 0' } };
    if (next.reversedActionIds[originalActionId] || orig.kind === 'reverse' || orig.kind === 'refund') {
      return { ok: false, error: { code: 'REFUND_CLOSED', message: '已冲正、冲正流水或退款本身不能再退' } };
    }
    if ((action.payeeId && action.payeeId !== orig.payerId) || (action.payerId && action.payerId !== orig.payeeId)) {
      return { ok: false, error: { code: 'REFUND_ACCOUNT_MISMATCH', message: '退款必须原路返回' } };
    }
    const alreadyRefunded = Number(next.refundTotals[originalActionId] || 0);
    if (alreadyRefunded + amountMinor > Number(orig.amountMinor || 0)) {
      return {
        ok: false,
        error: {
          code: 'REFUND_EXCEEDS_ORIGINAL',
          message: `累计退款（${alreadyRefunded + amountMinor}）超过原交易可退上限（${orig.amountMinor}）`,
        },
      };
    }
    const receiverId = action.payeeId || orig.payerId;
    const receiver = next.accounts[receiverId];
    if (!receiver) return { ok: false, error: { code: 'BAD_CODE', message: `退款收款账户不存在：${receiverId}` } };
    const sourcePayerId = action.payerId || orig.payeeId;
    if (sourcePayerId && next.accounts[sourcePayerId]) {
      if (next.accounts[sourcePayerId].balanceMinor < amountMinor) {
        return { ok: false, error: { code: 'INSUFFICIENT_FUNDS', message: '退款方账户余额不足' } };
      }
      next.accounts[sourcePayerId].balanceMinor -= amountMinor;
    }
    receiver.balanceMinor += amountMinor;
    next.refundTotals[originalActionId] = alreadyRefunded + amountMinor;
    extraReceiptFields = { originalActionId, cumulativeRefundMinor: next.refundTotals[originalActionId] };
  } else {
    return { ok: false, error: { code: 'BAD_CODE', message: `不支持的账本动作类型：${kind}` } };
  }

  next.revision += 1;
  const businessSummary = extractActionBusinessSummary({ ...action, amountMinor }, amountMinor);
  if (businessSummary.assetId === undefined) {
    businessSummary.assetId = normalizeIdOrNull(resolvedAssetId);
  }
  const entry = {
    actionId,
    revision: next.revision,
    kind,
    amountMinor,
    payerId: action.payerId || null,
    payeeId: action.payeeId || null,
    assetId: resolvedAssetId || null,
    businessSummary,
    ...extraReceiptFields,
    memo,
    ts: Date.now(),
  };
  next.journal.push(entry);
  next.appliedActionIds[actionId] = entry;
  next.snapshots.push({
    revision: next.revision,
    accounts: clone(next.accounts),
    assets: clone(next.assets),
    contracts: clone(next.contracts),
    debts: clone(next.debts),
    leases: clone(next.leases),
    paidPeriods: clone(next.paidPeriods),
    refundTotals: clone(next.refundTotals),
    reversedActionIds: clone(next.reversedActionIds),
    journalLen: next.journal.length,
  });
  // 保留最近 60 个快照防体积膨胀
  if (next.snapshots.length > 60) {
    next.snapshots = [next.snapshots[0], ...next.snapshots.slice(-59)];
  }

  return { ok: true, idempotentHit: false, ledger: next, receipt: entry };
}

/**
 * 不可变冲正：关联原回执追加冲正记录，不抹去历史流水，且禁止对同一笔交易重复冲正
 */
export function reverseLedgerAction(ledger, { originalActionId, actionId, baseRevision = undefined, memo = '' } = {}) {
  if (!ledger || typeof ledger !== 'object') {
    return { ok: false, error: { code: 'BAD_CODE', message: '账本对象无效' } };
  }
  const origId = String(originalActionId || '').trim();
  const revActionId = String(actionId || `rev_${origId}`).trim();
  if (!origId || !revActionId) {
    return { ok: false, error: { code: 'BAD_CODE', message: '冲正必须提供 originalActionId 与 actionId' } };
  }
  if (ledger.appliedActionIds?.[revActionId]) {
    const prior = ledger.appliedActionIds[revActionId];
    if (prior.kind !== 'reverse' || prior.originalActionId !== origId) {
      return { ok: false, error: { code: 'ID_REUSE_MISMATCH', message: '冲正编号已被其他业务占用' } };
    }
    return { ok: true, idempotentHit: true, ledger, receipt: prior };
  }
  if (baseRevision !== undefined && baseRevision !== null && Number(baseRevision) !== ledger.revision) {
    return { ok: false, error: { code: 'CONFLICT', message: `冲正版本冲突（期望 v${baseRevision}，当前 v${ledger.revision}）`, retryable: true } };
  }
  const next = ensureExtendedState(clone(ledger));
  if (next.reversedActionIds[origId]) {
    return { ok: false, error: { code: 'ALREADY_REVERSED', message: `交易 ${origId} 已被冲正，禁止重复冲正` } };
  }
  const orig = next.appliedActionIds[origId];
  if (!orig) {
    return { ok: false, error: { code: 'ORIGINAL_RECEIPT_NOT_FOUND', message: `找不到原交易：${origId}` } };
  }

  const amt = Number(orig.amountMinor) - Number(next.refundTotals[origId] ?? 0);
  if (!Number.isSafeInteger(amt) || amt < 0) {
    return { ok: false, error: { code: 'INVALID_REFUND_TOTAL', message: '原单与退款累计不一致' } };
  }
  if (orig.kind === 'expense' || orig.kind === 'acquire_asset') {
    if (orig.payerId && next.accounts[orig.payerId]) next.accounts[orig.payerId].balanceMinor += amt;
    if (orig.payeeId && next.accounts[orig.payeeId]) {
      if (next.accounts[orig.payeeId].balanceMinor < amt) {
        return { ok: false, error: { code: 'INSUFFICIENT_FUNDS', message: '原收款账户余额不足以冲正剩余款项' } };
      }
      next.accounts[orig.payeeId].balanceMinor -= amt;
    }
    if (orig.kind === 'acquire_asset' && orig.assetId) {
      next.assets = next.assets.filter((a) => a.id !== orig.assetId);
    }
  } else if (orig.kind === 'income') {
    if (orig.payeeId && next.accounts[orig.payeeId]) {
      if (next.accounts[orig.payeeId].balanceMinor < amt) {
        return { ok: false, error: { code: 'INSUFFICIENT_FUNDS', message: '原收款账户余额不足以冲正' } };
      }
      next.accounts[orig.payeeId].balanceMinor -= amt;
    }
  } else if (orig.kind === 'transfer') {
    const payer = next.accounts[orig.payerId];
    const payee = next.accounts[orig.payeeId];
    if (payee && payee.balanceMinor < amt) {
      return { ok: false, error: { code: 'INSUFFICIENT_FUNDS', message: '原收款账户余额不足以冲正转账' } };
    }
    if (payee) payee.balanceMinor -= amt;
    if (payer) payer.balanceMinor += amt;
  } else {
    return { ok: false, error: { code: 'UNSUPPORTED_REVERSAL', message: `暂不支持直接冲正类型：${orig.kind}` } };
  }

  next.revision += 1;
  next.reversedActionIds[origId] = revActionId;
  const entry = {
    actionId: revActionId,
    revision: next.revision,
    kind: 'reverse',
    originalActionId: origId,
    amountMinor: amt,
    payerId: orig.payeeId || null,
    payeeId: orig.payerId || null,
    assetId: orig.assetId || null,
    businessSummary: {
      kind: 'reverse',
      amountMinor: amt,
      payerId: orig.payeeId || null,
      payeeId: orig.payerId || null,
      assetId: orig.assetId || null,
      originalActionId: origId,
    },
    memo: sanitizeLoreText(memo || `冲正 ${origId}`, 80),
    ts: Date.now(),
  };
  next.journal.push(entry);
  next.appliedActionIds[revActionId] = entry;
  next.snapshots.push({
    revision: next.revision,
    accounts: clone(next.accounts),
    assets: clone(next.assets),
    contracts: clone(next.contracts),
    debts: clone(next.debts),
    leases: clone(next.leases),
    paidPeriods: clone(next.paidPeriods),
    refundTotals: clone(next.refundTotals),
    reversedActionIds: clone(next.reversedActionIds),
    journalLen: next.journal.length,
  });
  if (next.snapshots.length > 60) {
    next.snapshots = [next.snapshots[0], ...next.snapshots.slice(-59)];
  }
  return { ok: true, idempotentHit: false, ledger: next, receipt: entry };
}

/**
 * 只读试算：不修改原账本、不计入 appliedActionIds，返回操作前后余额、产权与合同变化
 */
export function previewLedgerAction(ledger, action = {}) {
  const dryAction = {
    ...action,
    actionId: String(action.actionId || '__preview_dry_run__'),
  };
  const sim = commitLedgerAction(ledger, dryAction);
  if (!sim.ok) return sim;
  return {
    ok: true,
    previewOnly: true,
    idempotentHit: Boolean(sim.idempotentHit),
    before: {
      revision: ledger.revision,
      accounts: clone(ledger.accounts),
      assetCount: (ledger.assets || []).length,
    },
    after: {
      revision: sim.ledger.revision,
      accounts: clone(sim.ledger.accounts),
      assetCount: (sim.ledger.assets || []).length,
      contracts: clone(sim.ledger.contracts || {}),
    },
    receiptPreview: sim.receipt,
  };
}

/**
 * 分支回退：无损回滚到指定 revision（配合酒馆删楼 / 切分支 / swipe；支持可选 baseRevision 乐观锁）
 */
export function rollbackLedgerToRevision(ledger, targetRevision, { baseRevision = undefined } = {}) {
  if (!ledger || typeof ledger !== 'object') {
    return { ok: false, error: { code: 'BAD_CODE', message: '账本对象无效', retryable: false } };
  }
  if (baseRevision !== undefined && baseRevision !== null && Number(baseRevision) !== ledger.revision) {
    return {
      ok: false,
      error: {
        code: 'CONFLICT',
        message: `账本回滚版本冲突（期望 v${baseRevision}，当前 v${ledger.revision}）`,
        retryable: true,
        expectedRevision: Number(baseRevision),
        currentRevision: ledger.revision,
      },
    };
  }
  const rev = Number(targetRevision);
  const snap = (ledger?.snapshots || []).find((s) => s.revision === rev);
  if (!snap) {
    return { ok: false, error: { code: 'CONFLICT', message: `找不到版本 v${targetRevision} 的可回退快照` } };
  }
  const next = ensureExtendedState(clone(ledger));
  next.revision = snap.revision;
  next.accounts = clone(snap.accounts);
  next.assets = clone(snap.assets);
  next.contracts = clone(snap.contracts || {});
  next.debts = clone(snap.debts || {});
  next.leases = clone(snap.leases || {});
  next.paidPeriods = clone(snap.paidPeriods || {});
  next.refundTotals = clone(snap.refundTotals || {});
  next.reversedActionIds = clone(snap.reversedActionIds || {});
  next.journal = next.journal.slice(0, snap.journalLen);
  next.appliedActionIds = Object.fromEntries(next.journal.map((e) => [e.actionId, e]));
  next.snapshots = next.snapshots.filter((s) => s.revision <= rev);
  return { ok: true, ledger: next };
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
