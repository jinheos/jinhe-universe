const presets = { scene: '金河场景', native: '酒馆原生', solid: '纯色背景' };
const tones = { ivory: '暖白', mint: '浅绿', snow: '亮白' };

export function normalizeAppearance(value) {
  const range = (n, d, max) => Number.isFinite(n) ? Math.max(0, Math.min(max, Math.round(n))) : d;
  return {
    mode: Object.hasOwn(presets, value?.mode) ? value.mode : 'scene',
    eye: value?.eye === true,
    tone: Object.hasOwn(tones, value?.tone) ? value.tone : 'ivory',
    opacity: range(value?.opacity, 84, 100),
    dim: range(value?.dim, 0, 90),
    blur: range(value?.blur, 0, 12),
    shadow: value?.shadow === true,
  };
}

export function appearanceKey(session) {
  if (!session?.instanceId || !session.userSpace || session.isGroup) return '';
  return 'jh.read.811.' + JSON.stringify([session.userSpace, session.instanceId]);
}

export function createAppearancePanel({ el, getSession, refresh, toast }) {
  let key, prefs, draft, dialog;
  function dispose() {
    draft = null;
    dialog?.close();
    dialog?.remove();
    dialog = null;
  }
  function clear() {
    dispose();
    key = undefined;
    if (typeof document === 'undefined' || !document.body) return;
    const body = document.body;
    delete body.dataset.jhBackground;
    delete body.dataset.jhEye;
    delete body.dataset.jhShadow;
    for (const name of ['paper', 'dim', 'blur']) body.style?.removeProperty?.('--jh-reader-' + name);
  }
  function paint() {
    const data = draft || prefs;
    const body = document.body;
    body.dataset.jhBackground = data.mode;
    body.dataset.jhEye = data.eye ? data.tone : 'off';
    body.dataset.jhShadow = data.shadow ? 'on' : 'off';
    body.style?.setProperty?.('--jh-reader-paper', String(data.opacity / 100));
    body.style?.setProperty?.('--jh-reader-dim', String(data.dim / 100));
    body.style?.setProperty?.('--jh-reader-blur', data.blur + 'px');
    return data.mode;
  }
  function sync(session) {
    const next = appearanceKey(session);
    if (key !== next) {
      dispose();
      key = next;
      let saved;
      try { if (key) saved = JSON.parse(localStorage.getItem(key)); } catch { /* 临时阅读 */ }
      prefs = normalizeAppearance(saved);
    }
    return paint();
  }
  function open() {
    if (dialog) return;
    sync(getSession?.());
    draft = { ...prefs };
    const cancel = () => { dispose(); refresh(); };
    const apply = () => {
      if (!draft || key !== appearanceKey(getSession?.())) return cancel();
      prefs = normalizeAppearance(draft);
      try {
        if (key) localStorage.setItem(key, JSON.stringify(prefs));
      } catch { toast('浏览器未保存偏好，本次舞台仍可使用。', 'warning'); }
      cancel();
    };
    dialog = el('dialog', { id: 'jh-reader', 'aria-label': '背景与阅读', onCancel: e => { e.preventDefault(); cancel(); } });
    const button = (text, onClick) => el('button', { type: 'button', text, onClick });
    const options = (field, choices) => el('div', { className: 'jh-reader-options' },
      Object.entries(choices).map(([value, label]) => {
        const item = button(label, () => {
          draft[field] = value;
          update();
          if (field === 'mode') refresh();
        });
        item.dataset[field] = value;
        return item;
      }));
    const slider = (field, label, max, unit) => {
      const out = el('output', {});
      const input = el('input', { name: field, type: 'range', min: 0, max, 'aria-label': label,
        onInput: e => {
          draft[field] = Number(e.target.value);
          out.textContent = draft[field] + unit;
          paint();
        } });
      input.dataset.unit = unit;
      return el('label', {}, [label, input, out]);
    };
    const eye = button('护眼阅读', () => { draft.eye = !draft.eye; update(); });
    const shadow = button('文字阴影', () => { draft.shadow = !draft.shadow; update(); });
    const extra = el('section', {}, [options('tone', tones), slider('opacity', '正文底色', 100, '%'), shadow]);
    const lighting = el('section', {}, [slider('dim', '背景压暗', 90, '%'), slider('blur', '背景模糊', 12, 'px')]);
    const reset = button('恢复默认', () => { draft = normalizeAppearance(); update(); refresh(); });
    const area = el('div', { className: 'jh-reader-actions' }, [reset, button('取消', cancel), button('应用', apply)]);
    dialog.append(el('header', {}, ['背景与阅读', el('small', { text: key ? '只记住这张卡' : '仅本次舞台' })]),
      options('mode', presets), lighting, eye, extra, area);
    function update() {
      paint();
      for (const field of ['mode', 'tone']) {
        for (const item of dialog.querySelectorAll('[data-' + field + ']')) {
          item.setAttribute('aria-pressed', String(draft[field] === item.dataset[field]));
        }
      }
      eye.setAttribute('aria-pressed', String(draft.eye));
      shadow.setAttribute('aria-pressed', String(draft.shadow));
      extra.hidden = !draft.eye;
      lighting.hidden = draft.mode === 'solid';
      for (const input of dialog.querySelectorAll('input')) {
        input.value = draft[input.name];
        input.nextElementSibling.textContent = input.value + input.dataset.unit;
      }
    }
    document.body.appendChild(dialog);
    update();
    dialog.showModal();
  }
  return { open, sync, clear };
}
