/**
 * 金河宇宙 OS v5.0「万世流芳」· SillyTavern 世界书安全同步服务（Worldbook Sync）
 *
 * 职责：
 * 1. 探测当前聊天世界书槽位（ctx.chatMetadata.world_info）与防覆盖冲突；
 * 2. 模式 A（首选）：空槽或已为金河托管书 → POST /api/worldinfo/edit 写入独立世界书并更新 chatMetadata.world_info + saveMetadata()；
 * 3. 模式 B1（无损追加）：已有玩家自用世界书 → 拦截询问，确认后先读原书，仅替换/移除金河托管条目，玩家原条目逐字节保留；
 * 4. 模式 B2（零侵入兜底）：宿主无接口或玩家偏好内置 → 不触碰 chatMetadata.world_info，交由 context_radar.js 执行内置蓝绿灯；
 * 5. 模式 C（便携导出）：生成标准 ST 1.19.1 World Info .json 导出载荷。
 *
 * 硬红线：
 * - 绝不修改 character.data.extensions.world（原卡主世界书）或 world_info.globalSelect（全局世界书）；
 * - 绝不静默覆盖玩家已有非金河聊天世界书；
 * - 纯浏览器 ESM，严禁动态 HTML 注入、动态代码求值或 Node 模块依赖。
 */

import {
  mergeManagedEntriesIntoWorldbook,
  stripManagedEntriesFromWorldbook,
} from '../../core/worldbook_compiler.js';

export const JINHE_WORLDBOOK_PREFIX = '金河史志_';

function cleanNameToken(str, maxLen = 16) {
  return String(str || '')
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen) || 'default';
}

export function buildManagedWorldbookName({
  universeId = 'univ',
  targetEra = 'modern',
  canonKey = '',
  branchKey = 'b.main',
} = {}) {
  const uTok = cleanNameToken(universeId.replace(/^univ_/, ''), 12);
  const eraMap = { ancient: '古代', modern: '现代', wasteland: '废土' };
  const eraTok = eraMap[targetEra] || cleanNameToken(targetEra, 8);
  const shortCode = cleanNameToken(String(canonKey || '').split('::').pop() || 'v5', 8);
  const isChildBranch = Boolean(branchKey && branchKey !== 'b.main' && branchKey !== 'main');
  const branchTok = isChildBranch ? `_${cleanNameToken(branchKey.replace(/^b\./, ''), 8)}` : '';
  return `${JINHE_WORLDBOOK_PREFIX}${uTok}_${eraTok}_${shortCode}${branchTok}`;
}

export function inspectChatWorldbookSlot(stContext = null) {
  const meta = stContext?.chatMetadata && typeof stContext.chatMetadata === 'object' ? stContext.chatMetadata : null;
  const slotName = typeof meta?.world_info === 'string' ? meta.world_info.trim() : '';
  const isEmpty = !slotName;
  const isJinheManaged = !isEmpty && slotName.startsWith(JINHE_WORLDBOOK_PREFIX);
  const hasConflict = !isEmpty && !isJinheManaged;
  const hasHeaders = typeof stContext?.getRequestHeaders === 'function';
  const hasWorldInfoApi = Boolean(meta && hasHeaders);
  return {
    slotName,
    isEmpty,
    isJinheManaged,
    hasConflict,
    hasWorldInfoApi,
  };
}

function isValidWorldbookData(data) {
  return Boolean(
    data
    && typeof data === 'object'
    && !Array.isArray(data)
    && data.entries
    && typeof data.entries === 'object'
    && !Array.isArray(data.entries),
  );
}

async function postWorldInfoApi(endpoint, payload, { stContext, fetchImpl, requireJson = false }) {
  const fn = fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
  if (!fn) {
    return { ok: false, error: 'NO_FETCH_API', data: null };
  }
  const headers = typeof stContext?.getRequestHeaders === 'function'
    ? { 'Content-Type': 'application/json', ...(stContext.getRequestHeaders() || {}) }
    : { 'Content-Type': 'application/json' };
  try {
    const resp = await fn(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!resp || !resp.ok) {
      return { ok: false, error: `HTTP_${resp?.status || 'ERR'}`, data: null };
    }
    let data = null;
    try {
      data = await resp.json();
    } catch {
      if (requireJson) {
        return { ok: false, error: 'INVALID_JSON_RESPONSE', data: null };
      }
      data = { ok: true };
    }
    return { ok: true, error: null, data };
  } catch (err) {
    return { ok: false, error: err?.message || 'NETWORK_ERROR', data: null };
  }
}

/**
 * 同步编译后的蓝绿灯世界书到宿主或内置引擎
 * mode: 'auto' | 'standalone_a' | 'append_b1' | 'builtin_b2'
 */
export async function syncWorldbookToHost({
  stContext = null,
  fetchImpl = null,
  compiledBook,
  canon,
  frequency = 'natural',
  lengthMode = null,
  mode = 'auto',
  branchKey = 'b.main',
  allowCrossEraHistory = true,
  originalWorld = false,
  prevBinding = null,
} = {}) {
  const effectiveOff = !allowCrossEraHistory || originalWorld || frequency === 'off';
  const resolvedLengthMode = lengthMode === 'compact' || lengthMode === 'unlimited'
    ? lengthMode
    : (compiledBook?.meta?.lengthMode === 'compact' ? 'compact' : (prevBinding?.lengthMode === 'compact' ? 'compact' : 'unlimited'));
  const canonKey = canon?.canonKey || compiledBook?.meta?.canonKey || '';
  const universeId = canon?.universeId || 'univ_default';
  const targetEra = canon?.targetEra || 'modern';

  if (effectiveOff) {
    let unboundResult = null;
    if (prevBinding && (prevBinding.mode === 'standalone_a' || prevBinding.mode === 'append_b1')) {
      unboundResult = await unbindWorldbookFromHost({ stContext, fetchImpl, bindingRecord: prevBinding });
      if (!unboundResult?.ok) {
        return {
          ok: false,
          code: unboundResult?.code || 'UNBIND_PREVIOUS_FAILED',
          error: unboundResult?.error || '切入关闭态前未能安全卸载既有托管世界书，已保留原绑定防孤立注入',
          bindingRecord: prevBinding,
        };
      }
    }
    return {
      ok: true,
      mode: 'off',
      paused: true,
      bookName: null,
      unboundPrevious: Boolean(unboundResult?.ok),
      bindingRecord: {
        mode: 'off',
        bookName: null,
        canonKey,
        universeId,
        targetEra,
        frequency: 'off',
        lengthMode: resolvedLengthMode,
        branchKey,
        updatedAt: Date.now(),
      },
    };
  }

  const slot = inspectChatWorldbookSlot(stContext);

  // 强制内置模式 B2：若先前处于原生托管模式 A / B1，先卸载防止原生 + 内置双注入
  if (mode === 'builtin_b2') {
    if (prevBinding && (prevBinding.mode === 'standalone_a' || prevBinding.mode === 'append_b1')) {
      const unbindPrev = await unbindWorldbookFromHost({ stContext, fetchImpl, bindingRecord: prevBinding });
      if (!unbindPrev?.ok) {
        return {
          ok: false,
          code: unbindPrev?.code || 'UNBIND_PREVIOUS_FAILED',
          error: unbindPrev?.error || '切换至内置蓝绿灯引擎前未能安全卸载原生世界书，已取消切换防双注入',
          bindingRecord: prevBinding,
        };
      }
    }
    return {
      ok: true,
      mode: 'builtin_b2',
      paused: false,
      bookName: null,
      entryCount: compiledBook?.meta?.totalEntries || 0,
      bindingRecord: {
        mode: 'builtin_b2',
        bookName: null,
        canonKey,
        universeId,
        targetEra,
        frequency,
        lengthMode: resolvedLengthMode,
        branchKey,
        updatedAt: Date.now(),
      },
    };
  }

  // 防覆盖核心守门：已有非金河聊天世界书且未显式选择 B1/B2，必须停步询问
  if (slot.hasConflict && (mode === 'auto' || mode === 'standalone_a')) {
    return {
      ok: false,
      needsChoice: true,
      code: 'CHAT_WORLDBOOK_CONFLICT',
      existingName: slot.slotName,
      options: ['append_b1', 'builtin_b2', 'export_c'],
      error: `当前聊天已绑定世界书「${slot.slotName}」，金河插件绝不静默覆盖，请选择无损追加或内置蓝绿灯引擎。`,
    };
  }

  // 宿主无 worldinfo API 或无 fetch → 自动优雅降级为模式 B2
  const hasFetch = Boolean(fetchImpl || typeof globalThis.fetch === 'function');
  if (!slot.hasWorldInfoApi || !hasFetch) {
    return {
      ok: true,
      mode: 'builtin_b2',
      degradedFrom: mode,
      degradeReason: 'HOST_WORLDBOOK_API_UNAVAILABLE',
      bookName: null,
      entryCount: compiledBook?.meta?.totalEntries || 0,
      bindingRecord: {
        mode: 'builtin_b2',
        bookName: null,
        canonKey,
        universeId,
        targetEra,
        frequency,
        lengthMode: resolvedLengthMode,
        branchKey,
        updatedAt: Date.now(),
      },
    };
  }

  // 模式 B1：无损追加到已有玩家聊天世界书
  if (mode === 'append_b1') {
    const metaRefAtStart = stContext?.chatMetadata || null;
    const targetName = slot.slotName;
    if (!targetName) {
      return { ok: false, code: 'NO_EXISTING_CHAT_WORLDBOOK', error: '当前聊天未绑定现有世界书，可直接使用模式 A 独立挂载。' };
    }
    let getRes = null;
    if (typeof stContext?.loadWorldInfo === 'function') {
      try {
        const loaded = await stContext.loadWorldInfo(targetName);
        if (isValidWorldbookData(loaded)) getRes = { ok: true, error: null, data: loaded };
      } catch { /* fallback to /api/worldinfo/get */ }
    }
    if (!getRes) {
      getRes = await postWorldInfoApi('/api/worldinfo/get', { name: targetName }, { stContext, fetchImpl, requireJson: true });
    }
    if (metaRefAtStart && stContext?.chatMetadata !== metaRefAtStart) {
      return { ok: false, code: 'CHAT_CHANGED', error: '读取期间已切换聊天，已取消追加以防串聊写入' };
    }
    if (!getRes.ok || !isValidWorldbookData(getRes.data)) {
      return {
        ok: true,
        mode: 'builtin_b2',
        degradedFrom: 'append_b1',
        degradeReason: getRes.error || 'INVALID_WORLDBOOK_PAYLOAD',
        bookName: null,
        entryCount: compiledBook?.meta?.totalEntries || 0,
        bindingRecord: {
          mode: 'builtin_b2',
          bookName: null,
          canonKey,
          universeId,
          targetEra,
          frequency,
          lengthMode: resolvedLengthMode,
          branchKey,
          updatedAt: Date.now(),
        },
      };
    }
    const mergedBook = mergeManagedEntriesIntoWorldbook(getRes.data, compiledBook, canonKey);
    let editOk = false;
    let editErr = '';
    if (typeof stContext?.saveWorldInfo === 'function') {
      try {
        await stContext.saveWorldInfo(targetName, mergedBook, true);
        editOk = true;
      } catch (err) {
        editErr = err?.message || 'HOST_SAVE_WORLD_INFO_FAILED';
      }
    }
    if (!editOk) {
      const editRes = await postWorldInfoApi('/api/worldinfo/edit', { name: targetName, data: mergedBook }, { stContext, fetchImpl });
      editOk = editRes.ok;
      editErr = editRes.error || editErr;
    }
    if (!editOk) {
      return { ok: false, code: 'WORLDBOOK_EDIT_FAILED', error: editErr || '写入世界书失败' };
    }
    try {
      if (typeof stContext?.updateWorldInfoList === 'function') await stContext.updateWorldInfoList();
    } catch { /* ignore host UI sync error */ }
    return {
      ok: true,
      mode: 'append_b1',
      bookName: targetName,
      entryCount: Object.keys(mergedBook.entries || {}).length,
      managedCount: compiledBook?.meta?.totalEntries || 0,
      bindingRecord: {
        mode: 'append_b1',
        bookName: targetName,
        canonKey,
        universeId,
        targetEra,
        frequency,
        lengthMode: resolvedLengthMode,
        branchKey,
        updatedAt: Date.now(),
      },
    };
  }

  // 模式 A：创建或更新独立托管聊天世界书（记录写入前的 chatMetadata 引用防切聊竞态）
  const metaRefAtStart = stContext?.chatMetadata || null;
  const bookName = buildManagedWorldbookName({ universeId, targetEra, canonKey, branchKey });
  const payloadBook = { entries: compiledBook?.entries || {} };
  let editOk = false;
  let editErr = '';
  if (typeof stContext?.saveWorldInfo === 'function') {
    try {
      await stContext.saveWorldInfo(bookName, payloadBook, true);
      editOk = true;
    } catch (err) {
      editErr = err?.message || 'HOST_SAVE_WORLD_INFO_FAILED';
    }
  }
  if (!editOk) {
    const editRes = await postWorldInfoApi('/api/worldinfo/edit', { name: bookName, data: payloadBook }, { stContext, fetchImpl });
    editOk = editRes.ok;
    editErr = editRes.error || editErr;
  }
  if (!editOk) {
    // 宿主写接口失败时安全降级为模式 B2
    return {
      ok: true,
      mode: 'builtin_b2',
      degradedFrom: 'standalone_a',
      degradeReason: editErr || 'WORLDBOOK_EDIT_FAILED',
      bookName: null,
      entryCount: compiledBook?.meta?.totalEntries || 0,
      bindingRecord: {
        mode: 'builtin_b2',
        bookName: null,
        canonKey,
        universeId,
        targetEra,
        frequency,
        lengthMode: resolvedLengthMode,
        branchKey,
        updatedAt: Date.now(),
      },
    };
  }

  if (metaRefAtStart && stContext?.chatMetadata !== metaRefAtStart) {
    return { ok: false, code: 'CHAT_CHANGED', error: '写入期间已切换聊天，已取消绑定以防覆写新聊天槽位' };
  }

  // 仅更新当前聊天槽位，绝不触碰 character.data.extensions.world 或 globalSelect
  stContext.chatMetadata.world_info = bookName;
  if (typeof stContext.saveMetadata === 'function') {
    await stContext.saveMetadata();
  }
  try {
    if (typeof stContext?.updateWorldInfoList === 'function') await stContext.updateWorldInfoList();
  } catch { /* ignore host UI sync error */ }

  return {
    ok: true,
    mode: 'standalone_a',
    bookName,
    entryCount: compiledBook?.meta?.totalEntries || 0,
    bindingRecord: {
      mode: 'standalone_a',
      bookName,
      canonKey,
      universeId,
      targetEra,
      frequency,
      lengthMode: resolvedLengthMode,
      branchKey,
      updatedAt: Date.now(),
    },
  };
}

/**
 * 忘碑 / 卸载托管世界书
 */
export async function unbindWorldbookFromHost({
  stContext = null,
  fetchImpl = null,
  bindingRecord = null,
} = {}) {
  if (!bindingRecord || bindingRecord.mode === 'builtin_b2' || bindingRecord.mode === 'off') {
    return { ok: true, mode: bindingRecord?.mode || 'builtin_b2', unbound: true, removedCount: 0 };
  }

  if (bindingRecord.mode === 'standalone_a') {
    const meta = stContext?.chatMetadata;
    let clearedSlot = false;
    if (meta && typeof meta.world_info === 'string') {
      const exactMatch = bindingRecord.bookName && meta.world_info === bindingRecord.bookName;
      const prefixFallback = !bindingRecord.bookName && meta.world_info.startsWith(JINHE_WORLDBOOK_PREFIX);
      if (exactMatch || prefixFallback) {
        const prevSlot = meta.world_info;
        meta.world_info = '';
        clearedSlot = true;
        if (typeof stContext.saveMetadata === 'function') {
          try {
            await stContext.saveMetadata();
          } catch (err) {
            meta.world_info = prevSlot;
            return { ok: false, code: 'SAVE_METADATA_FAILED', error: err?.message || '保存解绑元数据失败' };
          }
        }
      }
    }
    try {
      if (typeof stContext?.updateWorldInfoList === 'function') await stContext.updateWorldInfoList();
    } catch { /* ignore */ }
    return { ok: true, mode: 'standalone_a', unbound: true, clearedSlot };
  }

  if (bindingRecord.mode === 'append_b1') {
    const metaRefAtStart = stContext?.chatMetadata || null;
    const targetName = bindingRecord.bookName || stContext?.chatMetadata?.world_info || '';
    if (!targetName) {
      return { ok: true, mode: 'append_b1', unbound: true, removedCount: 0 };
    }
    let getRes = null;
    if (typeof stContext?.loadWorldInfo === 'function') {
      try {
        const loaded = await stContext.loadWorldInfo(targetName);
        if (isValidWorldbookData(loaded)) getRes = { ok: true, error: null, data: loaded };
      } catch { /* fallback to /api/worldinfo/get */ }
    }
    if (!getRes) {
      getRes = await postWorldInfoApi('/api/worldinfo/get', { name: targetName }, { stContext, fetchImpl, requireJson: true });
    }
    if (metaRefAtStart && stContext?.chatMetadata !== metaRefAtStart) {
      return { ok: false, code: 'CHAT_CHANGED', error: '卸载期间已切换聊天，已取消写回' };
    }
    if (!getRes.ok || !isValidWorldbookData(getRes.data)) {
      return { ok: false, code: 'WORLDBOOK_GET_FAILED', error: getRes.error || '原聊天世界书结构异常，为保护原条目已拒绝写回' };
    }
    const { book, removedCount, preservedCount } = stripManagedEntriesFromWorldbook(getRes.data, {
      canonKey: bindingRecord.canonKey || null,
    });
    let editOk = false;
    let editErr = '';
    if (typeof stContext?.saveWorldInfo === 'function') {
      try {
        await stContext.saveWorldInfo(targetName, book, true);
        editOk = true;
      } catch (err) {
        editErr = err?.message || 'HOST_SAVE_WORLD_INFO_FAILED';
      }
    }
    if (!editOk) {
      const editRes = await postWorldInfoApi('/api/worldinfo/edit', { name: targetName, data: book }, { stContext, fetchImpl });
      editOk = editRes.ok;
      editErr = editRes.error || editErr;
    }
    if (!editOk) {
      return { ok: false, code: 'WORLDBOOK_EDIT_FAILED', error: editErr || '写回清理后的世界书失败' };
    }
    try {
      if (typeof stContext?.updateWorldInfoList === 'function') await stContext.updateWorldInfoList();
    } catch { /* ignore */ }
    return {
      ok: true,
      mode: 'append_b1',
      unbound: true,
      bookName: targetName,
      removedCount,
      preservedCount,
    };
  }

  return { ok: true, mode: bindingRecord.mode, unbound: true };
}

/**
 * 模式 C：构造标准 SillyTavern .json 世界书导出数据
 */
export function buildWorldbookExportPayload(compiledBook, { filenameBase = '金河史志' } = {}) {
  const safeBase = cleanNameToken(filenameBase, 40) || '金河史志';
  const payload = {
    entries: compiledBook?.entries || {},
  };
  return {
    filename: `${safeBase}.json`,
    mimeType: 'application/json',
    jsonText: JSON.stringify(payload, null, 2),
  };
}
