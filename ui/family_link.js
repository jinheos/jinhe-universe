// Only request navigation. Data and write access stay inside the current book.
export function openFamilySection(api, section) {
  if (!api?.family?.enabled?.() || typeof document === 'undefined') return false;
  const last = document.querySelectorAll('#chat .mes');
  const frames = last[last.length - 1]?.querySelectorAll('iframe') || [];
  for (const frame of frames) {
    const doc = frame.contentDocument;
    if (!doc?.getElementById('jc-shell')) continue;
    const event = new CustomEvent('jh-family-open', { detail: section, cancelable: true });
    if (!doc.dispatchEvent(event)) return true;
  }
  return false;
}
