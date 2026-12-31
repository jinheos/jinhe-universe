import { DEFAULT_BRANCH_KEY } from '../core/store.js';
import { createLedger, commitLedgerAction, lookupLedgerReceipt, reverseLedgerAction, rollbackLedgerToRevision } from '../core/ledger_engine.js';

export function createService({ getSessionContext, hostMode, resolveCurrentRuntime, errResp, resolveScopedChatKey, store, okResp, getCardSettlementMap }) {
  return {
    async init(
        { cardId, chatKey, branchKey = null, currencyId = 'ancient_wen', initialAccounts = {}, initialAssets = [] },
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const rt = hostMode ? resolveCurrentRuntime(ctx) : null;
        if (rt && rt.authority.economy !== 'plugin') {
          return errResp(requestId, 'AUTHORITY_CONFLICT', '当前局经济管理方为角色卡（card），插件仅提供试算，禁止由插件初始化正式账本', false, {
            conflict: { domain: 'economy', expectedAuthority: 'plugin', actualAuthority: rt.authority.economy },
          });
        }
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const res = await store.mutateLedger(cid, ckey, bkey, (existing) => {
          // 仅空账可新建；重复初始化返回现状，严禁清空旧余额、产权、流水或回执
          if (existing) {
            return { ok: true, write: false, created: false, ledger: existing };
          }
          const fresh = createLedger({
            worldId: `${cid}:${ckey}`,
            branchId: bkey,
            currencyId,
            initialAccounts,
            initialAssets,
          });
          return { ok: true, write: true, created: true, ledger: fresh };
        });
        return okResp(requestId, res.ledger);
      },
    async preview(
        { cardId, chatKey, branchKey = null, snapshot = null, currencyId = 'modern_fen', action } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const rt = resolveCurrentRuntime(ctx);
        let baseLedger = null;
        if (snapshot && typeof snapshot === 'object') {
          baseLedger = snapshot.accounts
            ? JSON.parse(JSON.stringify(snapshot))
            : createLedger({
                worldId: `${cid}:${ckey}`,
                branchId: bkey,
                currencyId: snapshot.currencyId || currencyId,
                initialAccounts: snapshot.initialAccounts || { player: { balanceMinor: Number(snapshot.balanceMinor || 0) } },
                initialAssets: Array.isArray(snapshot.initialAssets) ? snapshot.initialAssets : [],
              });
        } else {
          const stored = await store.getLedger(cid, ckey, bkey);
          baseLedger = stored ? JSON.parse(JSON.stringify(stored)) : null;
        }
        if (!baseLedger) {
          return errResp(requestId, 'NOT_FOUND', '缺少可供试算的账本快照', false);
        }
        const sim = commitLedgerAction(baseLedger, action);
        if (!sim.ok) {
          const { code, message, retryable, ...extra } = sim.error;
          return errResp(requestId, code, message, Boolean(retryable), { ...extra, status: 'preview_rejected', authority: rt.authority.economy });
        }
        return okResp(requestId, {
          status: 'preview',
          authority: rt.authority.economy,
          actionId: action?.actionId || null,
          revision: sim.ledger.revision,
          receiptId: null,
          projectedAccounts: sim.ledger.accounts,
          projectedAssets: sim.ledger.assets,
          committed: false,
        });
      },
    async requestCardSettlement(
        { cardId, chatKey, branchKey = null, action, dispatcher, timeoutMs = 1500 } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const rt = resolveCurrentRuntime(ctx);
        if (rt.authority.economy !== 'card') {
          return errResp(requestId, 'AUTHORITY_CONFLICT', '当前局经济管理方不是角色卡（card），请改用对应归属入口', false, {
            conflict: { domain: 'economy', expectedAuthority: 'card', actualAuthority: rt.authority.economy },
          });
        }
        const actionId = typeof action?.actionId === 'string' ? action.actionId.trim() : '';
        if (!actionId) {
          return errResp(requestId, 'BAD_CODE', '卡侧结算请求必须提供非空 actionId', false);
        }
        const summary = JSON.stringify({
          kind: action.kind || '',
          payerId: action.payerId || '',
          payeeId: action.payeeId || '',
          amountMinor: Number(action.amountMinor || 0),
          assetId: action.assetId || '',
        });
        const table = getCardSettlementMap(cid, ckey, bkey);
        const existing = table.get(actionId);
        if (existing) {
          if (existing.summary !== summary) {
            return errResp(requestId, 'ID_REUSE_MISMATCH', `业务号 ${actionId} 已被用于不同内容，禁止重复提交`, false, {
              existingSummary: existing.summary,
              incomingSummary: summary,
            });
          }
          if (existing.status === 'confirmed') {
            return okResp(requestId, {
              status: 'confirmed',
              actionId,
              revision: existing.revision,
              receiptId: existing.receiptId,
              authority: 'card',
              replayed: true,
              settledCount: existing.settledCount,
            });
          }
          return okResp(requestId, {
            status: 'pending_confirmation',
            code: 'PENDING_CONFIRMATION',
            actionId,
            revision: null,
            receiptId: null,
            authority: 'card',
            requiresReconciliation: true,
            settledCount: existing.settledCount,
            message: '该笔业务仍在待核对中，请先读取卡侧回执，绝不执行第二次结算',
          });
        }

        const record = {
          actionId,
          summary,
          status: 'pending_confirmation',
          receiptId: null,
          revision: null,
          settledCount: 0,
          authorizedAt: Date.now(),
        };
        table.set(actionId, record);

        if (typeof dispatcher !== 'function') {
          return okResp(requestId, {
            status: 'pending_confirmation',
            code: 'PENDING_CONFIRMATION',
            actionId,
            revision: null,
            receiptId: null,
            authority: 'card',
            requiresReconciliation: true,
            settledCount: 0,
            message: '已登记待核对请求，等待卡侧返回回执',
          });
        }

        let timer = null;
        try {
          const raceRes = await Promise.race([
            Promise.resolve().then(() => dispatcher({ ...action, actionId })),
            new Promise((resolve) => {
              timer = setTimeout(() => resolve({ __timeout: true }), Math.max(10, Number(timeoutMs) || 1500));
            }),
          ]);
          if (timer) clearTimeout(timer);
          if (!raceRes || raceRes.__timeout || !raceRes.receiptId) {
            record.status = 'pending_confirmation';
            return okResp(requestId, {
              status: 'pending_confirmation',
              code: 'PENDING_CONFIRMATION',
              actionId,
              revision: null,
              receiptId: null,
              authority: 'card',
              requiresReconciliation: true,
              settledCount: record.settledCount,
              message: '卡侧回执超时，当前显示待核对；恢复后请读取回执核销，切勿重复扣款',
            });
          }
          record.status = 'confirmed';
          record.receiptId = String(raceRes.receiptId);
          record.revision = Number.isFinite(Number(raceRes.revision)) ? Number(raceRes.revision) : 1;
          record.settledCount = 1;
          return okResp(requestId, {
            status: 'confirmed',
            actionId,
            revision: record.revision,
            receiptId: record.receiptId,
            authority: 'card',
            replayed: false,
            settledCount: record.settledCount,
          });
        } catch {
          if (timer) clearTimeout(timer);
          record.status = 'pending_confirmation';
          return okResp(requestId, {
            status: 'pending_confirmation',
            code: 'PENDING_CONFIRMATION',
            actionId,
            revision: null,
            receiptId: null,
            authority: 'card',
            requiresReconciliation: true,
            settledCount: record.settledCount,
            message: '卡侧通道中断，交易处于待核对状态，请待恢复后核查回执',
          });
        }
      },
    async reconcileCardReceipt(
        { cardId, chatKey, branchKey = null, receipt } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const actionId = typeof receipt?.actionId === 'string' ? receipt.actionId.trim() : '';
        const receiptId = typeof receipt?.receiptId === 'string' ? receipt.receiptId.trim() : '';
        if (!actionId || !receiptId) {
          return errResp(requestId, 'BAD_CODE', '卡侧回执缺少合法的 actionId 或 receiptId', false);
        }
        const table = getCardSettlementMap(cid, ckey, bkey);
        const existing = table.get(actionId);
        if (!existing) {
          return errResp(requestId, 'UNAUTHORIZED_ACTION', `拒绝未授权业务号 ${actionId} 的回执`, false, { actionId });
        }
        if (existing.status === 'confirmed') {
          if (existing.receiptId !== receiptId) {
            return errResp(requestId, 'ID_REUSE_MISMATCH', `业务号 ${actionId} 回执编号冲突`, false, {
              existingReceiptId: existing.receiptId,
              incomingReceiptId: receiptId,
            });
          }
          return okResp(requestId, {
            status: 'confirmed',
            actionId,
            revision: existing.revision,
            receiptId: existing.receiptId,
            authority: 'card',
            reconciled: true,
            replayed: true,
            settledCount: existing.settledCount,
          });
        }
        existing.status = 'confirmed';
        existing.receiptId = receiptId;
        existing.revision = Number.isFinite(Number(receipt.revision)) ? Number(receipt.revision) : 1;
        existing.settledCount = 1;
        return okResp(requestId, {
          status: 'confirmed',
          actionId,
          revision: existing.revision,
          receiptId: existing.receiptId,
          authority: 'card',
          reconciled: true,
          replayed: false,
          settledCount: existing.settledCount,
        });
      },
    async getCardSettlementStatus(
        { cardId, chatKey, branchKey = null, actionId } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const cleanId = typeof actionId === 'string' ? actionId.trim() : '';
        const table = getCardSettlementMap(cid, ckey, bkey);
        const rec = cleanId ? table.get(cleanId) || null : null;
        return okResp(requestId, rec ? { ...rec } : null);
      },
    async lookupReceipt({ cardId, chatKey, branchKey = null, actionId } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const current = await store.getLedger(cid, ckey, bkey);
        if (!current) return okResp(requestId, null);
        return okResp(requestId, lookupLedgerReceipt(current, actionId));
      },
    async reverse(
        { cardId, chatKey, branchKey = null, originalActionId, actionId, baseRevision = undefined, memo = '' } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const rt = hostMode ? resolveCurrentRuntime(ctx) : null;
        if (rt && rt.authority.economy !== 'plugin') {
          return errResp(requestId, 'AUTHORITY_CONFLICT', '当前局经济管理方为角色卡（card），禁止插件直接冲正', false);
        }
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const res = await store.mutateLedger(cid, ckey, bkey, (current) => {
          if (!current) {
            return { ok: false, write: false, error: { code: 'NOT_FOUND', message: '当前会话尚未初始化通用账本' } };
          }
          const r = reverseLedgerAction(current, { originalActionId, actionId, baseRevision, memo });
          if (!r.ok) return { ok: false, write: false, error: r.error };
          return {
            ok: true,
            write: !r.idempotentHit,
            idempotentHit: r.idempotentHit,
            receipt: r.receipt,
            ledger: r.ledger,
          };
        });
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message, Boolean(res.error.retryable));
        return okResp(requestId, {
          status: 'confirmed',
          actionId: res.receipt.actionId,
          receiptId: `${res.receipt.actionId}@r${res.receipt.revision}`,
          idempotentHit: res.idempotentHit,
          revision: res.ledger.revision,
          receipt: res.receipt,
          ledger: res.ledger,
        });
      },
    async commit({ cardId, chatKey, branchKey = null, action }, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const rt = hostMode ? resolveCurrentRuntime(ctx) : null;
        if (rt && rt.authority.economy !== 'plugin') {
          return errResp(requestId, 'AUTHORITY_CONFLICT', '当前局经济管理方为角色卡（card），插件仅提供试算，禁止直接扣款入账', false, {
            conflict: { domain: 'economy', expectedAuthority: 'plugin', actualAuthority: rt.authority.economy },
          });
        }
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const res = await store.mutateLedger(cid, ckey, bkey, (current) => {
          if (!current) {
            return {
              ok: false,
              write: false,
              error: { code: 'NOT_FOUND', message: '当前会话尚未初始化通用账本', retryable: false },
            };
          }
          const r = commitLedgerAction(current, action);
          if (!r.ok) {
            return { ok: false, write: false, error: r.error };
          }
          return {
            ok: true,
            write: !r.idempotentHit,
            idempotentHit: r.idempotentHit,
            receipt: r.receipt,
            ledger: r.ledger,
          };
        });
        if (!res.ok) {
          const { code, message, retryable, ...extra } = res.error;
          return errResp(requestId, code, message, Boolean(retryable), extra);
        }
        return okResp(requestId, {
          status: 'confirmed',
          actionId: res.receipt?.actionId || action?.actionId || null,
          receiptId: res.receipt?.receiptId || res.receipt?.actionId || null,
          idempotentHit: res.idempotentHit,
          revision: res.ledger.revision,
          receipt: res.receipt,
          ledger: res.ledger,
        });
      },
    async rollback(
        { cardId, chatKey, branchKey = null, targetRevision, baseRevision = undefined },
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const rt = hostMode ? resolveCurrentRuntime(ctx) : null;
        if (rt && rt.authority.economy !== 'plugin') {
          return errResp(requestId, 'AUTHORITY_CONFLICT', '当前局经济管理方为角色卡（card），禁止插件回滚卡侧正式账本', false, {
            conflict: { domain: 'economy', expectedAuthority: 'plugin', actualAuthority: rt.authority.economy },
          });
        }
        const cid = cardId || ctx.cardId || 'none';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const res = await store.mutateLedger(cid, ckey, bkey, (current) => {
          if (!current) {
            return {
              ok: false,
              write: false,
              error: { code: 'NOT_FOUND', message: '当前会话尚未初始化通用账本', retryable: false },
            };
          }
          const r = rollbackLedgerToRevision(current, targetRevision, { baseRevision });
          if (!r.ok) {
            return { ok: false, write: false, error: r.error };
          }
          return { ok: true, write: true, ledger: r.ledger };
        });
        if (!res.ok) {
          const { code, message, retryable, ...extra } = res.error;
          return errResp(requestId, code, message, Boolean(retryable), extra);
        }
        return okResp(requestId, res.ledger);
      }
  };
}
