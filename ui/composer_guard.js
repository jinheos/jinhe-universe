// 只观察舞台自有节点。避开赏景、弹层和切换动画，绝不操作酒馆的发送按钮。
export function watchStageComposer({ root, input, send, exit, toast }) {
  if (!root?.isConnected || typeof ResizeObserver === 'undefined' || typeof MutationObserver === 'undefined') return null;
  const composer = root.querySelector('#jinhe-stage-composer');
  const row = input.closest('.jh-stage-input-row');
  const actions = send.parentElement;
  const nodes = [composer, row, input, actions, send];
  let timer, pending = false, stopped = false, warned = false, retry = false;
  const schedule = () => {
    if (pending || stopped) return;
    pending = true;
    timer = setTimeout(check, 330);
  };
  const resize = new ResizeObserver(schedule);
  const mutations = new MutationObserver(schedule);
  const stop = () => {
    stopped = true;
    clearTimeout(timer);
    mutations.disconnect();
    resize.disconnect();
    window.removeEventListener('resize', schedule);
    document.removeEventListener('visibilitychange', schedule);
  };
  function broken(node) {
    if (!node?.isConnected || node.hidden) return true;
    const rect = node.getBoundingClientRect();
    const css = getComputedStyle(node);
    if (css.visibility !== 'visible' || Number(css.opacity) < 0.1 || rect.width < 16 || rect.height < 12) return true;
    if (node !== input && node !== send) return false;
    return css.pointerEvents === 'none' || rect.bottom < 10 || rect.top > innerHeight - 10 ||
      rect.right < 12 || rect.left > innerWidth - 12 || (node === input && rect.width < 44);
  }
  function check() {
    pending = false;
    if (stopped || document.hidden || !document.body.classList.contains('jh-immersive-stage') ||
        document.body.matches('.jh-stage-scenery,.jh-stage-quiet,.jh-stage-mobile-sheet-open,.jh-phone-open')) return;
    if (!warned && getComputedStyle(root).getPropertyValue('--jh-stage-build').trim() !== '8.5.0') {
      warned = true;
      toast('舞台样式未加载或版本不一致，请刷新页面并确认插件已完整更新。', 'warning');
    }
    if (!nodes.some(broken)) {
      retry = false;
      return;
    }
    // 透明度过渡结束后再检查，避免把淡入误判为不可用。
    if (retry || nodes.some(node => !node?.isConnected)) {
      stop();
      // 原有输入桥负责草稿交接，不触发发送。
      exit?.();
      toast('沉浸输入框不可用，已退回酒馆。请检查草稿，刷新后可重新进入。', 'warning');
      return;
    }
    for (const node of nodes) {
      if (!node?.isConnected || !broken(node)) continue;
      node.hidden = false;
      for (const key of ['display', 'opacity', 'visibility', 'pointer-events', 'transform', 'width', 'height']) {
        node.style.removeProperty(key);
      }
    }
    composer?.classList.add('jh-composer-repaired');
    retry = true;
    schedule();
  }
  for (const node of [document.body, root, ...nodes]) {
    if (!node) continue;
    mutations.observe(node, { attributes: true, attributeFilter: ['class', 'hidden', 'style'], childList: true });
    if (nodes.includes(node)) resize.observe(node);
  }
  window.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', schedule);
  schedule();
  return { schedule, stop };
}
