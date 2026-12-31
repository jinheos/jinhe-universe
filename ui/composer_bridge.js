/**
 * 金河宇宙 OS · 沉浸模式 / 原生酒馆双端输入框统一同步桥（纯浏览器 ESM，零 DOM 副作用）
 *
 * 解决痛点：
 * - 沉浸舞台使用独立的底部输入框 (#jinhe-stage-input)，原生 #send_textarea 被隐藏；
 * - 过去所有「带入剧情 / 拟入酒馆输入框」按钮只写 #send_textarea，导致沉浸模式下看不到已填入的文本；
 * - 本模块统一把文本同时写入「当前激活的沉浸输入框」与「原生 #send_textarea」，并支持反向镜像防丢草稿。
 */

let stageComposerBridge = null;
let syncingFromBridge = false;

export function registerImmersiveComposer(bridge) {
  stageComposerBridge = bridge && typeof bridge.setValue === 'function' ? bridge : null;
  return () => {
    if (stageComposerBridge === bridge) stageComposerBridge = null;
  };
}

export function isSyncingComposerFromBridge() {
  return syncingFromBridge;
}

function mergeText(existing, incoming, append) {
  const prev = String(existing || '');
  const next = String(incoming || '').trim();
  if (!next) return prev;
  if (!append) return next;
  const trimmedPrev = prev.trim();
  if (!trimmedPrev) return next;
  if (prev.includes(next)) return prev;
  return `${prev.replace(/\s+$/, '')}\n${next}`;
}

function dispatchInputSafe(el) {
  if (!el || typeof el.dispatchEvent !== 'function') return;
  try {
    if (typeof Event === 'function') {
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  } catch {
    // ignore in minimal mock DOM
  }
}

/**
 * 统一把动作/对白草稿填入当前生效的输入框：
 * - 沉浸舞台打开时：直接写入沉浸底部输入框、自动撑高并聚焦，同时同步一份到原生 #send_textarea；
 * - 非沉浸模式时：写入原生 #send_textarea 并聚焦；
 * - 均不存在时：降级复制到剪贴板。
 */
export function fillActiveComposer(
  promptText,
  { append = true, focus = true, onToast = null, toastMsg = '' } = {},
) {
  const clean = String(promptText || '').trim();
  if (!clean) return false;

  let wroteStage = false;
  let wroteHost = false;
  let mergedStage;

  syncingFromBridge = true;
  try {
    const stageActive = Boolean(
      stageComposerBridge &&
      (typeof stageComposerBridge.isVisible !== 'function' || stageComposerBridge.isVisible()),
    );
    if (stageActive) {
      const prevStage = typeof stageComposerBridge.getValue === 'function'
        ? stageComposerBridge.getValue()
        : '';
      mergedStage = mergeText(prevStage, clean, append);
      wroteStage = Boolean(stageComposerBridge.setValue(mergedStage, { focus }));
    }

    if (typeof document !== 'undefined') {
      const hostTa = document.getElementById?.('send_textarea') || null;
      if (hostTa) {
        const mergedHost = wroteStage ? mergedStage : mergeText(hostTa.value, clean, append);
        hostTa.value = mergedHost;
        dispatchInputSafe(hostTa);
        if (!wroteStage && focus && typeof hostTa.focus === 'function') {
          hostTa.focus();
        }
        wroteHost = true;
      } else if (!wroteStage) {
        // 兜底直接按 id 查找沉浸输入框（兼容未走 register 的轻量测试 DOM）
        const stageTa = document.getElementById?.('jinhe-stage-input') || null;
        if (stageTa) {
          stageTa.value = mergeText(stageTa.value, clean, append);
          dispatchInputSafe(stageTa);
          if (focus && typeof stageTa.focus === 'function') stageTa.focus();
          wroteStage = true;
        }
      }
    }
  } finally {
    syncingFromBridge = false;
  }

  if (wroteStage || wroteHost) {
    if (typeof onToast === 'function' && toastMsg) onToast(toastMsg);
    return true;
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(clean).catch(() => {});
      if (typeof onToast === 'function') onToast(toastMsg || '已复制到剪贴板');
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export function focusActiveComposer() {
  try {
    if (stageComposerBridge && (typeof stageComposerBridge.isVisible !== 'function' || stageComposerBridge.isVisible())) {
      if (typeof stageComposerBridge.focus === 'function') {
        stageComposerBridge.focus();
        return true;
      }
    }
    if (typeof document !== 'undefined') {
      const stageTa = document.getElementById?.('jinhe-stage-input');
      if (stageTa && document.body?.classList?.contains?.('jh-immersive-stage') && typeof stageTa.focus === 'function') {
        stageTa.focus();
        return true;
      }
      const hostTa = document.getElementById?.('send_textarea');
      if (hostTa && typeof hostTa.focus === 'function') {
        hostTa.focus();
        return true;
      }
    }
  } catch {
    // ignore
  }
  return false;
}

// Restore only while both composers still contain exactly the text we appended.
export function stageAppendPreview(line) {
  const stage = stageComposerBridge?.isVisible?.() ? stageComposerBridge : null;
  const host = document.getElementById('send_textarea');
  const before = String(stage?.getValue?.() ?? host?.value ?? '');
  const mirror = host?.value;
  const part = String(line).trim();
  const value = before + (before && !before.endsWith('\n') ? '\n' : '') + part;
  const matches = (expected,other) => (!stage || stage===stageComposerBridge && stage.isVisible() && stage.getValue()===expected) &&
    (!host || host===document.getElementById('send_textarea') && host.value===other);
  const put = (text,other) => {
    syncingFromBridge=true;
    try {
      if(stage && !stage.setValue(text,{focus:false}))return false;
      if(host){host.value=other;dispatchInputSafe(host);}
      return !!(stage||host);
    } finally {syncingFromBridge=false;}
  };
  return {value, apply:()=>!!part && matches(before,mirror) && put(value,value),
    undo:()=>matches(value,value) && put(before,mirror)};
}
