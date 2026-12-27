/**
 * 金河宇宙 OS 7.0 S4.2 · 钱包交易与卡端结算方五步闭环引擎（纯 ESM，零 DOM，按需懒加载）
 *
 * 职责（对应 S4.2 W 钱包交易 + 副作用检查 + 故障按应用停用）：
 * 1. 与 ledger_engine + 卡端结算方形成完整「预约 → 确认 → 凭证 → 查询 → 恢复」五步流程；
 * 2. 检查并落定六类业务副作用：欠款（debt_repay）、买断（buyout）、购物（shopping）、
 *    改装（mod_upgrade）、委托（commission）、位置与时间副作用（targetPlaceId / timeCostMinutes）；
 * 3. 严格防重放与幂等：已确认交易（confirmed）再次确认返回 idempotentHit=true，绝不二次扣款；
 * 4. 并发预留冻结额度（hold），防止多笔预约超额透支；崩溃/中断后可通过 recover() 对账恢复；
 * 5. 故障按应用停用：钱包应用停用后阻断新交易预约，但已确认交易绝不回放且全量资料/凭证仍可导出。
 */

import {
  commitLedgerAction,
  formatMinorAmount,
  lookupLedgerReceipt,
  rollbackLedgerToRevision,
} from './ledger_engine.js';

export const SETTLEMENT_CATEGORIES = Object.freeze([
  'debt_repay',
  'buyout',
  'shopping',
  'mod_upgrade',
  'commission',
  'red_packet',
  'transfer',
]);

function cleanStr(val, max = 140) {
  return String(val ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function stableChecksum(str) {
  const s = String(str || '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `vch_${(h >>> 0).toString(16).padStart(8, '0')}`;
}

function cloneJson(v) {
  return JSON.parse(JSON.stringify(v));
}

/**
 * 按应用维度的故障隔离注册表（单应用故障停用不影响其他应用与主线，历史资料始终可导出）
 */
export function createAppFaultRegistry() {
  const disabledApps = new Map();
  return {
    disableApp(appId, reason = 'APP_FAULT') {
      const id = cleanStr(appId, 48);
      if (!id) return false;
      disabledApps.set(id, {
        appId: id,
        disabled: true,
        reason: cleanStr(reason, 120),
        disabledAt: Date.now(),
      });
      return true;
    },
    enableApp(appId) {
      return disabledApps.delete(cleanStr(appId, 48));
    },
    isDisabled(appId) {
      return disabledApps.has(cleanStr(appId, 48));
    },
    getStatus(appId) {
      const id = cleanStr(appId, 48);
      return disabledApps.get(id) || { appId: id, disabled: false, reason: null, disabledAt: null };
    },
    listDisabled() {
      return Array.from(disabledApps.values()).map((x) => ({ ...x }));
    },
  };
}

/**
 * 创建初始业务副作用状态容器（欠款 / 买断 / 物品 / 改装 / 委托 / 位置与耗时）
 */
export function createWalletWorldEffects({
  debts = {},
  buyouts = {},
  inventory = [],
  vehiclesOrGear = {},
  commissions = {},
  currentPlaceId = '',
  elapsedMinutes = 0,
} = {}) {
  return {
    debts: cloneJson(debts || {}),
    buyouts: cloneJson(buyouts || {}),
    inventory: cloneJson(Array.isArray(inventory) ? inventory : []),
    vehiclesOrGear: cloneJson(vehiclesOrGear || {}),
    commissions: cloneJson(commissions || {}),
    currentPlaceId: cleanStr(currentPlaceId, 48),
    elapsedMinutes: Math.max(0, Math.trunc(Number(elapsedMinutes) || 0)),
  };
}

/**
 * 预校验六类副作用（在预约阶段提前拦下非法业务操作，避免脏扣款）
 */
export function validateSettlementSideEffects(category, amountMinor, sideEffects = {}, worldEffects = {}) {
  const se = sideEffects && typeof sideEffects === 'object' ? sideEffects : {};
  const we = worldEffects && typeof worldEffects === 'object' ? worldEffects : {};

  if (category === 'debt_repay') {
    const debtId = cleanStr(se.debtId, 64);
    if (!debtId || !we.debts?.[debtId]) {
      return { ok: false, code: 'DEBT_NOT_FOUND', message: `欠款单不存在：${debtId || '(空)'}` };
    }
    const debt = we.debts[debtId];
    const remaining = Math.max(0, Math.trunc(Number(debt.remainingMinor) || 0));
    if (remaining <= 0) {
      return { ok: false, code: 'DEBT_ALREADY_CLEARED', message: '该笔欠款已结清，不可重复还款' };
    }
    if (amountMinor > remaining && !se.allowOverpay) {
      return { ok: false, code: 'DEBT_OVERPAY', message: '还款金额超过剩余欠款额度' };
    }
  }

  if (category === 'buyout') {
    const targetId = cleanStr(se.targetId, 64);
    if (!targetId) {
      return { ok: false, code: 'MISSING_BUYOUT_TARGET', message: '买断交易必须指定 targetId' };
    }
    if (we.buyouts?.[targetId]?.boughtOut) {
      return { ok: false, code: 'ALREADY_BOUGHT_OUT', message: '目标标的已完成买断，不可重复买断' };
    }
  }

  if (category === 'shopping' && !cleanStr(se.itemName, 64) && !cleanStr(se.targetPlaceId, 48)) {
    return { ok: false, code: 'MISSING_SHOPPING_ITEM', message: '购物交易必须指定商品名称或消费项' };
  }

  if (category === 'mod_upgrade') {
    if (!cleanStr(se.modTarget, 64) || !cleanStr(se.modPart, 64)) {
      return { ok: false, code: 'MISSING_MOD_SPEC', message: '改装交易必须指定改装目标与配件名称' };
    }
  }

  if (category === 'commission') {
    if (!cleanStr(se.commissionId, 64) || !cleanStr(se.commissionTitle, 64)) {
      return { ok: false, code: 'MISSING_COMMISSION_SPEC', message: '委托交易必须指定委托编号与内容' };
    }
  }

  return { ok: true };
}

/**
 * 确认扣款后原子落定六类业务副作用（欠款 / 买断 / 购物 / 改装 / 委托 / 位置与时间）
 */
function applySideEffectsAfterConfirm(category, amountMinor, sideEffects = {}, worldEffects, voucherId) {
  const se = sideEffects && typeof sideEffects === 'object' ? sideEffects : {};
  const applied = [];

  if (category === 'debt_repay' && se.debtId && worldEffects.debts?.[se.debtId]) {
    const d = worldEffects.debts[se.debtId];
    const before = Math.max(0, Math.trunc(Number(d.remainingMinor) || 0));
    const after = Math.max(0, before - amountMinor);
    d.remainingMinor = after;
    d.status = after === 0 ? 'cleared' : 'partial';
    d.lastVoucherId = voucherId;
    applied.push({ kind: 'debt_repay', debtId: se.debtId, beforeMinor: before, afterMinor: after, status: d.status });
  }

  if (category === 'buyout' && se.targetId) {
    worldEffects.buyouts[se.targetId] = {
      targetId: se.targetId,
      label: cleanStr(se.targetLabel || se.targetId, 64),
      newOwnerId: cleanStr(se.newOwnerId || 'player', 48),
      boughtOut: true,
      amountMinor,
      voucherId,
    };
    applied.push({ kind: 'buyout', targetId: se.targetId, newOwnerId: worldEffects.buyouts[se.targetId].newOwnerId });
  }

  if (category === 'shopping' && se.itemName) {
    const item = {
      itemId: cleanStr(se.itemId || `item_${voucherId}`, 64),
      name: cleanStr(se.itemName, 64),
      qty: Math.max(1, Math.trunc(Number(se.qty) || 1)),
      costMinor: amountMinor,
      voucherId,
    };
    worldEffects.inventory.push(item);
    applied.push({ kind: 'shopping', itemName: item.name, qty: item.qty });
  }

  if (category === 'mod_upgrade' && se.modTarget) {
    if (!worldEffects.vehiclesOrGear[se.modTarget]) {
      worldEffects.vehiclesOrGear[se.modTarget] = { target: se.modTarget, level: 0, installedParts: [] };
    }
    const gear = worldEffects.vehiclesOrGear[se.modTarget];
    gear.level = (Number(gear.level) || 0) + 1;
    gear.installedParts.push({ part: cleanStr(se.modPart, 64), voucherId, costMinor: amountMinor });
    applied.push({ kind: 'mod_upgrade', modTarget: se.modTarget, modPart: se.modPart, newLevel: gear.level });
  }

  if (category === 'commission' && se.commissionId) {
    worldEffects.commissions[se.commissionId] = {
      commissionId: se.commissionId,
      title: cleanStr(se.commissionTitle, 64),
      assignee: cleanStr(se.assignee || '', 48),
      escrowMinor: amountMinor,
      status: 'active',
      voucherId,
    };
    applied.push({ kind: 'commission', commissionId: se.commissionId, status: 'active' });
  }

  // 位置与时间副作用（可附带在任意交易或行程中）
  if (se.targetPlaceId) {
    const prevPlace = worldEffects.currentPlaceId;
    worldEffects.currentPlaceId = cleanStr(se.targetPlaceId, 48);
    applied.push({ kind: 'location', fromPlaceId: prevPlace, toPlaceId: worldEffects.currentPlaceId });
  }
  const timeCost = Math.max(0, Math.trunc(Number(se.timeCostMinutes) || 0));
  if (timeCost > 0) {
    const beforeMin = worldEffects.elapsedMinutes;
    worldEffects.elapsedMinutes = beforeMin + timeCost;
    applied.push({ kind: 'time', addedMinutes: timeCost, beforeMinutes: beforeMin, afterMinutes: worldEffects.elapsedMinutes });
  }

  return applied;
}

/**
 * 创建钱包结算协调器（预约 / 确认 / 凭证 / 查询 / 恢复）
 */
export function createSettlementCoordinator({
  ledger,
  worldEffects = null,
  cardSettler = null,
  faultRegistry = null,
  appId = 'wallet',
} = {}) {
  if (!ledger || typeof ledger !== 'object') {
    throw new Error('SETTLEMENT_REQUIRES_LEDGER');
  }

  let currentLedger = ledger;
  const effects = worldEffects || createWalletWorldEffects();
  const faults = faultRegistry || createAppFaultRegistry();
  const reservations = new Map(); // resId -> reservation
  const vouchersById = new Map(); // voucherId -> voucher
  const voucherByActionId = new Map(); // actionId -> voucherId
  const effectsSnapshotsByRevision = new Map();
  effectsSnapshotsByRevision.set(currentLedger.revision, cloneJson(effects));

  function getHeldAmountForAccount(accountId) {
    let held = 0;
    for (const r of reservations.values()) {
      if (r.status === 'pending' && r.payerId === accountId) {
        held += r.amountMinor;
      }
    }
    return held;
  }

  function makeVoucher({ res, txId, revision, sideEffectsApplied }) {
    const settledAt = Date.now();
    const voucherId = `vch_${res.actionId}`;
    const checksum = stableChecksum(
      `${voucherId}|${txId}|${res.actionId}|${revision}|${res.payerId}|${res.payeeId}|${res.amountMinor}|${res.category}`,
    );
    return Object.freeze({
      voucherId,
      txId,
      resId: res.resId,
      actionId: res.actionId,
      category: res.category,
      payerId: res.payerId,
      payeeId: res.payeeId,
      amountMinor: res.amountMinor,
      amountFormatted: formatMinorAmount(res.amountMinor, currentLedger.currencyId),
      revision,
      summary: res.summary,
      sideEffectsApplied: cloneJson(sideEffectsApplied || []),
      settledAt,
      checksum,
    });
  }

  /**
   * 第 1 步：预约（冻结可用额度 + 预校验业务副作用，绝不提前改写账本）
   */
  function reserve({
    actionId = '',
    category = 'transfer',
    payerId = '',
    payeeId = '',
    amountMinor = 0,
    summary = '',
    sideEffects = {},
    ttlMs = 300000,
  } = {}) {
    if (faults.isDisabled(appId)) {
      return {
        ok: false,
        code: 'APP_DISABLED_FAULT',
        message: '钱包应用已因故障停用，暂停新交易预约（历史资料与凭证仍可查询导出）',
      };
    }

    const cleanActionId = cleanStr(actionId, 72);
    if (!cleanActionId) {
      return { ok: false, code: 'MISSING_ACTION_ID', message: '交易预约必须提供唯一 actionId' };
    }

    // 已确认交易严禁重复预约或回放
    if (voucherByActionId.has(cleanActionId)) {
      const existingVoucher = vouchersById.get(voucherByActionId.get(cleanActionId));
      return {
        ok: true,
        alreadyConfirmed: true,
        idempotentHit: true,
        voucher: existingVoucher,
        reservation: reservations.get(existingVoucher.resId) || null,
      };
    }

    const cat = SETTLEMENT_CATEGORIES.includes(category) ? category : 'transfer';
    const amt = Math.trunc(Number(amountMinor));
    if (!Number.isSafeInteger(amt) || amt <= 0) {
      return { ok: false, code: 'INVALID_AMOUNT', message: '交易金额必须为正整数（最小货币单位）' };
    }

    const payerAcc = currentLedger.accounts?.[payerId];
    const payeeAcc = currentLedger.accounts?.[payeeId];
    if (!payerAcc || !payeeAcc) {
      return { ok: false, code: 'ACCOUNT_NOT_FOUND', message: '付款或收款账户不存在' };
    }

    const available = payerAcc.balanceMinor - getHeldAmountForAccount(payerId);
    if (available < amt) {
      return {
        ok: false,
        code: 'INSUFFICIENT_AVAILABLE_BALANCE',
        message: `可用余额不足（含已预约冻结额度）：可用 ${available}，需要 ${amt}`,
      };
    }

    const seCheck = validateSettlementSideEffects(cat, amt, sideEffects, effects);
    if (!seCheck.ok) return seCheck;

    const resId = `res_${cleanActionId}`;
    const existingRes = reservations.get(resId);
    if (existingRes && existingRes.status === 'pending') {
      return { ok: true, idempotentHit: true, reservation: { ...existingRes } };
    }

    const now = Date.now();
    const reservation = {
      resId,
      actionId: cleanActionId,
      category: cat,
      payerId,
      payeeId,
      amountMinor: amt,
      summary: cleanStr(summary || `${cat}:${amt}`, 120),
      sideEffects: cloneJson(sideEffects || {}),
      status: 'pending',
      createdAt: now,
      expiresAt: now + Math.max(1000, Number(ttlMs) || 300000),
      voucherId: null,
    };
    reservations.set(resId, reservation);

    return { ok: true, idempotentHit: false, reservation: { ...reservation } };
  }

  /**
   * 第 2 步：确认（交卡端结算方核准 → 落入 ledger_engine → 落定副作用 → 生成不可变凭证）
   */
  async function confirm(resId, { settlerToken = null } = {}) {
    const res = reservations.get(cleanStr(resId, 96));
    if (!res) {
      return { ok: false, code: 'RESERVATION_NOT_FOUND', message: '未找到对应的交易预约单' };
    }

    // 严禁回放已确认交易
    if (res.status === 'confirmed' && res.voucherId && vouchersById.has(res.voucherId)) {
      return {
        ok: true,
        idempotentHit: true,
        replayed: false,
        voucher: vouchersById.get(res.voucherId),
        ledger: currentLedger,
      };
    }

    if (res.status !== 'pending') {
      return { ok: false, code: 'RESERVATION_NOT_PENDING', message: `预约单状态为 ${res.status}，无法确认` };
    }

    if (faults.isDisabled(appId)) {
      return { ok: false, code: 'APP_DISABLED_FAULT', message: '钱包应用已停用，禁止确认新交易' };
    }

    // 若接入外部卡端结算方，先征得卡端核准与凭证号
    let cardTxId = `tx_${res.actionId}`;
    if (typeof cardSettler === 'function') {
      try {
        const settleReply = await cardSettler({
          resId: res.resId,
          actionId: res.actionId,
          category: res.category,
          payerId: res.payerId,
          payeeId: res.payeeId,
          amountMinor: res.amountMinor,
          summary: res.summary,
          settlerToken,
        });
        if (!settleReply || !settleReply.approved) {
          res.status = 'failed';
          res.failReason = cleanStr(settleReply?.reason || 'CARD_SETTLER_REJECTED', 96);
          return { ok: false, code: 'CARD_SETTLER_REJECTED', message: res.failReason };
        }
        if (settleReply.txId) cardTxId = cleanStr(settleReply.txId, 72);
      } catch (err) {
        res.status = 'failed';
        res.failReason = cleanStr(err?.message || 'CARD_SETTLER_ERROR', 96);
        return { ok: false, code: 'CARD_SETTLER_ERROR', message: res.failReason };
      }
    }

    const commitRes = commitLedgerAction(currentLedger, {
      actionId: res.actionId,
      kind: 'transfer',
      payerId: res.payerId,
      payeeId: res.payeeId,
      amountMinor: res.amountMinor,
      memo: `[${res.category}] ${res.summary}`,
    });

    if (!commitRes.ok) {
      res.status = 'failed';
      res.failReason = commitRes.error?.code || 'LEDGER_COMMIT_FAILED';
      return { ok: false, code: res.failReason, message: commitRes.error?.message || '账本落账失败' };
    }

    currentLedger = commitRes.ledger;
    const voucherId = `vch_${res.actionId}`;
    const applied = commitRes.idempotentHit
      ? []
      : applySideEffectsAfterConfirm(res.category, res.amountMinor, res.sideEffects, effects, voucherId);

    const voucher = makeVoucher({
      res,
      txId: cardTxId,
      revision: currentLedger.revision,
      sideEffectsApplied: applied,
    });

    res.status = 'confirmed';
    res.voucherId = voucher.voucherId;
    vouchersById.set(voucher.voucherId, voucher);
    voucherByActionId.set(res.actionId, voucher.voucherId);
    effectsSnapshotsByRevision.set(currentLedger.revision, cloneJson(effects));

    return {
      ok: true,
      idempotentHit: Boolean(commitRes.idempotentHit),
      replayed: false,
      voucher,
      ledger: currentLedger,
    };
  }

  /**
   * 取消未确认预约（立即释放冻结额度）
   */
  function cancelReservation(resId, reason = 'USER_CANCELLED') {
    const res = reservations.get(cleanStr(resId, 96));
    if (!res) return { ok: false, code: 'RESERVATION_NOT_FOUND' };
    if (res.status === 'confirmed') {
      return { ok: false, code: 'ALREADY_CONFIRMED', message: '已确认交易不可直接取消预约' };
    }
    res.status = 'cancelled';
    res.failReason = cleanStr(reason, 64);
    return { ok: true, reservation: { ...res } };
  }

  /**
   * 第 3 步：凭证查询与完整性校验
   */
  function getVoucher(voucherIdOrActionId) {
    const key = cleanStr(voucherIdOrActionId, 96);
    if (vouchersById.has(key)) return vouchersById.get(key);
    if (voucherByActionId.has(key)) return vouchersById.get(voucherByActionId.get(key));
    return null;
  }

  function verifyVoucher(voucherId) {
    const v = getVoucher(voucherId);
    if (!v) return { valid: false, reason: 'VOUCHER_NOT_FOUND' };
    const receipt = lookupLedgerReceipt(currentLedger, v.actionId);
    if (!receipt) {
      return { valid: false, reason: 'MISSING_LEDGER_RECEIPT', voucher: v };
    }
    const expected = stableChecksum(
      `${v.voucherId}|${v.txId}|${v.actionId}|${v.revision}|${v.payerId}|${v.payeeId}|${v.amountMinor}|${v.category}`,
    );
    if (expected !== v.checksum) {
      return { valid: false, reason: 'CHECKSUM_MISMATCH', voucher: v };
    }
    return { valid: true, reason: 'VERIFIED', voucher: v, receipt };
  }

  /**
   * 第 4 步：查询（即使钱包因故障停用，查询与导出也始终可用）
   */
  function queryTransactions({ category = null, status = null, actorId = null } = {}) {
    const items = Array.from(reservations.values()).filter((r) => {
      if (category && r.category !== category) return false;
      if (status && r.status !== status) return false;
      if (actorId && r.payerId !== actorId && r.payeeId !== actorId) return false;
      return true;
    });
    return items.map((r) => ({
      ...r,
      voucher: r.voucherId ? vouchersById.get(r.voucherId) || null : null,
    }));
  }

  function exportWalletSnapshot() {
    return {
      exportedAt: Date.now(),
      appDisabled: faults.isDisabled(appId),
      currencyId: currentLedger.currencyId,
      revision: currentLedger.revision,
      accounts: cloneJson(currentLedger.accounts),
      vouchers: Array.from(vouchersById.values()),
      reservations: Array.from(reservations.values()).map((r) => ({ ...r })),
      worldEffects: cloneJson(effects),
    };
  }

  /**
   * 第 5 步：中断恢复与版本回退
   * - 检查所有 pending 预约：若账本已落账则补发凭证转为 confirmed（绝不重扣）；否则按过期/未落账释放冻结额度。
   */
  function recoverPendingReservations({ now = Date.now(), releaseUnsettled = true } = {}) {
    const recoveredConfirmed = [];
    const releasedPending = [];

    for (const res of reservations.values()) {
      if (res.status !== 'pending') continue;
      const receipt = lookupLedgerReceipt(currentLedger, res.actionId);
      if (receipt) {
        const voucher = makeVoucher({
          res,
          txId: `tx_recovered_${res.actionId}`,
          revision: currentLedger.revision,
          sideEffectsApplied: [],
        });
        res.status = 'confirmed';
        res.voucherId = voucher.voucherId;
        vouchersById.set(voucher.voucherId, voucher);
        voucherByActionId.set(res.actionId, voucher.voucherId);
        recoveredConfirmed.push(voucher.voucherId);
      } else if (releaseUnsettled || now >= res.expiresAt) {
        res.status = 'recovered_released';
        res.failReason = 'RECOVERED_UNSETTLED';
        releasedPending.push(res.resId);
      }
    }

    return {
      ok: true,
      recoveredConfirmed,
      releasedPending,
    };
  }

  function rollbackToRevision(targetRevision) {
    const rb = rollbackLedgerToRevision(currentLedger, targetRevision);
    if (!rb.ok) return rb;
    currentLedger = rb.ledger;
    const snap = effectsSnapshotsByRevision.get(targetRevision);
    if (snap) {
      Object.assign(effects, cloneJson(snap));
    }
    return { ok: true, ledger: currentLedger, worldEffects: cloneJson(effects) };
  }

  return {
    reserve,
    confirm,
    cancelReservation,
    getVoucher,
    verifyVoucher,
    queryTransactions,
    exportWalletSnapshot,
    recoverPendingReservations,
    rollbackToRevision,
    getLedger: () => currentLedger,
    getWorldEffects: () => cloneJson(effects),
    getFaultRegistry: () => faults,
  };
}
