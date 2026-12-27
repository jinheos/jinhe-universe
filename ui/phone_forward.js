/**
 * 金河宇宙 OS 7.5 · 跨 App 一键转发到微信好友 / 群聊抽屉（纯 DOM，零 innerHTML）
 *
 * 支持从 X 推特、Instagram、JinheHub 暗网影院、微博、贴吧、小红书、抖音
 * 一键把推文、短视频或剧照链接卡片转发到微信指定好友/群聊：
 * 1. 6.1 九号机新档版：直接通过 api.phone.dispatch({ type: 'send' }) 真实写入微信聊天并保存转发卡片预览；
 * 2. 普通版：存入 phone_social_store.sharedToWechat 并在微聊窗口显示带缩略图的微信分享卡片，且可一键写入主剧情。
 */

import { COUNTY_DEFAULT_PORTRAITS, resolveCountyBuiltinPortrait } from '../core/county_portrait_pool.js';
import { pushPhoneNotification, updatePhoneSocialState } from '../core/phone_social_store.js';

function h(doc, tag, attrs = {}, children = []) {
  const el = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') el.className = String(v);
    else if (k === 'text') el.textContent = String(v);
    else if (k === 'value') el.value = String(v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
  }
  return el;
}

export function openForwardToWechatSheet(anchorEl, {
  api,
  model,
  scopeKey,
  platform = 'X 推特',
  author = '',
  title = '',
  preview = '',
  imageUrl = '',
  onToast = () => {},
  onFillInput = null,
  onOpenWechatThread = null,
} = {}) {
  const host = anchorEl?.closest?.('.jh-phone-screen') || anchorEl?.ownerDocument?.querySelector?.('.jh-phone-screen');
  if (!host) return;
  const doc = host.ownerDocument;
  host.querySelectorAll('.jh-psheet-backdrop').forEach((n) => n.remove());

  const filter = api?.countyControl?.getPresetFilter?.();
  const ph = model?.countyPhone;
  const targets = [];
  const seen = new Set();

  if (ph?.social) {
    for (const p of ph.people || []) {
      if (!p.friend || p.blocked || filter?.hit?.(p.name)) continue;
      seen.add(p.id);
      targets.push({
        id: p.id,
        name: ph.aliases?.[p.id]?.name || p.name,
        realName: p.name,
        avatar: resolveCountyBuiltinPortrait(p.name),
        kind: 'social_direct',
      });
    }
    for (const [gid, g] of Object.entries(ph.groups || {})) {
      if (!g?.active) continue;
      targets.push({ id: gid, name: g.name || '微聊群', realName: g.name || '微聊群', avatar: '', kind: 'social_group' });
    }
  } else {
    for (const c of Array.isArray(model?.contacts) ? model.contacts : []) {
      const nm = String(c?.name || '').trim();
      if (!nm || seen.has(nm) || filter?.hit?.(nm)) continue;
      seen.add(nm);
      targets.push({ id: `direct:${nm}`, name: nm, realName: nm, avatar: resolveCountyBuiltinPortrait(nm), kind: 'classic' });
    }
    for (const nm of Object.keys(COUNTY_DEFAULT_PORTRAITS)) {
      if (seen.has(nm) || filter?.hit?.(nm)) continue;
      seen.add(nm);
      targets.push({ id: `direct:${nm}`, name: nm, realName: nm, avatar: resolveCountyBuiltinPortrait(nm), kind: 'classic' });
    }
  }

  let selected = targets[0] || null;
  const noteInput = h(doc, 'input', {
    type: 'text',
    className: 'jh-psheet-input',
    placeholder: '附一句悄悄话（例如：你看这个像不像你 / 这套你穿肯定更辣）…',
  });

  const peerGrid = h(doc, 'div', { className: 'jh-fwd-peer-list' });
  function renderPeers() {
    peerGrid.textContent = '';
    if (targets.length === 0) {
      peerGrid.appendChild(h(doc, 'div', { className: 'jh-phone-empty', text: '暂无收件人，请先在微信添加好友或加入群聊。' }));
      return;
    }
    for (const t of targets.slice(0, 18)) {
      peerGrid.appendChild(
        h(doc, 'button', {
          type: 'button',
          className: `jh-fwd-peer-pill${selected?.id === t.id ? ' is-active' : ''}`,
          onClick: () => { if(sending)return;selected = t; renderPeers(); },
        }, [
          t.avatar ? h(doc, 'img', { src: t.avatar, alt: t.name }) : h(doc, 'span', { className: 'jh-fwd-peer-fb', text: t.name.slice(0, 1) }),
          h(doc, 'span', { text: t.name }),
        ]),
      );
    }
  }
  renderPeers();

  const close = () => { try { backdrop.remove(); } catch {} };

  let sending=false;
  async function doForward({ alsoFillStory = false } = {}) {
    if(sending)return;
    const note = String(noteInput.value || '').trim();
    const cardTitle = String(title || preview || `${platform} 分享内容`).slice(0, 68);
    const shareText = `[转发自${platform}] ${author ? `${author}：` : ''}${cardTitle}${note ? ` —— 附言：「${note}」` : ''}`;

    if (!selected) return onToast('请先在通讯录添加好友或加入群聊','warning');
    if (shareText.length>500)return onToast('附言太长，请缩短后重试','warning');
    sending=true;
    const peer=selected;
    let messageId='';
    if(ph?.social){
      try{
        const stamp=model?.countyScope?.stamp;
        const res=await api?.phone?.dispatch?.({type:'send',stamp,threadId:peer.id,text:shareText,replyMode:'local'});
        if(!res?.ok||!res.data?.sent){
          sending=false;
          return onToast(res?.error?.message||'转发没有成功，请重试','warning');
        }
        messageId=res.data.sent;
        // 转发内容只走本地回复，避免把第三方帖子送到外部模型。
        await api.phone.dispatch({type:'replyNow',stamp,threadId:peer.id,sent:messageId,mode:'local'});
      }catch{
        if(!messageId){sending=false;return onToast('发送结果未知，请先查看微信记录','warning');}
      }
      if(api.phone.countyScope()?.stamp!==model.countyScope.stamp)return close();
    }
    const cardPayload = {
      id: `fwd_${Date.now()}`,messageId,shareText,
      platform,
      author: author || platform,
      title: cardTitle,
      preview: String(preview || '').slice(0, 120),
      imageUrl: String(imageUrl || ''),
      note,
      time: new Date().toTimeString().slice(0, 5),
    };

    // 保存转发卡片到持久化仓，供微聊渲染缩略图分享卡片
    updatePhoneSocialState(scopeKey, (s) => {
      if (!s.sharedToWechat || typeof s.sharedToWechat !== 'object') s.sharedToWechat = {};
      const arr = Array.isArray(s.sharedToWechat[peer.id]) ? s.sharedToWechat[peer.id] : [];
      arr.push(cardPayload);
      s.sharedToWechat[peer.id] = arr.slice(-16);
      return s;
    });

    if (!backdrop.isConnected) return;
    pushPhoneNotification(scopeKey, {
      appId: 'chat',
      targetId: peer.id,
      tag: '微信转发',
      title: `已转发给 ${peer.name}`,
      preview: `${platform} · ${cardTitle}`,
    });

    close();
    if (alsoFillStory) {
      onFillInput?.(`（我在${platform}刷到一条内容，顺手转发到微信发给了${peer.realName}：${shareText}）`);
      return;
    }
    onToast(`已将这条${platform}内容转发给微信好友「${peer.name}」`, 'info');
    if (typeof onOpenWechatThread === 'function') {
      onOpenWechatThread(peer.id, peer.name);
    }
  }

  const backdrop = h(doc, 'div', { className: 'jh-psheet-backdrop', onClick: close }, [
    h(doc, 'div', { className: 'jh-psheet-card', onClick: (e) => e.stopPropagation() }, [
      h(doc, 'div', { className: 'jh-psheet-handle' }),
      h(doc, 'div', { className: 'jh-psheet-head' }, [
        h(doc, 'div', { className: 'jh-psheet-titles' }, [
          h(doc, 'strong', { text: `转发到微信 · ${platform}` }),
          h(doc, 'span', { className: 'jh-psheet-sub', text: '选一位好友或群聊，立刻把推文/视频发过去' }),
        ]),
        h(doc, 'button', { type: 'button', className: 'jh-psheet-close', text: '×', onClick: close }),
      ]),
      h(doc, 'div', { className: 'jh-psheet-body' }, [
        h(doc, 'div', { className: 'jh-fwd-card-preview' }, [
          imageUrl ? h(doc, 'img', { src: imageUrl, alt: title || platform }) : null,
          h(doc, 'div', { className: 'jh-fwd-card-meta' }, [
            h(doc, 'strong', { text: `${platform} · ${author || '精选分享'}` }),
            h(doc, 'span', { text: String(title || preview || '').slice(0, 72) }),
          ]),
        ]),
        peerGrid,
        noteInput,
      ]),
      h(doc, 'div', { className: 'jh-psheet-foot' }, [
        h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-ghost', text: '取消', onClick: close }),
        h(doc, 'button', { type: 'button', className: 'jh-btn', text: '转发并入主剧情', onClick: () => doForward({ alsoFillStory: true }) }),
        h(doc, 'button', { type: 'button', className: 'jh-btn jh-btn-primary', text: '发到微信', onClick: () => doForward({ alsoFillStory: false }) }),
      ]),
    ]),
  ]);

  host.appendChild(backdrop);
}
