/**
 * 金河宇宙 OS 7.6 P4 · 微信拟真语音 / 视频通话全屏弹窗（纯 DOM，零 innerHTML）
 *
 * 借鉴 yuzuki-phone 的沉浸式通话交互，并严格遵守金河宇宙底座铁律：
 * 1. 支持「语音通话」与「视频通话」双模式无缝切换，视频态直连 15 姝高清 R2 实拍/立绘，语音态柔焦背景+脉冲头像光环；
 * 2. 所有接听与实时轮次对白统一走 api.phone.generateNpcCommentReply（自动遵守九号机 AI 路由总闸、方言/普通话设定与隐藏角色过滤）；
 * 3. 关闭 AI 总闸或模型异常时绝不塞假台词，清晰提示失败原因并允许重试或挂断；
 * 4. 挂断后由玩家自主决定：记入本局微信聊天、带入主剧情输入框、或纯私密挂断不留痕。
 */

import { resolveCountyBuiltinPortrait } from '../core/county_portrait_pool.js';
import { filterBlockedPortraits } from '../core/portrait_blacklist.js';
const loadTts = () => import('../core/phone_tts.js');

function el(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'disabled' || k === 'hidden') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
  }
  return node;
}

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function pickCallPortrait(api, name) {
  const clean = String(name || '').trim();
  if (!clean) return '';
  try {
    const res = api?.media?.queryPack?.({ cardId: 'jinhe.modern.county', character: clean, allowNsfw: false, limit: 80 });
    const raw = res?.ok && Array.isArray(res.data) ? filterBlockedPortraits(res.data) : [];
    const prio = raw.filter((x) => (x.tier || x.kind) === 'ecchi' || (x.tier || x.kind) === 'sfw');
    const pool = prio.length > 0 ? prio : raw;
    if (pool.length > 0) {
      return pool[Math.floor(Math.random() * pool.length)]?.url || '';
    }
  } catch {}
  return resolveCountyBuiltinPortrait(clean) || '';
}

/**
 * 打开微信拟真语音/视频通话界面
 */
export function openPhoneCallModal(hostRoot, {
  api,
  actorId = '',
  actorName = '',
  displayName = '',
  mode = 'voice', // 'voice' | 'video'
  avatarUrl = '',
  county = false,
  placeName = '',
  onSaveToChat = null,
  onSendToStory = null,
  onToast = () => {},
  generateReply = null,
} = {}) {
  const mountTarget = hostRoot || document.body;
  const doc = mountTarget.ownerDocument || document;
  const old = mountTarget.querySelector?.('.jh-call-overlay');
  if (old?.dismissCall) old.dismissCall();
  else old?.remove();

  const shownName = String(displayName || actorName || '对方').trim();
  const realActor = String(actorName || displayName || '').trim();
  let callMode = mode === 'video' ? 'video' : 'voice';
  let phase = 'ringing'; // 'ringing' | 'connected' | 'ended'
  let seconds = 0;
  let muted = false;
  let speaker = true;
  let busy = false;
  let statusNotice = '';
  let timerId = null;
  let closed = false;

  const portraitUrl = (county && api?.phone?.countyScope?.()?.stamp ? pickCallPortrait(api, realActor) : '') || avatarUrl || '';
  const transcript = []; // [{ role: 'me'|'npc'|'sys', text }]

  const overlay = el(doc, 'div', {
    className: `jh-call-overlay is-${callMode}`,
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': `与${shownName}的微信通话`,
  });

  overlay.dismissCall = closeModal;

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function closeModal() {
    closed = true;
    stopTimer();
    void loadTts().then((m) => m.stopSpeaking()).catch(() => {});
    overlay.remove();
  }

  async function requestNpcLine(playerSaid = '', isOpening = false) {
    if (closed || busy) return;
    const replyFn = typeof generateReply === 'function'
      ? generateReply
      : (typeof api?.phone?.generateNpcCommentReply === 'function'
        ? (payload) => api.phone.generateNpcCommentReply(payload)
        : null);
    if (!replyFn) {
      statusNotice = '当前环境未挂载实时通话模型接口，请检查插件状态';
      render();
      return;
    }
    busy = true;
    statusNotice = isOpening ? '对方已接听，正在开口…' : '对方正在听并回应…';
    render();
    try {
      const historyLines = transcript
        .filter((t) => t.role === 'me' || t.role === 'npc')
        .slice(-6)
        .map((t) => ({ who: t.role === 'me' ? '我' : realActor, text: t.text }));
      const modeDesc = callMode === 'video' ? '微信视频通话（能看见彼此画面、穿搭和微表情）' : '微信语音通话（贴着听筒实时说话）';
      const userPrompt = isOpening
        ? `玩家刚给你打来一通${modeDesc}，你接通电话后的第一句真实自然开场白（带一点此刻在${placeName}附近或手头在忙的生活细节，20~60字，不要写旁白说明）。`
        : `【${modeDesc}中，玩家刚在电话里对你说】：「${playerSaid}」。请用你本人真实口吻实时接话回应（可自然夹带简短语气词或画面反应，25~80字）。`;
      const res = await replyFn({
        actorId,
        actorName: realActor,
        postAuthor: realActor,
        postText: `与玩家的实时${modeDesc}（当前地点背景：${placeName}）`,
        userComment: userPrompt,
        existingComments: historyLines,
        platformName: callMode === 'video' ? '微信视频通话' : '微信语音通话',
        isPublicPlatform: false,
        history: historyLines,
        playerSaid,
        isOpening,
        mode: callMode,
      });
      if (closed || !overlay.isConnected || phase !== 'connected') return;
      if (!res?.ok || !res.data?.reply) {
        statusNotice = res?.error?.message || '模型未回应，请检查九号机 AI 路由设置或点击重试';
        return;
      }
      statusNotice = '';
      const replyText = String(res.data.reply).trim();
      transcript.push({ role: 'npc', text: replyText });
      if (speaker && replyText) {
        void loadTts().then((m) => {
          if (closed || !overlay.isConnected || phase !== 'connected') return;
          const ttsCfg = m.getTtsConfig();
          if (ttsCfg.enabled && ttsCfg.autoPlayCall) {
            void m.speakText(replyText, { id: `call_${Date.now()}`, actorName: realActor, onError: (msg) => onToast?.(msg, 'warning') });
          }
        }).catch(() => {});
      }
    } catch (err) {
      if (!closed) statusNotice = err?.message || '通话模型连接异常';
    } finally {
      busy = false;
      if (!closed) render();
    }
  }

  function buildSummary() {
    const dur = formatDuration(seconds);
    const label = callMode === 'video' ? '微信视频通话' : '微信语音通话';
    const pairs = transcript
      .filter((t) => t.role === 'me' || t.role === 'npc')
      .slice(-4)
      .map((t) => `${t.role === 'me' ? '我' : realActor}：「${t.text}」`)
      .join('；');
    return {
      chatLine: `[${label} ${dur}] ${pairs || `和${shownName}通了会儿电话`}`,
      storyLine: `（刚才我在九号机里和${realActor}打了一通 ${dur} 的${label}${pairs ? `：${pairs}` : ''}。）`,
    };
  }

  function hangUp() {
    stopTimer();
    void loadTts().then((m) => m.stopSpeaking()).catch(() => {});
    phase = 'ended';
    render();
  }

  function render() {
    if (closed) return;
    overlay.className = `jh-call-overlay is-${callMode} is-phase-${phase}`;
    overlay.textContent = '';

    // 背景立绘层
    if (portraitUrl) {
      overlay.appendChild(el(doc, 'img', { src: portraitUrl, alt: shownName, className: 'jh-call-bg-img' }));
    }
    overlay.appendChild(el(doc, 'div', { className: 'jh-call-scrim' }));

    const inner = el(doc, 'div', { className: 'jh-call-inner' });

    // 顶栏
    inner.appendChild(
      el(doc, 'div', { className: 'jh-call-topbar' }, [
        el(doc, 'span', {
          className: 'jh-call-mode-pill',
          text: callMode === 'video' ? '微信视频通话' : '微信语音通话',
        }),
        el(doc, 'span', {
          className: 'jh-call-timer',
          text: phase === 'ringing' ? '正在呼叫…' : (phase === 'ended' ? `通话结束 · ${formatDuration(seconds)}` : formatDuration(seconds)),
        }),
        el(doc, 'button', {
          type: 'button',
          className: 'jh-call-min-btn',
          text: '关闭',
          onClick: closeModal,
        }),
      ]),
    );

    // 人物中心区（语音态脉冲头像 / 视频态右上小窗+姓名条）
    if (callMode === 'voice' || phase === 'ringing') {
      inner.appendChild(
        el(doc, 'div', { className: 'jh-call-hero' }, [
          el(doc, 'div', { className: `jh-call-avatar-ring${phase === 'ringing' ? ' is-ringing' : ''}` }, [
            portraitUrl
              ? el(doc, 'img', { src: portraitUrl, alt: shownName, className: 'jh-call-avatar-img' })
              : el(doc, 'span', { className: 'jh-call-avatar-fallback', text: shownName.slice(0, 1) }),
          ]),
          el(doc, 'strong', { className: 'jh-call-name', text: shownName }),
          el(doc, 'span', {
            className: 'jh-call-sub',
            text: phase === 'ringing'
              ? '等待对方接听…'
              : (phase === 'ended' ? `本次共通话 ${formatDuration(seconds)}` : (muted ? '已静音 · 通话中' : '高清语音通话中')),
          }),
        ]),
      );
    } else {
      inner.appendChild(
        el(doc, 'div', { className: 'jh-call-video-head' }, [
          el(doc, 'strong', { className: 'jh-call-name', text: shownName }),
          el(doc, 'span', { className: 'jh-call-sub', text: muted ? '麦克风已静音' : '视频画面已接通' }),
        ]),
      );
    }

    // 实时字幕区
    const logBox = el(doc, 'div', { className: 'jh-call-transcript' });
    if (transcript.length === 0 && phase === 'connected' && !statusNotice) {
      logBox.appendChild(el(doc, 'div', { className: 'jh-call-sys-tip', text: '通话已接通，可以直接输入你想对她说的话' }));
    }
    for (const [ti, item] of transcript.entries()) {
      logBox.appendChild(
        el(doc, 'div', { className: `jh-call-line is-${item.role}` }, [
          el(doc, 'span', { className: 'jh-call-line-who', text: item.role === 'me' ? '我' : shownName }),
          el(doc, 'p', { className: 'jh-call-line-txt', text: item.text }),
          item.role === 'npc'
            ? el(doc, 'button', {
                type: 'button',
                className: 'jh-call-tts-replay',
                title: '重新朗读这句',
                text: '🔊',
                onClick: () => void loadTts().then((m) => m.speakText(item.text, { id: `call_line_${ti}`, actorName: realActor, force: true, onError: (msg) => onToast?.(msg, 'warning') })).catch(() => {}),
              })
            : null,
        ]),
      );
    }
    if (statusNotice) {
      logBox.appendChild(el(doc, 'div', { className: 'jh-call-notice', text: statusNotice }));
    }
    inner.appendChild(logBox);

    // 底部操作区：通话中输入 + 控制条 / 已结束结算卡
    if (phase === 'ended') {
      const summary = buildSummary();
      inner.appendChild(
        el(doc, 'div', { className: 'jh-call-end-card' }, [
          el(doc, 'strong', { text: `与 ${shownName} 的通话已挂断（${formatDuration(seconds)}）` }),
          el(doc, 'p', { className: 'jh-call-end-preview', text: summary.chatLine }),
          el(doc, 'div', { className: 'jh-call-end-actions' }, [
            typeof onSaveToChat === 'function'
              ? el(doc, 'button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs jh-btn-primary',
                  text: '记入本局微信聊天',
                  onClick: async () => {
                    await onSaveToChat(summary.chatLine);
                    onToast('已将本次通话记录写入微信聊天', 'info');
                    closeModal();
                  },
                })
              : null,
            typeof onSendToStory === 'function'
              ? el(doc, 'button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs',
                  text: '带入主剧情输入框',
                  onClick: () => {
                    onSendToStory(summary.storyLine);
                    closeModal();
                  },
                })
              : null,
            el(doc, 'button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: '私密挂断不留痕',
              onClick: closeModal,
            }),
          ]),
        ]),
      );
    } else {
      const quickLines = callMode === 'video'
        ? ['镜头往后挪一点给我看看', '你现在穿的什么呢？', '待会儿别睡，我过去找你']
        : ['喂，你现在在哪儿呢？', '今天累不累，出来吃口夜宵？', '想听你声音了，随便聊聊'];
      const inp = el(doc, 'input', {
        type: 'text',
        className: 'jh-call-input',
        placeholder: phase === 'ringing' ? '等待接听…' : `对着听筒跟 ${shownName} 说点什么…`,
        disabled: phase !== 'connected' || busy,
      });
      const sendSpeech = async (overrideText = '') => {
        const val = String(overrideText || inp.value || '').trim();
        if (!val || phase !== 'connected' || busy) return;
        inp.value = '';
        transcript.push({ role: 'me', text: val });
        render();
        await requestNpcLine(val, false);
      };
      inp.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          sendSpeech();
        }
      });

      inner.appendChild(
        el(doc, 'div', { className: 'jh-call-footer' }, [
          phase === 'connected'
            ? el(doc, 'div', { className: 'jh-call-quick-row' }, quickLines.map((q) =>
                el(doc, 'button', {
                  type: 'button',
                  className: 'jh-call-quick-chip',
                  disabled: busy,
                  text: q,
                  onClick: () => sendSpeech(q),
                }),
              ))
            : null,
          phase === 'connected'
            ? el(doc, 'div', { className: 'jh-call-compose' }, [
                inp,
                el(doc, 'button', {
                  type: 'button',
                  className: 'jh-call-send-btn',
                  disabled: busy,
                  text: busy ? '回应中…' : '开口说',
                  onClick: () => sendSpeech(),
                }),
              ])
            : null,
          el(doc, 'div', { className: 'jh-call-controls' }, [
            el(doc, 'button', {
              type: 'button',
              className: `jh-call-ctrl-btn${muted ? ' is-active' : ''}`,
              text: muted ? '已静音' : '静音',
              onClick: () => { muted = !muted; render(); },
            }),
            el(doc, 'button', {
              type: 'button',
              className: 'jh-call-ctrl-btn',
              text: callMode === 'video' ? '切语音' : '切视频',
              onClick: () => { callMode = callMode === 'video' ? 'voice' : 'video'; render(); },
            }),
            el(doc, 'button', {
              type: 'button',
              className: `jh-call-ctrl-btn${speaker ? ' is-active' : ''}`,
              text: speaker ? '🔊 语音开' : '🔇 静音听筒',
              onClick: () => {
                speaker = !speaker;
                if (!speaker) void loadTts().then((m) => m.stopSpeaking()).catch(() => {});
                render();
              },
            }),
            el(doc, 'button', {
              type: 'button',
              className: 'jh-call-ctrl-btn is-hangup',
              text: '挂断',
              onClick: hangUp,
            }),
          ]),
        ]),
      );
    }

    overlay.appendChild(inner);
    logBox.scrollTop = logBox.scrollHeight;
  }

  mountTarget.appendChild(overlay);
  render();

  // 模拟真实响铃 900ms 后自动接通并触发对方接听开场白
  setTimeout(() => {
    if (closed || !overlay.isConnected || phase !== 'ringing') return;
    phase = 'connected';
    timerId = setInterval(() => {
      if (closed || !overlay.isConnected || phase !== 'connected') { stopTimer(); return; }
      seconds += 1;
      const tNode = overlay.querySelector?.('.jh-call-timer');
      if (tNode) tNode.textContent = formatDuration(seconds);
    }, 1000);
    render();
    requestNpcLine('', true);
  }, 900);

  return { close: closeModal, hangUp };
}
