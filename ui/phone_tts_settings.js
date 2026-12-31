/**
 * 金河宇宙 OS 8.3 · 随身机语音朗读（TTS）共享配置卡片（纯 DOM，零 innerHTML）
 * 供通用随身机（u8_settings）与九号随身机（renderSettingsApp）共同挂载。
 */

import {
  getTtsConfig,
  saveTtsConfig,
  setActorTtsVoice,
  listBrowserVoices,
  speakText,
  stopSpeaking,
} from '../core/phone_tts.js';

function el(doc, tag, attrs = {}, children = []) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'checked' || k === 'disabled') node[k] = Boolean(v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
  }
  return node;
}

export function renderPhoneTtsSettingsCard({
  doc = globalThis.document,
  actorNames = [],
  toast = () => {},
  onChanged = () => {},
} = {}) {
  const card = el(doc, 'div', { className: 'jh-phone-card jh-tts-card', 'data-phone-tts-card': '1' });

  const renderInner = () => {
    card.textContent = '';
    const cfg = getTtsConfig();
    const browserVoices = listBrowserVoices();
    const uniqueActors = [...new Set((actorNames || []).map((x) => String(x || '').trim()).filter(Boolean))];

    card.appendChild(
      el(doc, 'div', { className: 'jh-u8-wx-top' }, [
        el(doc, 'strong', { text: '🔊 语音朗读（TTS）引擎' }),
        el(doc, 'span', {
          className: 'jh-u8-wx-tag',
          text: !cfg.enabled ? '已关闭' : (cfg.provider === 'openai' ? 'OpenAI 兼容接口' : '浏览器原生直出'),
        }),
      ]),
    );
    card.appendChild(
      el(doc, 'div', {
        className: 'jh-phone-row-sub',
        text: '打通微信语音条播放、语音/视频通话对方开口朗读、抖音主播口播朗读。支持免配置浏览器语音，也支持 GPT-SoVITS / Fish Audio / CosyVoice / Edge-TTS 的 OpenAI 兼容接口。',
      }),
    );

    card.appendChild(
      el(doc, 'div', { className: 'jh-gp-pills jh-tts-toggle-row' }, [
        el(doc, 'button', {
          type: 'button',
          className: `jh-gp-pill${cfg.enabled ? ' is-active' : ''}`,
          text: cfg.enabled ? '✓ 总开关：已开启' : '总开关：已关闭',
          onClick: () => {
            saveTtsConfig({ enabled: !cfg.enabled });
            if (cfg.enabled) stopSpeaking();
            renderInner();
            onChanged();
          },
        }),
        el(doc, 'button', {
          type: 'button',
          className: `jh-gp-pill${cfg.autoPlayCall ? ' is-active' : ''}`,
          text: cfg.autoPlayCall ? '✓ 通话自动朗读' : '通话手动朗读',
          onClick: () => {
            saveTtsConfig({ autoPlayCall: !cfg.autoPlayCall });
            renderInner();
            onChanged();
          },
        }),
        el(doc, 'button', {
          type: 'button',
          className: `jh-gp-pill${cfg.autoPlayVoiceMsg ? ' is-active' : ''}`,
          text: cfg.autoPlayVoiceMsg ? '✓ 来语音自动播' : '语音条点按播放',
          onClick: () => {
            saveTtsConfig({ autoPlayVoiceMsg: !cfg.autoPlayVoiceMsg });
            renderInner();
            onChanged();
          },
        }),
      ]),
    );

    const providerSel = el(doc, 'select', { className: 'jh-phone-input' }, [
      el(doc, 'option', { value: 'browser', text: '浏览器原生语音（Web Speech · 免配置立即可用）' }),
      el(doc, 'option', { value: 'openai', text: 'OpenAI 兼容 TTS（GPT-SoVITS / Fish / Edge-TTS 反代）' }),
    ]);
    providerSel.value = cfg.provider;
    providerSel.addEventListener('change', () => {
      saveTtsConfig({ provider: providerSel.value });
      renderInner();
      onChanged();
    });
    card.appendChild(
      el(doc, 'div', { className: 'jh-tts-field' }, [
        el(doc, 'label', { className: 'jh-img-cfg-lbl', text: '语音合成渠道' }),
        providerSel,
      ]),
    );

    if (cfg.provider === 'browser') {
      const vSel = el(doc, 'select', { className: 'jh-phone-input' }, [
        el(doc, 'option', { value: '', text: `自动优选中文声线${browserVoices[0] ? `（当前：${browserVoices[0].name}）` : ''}` }),
        ...browserVoices.slice(0, 40).map((v) =>
          el(doc, 'option', { value: v.id, text: `${v.name}${v.lang ? ` [${v.lang}]` : ''}` }),
        ),
      ]);
      vSel.value = cfg.voice || '';
      vSel.addEventListener('change', () => {
        saveTtsConfig({ voice: vSel.value });
        onChanged();
      });
      card.appendChild(
        el(doc, 'div', { className: 'jh-tts-field' }, [
          el(doc, 'label', { className: 'jh-img-cfg-lbl', text: `默认声线（检测到 ${browserVoices.length} 个系统声线）` }),
          vSel,
        ]),
      );
    } else {
      const baseInp = el(doc, 'input', {
        type: 'url',
        className: 'jh-phone-input',
        placeholder: '填写 OpenAI 兼容 TTS 接口根地址（自动补 /audio/speech）',
        value: cfg.apiBase,
      });
      const keyInp = el(doc, 'input', {
        type: 'password',
        className: 'jh-phone-input',
        placeholder: 'API Key（仅本页有效，切档或刷新后重填）',
        value: cfg.apiKey,
      });
      const modelInp = el(doc, 'input', {
        type: 'text',
        className: 'jh-phone-input',
        placeholder: '模型名，如 tts-1 / fish-speech-1.5 / gpt-sovits',
        value: cfg.model,
      });
      const voiceInp = el(doc, 'input', {
        type: 'text',
        className: 'jh-phone-input',
        placeholder: '默认音色 ID，如 alloy / zh-CN-XiaoxiaoNeural / 角色模型名',
        value: cfg.voice,
      });
      card.appendChild(
        el(doc, 'div', { className: 'jh-u8-form-stack' }, [
          el(doc, 'label', { className: 'jh-img-cfg-lbl', text: 'TTS 接口地址（自动补 /audio/speech）' }),
          baseInp,
          el(doc, 'label', { className: 'jh-img-cfg-lbl', text: 'API Key（可选）' }),
          keyInp,
          el(doc, 'label', { className: 'jh-img-cfg-lbl', text: '模型与默认音色' }),
          el(doc, 'div', { className: 'jh-u8-inline-add' }, [modelInp, voiceInp]),
          el(doc, 'button', {
            type: 'button',
            className: 'jh-btn jh-btn-sm jh-btn-primary',
            text: '保存 TTS 接口配置',
            onClick: () => {
              saveTtsConfig({
                apiBase: baseInp.value.trim(),
                apiKey: keyInp.value.trim(),
                model: modelInp.value.trim() || 'tts-1',
                voice: voiceInp.value.trim(),
              });
              toast('配置已按本档保存，密钥仅在本页使用', 'info');
              onChanged();
            },
          }),
        ]),
      );
    }

    const rateVal = el(doc, 'span', { className: 'jh-u8-wx-tag', text: `${cfg.rate.toFixed(1)}x` });
    const rateInp = el(doc, 'input', {
      type: 'range',
      min: '0.7',
      max: '1.5',
      step: '0.1',
      value: String(cfg.rate),
      className: 'jh-tts-range',
    });
    rateInp.addEventListener('input', () => {
      const r = Number(rateInp.value) || 1.0;
      rateVal.textContent = `${r.toFixed(1)}x`;
      saveTtsConfig({ rate: r });
    });
    card.appendChild(
      el(doc, 'div', { className: 'jh-tts-rate-row' }, [
        el(doc, 'span', { className: 'jh-img-cfg-lbl', text: '朗读语速' }),
        rateInp,
        rateVal,
      ]),
    );

    if (uniqueActors.length > 0) {
      const actorSel = el(doc, 'select', { className: 'jh-phone-input' }, uniqueActors.map((n) => el(doc, 'option', { value: n, text: n })));
      const actorVoiceInp = el(doc, 'input', {
        type: 'text',
        className: 'jh-phone-input',
        placeholder: '输入该角色专属音色 ID（留空则用默认）',
        value: cfg.actorVoices[uniqueActors[0]] || '',
      });
      actorSel.addEventListener('change', () => {
        actorVoiceInp.value = getTtsConfig().actorVoices[actorSel.value] || '';
      });
      card.appendChild(
        el(doc, 'div', { className: 'jh-tts-field' }, [
          el(doc, 'label', { className: 'jh-img-cfg-lbl', text: '角色专属音色绑定（不同角色用不同声音）' }),
          el(doc, 'div', { className: 'jh-u8-inline-add' }, [
            actorSel,
            actorVoiceInp,
            el(doc, 'button', {
              type: 'button',
              className: 'jh-gp-pill is-active',
              text: '绑定',
              onClick: () => {
                setActorTtsVoice(actorSel.value, actorVoiceInp.value.trim());
                toast(actorVoiceInp.value.trim() ? `已为「${actorSel.value}」绑定专属音色` : `已恢复「${actorSel.value}」使用默认音色`, 'info');
                renderInner();
              },
            }),
          ]),
        ]),
      );
    }

    card.appendChild(
      el(doc, 'div', { className: 'jh-gp-pills' }, [
        el(doc, 'button', {
          type: 'button',
          className: 'jh-btn jh-btn-sm jh-btn-primary',
          text: '🔊 试听语音效果',
          onClick: async () => {
            const res = await speakText('喂，在干嘛呢？这是金河宇宙随身机的语音朗读试听，听起来还清楚吗？', {
              id: 'tts_preview_test',
              force: true,
              onError: (msg) => toast(msg, 'warning'),
            });
            if (res?.ok) toast('正在试听语音朗读…', 'info');
          },
        }),
        el(doc, 'button', {
          type: 'button',
          className: 'jh-btn jh-btn-sm',
          text: '⏹ 停止播放',
          onClick: () => stopSpeaking(),
        }),
      ]),
    );
  };

  renderInner();
  return card;
}
