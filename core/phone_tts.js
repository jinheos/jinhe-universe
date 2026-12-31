/**
 * 金河宇宙 OS 8.3 · 统一随身机 TTS 语音合成引擎（纯浏览器 ESM，懒加载，零 innerHTML）
 *
 * 支持双通道：
 * 1. browser：浏览器原生 Web Speech API（零配置开箱即响，自动优选中文声线）
 * 2. openai：OpenAI 兼容 `/v1/audio/speech` 接口（兼容 OpenAI / GPT-SoVITS / Fish Audio / CosyVoice / Edge-TTS 反代）
 *
 * 特性：
 * - 支持按角色名独立绑定音色（actorVoices）
 * - 自动清洗舞台提示/语音前缀标签（如 `[语音 5"]`），让朗读更自然
 * - 统一管理当前播放态（activeId / listeners），供微信语音条、语音/视频通话、抖音口播实时联动动画与暂停
 */

let scope = '';
let generation = 0;
let pending = null;
let cancelPlayback = null;
const configKey = () => 'jinhe_phone_tts_cfg_v2:' + scope;
export function setPhoneVoiceScope(session, integrity = '') {
  const s = session || {};
  const parts = [s.userSpace, s.instanceId, s.rawChatId || s.chatKey, s.branchKey];
  const next = !s.isGroup && parts.every(Boolean) ? JSON.stringify([...parts, s.cardId || '', integrity]) : '';
  if (scope === next) return;
  stopSpeaking();
  scope = next;
  memConfig = null;
  // 全局旧配置无法判断归属，不迁移到任意卡。只清除其中的明文密钥。
  try {
    const key = 'jinhe_phone_tts_cfg_v1';
    const legacy = JSON.parse(globalThis.localStorage?.getItem(key) || 'null');
    if (legacy?.apiKey) {
      delete legacy.apiKey;
      globalThis.localStorage.setItem(key, JSON.stringify(legacy));
    }
  } catch {}
}

export const DEFAULT_TTS_CONFIG = Object.freeze({
  enabled: true,
  provider: 'browser', // 'browser' | 'openai'
  autoPlayCall: true,
  autoPlayVoiceMsg: false,
  apiBase: '',
  apiKey: '',
  model: 'tts-1',
  voice: '',
  rate: 1.0,
  pitch: 1.0,
  actorVoices: {},
});

let memConfig = null;
let activeAudio = null;
let activeObjectUrl = '';
let activeSpeakId = '';
const stateListeners = new Set();

function notifyState() {
  const snap = { speaking: Boolean(activeSpeakId), activeId: activeSpeakId };
  for (const fn of stateListeners) {
    try { fn(snap); } catch {}
  }
}

export function subscribeTtsState(fn) {
  if (typeof fn !== 'function') return () => {};
  stateListeners.add(fn);
  return () => stateListeners.delete(fn);
}

export function getActiveTtsId() {
  return activeSpeakId;
}

export function isTtsSpeaking() {
  return Boolean(activeSpeakId);
}

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

export function normalizeTtsConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const actorVoices = {};
  if (src.actorVoices && typeof src.actorVoices === 'object') {
    for (const [k, v] of Object.entries(src.actorVoices)) {
      const name = String(k || '').trim();
      const val = String(v || '').trim();
      if (name && val) actorVoices[name] = val;
    }
  }
  return {
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : DEFAULT_TTS_CONFIG.enabled,
    provider: src.provider === 'openai' ? 'openai' : 'browser',
    autoPlayCall: src.autoPlayCall !== undefined ? Boolean(src.autoPlayCall) : DEFAULT_TTS_CONFIG.autoPlayCall,
    autoPlayVoiceMsg: src.autoPlayVoiceMsg !== undefined ? Boolean(src.autoPlayVoiceMsg) : DEFAULT_TTS_CONFIG.autoPlayVoiceMsg,
    apiBase: String(src.apiBase || '').trim().replace(/\/+$/, ''),
    apiKey: String(src.apiKey || '').trim(),
    model: String(src.model || 'tts-1').trim() || 'tts-1',
    voice: String(src.voice || '').trim(),
    rate: clampNum(src.rate, 0.5, 2.0, 1.0),
    pitch: clampNum(src.pitch, 0.5, 1.8, 1.0),
    actorVoices,
  };
}

export function getTtsConfig() {
  if (memConfig) return normalizeTtsConfig(memConfig);
  try {
    const raw = scope && globalThis.localStorage?.getItem?.(configKey());
    if (raw) {
      memConfig = normalizeTtsConfig({ ...JSON.parse(raw), apiKey: '' });
      return normalizeTtsConfig(memConfig);
    }
  } catch {}
  memConfig = normalizeTtsConfig(DEFAULT_TTS_CONFIG);
  return normalizeTtsConfig(memConfig);
}

export function saveTtsConfig(patch = {}) {
  const prev = getTtsConfig();
  const next = normalizeTtsConfig({
    ...prev,
    ...(patch && typeof patch === 'object' ? patch : {}),
    actorVoices: patch?.actorVoices !== undefined ? patch.actorVoices : prev.actorVoices,
  });
  memConfig = next;
  try {
    const { apiKey, ...persisted } = next;
    if (scope) globalThis.localStorage?.setItem?.(configKey(), JSON.stringify(persisted));
  } catch {}
  return next;
}

export function setActorTtsVoice(actorName, voiceId) {
  const name = String(actorName || '').trim();
  if (!name) return getTtsConfig();
  const cur = getTtsConfig();
  const nextVoices = { ...cur.actorVoices };
  const cleanVoice = String(voiceId || '').trim();
  if (cleanVoice) nextVoices[name] = cleanVoice;
  else delete nextVoices[name];
  return saveTtsConfig({ actorVoices: nextVoices });
}

export function getActorTtsVoice(actorName) {
  const name = String(actorName || '').trim();
  const cfg = getTtsConfig();
  if (name && cfg.actorVoices[name]) return cfg.actorVoices[name];
  return cfg.voice || '';
}

export function cleanTextForTts(raw) {
  return String(raw || '')
    .replace(/\[语音\s*\d+"\]\s*/g, '')
    .replace(/\[(?:图片|位置|红包|转账|名片|通话)[^\]]*\]/g, '')
    .replace(/<(?:think|thought|reasoning|private|UpdateVariable)[\s\S]*?<\/(?:think|thought|reasoning|private|UpdateVariable)>/gi, '')
    .replace(/[（(][^）)\n]{1,12}[）)]/g, '')
    .replace(/\*[^*\n]{1,16}\*/g, '')
    .replace(/[*_`~#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function listBrowserVoices() {
  try {
    const synth = globalThis.speechSynthesis;
    if (!synth || typeof synth.getVoices !== 'function') return [];
    const list = synth.getVoices() || [];
    const mapped = list.map((v) => ({
      id: v.voiceURI || v.name,
      name: v.name || v.voiceURI || '默认声线',
      lang: v.lang || '',
      localService: Boolean(v.localService),
      _raw: v,
    }));
    // 中文声线优先排前面，且优选 Edge 神经网络自然声线（Xiaoxiao / Yunxi / Xiaoyi / Yunjian）
    const score = (v) => {
      const l = String(v.lang || '').toLowerCase();
      const n = String(v.name || '').toLowerCase();
      let s = 0;
      if (l.startsWith('zh-cn') || l === 'zh') s += 100;
      else if (l.startsWith('zh')) s += 80;
      if (/xiaoxiao|yunxi|xiaoyi|yunjian|natural|online/.test(n)) s += 30;
      if (/microsoft|google/.test(n)) s += 10;
      return s;
    };
    return mapped.sort((a, b) => score(b) - score(a));
  } catch {
    return [];
  }
}

export function stopSpeaking() {
  generation++;
  pending?.abort();
  pending = null;
  cancelPlayback?.();
  cancelPlayback = null;
  try {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio.src = '';
      activeAudio = null;
    }
  } catch {}
  if (activeObjectUrl) {
    try { URL.revokeObjectURL(activeObjectUrl); } catch {}
    activeObjectUrl = '';
  }
  try {
    if (activeSpeakId) globalThis.speechSynthesis?.cancel?.();
  } catch {}
  if (activeSpeakId) {
    activeSpeakId = '';
    notifyState();
  }
}

function buildOpenAiSpeechUrl(apiBase) {
  const base = String(apiBase || '').trim().replace(/\/+$/, '');
  if (!base) return '';
  if (/\/audio\/speech$/i.test(base)) return base;
  if (/\/v1$/i.test(base)) return `${base}/audio/speech`;
  return `${base}/v1/audio/speech`;
}

async function speakViaOpenAi(text, cfg, voiceId, speakId, { onStart, onEnd, onError } = {}) {
  const url = buildOpenAiSpeechUrl(cfg.apiBase);
  if (!url) throw new Error('请先在设置中填写 OpenAI 兼容 TTS 接口地址');
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
  const revision = generation;
  pending = new AbortController();
  const resp = await fetch(url, {
    signal: pending.signal,
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: cfg.model || 'tts-1',
      input: text,
      voice: voiceId || cfg.voice || 'alloy',
      speed: cfg.rate || 1.0,
      response_format: 'mp3',
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`TTS 接口返回 HTTP ${resp.status}${errText ? `：${errText.slice(0, 80)}` : ''}`);
  }
  const blob = await resp.blob();
  if (revision !== generation || activeSpeakId !== speakId) return { ok: false, cancelled: true };
  const objUrl = URL.createObjectURL(blob);
  activeObjectUrl = objUrl;
  const audio = new Audio(objUrl);
  audio.playbackRate = 1.0;
  activeAudio = audio;
  return await new Promise((resolve) => {
    cancelPlayback = () => resolve({ ok: false, cancelled: true });
    const cleanup = (ok, errMsg = '') => {
      if (revision !== generation) return;
      cancelPlayback = null;
      if (activeAudio === audio) activeAudio = null;
      if (activeObjectUrl === objUrl) {
        try { URL.revokeObjectURL(objUrl); } catch {}
        activeObjectUrl = '';
      }
      if (activeSpeakId === speakId) {
        activeSpeakId = '';
        notifyState();
      }
      if (ok) {
        try { onEnd?.(); } catch {}
        resolve({ ok: true, provider: 'openai' });
      } else {
        try { onError?.(errMsg); } catch {}
        resolve({ ok: false, error: errMsg });
      }
    };
    audio.onplay = () => { try { onStart?.(); } catch {} };
    audio.onended = () => cleanup(true);
    audio.onerror = () => cleanup(false, '音频解码播放失败');
    audio.play().catch((err) => cleanup(false, err?.message || '浏览器拦截了音频自动播放，请手动点击播放'));
  });
}

function speakViaBrowser(text, cfg, voiceId, speakId, { onStart, onEnd, onError } = {}) {
  const synth = globalThis.speechSynthesis;
  const Utter = globalThis.SpeechSynthesisUtterance;
  if (!synth || typeof synth.speak !== 'function' || typeof Utter !== 'function') {
    const msg = '当前浏览器不支持原生 Web Speech 语音合成，可切换 OpenAI 兼容 TTS 接口';
    try { onError?.(msg); } catch {}
    return Promise.resolve({ ok: false, error: msg });
  }
  return new Promise((resolve) => {
    const revision = generation;
    cancelPlayback = () => resolve({ ok: false, cancelled: true });
    const u = new Utter(text);
    const voices = listBrowserVoices();
    const picked = voices.find((v) => v.id === voiceId || v.name === voiceId) || voices[0];
    if (picked?._raw) {
      u.voice = picked._raw;
      if (picked.lang) u.lang = picked.lang;
    } else {
      u.lang = 'zh-CN';
    }
    u.rate = cfg.rate || 1.0;
    u.pitch = cfg.pitch || 1.0;
    u.onstart = () => { try { onStart?.(); } catch {} };
    u.onend = () => {
      if (revision !== generation) return;
      cancelPlayback = null;
      if (activeSpeakId === speakId) {
        activeSpeakId = '';
        notifyState();
      }
      try { onEnd?.(); } catch {}
      resolve({ ok: true, provider: 'browser' });
    };
    u.onerror = (ev) => {
      if (revision !== generation) return;
      cancelPlayback = null;
      const code = ev?.error || 'speech_error';
      if (activeSpeakId === speakId) {
        activeSpeakId = '';
        notifyState();
      }
      if (code === 'interrupted' || code === 'canceled') {
        resolve({ ok: false, cancelled: true });
        return;
      }
      const msg = `浏览器语音合成失败（${code}）`;
      try { onError?.(msg); } catch {}
      resolve({ ok: false, error: msg });
    };
    try {
      synth.cancel();
      synth.speak(u);
    } catch (err) {
      if (activeSpeakId === speakId) {
        activeSpeakId = '';
        notifyState();
      }
      const msg = err?.message || '浏览器语音播放异常';
      try { onError?.(msg); } catch {}
      resolve({ ok: false, error: msg });
    }
  });
}

/**
 * 朗读文本（若当前正在播放同一个 id，调用 toggleSpeakText 会自动暂停）
 */
export async function speakText(rawText, {
  id = '',
  actorName = '',
  voice = '',
  force = false,
  onStart = null,
  onEnd = null,
  onError = null,
} = {}) {
  const cfg = getTtsConfig();
  if (!cfg.enabled && !force) {
    return { ok: false, disabled: true, error: '语音朗读已关闭，可在手机「设置 → 语音朗读」开启' };
  }
  const clean = cleanTextForTts(rawText);
  if (!clean) return { ok: false, error: '没有可朗读的文字内容' };

  stopSpeaking();
  const speakId = String(id || `tts_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const revision = generation;
  activeSpeakId = speakId;
  notifyState();

  const resolvedVoice = String(voice || getActorTtsVoice(actorName) || cfg.voice || '').trim();

  if (cfg.provider === 'openai') {
    try {
      return await speakViaOpenAi(clean, cfg, resolvedVoice, speakId, { onStart, onEnd, onError });
    } catch (err) {
      if (revision !== generation) return { ok: false, cancelled: true };
      // OpenAI 端点不可达时，仅在仍为当前任务时给出清晰错误提示
      if (activeSpeakId === speakId) {
        activeSpeakId = '';
        notifyState();
      }
      const msg = err?.message || 'OpenAI 兼容 TTS 请求失败';
      try { onError?.(msg); } catch {}
      return { ok: false, error: msg };
    }
  }

  return await speakViaBrowser(clean, cfg, resolvedVoice, speakId, { onStart, onEnd, onError });
}

export async function toggleSpeakText(id, rawText, opts = {}) {
  const targetId = String(id || '');
  if (targetId && activeSpeakId === targetId) {
    stopSpeaking();
    return { ok: true, stopped: true };
  }
  return await speakText(rawText, { ...opts, id: targetId });
}
