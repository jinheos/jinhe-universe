/**
 * 金河宇宙 OS 7.0 · 酒馆宿主适配与按需界面代理（S1.1）
 *
 * 职责：
 * 1. 统一安全读取 SillyTavern.getContext() 与探测宿主公开能力
 * 2. 为高体积 UI 控制器（大中枢抽屉、伴侣栏、沉浸舞台、楼层绘卷、气泡挂载、成就弹窗）
 *    提供按需懒加载代理：未打开/未启用时零加载、并发调用合并、失败清坏缓存可重试
 * 3. 为独立浮窗（细察、图谱、暗室私访、灯箱）提供按 DOM 存在性按需关闭，避免首屏静态导入
 */

export function getSTContext() {
  try {
    if (typeof globalThis.SillyTavern?.getContext === 'function') {
      return globalThis.SillyTavern.getContext();
    }
  } catch {
    // 忽略非酒馆宿主环境
  }
  return null;
}

export function probeHostCapabilities(ctx = null) {
  const live = ctx || getSTContext();
  if (!live) {
    return {
      inSillyTavern: false,
      isGroupChat: false,
      hasSetExtensionPrompt: false,
      hasEventSource: false,
      hasCharacters: false,
      hasGetCurrentChatId: false,
      hasSaveChat: false,
      hasSlashCommands: false,
      hasGenerate: false,
    };
  }
  return {
    inSillyTavern: true,
    isGroupChat: Boolean(live.groupId),
    hasSetExtensionPrompt: typeof live.setExtensionPrompt === 'function',
    hasEventSource: Boolean(live.eventSource && live.event_types),
    hasCharacters: Array.isArray(live.characters),
    hasGetCurrentChatId: typeof live.getCurrentChatId === 'function',
    hasSaveChat: typeof live.saveChat === 'function' || typeof live.saveMetadata === 'function',
    hasSlashCommands: Boolean(
      live.SlashCommandParser &&
      typeof live.SlashCommandParser.addCommandObject === 'function' &&
      live.SlashCommand &&
      typeof live.SlashCommand.fromProps === 'function',
    ),
    hasGenerate: typeof live.Generate === 'function',
  };
}

/**
 * 创建按需实例化的 UI 控制器句柄：
 * - ensure(): 合并并发加载与实例化，加载或实例化失败自动清坏缓存并允许重试
 * - peek(): 零成本同步获取已实例化对象（未加载时返回 null）
 * - callIfLoaded(method, ...args): 若已实例化则同步调用，否则静默返回 fallback
 * - callLazy(method, ...args): 按需加载并实例化后调用目标方法
 */
export function createLazyUiHandle({ loader, key, factoryName, createOptions, onError = null }) {
  let instance = null;
  let creating = null;

  async function ensure() {
    if (instance) return instance;
    if (creating) return creating;
    creating = loader
      .load(key)
      .then((mod) => {
        const factory = mod?.[factoryName];
        if (typeof factory !== 'function') {
          throw new Error(`Lazy UI factory "${factoryName}" not found in module "${key}"`);
        }
        const opts = typeof createOptions === 'function' ? createOptions() : createOptions;
        instance = factory(opts);
        creating = null;
        return instance;
      })
      .catch((err) => {
        creating = null;
        instance = null;
        if (typeof onError === 'function') {
          try {
            onError(err, key);
          } catch {
            // ignore error callback failures
          }
        }
        throw err;
      });
    return creating;
  }

  function peek() {
    return instance;
  }

  function callIfLoaded(method, ...args) {
    if (instance && typeof instance[method] === 'function') {
      return instance[method](...args);
    }
    return undefined;
  }

  function callLazy(method, ...args) {
    if (instance && typeof instance[method] === 'function') {
      return instance[method](...args);
    }
    return ensure()
      .then((inst) => (typeof inst?.[method] === 'function' ? inst[method](...args) : undefined))
      .catch(() => undefined);
  }

  function reset() {
    instance = null;
    creating = null;
  }

  return {
    ensure,
    peek,
    callIfLoaded,
    callLazy,
    reset,
  };
}

/**
 * 若对应浮层 DOM 当前未挂载，则零成本跳过；若已挂载，则按需加载模块并调用关闭方法。
 */
export function closeOverlayIfMounted({ overlayId, loader, key, closeFnName }) {
  if (typeof document === 'undefined') return;
  const el = document.getElementById(overlayId);
  if (!el) return;
  const cached = loader.getLoaded(key);
  if (cached && typeof cached[closeFnName] === 'function') {
    cached[closeFnName]();
    return;
  }
  loader
    .load(key)
    .then((mod) => {
      if (typeof mod?.[closeFnName] === 'function') {
        mod[closeFnName]();
      } else if (el.parentNode) {
        el.remove();
      }
    })
    .catch(() => {
      if (el.parentNode) el.remove();
    });
}
