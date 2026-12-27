/**
 * 金河宇宙 OS · 零大文件 Web Audio 轻拟音总线（默认静音，一键开关）
 *
 * 不携带任何 MP3/WAV 二进制资源，纯 Web Audio 合成 4 种短促氛围拟音：
 * - seal     : 木印落纸（沉闷低频脉冲）
 * - page     : 宣纸轻翻（柔和短噪声包络）
 * - envelope : 火漆启封（脆裂微响）
 * - relic    : 银簪/古物清响（清越短泛音）
 */

export function createSoundBus({ isEnabled = () => false } = {}) {
  let audioCtx = null;

  function ensureCtx() {
    if (audioCtx) return audioCtx;
    const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();
      return audioCtx;
    } catch {
      return null;
    }
  }

  function play(kind) {
    if (!isEnabled()) return false;
    const ctx = ensureCtx();
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.connect(ctx.destination);

      if (kind === 'seal') {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.12);
        return true;
      }

      if (kind === 'relic') {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1180, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.25);
        return true;
      }

      // page / envelope：短促柔和带通噪声
      const dur = kind === 'envelope' ? 0.08 : 0.12;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.45));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = kind === 'envelope' ? 1800 : 900;
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      src.start(now);
      return true;
    } catch {
      return false;
    }
  }

  function suspend() {
    if (!audioCtx || typeof audioCtx.suspend !== 'function') return;
    try {
      if (audioCtx.state === 'running') {
        audioCtx.suspend().catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  function dispose() {
    if (!audioCtx) return;
    const ctx = audioCtx;
    audioCtx = null;
    try {
      if (typeof ctx.close === 'function' && ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  return { play, suspend, dispose };
}
