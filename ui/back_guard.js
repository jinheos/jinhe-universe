/**
 * 金河宇宙 OS · 手机端系统返回键护航（逐层关闭金河浮窗，防止误退出酒馆网页）
 *
 * 原理：
 * - 打开任意金河顶层浮窗/灯箱/伴侣栏时推入一枚轻量历史哨兵（#jinhe-layer）；
 * - 监听 window popstate：若当前存在已打开的金河层，按优先级关闭最顶层并阻止页面离开。
 */

export function createMobileBackGuard({ getCloseStack } = {}) {
  let installed = false;
  let pushedDepth = 0;
  let handlingPop = false;

  function getActiveLayers() {
    const stack = typeof getCloseStack === 'function' ? getCloseStack() : [];
    return (Array.isArray(stack) ? stack : []).filter(
      (item) => item && typeof item.isOpen === 'function' && item.isOpen(),
    );
  }

  function onPopState() {
    if (handlingPop) return;
    handlingPop = true;
    try {
      const active = getActiveLayers();
      if (active.length === 0) {
        pushedDepth = 0;
        return;
      }
      // 关闭最顶层的一个金河窗口
      const top = active[active.length - 1];
      try {
        top.close();
      } catch {
        // ignore
      }
      if (pushedDepth > 0) pushedDepth -= 1;
      // 若底下还有打开的层，再补回一枚哨兵以便下次返回继续逐层收起
      if (active.length > 1) {
        pushSentinel();
      }
    } finally {
      handlingPop = false;
    }
  }

  function pushSentinel() {
    if (pushedDepth > 0) return;
    if (typeof globalThis.history?.pushState !== 'function') return;
    try {
      globalThis.history.pushState({ __jinheLayer: true, ts: Date.now() }, '');
      pushedDepth = 1;
    } catch {
      // ignore in sandboxed iframes
    }
  }

  function install() {
    if (installed || typeof globalThis.addEventListener !== 'function') return;
    installed = true;
    globalThis.addEventListener('popstate', onPopState);
  }

  function destroy() {
    if (!installed || typeof globalThis.removeEventListener !== 'function') return;
    installed = false;
    globalThis.removeEventListener('popstate', onPopState);
    pushedDepth = 0;
    handlingPop = false;
  }

  return {
    install,
    pushSentinel,
    getPushedDepth: () => pushedDepth,
    getActiveLayerCount: () => getActiveLayers().length,
    destroy,
  };
}
