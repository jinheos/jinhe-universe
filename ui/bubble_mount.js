/**
 * 金河宇宙 OS · 聊天气泡统一卡片挂载器（纯 DOM，零 innerHTML 防 XSS）
 *
 * 挂载策略：
 * 1. 只处理 OS 统一标签（<JinheProposal> / <JinheEnvelope> / <JinheLetter> / <JinheEdict> / <JH>）；
 * 2. 绝不触碰《执火者》原有 <JinheDecree> / <JinhePress> 或其他单卡局部正则渲染结果；
 * 3. 【核对并落印】必须先过幂等回执校验（防止连点重扣），且仅通知卡片回调或写入酒馆输入框，绝不私自篡改余额；
 * 4. 【拆封阅信】对内置密文就地展开，对懒加载空信封写入自然拆信行动语到酒馆输入框（拆封前 0 Token）。
 */

import {
  computeProposalFingerprint,
  computeTextFingerprint,
  parseJinheBubbleCards,
} from '../core/bubble_renderer.js';
import { hasSocialCardTag, shouldAutoRenderSocialCards } from '../core/social_card_probe.js';
import { ensureStyleSheet } from '../core/style_loader.js';

let socialBundlePromise = null;
function loadSocialCardBundle() {
  if (!socialBundlePromise) {
    ensureStyleSheet('social_cards').catch(() => {});
    socialBundlePromise = Promise.all([
      import('../core/social_card_parser.js'),
      import('./social_card_renderer.js'),
    ]).then(([parserMod, rendererMod]) => ({
      parseSocialCardBlocks: parserMod.parseSocialCardBlocks,
      renderSocialCardElement: rendererMod.renderSocialCardElement,
      containsExemptSubtree: rendererMod.containsExemptSubtree,
    }));
  }
  return socialBundlePromise;
}

const socialHiddenOriginalMap = new WeakMap();

function stripMatchedSocialBlocksFromText(rawText, blocks) {
  let remaining = String(rawText || '');
  for (const b of blocks || []) {
    if (b?.rawText && remaining.includes(b.rawText)) {
      remaining = remaining.replace(b.rawText, '');
    }
  }
  return remaining.replace(/\n{3,}/g, '\n\n').trim();
}

function restoreMesTextIfSocialHidden(textEl) {
  if (!textEl || !socialHiddenOriginalMap.has(textEl)) return;
  const saved = socialHiddenOriginalMap.get(textEl);
  socialHiddenOriginalMap.delete(textEl);
  if (saved.mode === 'hidden_whole') {
    textEl.hidden = false;
  } else if (saved.mode === 'replaced_nodes' && Array.isArray(saved.originalNodes)) {
    while (textEl.firstChild) textEl.removeChild(textEl.firstChild);
    for (const n of saved.originalNodes) textEl.appendChild(n);
  }
}

function h(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v !== null && v !== undefined && v !== false) {
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

import { fillActiveComposer } from './composer_bridge.js';

function appendToSillyTavernInput(text) {
  return fillActiveComposer(text, { append: true, focus: true });
}

export function createBubbleMounter({ api, getSession, onToast }) {
  const sealedFpCache = new Map(); // scopeKey -> termsFingerprint
  const inflightSeals = new Set(); // scopeKey 同步互斥防连点

  function toast(msg, kind = 'info') {
    if (typeof onToast === 'function') onToast(msg, kind);
  }

  function resolveLatestProposal(prop, mesIdx) {
    const liveSess = getSession();
    if (mesIdx >= 0 && Array.isArray(liveSess?.messages) && liveSess.messages[mesIdx]?.mes) {
      const reparsed = parseJinheBubbleCards(liveSess.messages[mesIdx].mes);
      const hit = reparsed.proposals.find((p) => p.id === prop.id);
      if (hit) return { sess: liveSess, proposal: hit };
    }
    return { sess: liveSess, proposal: prop };
  }

  function buildProposalCard(prop, sess, mesIdx) {
    const bkey = sess.branchKey || 'b.main';
    const scopeKey = `${sess.cardId || 'none'}::${sess.chatKey || 'standalone'}::${bkey}::${prop.id}`;
    const propFp = prop.termsFingerprint || computeProposalFingerprint(prop);
    const sealedFp = sealedFpCache.get(scopeKey) || null;
    const isCurrentTermsSealed = Boolean(sealedFp && (sealedFp === propFp || sealedFp === ''));
    const isTermsChangedAfterSeal = Boolean(sealedFp && sealedFp !== '' && sealedFp !== propFp);

    const statusBadge = h('span', {
      className: `jh-bcard-badge${isCurrentTermsSealed ? ' is-done' : ''}`,
      text: isCurrentTermsSealed
        ? '已落印确认'
        : isTermsChangedAfterSeal
          ? '条款已改·请重核'
          : '待核对落印',
    });

    const titleNode = h('div', { className: 'jh-bcard-title', text: prop.title });
    const metaNode = h('div', {
      className: 'jh-bcard-meta',
      text: prop.amount
        ? `动作：${prop.action} ｜ 核定数额：${prop.amount}${prop.currency}`
        : `动作：${prop.action}`,
    });
    const bodyNode = prop.body ? h('div', { className: 'jh-bcard-body', text: prop.body }) : null;

    const sealBtn = h('button', {
      type: 'button',
      className: 'jh-btn jh-btn-primary',
      text: isCurrentTermsSealed ? '已落印' : isTermsChangedAfterSeal ? '重核并落印' : '核对并落印',
      disabled: isCurrentTermsSealed,
      onClick: async () => {
        // 同步互斥锁：点击瞬间立即锁按钮，杜绝双击或 Promise.all 并发双成功
        if (inflightSeals.has(scopeKey)) return;

        // 落印前强制复核最新楼层原文，绝不拿旧闭包条款落印
        const { sess: liveSess, proposal: liveProp } = resolveLatestProposal(prop, mesIdx);
        const liveBkey = liveSess.branchKey || 'b.main';
        const liveScopeKey = `${liveSess.cardId || 'none'}::${liveSess.chatKey || 'standalone'}::${liveBkey}::${liveProp.id}`;
        const liveFp = liveProp.termsFingerprint || computeProposalFingerprint(liveProp);
        const cachedFp = sealedFpCache.get(liveScopeKey);
        if (cachedFp && (cachedFp === liveFp || cachedFp === '')) {
          sealBtn.disabled = true;
          sealBtn.textContent = '已落印';
          return;
        }

        // 若界面还没来得及重绘，但原文已变更，先同步刷新卡片视觉文案再核验提交
        if (liveFp !== propFp) {
          titleNode.textContent = liveProp.title;
          metaNode.textContent = liveProp.amount
            ? `动作：${liveProp.action} ｜ 核定数额：${liveProp.amount}${liveProp.currency}`
            : `动作：${liveProp.action}`;
          if (bodyNode) bodyNode.textContent = liveProp.body || '';
        }

        inflightSeals.add(scopeKey);
        sealBtn.disabled = true;
        sealBtn.textContent = '落印核验中…';
        try {
          const res = await api.bubbles.confirmProposal({
            cardId: liveSess.cardId || 'none',
            chatKey: liveSess.chatKey || 'standalone',
            branchKey: liveSess.branchKey || 'b.main',
            proposal: liveProp,
          });
          if (!res.ok) {
            if (res.error.code === 'ALREADY_APPLIED') {
              sealedFpCache.set(liveScopeKey, liveFp);
              statusBadge.textContent = '已落印确认';
              statusBadge.classList.add('is-done');
              sealBtn.textContent = '已落印';
              sealBtn.disabled = true;
            } else {
              sealBtn.disabled = false;
              sealBtn.textContent = '核对并落印';
            }
            toast(`落印受阻 [${res.error.code}]：${res.error.message}`, 'error');
            return;
          }
          sealedFpCache.set(liveScopeKey, liveFp);
          statusBadge.textContent = '已落印确认';
          statusBadge.classList.add('is-done');
          sealBtn.textContent = '已落印';
          sealBtn.disabled = true;

          const confirmLine = `【核对落印】我确认落印「${liveProp.title}」${
            liveProp.amount ? `（核定：${liveProp.amount}${liveProp.currency}）` : ''
          }，请按契书条款办理。`;
          const filled = appendToSillyTavernInput(confirmLine);
          toast(filled ? '已落印登记回执，并将确认语追加至输入框' : '已登记落印幂等回执');
        } finally {
          inflightSeals.delete(scopeKey);
        }
      },
    });

    const deferBtn = h('button', {
      type: 'button',
      className: 'jh-btn',
      text: '暂缓再议',
      onClick: () => {
        const { proposal: liveProp } = resolveLatestProposal(prop, mesIdx);
        statusBadge.textContent = '已暂缓（未扣款）';
        const filled = appendToSillyTavernInput(`【暂缓再议】关于「${liveProp.title}」，此事我先压在案头，今日暂不落印。`);
        toast(filled ? '已追加暂缓行动语，账本零变动' : '已暂缓，账本零变动');
      },
    });

    return h('div', { className: 'jh-bcard jh-bcard-proposal' }, [
      h('div', { className: 'jh-bcard-head' }, [
        h('span', { className: 'jh-bcard-seal', text: '契' }),
        titleNode,
        statusBadge,
      ]),
      metaNode,
      bodyNode,
      prop.terms ? h('div', { className: 'jh-muted', text: `条款摘要：${prop.terms}` }) : null,
      h('div', { className: 'jh-row-actions' }, [sealBtn, deferBtn]),
    ]);
  }

  function buildEnvelopeCard(env) {
    let opened = false;
    const bodyNode = h('div', { className: 'jh-bcard-body', hidden: true, text: env.sealedBody || '' });
    const openBtn = h('button', {
      type: 'button',
      className: 'jh-btn jh-btn-primary',
      text: env.lazy ? '拆封阅信（请 AI 展信）' : '拆封阅信',
      onClick: () => {
        if (opened) return;
        opened = true;
        openBtn.textContent = '已拆火漆';
        openBtn.disabled = true;
        if (!env.lazy) {
          bodyNode.hidden = false;
          toast(`已拆封来自「${env.from}」的来信`);
        } else {
          const promptLine = `【拆封阅信】我挑开火漆，当场拆开来自${env.origin}「${env.from}」寄来的信函《${env.subject}》，细看其中字句。`;
          const filled = appendToSillyTavernInput(promptLine);
          toast(filled ? '已将拆信行动语追加至输入框，发送后即展开正文' : '请发送拆信指令展开正文');
        }
      },
    });

    return h('div', { className: `jh-bcard jh-bcard-envelope${env.urgency === '急' ? ' is-urgent' : ''}` }, [
      h('div', { className: 'jh-bcard-head' }, [
        h('span', { className: 'jh-bcard-seal', text: env.urgency === '急' ? '急' : '函' }),
        h('div', { className: 'jh-bcard-title', text: `${env.from} · ${env.subject}` }),
        h('span', { className: 'jh-bcard-badge', text: env.origin }),
      ]),
      bodyNode,
      h('div', { className: 'jh-row-actions' }, [openBtn]),
    ]);
  }

  function buildEdictCard(ed) {
    return h('div', { className: 'jh-bcard jh-bcard-edict' }, [
      h('div', { className: 'jh-bcard-head' }, [
        h('span', { className: 'jh-bcard-seal', text: ed.seal.slice(0, 2) || '印' }),
        h('div', { className: 'jh-bcard-title', text: ed.title }),
        h('span', { className: 'jh-bcard-badge', text: ed.kind }),
      ]),
      ed.body ? h('div', { className: 'jh-bcard-body', text: ed.body }) : null,
    ]);
  }

  /**
   * 扫描酒馆聊天 DOM 并为含 OS 协议标签的气泡挂载统一只读/交互卡片（基于内容指纹，等长编辑必重绘）
   */
  let scanSeq = 0;
  let lastTurnSnapshot = null;
  let lastTurnSignature = '';
  async function scanAndMount(messages = []) {
    const seq = ++scanSeq;
    if (typeof document === 'undefined') return 0;
    const sess = getSession();
    const bkey = sess.branchKey || 'b.main';
    // OS 7.0 S2.3：与 global_hud_engine / global_hud_bar / wanxiang 共用本轮只读快照
    const sharedRes = api?.shell?.getSharedTurnSnapshot?.();
    if (sharedRes?.ok && sharedRes.data) {
      lastTurnSnapshot = sharedRes.data.snapshot || null;
      lastTurnSignature = sharedRes.data.stats?.lastSignature || '';
    }
    let bubblesAllowed = Boolean(sess.cardId && sess.chatKey && api.currentCapabilities().includes('bubbles'));
    let memoryMuted = false;
    if (typeof api.behavior?.get === 'function' && sess.cardId && sess.chatKey) {
      try {
        const bRes = await api.behavior.get({
          cardId: sess.cardId,
          chatKey: sess.chatKey,
          branchKey: bkey,
        });
        if (bRes?.ok && bRes.data?.effective) {
          if (bRes.data.effective.memoryMode === 'off') memoryMuted = true;
          if (bRes.data.effective.unifiedBubbles === false) bubblesAllowed = false;
        }
      } catch {
        // 静默兜底
      }
    }
    const socialAllowed =
      !memoryMuted &&
      shouldAutoRenderSocialCards({
        cardId: sess.cardId || '',
        era: sess.meta?.era || '',
      });

    if (!bubblesAllowed) {
      document.querySelectorAll('#chat .jh-bubble-host').forEach((node) => node.remove());
    }
    if (!socialAllowed) {
      document.querySelectorAll('#chat .jh-social-card-host').forEach((node) => node.remove());
      document.querySelectorAll('#chat .mes .mes_text').forEach((el) => restoreMesTextIfSocialHidden(el));
    }
    if (!bubblesAllowed && !socialAllowed) {
      return 0;
    }

    // 刷新页面后自动回查本聊天的已落印条款指纹表（按分支严格隔离）
    if (bubblesAllowed && sess.chatKey) {
      try {
        if (typeof api.bubbles?.listSealedMap === 'function') {
          const mapRes = await api.bubbles.listSealedMap({
            cardId: sess.cardId,
            chatKey: sess.chatKey,
            branchKey: bkey,
          });
          if (mapRes?.ok && mapRes.data && typeof mapRes.data === 'object') {
            for (const [propId, fp] of Object.entries(mapRes.data)) {
              sealedFpCache.set(`${sess.cardId}::${sess.chatKey}::${bkey}::${propId}`, fp || '');
            }
          }
        } else if (typeof api.bubbles?.listSealed === 'function') {
          const sealedRes = await api.bubbles.listSealed({
            cardId: sess.cardId,
            chatKey: sess.chatKey,
            branchKey: bkey,
          });
          if (sealedRes?.ok && Array.isArray(sealedRes.data)) {
            for (const propId of sealedRes.data) {
              sealedFpCache.set(`${sess.cardId}::${sess.chatKey}::${bkey}::${propId}`, '');
            }
          }
        }
      } catch {
        // 静默兜底
      }
    }

    const live = getSession();
    if (
      seq !== scanSeq ||
      live.cardId !== sess.cardId ||
      live.chatKey !== sess.chatKey ||
      (live.branchKey || 'b.main') !== bkey
    ) {
      return 0;
    }
    const bubblesStillAllowed = bubblesAllowed && api.currentCapabilities().includes('bubbles');
    const mesNodes = document.querySelectorAll('#chat .mes');
    let mountedCount = 0;
    const socialTargets = [];

    mesNodes.forEach((mesEl) => {
      const mesIdAttr = mesEl.getAttribute('mesid');
      const idx = mesIdAttr !== null ? Number(mesIdAttr) : -1;
      const rawMsg = idx >= 0 && Array.isArray(messages) ? messages[idx] : null;
      const rawText = rawMsg?.mes || mesEl.querySelector('.mes_text')?.textContent || '';
      if (!rawText) return;

      // OS 7.0 (U2+)：轻量探针命中现代社交卡片（<平台> 或 [平台]）时按需懒加载，不依赖 bubbles 能力
      const existingSocialHost = mesEl.querySelector('.jh-social-card-host');
      const textElForSocial = mesEl.querySelector('.mes_text');
      if (socialAllowed && hasSocialCardTag(rawText)) {
        const socialSig = `${idx}:${computeTextFingerprint(rawText)}`;
        if (!existingSocialHost || existingSocialHost.dataset.jhSocialSig !== socialSig) {
          socialTargets.push({ mesEl, rawText, socialSig, existingSocialHost });
        }
      } else {
        if (existingSocialHost) existingSocialHost.remove();
        restoreMesTextIfSocialHidden(textElForSocial);
      }

      if (!bubblesStillAllowed) return;

      const parsed = parseJinheBubbleCards(rawText);
      const existingHost = mesEl.querySelector('.jh-bubble-host');
      if (!parsed.hasCards) {
        if (existingHost) existingHost.remove();
        return;
      }

      // 使用内容 64 位指纹而非长度，确保「茶叶 400 → 米粮 900」等长编辑必然触发重绘
      const rawFp = computeTextFingerprint(rawText);
      const sealedSig = parsed.proposals
        .map((p) => `${p.termsFingerprint}:${sealedFpCache.get(`${sess.cardId}::${sess.chatKey || 'standalone'}::${bkey}::${p.id}`) ?? 'none'}`)
        .join('|');
      const sig = `${idx}:${rawFp}:${sealedSig}`;
      if (existingHost && existingHost.dataset.jhSig === sig) return;
      if (existingHost) existingHost.remove();

      const textEl = mesEl.querySelector('.mes_text');
      if (!textEl || !textEl.parentElement) return;

      const host = h('div', { className: 'jh-bubble-host' });
      host.dataset.jhSig = sig;

      for (const ed of parsed.edicts) host.appendChild(buildEdictCard(ed));
      for (const env of parsed.envelopes) host.appendChild(buildEnvelopeCard(env));
      for (const prop of parsed.proposals) host.appendChild(buildProposalCard(prop, sess, idx));

      if (host.childNodes.length > 0) {
        textEl.parentElement.insertBefore(host, textEl.nextSibling);
        mountedCount += 1;
      }
    });

    if (socialTargets.length > 0) {
      try {
        const { parseSocialCardBlocks, renderSocialCardElement, containsExemptSubtree } = await loadSocialCardBundle();
        if (seq === scanSeq) {
          for (const target of socialTargets) {
            const parsedSocial = parseSocialCardBlocks(target.rawText, {
              cardId: sess.cardId || '',
              campusStage: sess.campusStage ?? 0,
              explicitlyUnlocked: Boolean(sess.luanhongUnlocked),
            });
            const blocks = Array.isArray(parsedSocial?.blocks) ? parsedSocial.blocks : [];
            if (target.existingSocialHost) target.existingSocialHost.remove();
            const textEl = target.mesEl.querySelector('.mes_text');
            restoreMesTextIfSocialHidden(textEl);
            if (blocks.length === 0 || !textEl || !textEl.parentElement) continue;
            if (typeof containsExemptSubtree === 'function' && containsExemptSubtree(textEl)) continue;

            const socialHost = h('div', { className: 'jh-social-card-host', 'data-gh-keep': '1' });
            socialHost.dataset.jhSocialSig = target.socialSig;
            for (const block of blocks) {
              const cardEl = renderSocialCardElement(block, {
                doc: document,
                onDecorativeInteract: () => toast('社交卡片红包/转账仅作剧情展示，不改写账本余额'),
              });
              if (cardEl) socialHost.appendChild(cardEl);
            }
            if (socialHost.childNodes.length > 0) {
              // 隐藏或剥离 .mes_text 中重复的原始社交标签块，避免“原文 + 卡片”上下重复两份（可无损还原）
              const remainingProse = stripMatchedSocialBlocksFromText(target.rawText, blocks);
              if (!remainingProse) {
                socialHiddenOriginalMap.set(textEl, { mode: 'hidden_whole' });
                textEl.hidden = true;
              } else if (Array.isArray(textEl.childNodes) && textEl.childNodes.length > 0) {
                const origNodes = Array.from(textEl.childNodes);
                socialHiddenOriginalMap.set(textEl, { mode: 'replaced_nodes', originalNodes: origNodes });
                for (const n of origNodes) textEl.removeChild(n);
                for (const para of remainingProse.split(/\n{2,}/)) {
                  const trimmedPara = para.trim();
                  if (trimmedPara) textEl.appendChild(h('p', { text: trimmedPara }));
                }
              }
              textEl.parentElement.insertBefore(socialHost, textEl.nextSibling);
              mountedCount += 1;
            }
          }
        }
      } catch {
        // 社交卡片渲染失败时静默降级，绝不影响主聊天区
      }
    }

    return mountedCount;
  }

  return {
    scanAndMount,
    getLastTurnSnapshot: () => lastTurnSnapshot,
    getLastTurnSignature: () => lastTurnSignature,
  };
}
