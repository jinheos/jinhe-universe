import { probeOptionalServer } from './server_probe.js';

function makeReverseId() {
  const rand =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 6)}`;
  return `rev_${Date.now()}_${rand}`;
}

function stripOwnershipFields(record) {
  if (!record || typeof record !== 'object') return record;
  const { r7Owner: _owner, r7AttachedOnly: _attached, ...clean } = record;
  return clean;
}

function normalizeScope(scope) {
  const cardId = String(scope?.cardId || '').trim();
  const chatKey = String(scope?.chatKey || '').trim();
  const branchKey = String(scope?.branchKey || 'b.main').trim() || 'b.main';
  if (!cardId || !chatKey || !branchKey || [cardId, chatKey, branchKey].some((x) => x.includes('::'))) {
    throw new Error('请选择有独立编号且不含非法分隔符的单人聊天分支');
  }
  return { cardId, chatKey, branchKey, spaceId: [cardId, chatKey, branchKey].join('::') };
}

// A local ownership marker and a snapshot are committed together. Never use the snapshot for offline writes.
export function createServerLedger(store, fetcher = (...args) => globalThis.fetch(...args)) {
  const base = '/api/plugins/jinhe-universe/migration/';

  async function request(method, body) {
    const headers = globalThis.SillyTavern?.getContext?.()?.getRequestHeaders?.() || {};
    const query = method === 'status';
    const res = await fetcher(base + method + (query ? '?spaceId=' + encodeURIComponent(body.spaceId) : ''), {
      method: query ? 'GET' : 'POST',
      credentials: 'same-origin',
      redirect: 'error',
      headers: { ...headers, 'Content-Type': 'application/json' },
      ...(query ? {} : { body: JSON.stringify(body) }),
      signal: globalThis.AbortSignal?.timeout?.(10000),
    });
    const msg = await res.json();
    if (!res.ok || !msg.ok) {
      const err = new Error(msg?.error?.message || '后端请求未完成，未切换至本地写入');
      err.code = msg?.error?.code || 'SERVER_ERROR';
      err.status = res.status;
      throw err;
    }
    return msg.data;
  }

  const probe = () => probeOptionalServer({ enabled: true, fetchImpl: fetcher });
  const remote = (marker, patch = {}) =>
    request('ledger', { spaceId: marker.spaceId, generation: marker.generation, ...patch });

  function matchesRemoteLedger(ledger, { cardId, chatKey, branchKey }) {
    return Boolean(
      ledger &&
        typeof ledger === 'object' &&
        !ledger.r7Owner &&
        ledger.accounts &&
        ledger.cardId === cardId &&
        ledger.chatKey === chatKey &&
        ledger.branchKey === branchKey &&
        ledger.userSpace === store.userSpace,
    );
  }

  async function change(key, old, value) {
    const result = await store.driver.compareAndPut('ledgers', key, (current) =>
      JSON.stringify(current) === JSON.stringify(old) ? { allow: true, value } : { allow: false },
    );
    if (!result?.allow) throw new Error('本地账本在操作中发生变化，请刷新核对');
    return value;
  }

  async function executeReverse(key, currentRec, scope) {
    const { cardId, chatKey, branchKey, spaceId } = scope;
    const marker = currentRec.r7Owner;
    if (!marker || marker.spaceId !== spaceId) {
      throw new Error('归属标记与当前聊天分支不匹配，已停写');
    }
    const reverseId = marker.reverseId || makeReverseId();
    let workingRec = currentRec;
    if (marker.state !== 'reversing' || !marker.reverseId) {
      const nextRec = {
        ...currentRec,
        r7Owner: { ...marker, state: 'reversing', reverseId },
      };
      workingRec = await change(key, currentRec, nextRec);
    }

    let result;
    try {
      result = await request('reverse', {
        spaceId,
        generation: marker.generation,
        reverseId,
      });
    } catch (err) {
      // 仅在网络/5xx 不确定时保留 reversing + reverseId 待原端幂等重试；
      // 若服务端明确 409 拒绝（如已被他端回迁、主存不在服务端或代次过期），清除临时 reversing 锁回到旧指针态，
      // 仍禁止本地写并允许后续在服务端重新接管时同步新代次。
      if (
        err?.code === 'REVERSE_ALREADY_CLAIMED' ||
        err?.code === 'LEDGER_CONFLICT' ||
        err?.code === 'STALE_GENERATION' ||
        err?.code === 'STORAGE_OWNER_NOT_SERVER'
      ) {
        try {
          const restoredPointer = { ...marker, state: 'server' };
          delete restoredPointer.reverseId;
          await change(key, workingRec, { ...workingRec, r7Owner: restoredPointer });
        } catch {
          // 忽略并发清理失败
        }
      }
      throw err;
    }

    const bundle = result?.bundle;
    const [ledger] = Array.isArray(bundle?.ledgers) ? bundle.ledgers : [];
    if (
      bundle?.spaceId !== spaceId ||
      bundle?.cardId !== cardId ||
      bundle?.chatKey !== chatKey ||
      bundle?.branchKey !== branchKey ||
      !matchesRemoteLedger(ledger, scope) ||
      result.generation !== marker.generation + 1
    ) {
      throw new Error('回迁内容或分支校验不符，已停写');
    }
    const cleanLedger = stripOwnershipFields(ledger);
    await change(key, workingRec, { ...cleanLedger, r7Generation: result.generation });
    return '回迁完成，当前使用本地账本';
  }

  async function resolvePendingSwitch(key, old, scope, direction) {
    const { spaceId } = scope;
    const marker = old.r7Owner;
    const expectedSourceGen = Number(marker.sourceGeneration ?? Number(marker.generation) - 1);
    const status = await request('status', { spaceId });

    // 情况 A：服务端确认尚未接管，安全解除本地 switching 锁恢复原本地账本
    const serverNeverSwitched =
      !status.storageOwner ||
      (status.storageOwner === 'local' && Number(status.generation || 1) === expectedSourceGen);
    if (serverNeverSwitched) {
      const restored = stripOwnershipFields(old);
      if (!restored?.accounts) {
        throw new Error('待核对记录缺少完整本地账本，无法自动恢复，请手动核对');
      }
      await change(key, old, restored);
      if (direction === 'local') {
        return { done: true, message: '服务端未完成切换，已安全解除锁定并恢复本地账本' };
      }
      return { done: false, localRecord: restored, status };
    }

    // 情况 B：服务端其实已完成切换（例如切换回包在网络中丢失）
    if (status.storageOwner === 'server' && status.generation === marker.generation) {
      const activeMarker = {
        spaceId,
        generation: marker.generation,
        migrationId: marker.migrationId,
        state: 'server',
      };
      const promoted = await change(key, old, { ...old, r7Owner: activeMarker });
      if (direction === 'server') {
        const check = await remote(activeMarker);
        if (!matchesRemoteLedger(check.ledger, scope)) {
          throw new Error('服务端账本归属核对失败，请回迁检查');
        }
        return { done: true, message: '已确认服务端接管并恢复连接' };
      }
      return { done: true, message: await executeReverse(key, promoted, scope) };
    }

    throw new Error('迁移状态与服务端代次不一致，请核对后再操作');
  }

  async function transfer(rawScope, direction) {
    const scope = normalizeScope(rawScope);
    const { cardId, chatKey, branchKey, spaceId } = scope;
    const key = store._ledgerKey(cardId, chatKey, branchKey);

    const run = async () => {
      const health = await probe();
      if (!health.features.storage || !health.features.ledgerSync) {
        throw new Error('未连接支持完整账本的服务端');
      }

      let old = await store.driver.get('ledgers', key);
      let marker = old?.r7Owner || null;

      if (marker && marker.spaceId && marker.spaceId !== spaceId) {
        throw new Error('本地归属标记与当前分支不匹配，拒绝迁移');
      }

      // 优先恢复中断在 switching 态的迁移，绝不锁死本地账本
      if (marker?.state === 'switching') {
        const resolved = await resolvePendingSwitch(key, old, scope, direction);
        if (resolved.done) return resolved.message;
        old = resolved.localRecord;
        marker = null;
      }

      if (direction === 'local') {
        if (!marker) throw new Error('账本已在本地');
        return executeReverse(key, old, scope);
      }

      const status = await request('status', { spaceId });

      // 跨设备关联：本机无本地账本，但服务端已有合法主账本 → 写入纯归属指针，绝不伪造离线可写副本
      if (!old) {
        if (status.storageOwner === 'server' && Number.isInteger(status.generation)) {
          const pointerMarker = { spaceId, generation: status.generation, state: 'server' };
          const check = await remote(pointerMarker);
          if (!matchesRemoteLedger(check.ledger, scope)) {
            throw new Error('服务端账本归属或分支与当前会话不符，拒绝关联');
          }
          await change(key, null, {
            userSpace: store.userSpace,
            cardId,
            chatKey,
            branchKey,
            r7AttachedOnly: true,
            r7Owner: pointerMarker,
          });
          return '已关联服务端现有主账本（跨设备只存归属指针，离线停写）';
        }
        throw new Error('此聊天没有可迁移的插件账本');
      }

      // 已有归属标记的设备重新连接或同步新服务端代次
      if (marker) {
        if (marker.state === 'reversing') {
          throw new Error('本局正在回迁至本地，请点击“回迁本局账本到浏览器”完成或重试核对');
        }
        if (status.storageOwner === 'server' && Number.isInteger(status.generation)) {
          const targetMarker = {
            spaceId,
            generation: status.generation,
            ...(marker.migrationId ? { migrationId: marker.migrationId } : {}),
            state: 'server',
          };
          const check = await remote(targetMarker);
          if (!matchesRemoteLedger(check.ledger, scope)) {
            throw new Error('服务端账本归属或分支与当前会话不符，拒绝连接');
          }
          if (status.generation !== marker.generation || marker.state !== 'server') {
            await change(key, old, { ...old, r7Owner: targetMarker });
          }
          return '已连接服务端账本';
        }
        if (status.storageOwner === 'local') {
          throw new Error('该账本已由其他设备回迁至本地，当前设备不可写；请勿双端分叉');
        }
        throw new Error('迁移状态待核对，请重试回迁或检查服务端');
      }

      // 本机存在独立本地账本，准备迁入服务端
      if (!old.accounts) throw new Error('此聊天没有可迁移的插件账本');
      if (
        old.cardId !== cardId ||
        old.chatKey !== chatKey ||
        (old.branchKey || 'b.main') !== branchKey ||
        old.userSpace !== store.userSpace
      ) {
        throw new Error('本地账本所属会话或分支与当前不符，拒绝迁移');
      }
      if (status.storageOwner === 'server') {
        throw new Error('服务端已存在主账本，且本机也有本地账本，拒绝覆盖');
      }
      if (status.generation && status.generation !== old.r7Generation) {
        throw new Error('已有其他代次记录，拒绝覆盖');
      }

      const generation = old.r7Generation || 1;
      const staged = await request('stage', {
        cardId,
        chatKey,
        branchKey,
        spaceId,
        ledger: old,
        sourceGeneration: generation,
      });

      const pendingMarker = {
        spaceId,
        generation: generation + 1,
        sourceGeneration: generation,
        migrationId: staged.migrationId,
        state: 'switching',
      };
      const held = { ...old, r7Owner: pendingMarker };
      await change(key, old, held);

      let switchConfirmed = false;
      try {
        await request('switch', { migrationId: staged.migrationId });
        switchConfirmed = true;
      } catch (switchErr) {
        // 立刻向服务端核对真实归属：未切换则自动解封本地写入权；已切换则接续确认；断网则保锁等待重连核对
        let postStatus = null;
        try {
          postStatus = await request('status', { spaceId });
        } catch {
          throw new Error('切换请求中断且无法联系服务端，已暂停写入；网络恢复后请重新点“迁移”或“回迁”核对归属');
        }
        const neverSwitched =
          !postStatus.storageOwner ||
          (postStatus.storageOwner === 'local' && Number(postStatus.generation || 1) === generation);
        if (neverSwitched) {
          await change(key, held, old);
          throw new Error(`切换未完成，服务端未接管，已安全恢复本地写入权：${switchErr.message}`);
        }
        if (postStatus.storageOwner === 'server' && postStatus.generation === generation + 1) {
          switchConfirmed = true;
        } else {
          throw switchErr;
        }
      }

      if (!switchConfirmed) {
        throw new Error('服务端切换状态未确认，请重新核对');
      }

      const activeMarker = {
        spaceId,
        generation: generation + 1,
        migrationId: staged.migrationId,
        state: 'server',
      };
      const check = await remote(activeMarker);
      if (!matchesRemoteLedger(check.ledger, scope) || JSON.stringify(check.ledger) !== JSON.stringify(old)) {
        // 服务端已接管但核对异常：转为 server 态以便玩家立即执行回迁，不误解封本地造成双写
        await change(key, held, { ...old, r7Owner: activeMarker });
        throw new Error('迁移核对失败，请回迁');
      }
      await change(key, held, { ...old, r7Owner: activeMarker });
      return '本局账本已核对，服务端为唯一写入方。其他资料留在本地';
    };

    return typeof store._withLedgerLock === 'function' ? store._withLedgerLock(key, run) : run();
  }

  return { probe, transfer, remote };
}
