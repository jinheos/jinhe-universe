/**
 * 金河宇宙 OS 7.5 · 1:1 真微信（WeChat）全功能原生重构（纯 DOM 构建，零原生弹窗）
 *
 * 1:1 复刻要点：
 * 1. 底部固定真微信 4 大导航栏（微信 / 通讯录 / 发现 / 我），彻底取代旧版顶栏套娃 Tab；
 * 2. 经典真微信浅灰白底 + 微信绿右尖角气泡（#95EC69）+ 纯白左尖角气泡，并在「我 -> 微信外观」支持一键切深色微信；
 * 3. 消息列表：46×46 圆角方头像 + 未读红点 + 置顶会话 + 右上时间 + 单行灰字预览 + 右上搜索与「+」黑色下拉菜单；
 * 4. 聊天窗口：双击头像「拍一拍」、仿真语音条与转文字、橙色微信红包/转账卡、跨 App 分享卡片、
 *    底部「语音 / 圆角输入框 / 表情包面板 / + 号 4×2 白底图标宫格（有字自动变绿发送键）」；
 * 5. 朋友圈：沉浸封面 + 右下「··」按钮点击向左弹出深灰黑胶囊「赞 ｜ 评论 ｜ 现画配图」，零常驻丑输入框；
 * 6. 我 -> 服务/零钱：真微信绿卡钱包与流水凭证，完整收编原独立钱包、通讯录与朋友圈；
 * 7. 100% 保持 6.1 P0–P2 的 stamp、dispatch、previewPayment、confirmPayment 与防重复扣款契约。
 */


import { resolveCountyBuiltinPortrait } from '../core/county_portrait_pool.js';
import { resolveCountySceneBackdrop } from '../core/county_scene_pool.js';
import { loadPhoneSocialState, updatePhoneSocialState } from '../core/phone_social_store.js';
import { generatePhoneAppImage } from '../core/phone_image_gen.js';
import { openImageLightbox } from './image_lightbox.js';
import {
  openChoiceSheet,
  openConfirmSheet,
  openInputSheet,
  openPhotoPickerSheet,
  mountPhoneHistory,
} from './phone_sheet.js';
import { openPhoneCallModal } from './phone_call_modal.js';

const WX_THEME_KEY = 'jinhe_wx_theme_v1';
const WX_PINNED_KEY = 'jinhe_wx_pinned_v1';
const WX_STATUS_KEY = 'jinhe_wx_status_v1';

const WX_STICKERS = Object.freeze([
  '[偷笑] 懂的都懂',
  '[捂脸] 哥你真行',
  '[抱拳] 今晚安排上',
  '[玫瑰] 送你一朵',
  '[破涕为笑] 笑死我了',
  '[坏笑] 过来让我看看',
  '[发呆] 正在赶来路上',
  '[爱心] 晚点单独聊',
]);

const WX_STATUS_OPTIONS = Object.freeze([
  '夜游金河中',
  '皇冠打台球',
  '夜市撸串中',
  '微醺放空中',
  '搬砖赚钱中',
  '勿扰 · 独处中',
]);

function readWxTheme() {
  try {
    return localStorage.getItem(WX_THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function writeWxTheme(mode) {
  try {
    localStorage.setItem(WX_THEME_KEY, mode === 'dark' ? 'dark' : 'light');
  } catch {}
}

function readPinnedSet(scopeKey) {
  try {
    const raw = JSON.parse(localStorage.getItem(`${WX_PINNED_KEY}:${scopeKey}`) || '[]');
    return new Set(Array.isArray(raw) ? raw : []);
  } catch {
    return new Set();
  }
}

function savePinnedSet(scopeKey, set) {
  try {
    localStorage.setItem(`${WX_PINNED_KEY}:${scopeKey}`, JSON.stringify(Array.from(set)));
  } catch {}
}

function readWxStatus() {
  try {
    return localStorage.getItem(WX_STATUS_KEY) || '夜游金河中';
  } catch {
    return '夜游金河中';
  }
}

function saveWxStatus(v) {
  try {
    localStorage.setItem(WX_STATUS_KEY, String(v || '夜游金河中').slice(0, 20));
  } catch {}
}

function formatClock(at, fallback = '') {
  if (typeof at === 'number' && Number.isFinite(at) && at > 0) {
    const hh = String(Math.floor(at / 60) % 24).padStart(2, '0');
    const mm = String(Math.floor(at % 60)).padStart(2, '0');
    return `${hh}:${mm}`;
  }
  return fallback || '刚刚';
}

// Reply mode stays in memory for this conversation; the default never calls a model.
const wxModes=new Map(),pendingWx=new Set(),wxApproval=new Map();
// OS 8.3 · P3.2：本档微信收藏与多选（按本局 scopeKey 分区，不跨卡/跨分支；只存 localStorage，不触碰钱包与角色卡）
const WX_FAV_PREFIX = 'jinhe_wx_favorites_v1:';
const multiSelByScope = new Map();
function readWxFavorites(scopeKey) {
  try {
    const arr = JSON.parse(localStorage.getItem(WX_FAV_PREFIX + scopeKey) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}
function writeWxFavorites(scopeKey, arr) {
  try { localStorage.setItem(WX_FAV_PREFIX + scopeKey, JSON.stringify(arr.slice(-120))); } catch {}
}
function getWxMultiSet(scopeKey) {
  if (!multiSelByScope.has(scopeKey)) multiSelByScope.set(scopeKey, new Set());
  return multiSelByScope.get(scopeKey);
}
export function renderCountySocial({ el, api, model, app, thread, go, toast, refresh, compose, onExitHome }) {
  const ph = model.countyPhone;
  const stamp = model.countyScope.stamp;
  const scopeKey = model.countyScope.key || 'default';
  const live = () => api.phone.countyScope()?.stamp === stamp;
  const saveFavorite = (threadId, m) => {
    const list = readWxFavorites(scopeKey);
    const fid = `${threadId}:${m.id}`;
    if (list.some((x) => x.fid === fid)) return false;
    list.push({ fid, threadId, threadName: name(threadId), messageId: m.id, text: String(m.text || '').slice(0, 300), ts: Date.now() });
    writeWxFavorites(scopeKey, list);
    return true;
  };
  const listForwardTargets = (excludeId) => [
    ...ph.people
      .filter((p) => p.friend && !p.blocked && p.id !== excludeId)
      .map((p) => ({ id: p.id, label: `转发给 ${name(p.id)}` })),
    ...Object.entries(ph.groups || {})
      .filter(([gid, grp]) => grp && grp.active !== false && gid !== excludeId)
      .map(([gid, grp]) => ({ id: gid, label: `转发到群 ${grp.name || name(gid)}` })),
  ].slice(0, 16);
  const forwardTextTo = async (targetId, text) => {
    if (!live() || !targetId) return false;
    const r = await api.phone.dispatch({ type: 'send', stamp, threadId: targetId, text: `【转发】${String(text || '').slice(0, 280)}`, replyMode: 'silent' });
    if (!live()) return false;
    if (!r.ok) { toast(r.error?.message || '转发失败', 'warning'); return false; }
    toast(`已转发给 ${name(targetId)}`, 'info');
    return true;
  };

  const wxTheme = readWxTheme();
  const pinnedSet = readPinnedSet(scopeKey);
  const root = el('div', {
    className: `jh-phone-body jh-wx-real jh-wx-theme-${wxTheme} jh-local-chat`,
    dataset: { wechatReal: '1', wxTheme },
  });

  root.addEventListener('error',event=>{
    const img=event.target;
    if(img?.matches?.('img.jh-wx-share-thumb')){img.remove();return;}
    if(img?.tagName!=='IMG'||!img.matches('.jh-wx-row-av,.jh-wx-msg-av,.jh-wx-av,.jh-wx-peek-av'))return;
    img.replaceWith(el('span',{className:img.className+' is-fallback',text:img.alt?.trim().slice(0,1)||'友'}));
  },true);
  const members = ph.people.filter((p) => p.friend && !p.blocked);
  const name = (id) => ph.aliases[id]?.name || ph.people.find((p) => p.id === id)?.name || ph.groups[id]?.name || '联系人';
  const realName = (id) => ph.people.find((p) => p.id === id)?.name || name(id);
  const avatarOf = (id) => resolveCountyBuiltinPortrait(realName(id));

  const dispatch = async (type, more = {}, update = true) => {
    if (!live()) return false;
    const result = await api.phone.dispatch({ type, stamp, ...more });
    if (!live()) return false;
    if (!result.ok) {
      toast(result.error.message, 'warning');
      return false;
    }
    if(result.notice)toast(result.notice,'warning');
    if (update) await refresh();
    return true;
  };

  function invitations(node,chat){
    for(const v of (ph.voices||[]).filter(x=>(x.kind==='联系')===chat).slice(0,4)){
      const btn=el('button',{type:'button',className:'jh-phone-list-row',
        text:chat?v.name+' 想联系你 · 收取 AI 来信':v.name+' · 生成朋友圈'+v.kind,onClick:async()=>{
          if(!live()||!await openConfirmSheet(root,{title:'使用酒馆模型生成这条'+v.kind+'？',
            details:['只发送人物设定与下列话题，可能计费。',v.subject],confirmText:'生成这条'}))return;
          btn.disabled=true;
          try{await dispatch('generateVoice',{key:v.key,confirm:true});}
          finally{btn.disabled=false;}
        }});
      node.appendChild(btn);
    }
  }
  const openThread = async (id) => {
    await dispatch('read', { threadId: id }, false);
    if (live()) await go('chat', id);
  };

  function readPhotos() {
    try {
      const photos = JSON.parse(localStorage.getItem('jinhe_county_phone_snaps_v1:' + scopeKey) || '[]');
      const filter = api.countyControl.getPresetFilter();
      return (Array.isArray(photos) ? photos : []).filter(
        (x) => api.phone.validPhoto(x) && x.id?.startsWith('snap_') && !filter.hit(JSON.stringify(x)),
      );
    } catch {
      return [];
    }
  }

  function pickGirlSelfieUrl(girlRealName) {
    const st = loadPhoneSocialState(scopeKey);
    const preferEcchi = st.prefs?.ecchiFeed !== false && st.prefs?.imageGenTier !== 'sfw';
    const tries = preferEcchi ? ['ecchi', 'cosplay', 'sfw'] : ['sfw'];
    for (const tier of tries) {
      const res = api?.media?.queryPack?.({
        cardId: 'jinhe.modern.county',
        character: girlRealName,
        tier,
        allowNsfw: preferEcchi,
        limit: 40,
      });
      if (res?.ok && Array.isArray(res.data) && res.data.length > 0) {
        const picked = res.data[Math.floor(Math.random() * res.data.length)];
        if (picked?.url) return { url: picked.url, title: picked.title || (tier === 'ecchi' ? '深夜私房自拍' : '随手近照'), tier };
      }
    }
    const fallback = resolveCountyBuiltinPortrait(girlRealName);
    return fallback ? { url: fallback, title: '近照自拍', tier: 'sfw' } : null;
  }

  async function runPaySheet(kind, id) {
    const g = ph.groups[id];
    const kindLabel = kind === 'group' ? '发群红包' : kind === 'transfer' ? '微信转账' : '发微信红包';
    const inp = await openInputSheet(root, {
      title: `${kindLabel} · ${name(id)}`,
      subtitle: g ? `群内 ${g.ids.length} 人平分，每人至少 1 元，立即扣款` : '填写整元金额，对方领取时正式扣款',
      fields: [{ key: 'amount', label: '金额（元）', placeholder: '例如 52 / 131 / 520', type: 'number' }],
      quickChips: g
        ? [{ label: '¥20', value: '20' }, { label: '¥66', value: '66' }, { label: '¥200', value: '200' }]
        : [{ label: '¥52', value: '52' }, { label: '¥131', value: '131' }, { label: '¥520', value: '520' }],
      confirmText: '下一步确认',
    });
    if (!inp || !live()) return;
    if (!/^[1-9]\d{0,6}$/.test(inp.amount)) {
      toast('请填写有效整元金额', 'warning');
      return;
    }
    const val = Number(inp.amount);
    const quote = await api.phone.previewPayment({
      kind,
      amount: val * 100,
      ...(g ? { groupId: id, ids: g.ids } : { actorId: id }),
    });
    if (!live()) return;
    if (!quote.ok) {
      toast(quote.error.message, 'warning');
      return;
    }
    const detailLines = g
      ? [
          `分配明细：${g.ids.map((x, i) => `${name(x)} ¥${Math.floor(val / g.ids.length) + (i < val % g.ids.length ? 1 : 0)}`).join('、')}`,
          '确认后将立即从卡内现金扣除。',
        ]
      : [`收款人：${name(id)}`, `金额：¥${val}`, '发出后对方领取时才正式扣款，未领前可撤回。'];
    const ok = await openConfirmSheet(root, {
      title: `确认${kindLabel} ¥${val}`,
      details: detailLines,
      confirmText: g ? '确认立即扣款' : '塞钱进红包',
    });
    if (!ok || !live()) return;
    const result = await api.phone.confirmPayment(quote.data.id);
    if (!live()) return;
    toast(result.ok ? (g ? '群红包已发出并入账' : '已发出，等待对方领取') : result.error.message, result.ok ? 'info' : 'warning');
    await refresh();
  }

  async function triggerCreateGroup() {
    if (members.length < 2) return toast('至少先加 2 位微信好友才能发起群聊', 'info');
    const inp = await openInputSheet(root, {
      title: '发起微信群聊',
      subtitle: `将邀请当前已互加的好友（最多 6 人）：${members.slice(0, 6).map((m) => name(m.id)).join('、')}`,
      fields: [{ key: 'title', label: '群聊名称', placeholder: '例如：解放路夜宵小分队' }],
      confirmText: '立即建群',
    });
    if (!inp?.title || !live()) return;
    await dispatch('membership', {
      groupId: 'group_' + crypto.randomUUID().replaceAll('-', '').slice(0, 14),
      operation: 'create',
      name: inp.title,
      ids: members.slice(0, 6).map((m) => m.id),
    });
  }

  async function triggerJoinLocalGroup() {
    const localGroups = [
      { id: 'pool', label: '皇冠台球厅约球群', desc: '需到过皇冠台球厅或熟人引荐' },
      { id: 'bike', label: '金河九号车友群', desc: '金河改装电驴与机车同城群' },
      { id: 'food', label: '金街夜宵搭子群', desc: '解放路与金街吃喝搭子群' },
      { id: 'home', label: '桥北小区业主群', desc: '需有桥北居住或相关依据' },
    ].filter((g) => !ph.groups['group_' + g.id]?.active);
    if (!localGroups.length) return toast('你已加入全部金河本地群', 'info');
    const chosen = await openChoiceSheet(root, { title: '加入金河本地群', options: localGroups });
    if (chosen && live()) await dispatch('membership', { groupId: 'group_' + chosen, operation: 'join' });
  }

  const unreadTotal = ph.chatUnread??ph.notes.filter(n=>!n.read&&/^(girl|group)_/.test(n.threadId)).length;
  const knownPendingCount = ph.people.filter((p) => !p.friend && !p.blocked && p.known).length;

  function renderBottomTabBar(activeKey) {
    const items = [
      { id: 'chat', icon: '💬', label: '微信', badge: unreadTotal },
      { id: 'contacts', icon: '👤', label: '通讯录', badge: knownPendingCount },
      { id: 'wx_discover', icon: '◎', label: '发现', dot: ph.notes.some(n=>!n.read&&n.threadId==='moments') },
      { id: 'wx_me', icon: '☺', label: '我', badge: 0 },
    ];
    return el(
      'nav',
      { className: 'jh-wx-tabbar', dataset: { wxTabbar: '1' }, 'aria-label': '微信底部导航' },
      items.map((it) =>
        el(
          'button',
          {
            type: 'button',
            className: `jh-wx-tab-btn${activeKey === it.id ? ' is-active' : ''}`,
            onClick: () => go(it.id, null),
          },
          [
            el('span', { className: 'jh-wx-tab-ico' }, [
              it.icon,
              it.badge > 0 ? el('span', { className: 'jh-wx-tab-badge', text: String(Math.min(99, it.badge)) }) : null,
              it.dot && !it.badge ? el('span', { className: 'jh-wx-tab-dot' }) : null,
            ]),
            el('span', { className: 'jh-wx-tab-lbl', text: it.label }),
          ],
        ),
      ),
    );
  }

  function renderWxTopBar(titleText, { backTo = null, backLabel = '‹', rightNodes = [] } = {}) {
    return el('header', { className: 'jh-wx-topbar' }, [
      backTo
        ? el('button', {
            type: 'button',
            className: 'jh-wx-top-back',
            text: backLabel,
            onClick: () => (backTo === 'home' ? (onExitHome ? onExitHome() : go('home', null)) : go(backTo, null)),
          })
        : el('button', {
            type: 'button',
            className: 'jh-wx-top-back is-home',
            text: '‹ 桌面',
            title: '返回九号机桌面',
            onClick: () => (onExitHome ? onExitHome() : go('home', null)),
          }),
      el('div', { className: 'jh-wx-top-title', text: titleText }),
      el('div', { className: 'jh-wx-top-right' }, rightNodes),
    ]);
  }

  // ==================== 视图 A：发现（朋友圈 / 视频号 / 附近的人） ====================
  if (app === 'wx_discover') {
    const latestPost = (ph.posts || [])[0] || null;
    const latestAv = latestPost ? avatarOf(latestPost.actorId) : '';
    const scroll = el('div', { className: 'jh-wx-scroll' }, [
      el('div', { className: 'jh-wx-group-card' }, [
        el('button', { type: 'button', className: 'jh-wx-cell', onClick: async () => {await dispatch('read',{threadId:'moments'},false);if(live())await go('moments',null);} }, [
          el('span', { className: 'jh-wx-cell-ico is-moments', text: '◎' }),
          el('span', { className: 'jh-wx-cell-lbl', text: '朋友圈' }),
          latestAv
            ? el('span', { className: 'jh-wx-moments-peek' }, [
                el('img', { src: latestAv, alt: '', className: 'jh-wx-peek-av' }),
                el('span', { className: 'jh-wx-peek-dot' }),
              ])
            : null,
          el('span', { className: 'jh-wx-cell-arrow', text: '›' }),
        ]),
      ]),
      el('div', { className: 'jh-wx-group-card' }, [
        el('button', { type: 'button', className: 'jh-wx-cell', onClick: () => go('app_douyin', null) }, [
          el('span', { className: 'jh-wx-cell-ico is-video', text: '▶' }),
          el('span', { className: 'jh-wx-cell-lbl', text: '视频号 · 同城直播' }),
          el('span', { className: 'jh-wx-cell-arrow', text: '›' }),
        ]),
        el('button', {
          type: 'button',
          className: 'jh-wx-cell',
          onClick: async () => {
            const place = ph.place || '解放路夜市';
            const seen = new Set();
            const nearbyOptions = [];
            for (const t of (ph.threads || [])) {
              if (!t || t.isGroup) continue;
              const name = String(t.name || t.title || '').trim();
              if (!name || seen.has(name)) continue;
              seen.add(name);
              nearbyOptions.push({
                id: `thread:${t.id}`,
                label: `${name} · 附近在线`,
                desc: t.lastText ? `最近动态：${String(t.lastText).slice(0, 26)}` : `当前位于「${place}」附近，点击进入私聊`,
                threadId: t.id,
                name,
              });
            }
            for (const c of (ph.contacts || [])) {
              const name = String(c?.name || c?.title || '').trim();
              if (!name || seen.has(name)) continue;
              seen.add(name);
              nearbyOptions.push({
                id: `contact:${name}`,
                label: `${name} · 同城偶遇`,
                desc: c?.relation ? `关系：${c.relation} · 点击填入打招呼剧情` : `在「${place}」方圆 500 米内，点击打招呼`,
                name,
              });
            }
            nearbyOptions.push({
              id: 'roam',
              label: `在「${place}」随机逛逛`,
              desc: '将「附近的人」偶遇互动填入主剧情输入框，由模型自然推进',
            });
            const picked = await openChoiceSheet({
              title: `附近的人 · ${place}`,
              subtitle: `方圆 500 米内共发现 ${Math.max(0, nearbyOptions.length - 1)} 位熟人/同城角色`,
              options: nearbyOptions.slice(0, 10),
            });
            if (!picked || !live()) return;
            const hit = nearbyOptions.find((o) => o.id === picked);
            if (hit?.threadId) {
              await dispatch('read', { threadId: hit.threadId }, false);
              if (live()) await go('chat', hit.threadId);
              return;
            }
            if (hit?.name) {
              compose(`（我点开微信「附近的人」，看到「${hit.name}」就在「${place}」附近在线，顺手发了句招呼。）`);
              toast(`已将与「${hit.name}」的附近打招呼填入主剧情`, 'info');
              return;
            }
            compose(`（我点开微信「附近的人」刷了刷「${place}」方圆 500 米内的在线动态，挑了个顺眼的打了声招呼。）`);
            toast('已将「附近的人」偶遇互动填入主剧情', 'info');
          },
        }, [
          el('span', { className: 'jh-wx-cell-ico is-nearby', text: '📍' }),
          el('span', { className: 'jh-wx-cell-lbl', text: `附近的人 · ${ph.place || '金河县'}` }),
          el('span', { className: 'jh-wx-cell-arrow', text: '›' }),
        ]),
      ]),
      el('div', { className: 'jh-wx-group-card' }, [
        el('button', { type: 'button', className: 'jh-wx-cell', onClick: () => go('os7_store', null) }, [
          el('span', { className: 'jh-wx-cell-ico is-mini', text: '✦' }),
          el('span', { className: 'jh-wx-cell-lbl', text: '小程序 · 万象应用工坊' }),
          el('span', { className: 'jh-wx-cell-arrow', text: '›' }),
        ]),
      ]),
    ]);
    root.append(renderWxTopBar('发现'), scroll, renderBottomTabBar('wx_discover'));
    return root;
  }

  // ==================== 视图 B：我（个人名片 + 微信服务/零钱 + 外观切换） ====================
  if (app === 'wx_me' || app === 'wallet') {
    const accounts = Array.isArray(model?.wallet?.accounts) ? model.wallet.accounts : [];
    let cashNum = null;
    for (const acc of accounts) {
      if (typeof acc?.balanceMinor === 'number' && Number.isFinite(acc.balanceMinor)) {
        cashNum = Math.round(acc.balanceMinor / 100);
        break;
      }
      const n = Number(String(acc?.balanceText || '').replace(/[^\d.-]/g, ''));
      if (Number.isFinite(n)) {
        cashNum = Math.round(n);
        break;
      }
    }
    const cashText = cashNum !== null ? `¥${cashNum.toLocaleString()}.00` : '查看余额';

    if (app === 'wallet') {
      const scroll = el('div', { className: 'jh-wx-scroll jh-wx-pad' }, [
        el('div', { className: 'jh-wx-pay-card' }, [
          el('div', { className: 'jh-wx-pay-col' }, [
            el('strong', { text: '收付款' }),
            el('span', { text: '扫码核销' }),
          ]),
          el('div', { className: 'jh-wx-pay-col' }, [
            el('strong', { text: cashText }),
            el('span', { text: '零钱（实时同步角色现金）' }),
          ]),
        ]),
        ph.pending
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '有一笔付款待核对 · 点击查原单',
              onClick: async () => {
                const res = await api.phone.lookupAction(ph.pending);
                toast(res.ok ? (res.data ? '原单已保存' : '原回答没有这笔交易') : res.error.message, 'info');
                await refresh();
              },
            })
          : null,
        el('div', { className: 'jh-wx-sec-hd', text: `零钱明细与九号机凭证 (${(ph.receipts || []).length})` }),
        el(
          'div',
          { className: 'jh-wx-group-card' },
          (ph.receipts || []).length
            ? (ph.receipts || []).slice(0, 24).map((r) =>
                el('div', { className: 'jh-wx-bill-row' }, [
                  el('div', { className: 'jh-wx-row-main' }, [
                    el('strong', { text: `${r.label}${r.item ? ` · ${r.item}` : ''}` }),
                    el('span', { className: 'jh-wx-row-sub', text: `${r.time || ''} · 单号 ${String(r.id || '').slice(-6)}` }),
                  ]),
                  el('span', {
                    className: `jh-wx-bill-amt${['business','receiveGift','receiveTransfer'].includes(r.kind) ? ' is-plus' : ''}`,
                    text: `${['business','receiveGift','receiveTransfer'].includes(r.kind) ? '+' : '-'}¥${(Number(r.amount || 0) / 100).toFixed(2)}`,
                  }),
                ]),
              )
            : [el('div', { className: 'jh-wx-empty', text: '本局暂无红包、转账或外卖零钱流水。' })],
        ),
      ]);
      root.append(renderWxTopBar('服务 · 微信支付', { backTo: 'wx_me', backLabel: '‹ 我' }), scroll);
      return root;
    }

    const curStatus = readWxStatus();
    const scroll = el('div', { className: 'jh-wx-scroll' }, [
      el('div', { className: 'jh-wx-me-card' }, [
        el('span', { className: 'jh-wx-me-av-big', text: '我' }),
        el('div', { className: 'jh-wx-me-info' }, [
          el('strong', { text: '我' }),
          el('span', { className: 'jh-wx-row-sub', text: '微信号：jinhe_player_09' }),
          el('button', {
            type: 'button',
            className: 'jh-wx-status-pill',
            text: `+ 状态：${curStatus}`,
            onClick: async () => {
              const picked = await openChoiceSheet(root, {
                title: '设置微信我的状态',
                options: WX_STATUS_OPTIONS.map((s) => ({ id: s, label: s })),
              });
              if (picked && live()) {
                saveWxStatus(picked);
                toast(`微信状态已更新为「${picked}」`, 'info');
                await refresh();
              }
            },
          }),
        ]),
      ]),
      el('div', { className: 'jh-wx-group-card' }, [
        el('button', { type: 'button', className: 'jh-wx-cell', onClick: () => go('wallet', null) }, [
          el('span', { className: 'jh-wx-cell-ico is-pay', text: '¥' }),
          el('span', { className: 'jh-wx-cell-lbl', text: `服务（零钱 ${cashText}）` }),
          el('span', { className: 'jh-wx-cell-arrow', text: '›' }),
        ]),
      ]),
      el('div', { className: 'jh-wx-group-card' }, [
        el('button', {
          type: 'button',
          className: 'jh-wx-cell',
          onClick: async () => {
            writeWxTheme(wxTheme === 'dark' ? 'light' : 'dark');
            await refresh();
          },
        }, [
          el('span', { className: 'jh-wx-cell-ico is-theme', text: '◐' }),
          el('span', { className: 'jh-wx-cell-lbl', text: '微信外观切换' }),
          el('span', { className: 'jh-wx-row-sub', text: wxTheme === 'dark' ? '深色模式' : '经典浅色' }),
          el('span', { className: 'jh-wx-cell-arrow', text: '›' }),
        ]),
        el('button', { type: 'button', className: 'jh-wx-cell', onClick: () => go('settings', null) }, [
          el('span', { className: 'jh-wx-cell-ico is-set', text: '⚙' }),
          el('span', { className: 'jh-wx-cell-lbl', text: '九号机系统与 AI 设置' }),
          el('span', { className: 'jh-wx-cell-arrow', text: '›' }),
        ]),
      ]),
    ]);
    root.append(renderWxTopBar('我'), scroll, renderBottomTabBar('wx_me'));
    return root;
  }

  // ==================== 视图 C：通讯录（真微信顶部功能项 + 好友列表） ====================
  if (app === 'contacts') {
    const search = el('input', { type: 'text', className: 'jh-wx-search', placeholder: '搜索联系人、备注或分组…' });
    const listWrap = el('div', { className: 'jh-wx-scroll' });

    // 顶部经典微信功能项
    listWrap.appendChild(
      el('div', { className: 'jh-wx-group-card' }, [
        el('button', {
          type: 'button',
          className: 'jh-wx-cell',
          onClick: () => {
            const firstKnown = ph.people.find((p) => !p.friend && !p.blocked && p.known);
            if (!firstKnown) return toast('当前没有新的可加好友，去剧情里认识新人物吧', 'info');
            toast(`下方有 ${knownPendingCount} 位已相识人物可点击「添加」`, 'info');
          },
        }, [
          el('span', { className: 'jh-wx-cell-ico is-new', text: '+' }),
          el('span', { className: 'jh-wx-cell-lbl', text: '新的朋友' }),
          knownPendingCount > 0 ? el('span', { className: 'jh-wx-tab-badge is-inline', text: String(knownPendingCount) }) : null,
          el('span', { className: 'jh-wx-cell-arrow', text: '›' }),
        ]),
        el('button', { type: 'button', className: 'jh-wx-cell', onClick: triggerCreateGroup }, [
          el('span', { className: 'jh-wx-cell-ico is-group', text: '群' }),
          el('span', { className: 'jh-wx-cell-lbl', text: `发起群聊 / 金河群 (${Object.keys(ph.groups || {}).length})` }),
          el('span', { className: 'jh-wx-cell-arrow', text: '›' }),
        ]),
        el('button', { type: 'button', className: 'jh-wx-cell', onClick: triggerJoinLocalGroup }, [
          el('span', { className: 'jh-wx-cell-ico is-nearby', text: '圈' }),
          el('span', { className: 'jh-wx-cell-lbl', text: '加入金河本地同城群' }),
          el('span', { className: 'jh-wx-cell-arrow', text: '›' }),
        ]),
      ]),
    );

    const knownPending = ph.people.filter((p) => !p.friend && !p.blocked && p.known);
    const sortedPeople = [
      ...knownPending,
      ...ph.people.filter((p) => p.friend && !p.blocked),
      ...ph.people.filter((p) => !p.known && !p.friend && !p.blocked),
      ...ph.people.filter((p) => p.blocked),
    ];

    const peopleCard = el('div', { className: 'jh-wx-group-card' });
    for (const p of sortedPeople) {
      const id = p.id;
      const av = avatarOf(id);
      const statusText = p.blocked
        ? '已拉黑'
        : p.friend
          ? (ph.aliases[id]?.tag ? `分组 · ${ph.aliases[id].tag}` : '微信好友')
          : p.requested != null
            ? '等待通过验证'
            : p.known
              ? '已相识，可添加好友'
              : '未在剧情中结识';

      const op = (operation) => dispatch('contact', { actorId: id, operation });
      const actRow = el('div', { className: 'jh-wx-contact-ops' });
      if (p.blocked) {
        actRow.appendChild(el('button', { type: 'button', className: 'jh-wx-mini-btn', text: '解除', onClick: () => op('unblock') }));
      } else if (p.friend) {
        actRow.appendChild(el('button', { type: 'button', className: 'jh-wx-mini-btn is-green', text: '发消息', onClick: () => openThread(id) }));
        actRow.appendChild(
          el('button', {
            type: 'button',
            className: 'jh-wx-mini-btn',
            text: '···',
            onClick: async () => {
              const act = await openChoiceSheet(root, {
                title: `${name(id)}（${p.name}）`,
                subtitle: statusText,
                options: [
                  { id: 'alias', label: '设置备注与分组', desc: '便于朋友圈可见范围管理' },
                  { id: 'delete', label: '删除好友', danger: true },
                  { id: 'block', label: '加入黑名单', danger: true },
                ],
              });
              if (!act || !live()) return;
              if (act === 'alias') {
                const res = await openInputSheet(root, {
                  title: `备注与分组 · ${p.name}`,
                  fields: [
                    { key: 'alias', label: '备注名', value: ph.aliases[id]?.name || '', placeholder: '留空使用原名' },
                    { key: 'tag', label: '分组标签', value: ph.aliases[id]?.tag || '', placeholder: '如：红颜 / 夜场 / 熟人' },
                  ],
                  confirmText: '保存',
                });
                if (res && live()) await dispatch('alias', { threadId: id, name: res.alias, tag: res.tag });
              } else if (act === 'delete') {
                if (await openConfirmSheet(root, { title: `删除微信好友 ${name(id)}？`, message: '仅从微信通讯录移除好友，不会删除世界中的人物，也不会删除大中枢记忆；后续可重新添加。', danger: true })) {
                  await op('delete');
                }
              } else if (act === 'block') {
                if (await openConfirmSheet(root, { title: `拉黑 ${name(id)}？`, message: '仅在微信中屏蔽并解除好友关系，人物不会从世界中消失，也不会影响大中枢档案。', danger: true })) {
                  await op('block');
                }
              }
            },
          }),
        );
      } else if (p.known && ph.requests?.[id]) {
        const req=ph.requests[id];
        for(const accept of [true,false])actRow.appendChild(el('button',{type:'button',className:'jh-wx-mini-btn'+(accept?' is-green':''),
          text:accept?'通过':'忽略',onClick:()=>dispatch('storyContact',{threadId:id,id:req.id,accept})}));
      } else if (p.known) {
        actRow.appendChild(
          p.requested == null
            ? el('button', { type: 'button', className: 'jh-wx-mini-btn is-green', text: '添加', onClick: () => op('request') })
            : el('button', { type: 'button', className: 'jh-wx-mini-btn', text: '撤回', onClick: () => op('cancel') }),
        );
      }

      peopleCard.appendChild(
        el('div', { className: 'jh-wx-contact-row', dataset: { searchText: `${name(id)} ${p.name} ${ph.aliases[id]?.tag || ''} ${statusText}` } }, [
          av
            ? el('img', { src: av, alt: name(id), className: 'jh-wx-row-av', onClick: () => openImageLightbox(av, p.name) })
            : el('span', { className: 'jh-wx-row-av is-fallback', text: name(id).slice(0, 1) }),
          el('div', { className: 'jh-wx-row-main' }, [
            el('strong', { text: name(id) }),
            el('span', { className: 'jh-wx-row-sub', text: ph.requests?.[id]?'申请加好友 · '+ph.requests[id].text:statusText }),
          ]),
          actRow,
        ]),
      );
    }
    listWrap.appendChild(el('div', { className: 'jh-wx-sec-hd', text: `联系人 (${sortedPeople.length})` }));
    listWrap.appendChild(peopleCard);
    listWrap.appendChild(el('div', {
      className: 'jh-wx-row-sub',
      dataset: { contactBoundaryNote: '1' },
      style: 'padding:8px 12px;opacity:0.75;',
      text: '通讯录仅管理微信好友关系；删好友/拉黑不会删除世界人物或记忆，人物档案与关系管理请前往大中枢「人物志」。',
    }));

    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      peopleCard.querySelectorAll('.jh-wx-contact-row').forEach((n) => {
        n.hidden = Boolean(q && !(n.dataset.searchText || '').toLowerCase().includes(q));
      });
    });

    root.append(renderWxTopBar('通讯录'), el('div', { className: 'jh-wx-search-bar' }, [search]), listWrap, renderBottomTabBar('contacts'));
    return root;
  }

  // ==================== 视图 D：朋友圈（真微信沉浸封面 + 「··」弹出黑胶囊赞评，零常驻丑输入框） ====================
  if (app === 'moments') {
    const coverUrl = resolveCountySceneBackdrop({ placeName: ph.place || model?.statusBar?.placeName || '解放路夜市' });
    const pics = readPhotos().filter((x) => x.publicScene === true);
    let aiBusy = false;

    async function openComposeMomentSheet() {
      const tags = [...new Set(Object.values(ph.aliases).map((x) => x.tag).filter(Boolean))];
      let pickedPhoto = null;
      const selectedIds = new Set();
      let audienceMode = 'all';
      let lifetimeHours = 0;
      let withLoc = true;

      const host = root.closest?.('.jh-phone-screen') || root.ownerDocument?.querySelector?.('.jh-phone-screen');
      if (!host) return;
      host.querySelectorAll('.jh-psheet-backdrop').forEach((n) => n.remove());

      const ta = el('textarea', { className: 'jh-psheet-textarea', rows: 3, placeholder: '这一刻的想法…' });
      const audSelect = el('select', { className: 'jh-psheet-input' }, [
        el('option', { value: 'all', text: '公开（全部微信好友可见）' }),
        el('option', { value: 'self', text: '私密（仅自己可见）' }),
        el('option', { value: 'custom', text: '部分可见（勾选下方好友）' }),
        ...tags.map((t) => el('option', { value: `tag:${t}`, text: `仅「${t}」分组可见` })),
      ]);
      const peerBox = el('div', { className: 'jh-psheet-chips' }, members.map((m) => {
        const btn = el('button', {
          type: 'button',
          className: 'jh-phone-chip',
          text: name(m.id),
          onClick: () => {
            if (selectedIds.has(m.id)) selectedIds.delete(m.id);
            else selectedIds.add(m.id);
            btn.classList.toggle('is-active', selectedIds.has(m.id));
            audSelect.value = 'custom';
            audienceMode = 'custom';
          },
        });
        return btn;
      }));
      audSelect.addEventListener('change', () => { audienceMode = audSelect.value; });

      const lifeSelect = el('select', { className: 'jh-psheet-input' }, [
        el('option', { value: '0', text: '长期保留' }),
        el('option', { value: '24', text: '仅展示 1 天' }),
        el('option', { value: '72', text: '仅展示 3 天' }),
      ]);
      lifeSelect.addEventListener('change', () => { lifetimeHours = Number(lifeSelect.value) || 0; });

      const locChk = el('input', { type: 'checkbox', checked: true, onChange: (e) => { withLoc = e.target.checked; } });
      const photoPreview = el('div', { className: 'jh-wx-row-sub', text: '未附配图' });
      const pickPicBtn = el('button', {
        type: 'button',
        className: 'jh-wx-mini-btn',
        text: `选择本局照片 (${pics.length})`,
        onClick: () => {
          if (!pics.length) return toast('暂无本局公开实景照，可先用相机拍一张', 'info');
          const nextIdx = pickedPhoto ? (pics.findIndex((x) => x.id === pickedPhoto.id) + 1) % (pics.length + 1) : 0;
          pickedPhoto = nextIdx === pics.length ? null : pics[nextIdx];
          photoPreview.textContent = pickedPhoto ? `已选配图：${pickedPhoto.title}` : '未附配图';
        },
      });

      const closeSheet = () => backdrop.remove();
      const backdrop = el('div', { className: 'jh-psheet-backdrop', onClick: (e) => { if (e.target === backdrop) closeSheet(); } }, [
        el('div', { className: 'jh-psheet-panel' }, [
          el('div', { className: 'jh-psheet-head' }, [
            el('strong', { text: '发表朋友圈' }),
            el('button', { type: 'button', className: 'jh-psheet-close', text: '×', onClick: closeSheet }),
          ]),
          ta,
          el('div', { className: 'jh-psheet-row' }, [pickPicBtn, photoPreview]),
          el('label', { className: 'jh-psheet-check' }, [locChk, el('span', { text: `所在位置：${ph.place || '金河县'}` })]),
          el('div', { className: 'jh-psheet-row' }, [audSelect, lifeSelect]),
          members.length > 0 ? peerBox : null,
          el('div', { className: 'jh-psheet-foot' }, [
            el('button', { type: 'button', className: 'jh-btn jh-btn-xs jh-btn-ghost', text: '取消', onClick: closeSheet }),
            el('button', {
              type: 'button',
              className: 'jh-wx-mini-btn is-green',
              text: '发表',
              onClick: async () => {
                const text = ta.value.trim();
                if (!text) return toast('请写点朋友圈内容', 'warning');
                let audience = [];
                if (audienceMode === 'all') audience = members.map((m) => m.id);
                else if (audienceMode === 'custom') audience = Array.from(selectedIds);
                else if (audienceMode.startsWith('tag:')) {
                  const tagName = audienceMode.slice(4);
                  audience = members.filter((m) => ph.aliases[m.id]?.tag === tagName).map((m) => m.id);
                }
                closeSheet();
                await dispatch('post', { text, audience, photo: pickedPhoto?.id || '', location: withLoc, hours:lifetimeHours });
              },
            }),
          ]),
        ]),
      ]);
      host.appendChild(backdrop);
      ta.focus();
    }

    const aiRefreshBtn = el('button', {
      type: 'button',
      className: 'jh-wx-top-icon-btn',
      text: '刷新',
      title: 'AI 结合当前剧情刷新好友朋友圈',
      onClick: async () => {
        if (aiBusy || typeof api?.phone?.generateSocialAppFeed !== 'function') return;
        aiBusy = true;
        aiRefreshBtn.textContent = '…';
        try {
          const res = await api.phone.generateSocialAppFeed({ appId: 'moments' });
          const posts = res?.data?.payload?.posts || [];
          if (posts.length > 0) {
            const mapped = posts.map((p, idx) => ({
              id: `wx_ai_${Date.now()}_${idx}`,
              author: String(p.author || '好友').trim(),
              timeLabel: String(p.timeLabel || '刚刚'),
              location: String(p.location || ''),
              content: String(p.content || ''),
              photo: resolveCountyBuiltinPortrait(String(p.author || '').trim()),
              likesList: Array.isArray(p.likes) ? p.likes : [],
              commentsList: Array.isArray(p.comments) ? p.comments : [],
            }));
            updatePhoneSocialState(scopeKey, (st) => {
              st.moments.aiPosts = [...mapped, ...(st.moments.aiPosts || [])].slice(0, 20);
              return st;
            });
            toast(`已生成 ${mapped.length} 条新朋友圈`, 'info');
            await refresh();
          }
        } finally {
          aiBusy = false;
          aiRefreshBtn.textContent = '刷新';
        }
      },
    });

    const topBar = renderWxTopBar('朋友圈', {
      backTo: 'wx_discover',
      backLabel: '‹ 发现',
      rightNodes: [
        aiRefreshBtn,
        el('button', { type: 'button', className: 'jh-wx-top-icon-btn', text: '📷', title: '发朋友圈', onClick: openComposeMomentSheet }),
      ],
    });

    const scroll = el('div', { className: 'jh-wx-scroll' });
    scroll.appendChild(
      el('div', { className: 'jh-wx-moments-cover' }, [
        coverUrl ? el('img', { src: coverUrl, alt: '朋友圈封面', className: 'jh-wx-cover-bg' }) : null,
        el('div', { className: 'jh-wx-cover-me' }, [
          el('span', { text: '我' }),
          el('span', { className: 'jh-wx-me-av', text: '我' }),
        ]),
      ]),
    );

    const timeline = el('div', { className: 'jh-wx-moments-feed' });
    invitations(timeline,false);
    const realPosts = (ph.posts || []).map((p) => ({ kind: 'real', data: p }));
    const aiPosts = (loadPhoneSocialState(scopeKey).moments?.aiPosts || []).map((p) => ({ kind: 'ai', data: p }));
    const combinedAll = [...realPosts, ...aiPosts];

    const WX_TOPIC_KEYWORDS = {
      nightlife: ['夜市', '烧烤', '摆摊', '夜宵', '摊', '撸串'],
      social: ['朋友', '聚', '喝', '聊', '局', '姐妹', '兄弟'],
      romance: ['心动', '约会', '喜欢', '表白', '暗恋', '牵手'],
      rumor: ['八卦', '听说', '传言', '瓜', '秘密', '爆料'],
      money: ['赚钱', '钱', '工资', '发财', '搞钱', '生意', '开销'],
      selfie: ['穿搭', '自拍', '拍照', '新衣', '妆', '发型'],
      work: ['打工', '上班', '加班', '老板', '兼职', '排班'],
      weather: ['天气', '下雨', '冷', '热', '风', '降温', '晚霞'],
    };
    const buzzSlot = el('div', { className: 'jh-v85-buzz-slot' });
    timeline.appendChild(buzzSlot);
    const postsContainer = el('div', { className: 'jh-wx-moments-list' });
    timeline.appendChild(postsContainer);

    let activeTopicId = '';
    const renderPostsByTopic = () => {
      while (postsContainer.firstChild) postsContainer.removeChild(postsContainer.firstChild);
      const kws = activeTopicId ? (WX_TOPIC_KEYWORDS[activeTopicId] || []) : [];
      const filtered = activeTopicId
        ? combinedAll.filter((item) => {
            const p = item.data || {};
            const hay = `${p.text || ''} ${p.body || ''} ${p.topic || ''} ${p.place || ''} ${p.location || ''}`;
            return kws.some((k) => hay.includes(k));
          })
        : combinedAll;

      if (!filtered.length) {
        postsContainer.appendChild(el('div', { className: 'jh-wx-empty' }, [
          el('span', { text: activeTopicId ? '当前话题下暂无朋友圈动态。' : '朋友圈暂无动态，点右上角「📷」发表或点「刷新」看好友动态。' }),
          activeTopicId ? el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '查看全部动态',
            onClick: () => { activeTopicId = ''; mountBuzzBar(); renderPostsByTopic(); },
          }) : null,
        ]));
        return;
      }
      renderMomentItems(filtered, postsContainer);
    };

    const mountBuzzBar = () => {
      import('./phone_v85_views.js').then(({ renderV85BuzzTopicBar }) => {
        if (!buzzSlot.isConnected) return;
        while (buzzSlot.firstChild) buzzSlot.removeChild(buzzSlot.firstChild);
        buzzSlot.appendChild(renderV85BuzzTopicBar({
          el,
          activeTopic: activeTopicId,
          onSelectTopic: (topicId) => {
            activeTopicId = topicId || '';
            mountBuzzBar();
            renderPostsByTopic();
          },
        }));
      }).catch(() => {});
    };

    function renderMomentItems(list, targetBox) {
    for (const item of list) {
      const isReal = item.kind === 'real';
      const p = item.data;
      const authorLabel = isReal ? (p.author === 'me' ? '我' : name(p.author)) : (p.author || '好友');
      const av = isReal ? (p.author === 'me' ? '' : avatarOf(p.author)) : resolveCountyBuiltinPortrait(p.author);
      const picObj = isReal && p.photo ? pics.find((x) => x.id === p.photo) : null;
      const photoUrl = isReal ? (picObj?.url || '') : (p.photo || '');
      const liked = isReal ? p.likes.includes('me') : false;

      // 真微信「··」展开的深灰黑胶囊（默认收起，绝不每条裸露输入框！）
      const popMenu = el('div', { className: 'jh-wx-moment-pop', hidden: true }, [
        el('button', {
          type: 'button',
          className: 'jh-wx-mpop-btn',
          text: liked ? '♥ 取消' : '♡ 赞',
          onClick: async () => {
            popMenu.hidden = true;
            if (isReal) await dispatch('like', { id: p.id });
            else {
              updatePhoneSocialState(scopeKey, (st) => {
                const hit = (st.moments.aiPosts || []).find((x) => x.id === p.id);
                if (hit) {
                  hit.likesList = Array.isArray(hit.likesList) ? hit.likesList : [];
                  if (hit.likesList.includes('我')) hit.likesList = hit.likesList.filter((x) => x !== '我');
                  else hit.likesList.unshift('我');
                }
                return st;
              });
              await refresh();
            }
          },
        }),
        el('span', { className: 'jh-wx-mpop-sep', text: '|' }),
        el('button', {
          type: 'button',
          className: 'jh-wx-mpop-btn',
          text: '评论',
          onClick: async () => {
            popMenu.hidden = true;
            const inp = await openInputSheet(root, {
              title: `评论 ${authorLabel} 的朋友圈`,
              fields: [{ key: 'text', label: '评论内容', placeholder: '说点什么…' }],
              confirmText: '发送评论',
            });
            if (!inp?.text || !live()) return;
            if (isReal) {
              toast(`${authorLabel} 正在回复你的评论…`, 'info');
              await dispatch('comment', { id: p.id, text: inp.text });
            } else {
              updatePhoneSocialState(scopeKey, (st) => {
                const hit = (st.moments.aiPosts || []).find((x) => x.id === p.id);
                if (hit) {
                  hit.commentsList = Array.isArray(hit.commentsList) ? hit.commentsList : [];
                  hit.commentsList.push({ user: '我', text: inp.text });
                }
                return st;
              });
              await refresh();
              const actor = ph.people.find(person => person.name === authorLabel);
              if (!live() || actor?.blocked || api.countyControl?.getPresetFilter?.()?.hit(authorLabel)) return;
              let reply = '';
              if (ph.preferences.commentModel !== false && typeof api?.phone?.generateNpcCommentReply === 'function') {
                toast(`${authorLabel} 正在输入回复…`, 'info');
                const aiRep = await api.phone.generateNpcCommentReply({
                  actorId: actor?.id || '',
                  actorName: authorLabel,
                  postAuthor: authorLabel,
                  postText: p.content || '',
                  userComment: inp.text,
                  existingComments: Array.isArray(p.commentsList) ? p.commentsList : [],
                  platformName: '微信朋友圈',
                  isPublicPlatform: false,
                }).catch(() => null);
                if (aiRep?.ok && aiRep.data?.reply) reply = aiRep.data.reply;
                else if(live())toast('你的评论已保留，模型暂未回复。','warning');
              }
              if (!reply || !live() || api.countyControl?.getPresetFilter?.()?.hit(authorLabel)) return;
              updatePhoneSocialState(scopeKey, (st) => {
                const hit = (st.moments.aiPosts || []).find(x => x.id === p.id && x.author === p.author);
                if (hit?.commentsList?.some(c => c.user === '我' && c.text === inp.text)) {
                  hit.commentsList.push({ user: authorLabel, replyTo: '我', text: reply });
                }
                return st;
              });
              await refresh();
            }
          },
        }),
        !isReal
          ? el('span', { className: 'jh-wx-mpop-sep', text: '|' })
          : null,
        !isReal
          ? el('button', {
              type: 'button',
              className: 'jh-wx-mpop-btn',
              text: '画图',
              onClick: async () => {
                popMenu.hidden = true;
                toast(`正在为 ${authorLabel} 的朋友圈现画配图…`, 'info');
                const g = await generatePhoneAppImage({
                  api,
                  scopeKey,
                  appLabel: '微信朋友圈实拍配图',
                  actorName: authorLabel,
                  caption: p.content,
                  placeName: p.location || ph.place || '金河县',
                });
                if (!g.ok) return toast(g.error?.message || '生图失败', 'warning');
                updatePhoneSocialState(scopeKey, (s) => {
                  const hit = (s.moments.aiPosts || []).find((x) => x.id === p.id);
                  if (hit) hit.photo = g.data.url;
                  return s;
                });
                await refresh();
              },
            })
          : null,
      ]);

      const likesNames = isReal
        ? p.likes.map((x) => (x === 'me' ? '我' : name(x)))
        : (Array.isArray(p.likesList) ? p.likesList : []);
      const comments = isReal
        ? p.comments.map((c) => ({ who: c.actorId === 'me' ? '我' : name(c.actorId), text: c.text }))
        : (Array.isArray(p.commentsList) ? p.commentsList.map((c) => ({ who: c.user || '好友', text: c.text || '' })) : []);

      targetBox.appendChild(
        el('div', { className: 'jh-wx-post',dataset:{socialPost:p.id} }, [
          av
            ? el('img', { src: av, alt: authorLabel, className: 'jh-wx-av' })
            : el('span', { className: 'jh-wx-av is-fallback', text: authorLabel.slice(0, 1) }),
          el('div', { className: 'jh-wx-post-main' }, [
            el('div', { className: 'jh-wx-post-name', text: authorLabel }),
            el('p', { className: 'jh-wx-post-text', text: isReal ? p.text : p.content }),
            photoUrl
              ? el('img', {
                  src: photoUrl,
                  alt: authorLabel,
                  className: 'jh-wx-post-photo',
                  loading: 'lazy',
                  onClick: () => openImageLightbox(photoUrl, `${authorLabel} 的朋友圈`),
                })
              : null,
            (isReal ? p.location : p.location) ? el('div', { className: 'jh-wx-post-loc', text: isReal ? p.location : p.location }) : null,
            el('div', { className: 'jh-wx-post-meta' }, [
              el('span', { text: isReal ? formatClock(p.at, '刚刚') : (p.timeLabel || '刚刚') }),
              el('div', { className: 'jh-wx-moment-more-wrap' }, [
                popMenu,
                isReal && p.author === 'me'
                  ? el('button', {
                      type: 'button',
                      className: 'jh-wx-del-link',
                      text: '删除',
                      onClick: async () => {
                        if (await openConfirmSheet(root, { title: '删除这条朋友圈？', danger: true })) {
                          await dispatch('removePost', { id: p.id });
                        }
                      },
                    })
                  : null,
                el('button', {
                  type: 'button',
                  className: 'jh-wx-dots-btn',
                  text: '··',
                  title: '赞或评论',
                  onClick: (ev) => {
                    ev.stopPropagation();
                    const wasHidden = popMenu.hidden;
                    timeline.querySelectorAll('.jh-wx-moment-pop').forEach((n) => { n.hidden = true; });
                    popMenu.hidden = !wasHidden;
                  },
                }),
              ]),
            ]),
            likesNames.length > 0 || comments.length > 0
              ? el('div', { className: 'jh-wx-social-box' }, [
                  likesNames.length > 0 ? el('div', { className: 'jh-wx-likes-line', text: `♡ ${likesNames.join('，')}` }) : null,
                  ...comments.map((c) =>
                    el('div', { className: 'jh-wx-comment-line' }, [
                      el('strong', { text: c.who }),
                      el('span', { text: `：${c.text}` }),
                    ]),
                  ),
                ])
              : null,
          ]),
        ]),
      );
    }
    }

    mountBuzzBar();
    renderPostsByTopic();
    scroll.appendChild(timeline);
    root.append(topBar, scroll);
    return root;
  }

  // ==================== 视图 E：真微信消息列表 ====================
  if (!thread || !(ph.groups[thread] || members.some((p) => p.id === thread))) {
    let searchVisible = false;
    let menuVisible = false;

    const searchInput = el('input', { type: 'text', className: 'jh-wx-search', placeholder: '搜索联系人、群聊或消息…' });
    const searchWrap = el('div', { className: 'jh-wx-search-bar', hidden: true }, [searchInput]);

    const plusDrop = el('div', { className: 'jh-wx-top-menu', hidden: true }, [
      el('button', { type: 'button', className: 'jh-wx-tmenu-item', text: '发起群聊', onClick: () => { plusDrop.hidden = true; triggerCreateGroup(); } }),
      el('button', { type: 'button', className: 'jh-wx-tmenu-item', text: '添加朋友', onClick: () => { plusDrop.hidden = true; go('contacts', null); } }),
      el('button', { type: 'button', className: 'jh-wx-tmenu-item', text: '加入金河本地群', onClick: () => { plusDrop.hidden = true; triggerJoinLocalGroup(); } }),
    ]);

    const topBar = renderWxTopBar(unreadTotal > 0 ? `微信 (${unreadTotal})` : '微信', {
      rightNodes: [
        el('button', {
          type: 'button',
          className: 'jh-wx-top-icon-btn',
          text: '⌕',
          title: '搜索',
          onClick: () => {
            searchVisible = !searchVisible;
            searchWrap.hidden = !searchVisible;
            if (searchVisible) searchInput.focus();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-wx-top-icon-btn is-circle',
          text: '+',
          title: '发起群聊 / 添加朋友',
          onClick: (ev) => {
            ev.stopPropagation();
            menuVisible = !menuVisible;
            plusDrop.hidden = !menuVisible;
          },
        }),
      ],
    });
    topBar.appendChild(plusDrop);

    const listWrap = el('div', { className: 'jh-wx-scroll jh-wx-thread-list' });
    invitations(listWrap,true);
    const allIds = [...members.map((p) => p.id), ...Object.keys(ph.groups)].sort((a, b) => {
      const pa = pinnedSet.has(a) ? 1 : 0;
      const pb = pinnedSet.has(b) ? 1 : 0;
      if (pa !== pb) return pb - pa;
      const ta = ph.threads[a]?.at(-1)?.at || 0;
      const tb = ph.threads[b]?.at(-1)?.at || 0;
      return tb - ta;
    });

    if (allIds.length === 0) {
      listWrap.appendChild(el('div', { className: 'jh-wx-empty', text: '还没有微信好友。在剧情里结识人物后，点底部「通讯录」添加好友即可开聊。' }));
    }

    for (const id of allIds) {
      const isGroup = Boolean(ph.groups[id]);
      const unread = ph.notes.filter((n) => n.threadId === id && !n.read).length;
      const lastMsg = ph.threads[id]?.at(-1);
      const hasDraft = Boolean(ph.drafts[id]);
      const previewText = hasDraft
        ? ph.drafts[id]
        : lastMsg?.recalled
          ? '撤回了一条消息'
          : lastMsg?.photo
            ? '[图片]'
            : (lastMsg?.text || (isGroup ? '群聊已建立' : '点击开始聊天'));
      const av = isGroup ? '' : avatarOf(id);
      const isPinned = pinnedSet.has(id);
      const isMuted = Boolean(ph.preferences[id]);

      listWrap.appendChild(
        el('button', {
          type: 'button',
          className: `jh-wx-thread-row${isPinned ? ' is-pinned' : ''}`,
          dataset: { searchText: `${name(id)} ${previewText}` },
          onClick: () => openThread(id),
        }, [
          el('span', { className: 'jh-wx-av-wrap' }, [
            av
              ? el('img', { src: av, alt: name(id), className: 'jh-wx-row-av' })
              : el('span', { className: 'jh-wx-row-av is-fallback', text: isGroup ? '群' : name(id).slice(0, 1) }),
            unread > 0 ? el('span', { className: 'jh-wx-av-badge', text: String(Math.min(99, unread)) }) : null,
          ]),
          el('div', { className: 'jh-wx-row-main' }, [
            el('div', { className: 'jh-wx-thread-top' }, [
              el('strong', { text: name(id) }),
              el('span', { className: 'jh-wx-time', text: formatClock(lastMsg?.at, ph.time?.split(' ').at(-1) || '') }),
            ]),
            el('div', { className: 'jh-wx-thread-bot' }, [
              el('span', { className: 'jh-wx-row-sub' }, [
                hasDraft ? el('span', { className: 'jh-wx-draft-tag', text: '[草稿] ' }) : null,
                previewText,
              ]),
              isMuted ? el('span', { className: 'jh-wx-mute-ico', text: '静音' }) : null,
            ]),
          ]),
        ]),
      );
    }

    searchInput.addEventListener('input', () => {
      const q = searchInput.value.trim().toLowerCase();
      listWrap.querySelectorAll('.jh-wx-thread-row').forEach((n) => {
        n.hidden = Boolean(q && !(n.dataset.searchText || '').toLowerCase().includes(q));
      });
    });

    root.append(topBar, searchWrap, listWrap, renderBottomTabBar('chat'));
    return root;
  }

  // ==================== 视图 F：真微信单聊 / 群聊窗口 ====================
  const id = thread;
  const g = ph.groups[id];
  const conversation=scopeKey+'|'+id;
  const multiSel = getWxMultiSet(conversation);
  root.dataset.currentThread=id;
  const defaultReplyMode = g ? 'model' : 'memory';
  const mode=wxModes.get(conversation)||defaultReplyMode;
  const rows = ph.threads[id] || [];
  const mute = Boolean(ph.preferences[id]);
  const isPinned = pinnedSet.has(id);
  let quoteId = '';
  let plusDrawerOpen = false;
  let emojiDrawerOpen = false;

  const titleEl = el('div', { className: 'jh-wx-top-title', text: g ? `${name(id)} (${g.ids.length + 1})` : name(id) });
  const chatHead = el('header', { className: 'jh-wx-topbar' }, [
    el('button', { type: 'button', className: 'jh-wx-top-back', text: '‹ 微信', onClick: () => go('chat', null) }),
    titleEl,
    el('div', { className: 'jh-wx-top-right' }, [
      el('button',{type:'button',className:'jh-wx-reply-mode',title:'选择回复方式，使用模型可能计费',text:({memory:'AI记忆',model:'AI模型',silent:'只发送',clock:'随剧情'})[mode],onClick:async()=>{
        const choice=await openChoiceSheet(root,{title:'这个会话怎么回复',options:[
          ...(!g?[{id:'memory',label:'酒馆 · 带共同记忆（默认）',desc:'直连酒馆模型，结合角色人设与本局共同经历自然回复'}]:[]),
          {id:'model',label:`酒馆主模型${g?'（默认）':''}`,desc:'直连酒馆模型按人设与当前群聊/私聊语境自然回复'},
          {id:'silent',label:'只发送',desc:'保留发送记录，不调用模型或代写回复'},
          {id:'clock',label:'随剧情时间',desc:'游戏时间推进后再点开生成，不在后台扣额度'}
        ]});
        if(!choice||!live()||!root.isConnected)return;
        wxApproval.delete(conversation);wxModes.set(conversation,choice);
        await refresh();
      }}),
      el('button', {
        type: 'button',
        className: 'jh-wx-top-icon-btn',
        text: '···',
        onClick: async () => {
          const opts = [
            ...(!g&&ph.storyShare?[{id:'storyShare',label:ph.storyShare[id]?'停止同步到正文':'同步到正文',desc:'仅此好友 · 在场时回忆最近一天的往来'}]:[]),
            ...(!g?[{id:'history',label:'共同记忆',desc:'最近七天 · 只看你们共同参与的记录'}]:[]),
            { id: 'pin', label: isPinned ? '取消置顶聊天' : '置顶聊天' },
            { id: 'mute', label: mute ? '恢复消息提醒' : '设为消息免打扰' },
          ];
          if (g?.active && g.owner === 'me') {
            opts.push({ id: 'notice', label: '修改群公告', desc: g.notice || '暂无公告' });
            opts.push({ id: 'disband', label: '解散此群聊', danger: true });
          } else if (g?.active) {
            opts.push({ id: 'leave', label: '退出群聊', danger: true });
          }
          const act = await openChoiceSheet(root, { title: `${name(id)} · 聊天信息`, options: opts });
          if (!act || !live()) return;
          if(act==='storyShare'){
            const value=!ph.storyShare[id];
            if(value&&!await openConfirmSheet(root,{title:'允许本局正文使用这段往来？',
              details:['对方在场时，主剧情模型会收到最近一天的两条手机文字和一条对方可见的玩家动态。','不含群聊、账单、照片和已撤回消息。可随时停止，已发送的内容无法收回。'],confirmText:'允许同步'}))return;
            if(live())await dispatch('storyShare',{threadId:id,value});
            return;
          }
          if(act==='history'){
            const res=await api.phone.dispatch({type:'sharedHistory',stamp,threadId:id});
            if(!live()||!root.isConnected)return;
            if(!res.ok||!res.data.length)return toast('这七天还没有共同记录','info');
            await openChoiceSheet(root,{title:name(id)+' · 共同记忆',options:res.data.map(h=>({
              id:h.id,label:h.channel+' · 第'+(1+Math.floor(h.at/1440))+'天 '+formatClock(h.at),desc:h.text
            }))});
            return;
          }
          if (act === 'pin') {
            if (pinnedSet.has(id)) pinnedSet.delete(id);
            else pinnedSet.add(id);
            savePinnedSet(scopeKey, pinnedSet);
            toast(pinnedSet.has(id) ? '已置顶此聊天' : '已取消置顶', 'info');
            await refresh();
          } else if (act === 'mute') await dispatch('preferences', { key: id, value: !mute });
          else if (act === 'notice') {
            const inp = await openInputSheet(root, {
              title: '编辑群公告',
              fields: [{ key: 'notice', label: '公告内容', value: g.notice || '', multiline: true }],
              confirmText: '发布公告',
            });
            if (inp && live()) await dispatch('membership', { groupId: id, operation: 'notice', name: inp.notice });
          } else if (act === 'disband') {
            if (await openConfirmSheet(root, { title: '确认解散群聊？', danger: true })) {
              await dispatch('membership', { groupId: id, operation: 'disband' });
            }
          } else if (act === 'leave') {
            await dispatch('membership', { groupId: id, operation: 'leave' });
          }
        },
      }),
    ]),
  ]);
  root.appendChild(chatHead);

  const msgStream = el('div', { className: 'jh-wx-stream' });
  const pics = readPhotos();
  const sharedCards=loadPhoneSocialState(scopeKey).sharedToWechat?.[id]||[];
  const byId = new Map(rows.map(m => [m.id, m]));
  mountPhoneHistory(msgStream, rows.length, (batch, start, end) => {
    let lastShownAt = -999;

    for (const m of rows.slice(start, end)) {
      const mine = m.sender === 'me';
      const ref = byId.get(m.quote);
      const av = mine ? '' : avatarOf(m.sender);

      if (typeof m.at === 'number' && m.at - lastShownAt >= 10) {
        lastShownAt = m.at;
        batch.appendChild(el('div', { className: 'jh-wx-time-divider', text: formatClock(m.at) }));
      }

      if (m.recalled) {
        batch.appendChild(el('div', { className: 'jh-wx-sys-tip', text: `${mine ? '你' : name(m.sender)}撤回了一条消息` }));
        continue;
      }

      if(m.payment){
        const pay=m.payment,amount=pay.amount/100;
        const label=/gift/i.test(pay.kind)?'红包':'转账';
        const caption={pending:'待对方领取',accepted:'已被领取',received:'已收款',returned:'已退回',declined:'已忽略',expired:'已过期'}[pay.status];
        const action=async decline=>{
          const approved=await openConfirmSheet(root,{
            title:decline?'忽略这笔款项？':(pay.incoming?'向 '+name(id)+' 收款':'给 '+name(id)+' 付款'),
            message:decline?'不会改变任何余额。':label+' ¥'+amount+' · '+(pay.incoming?'将从对方钱包扣除，转入你的零钱。':'对方领取后才从你的零钱扣除。'),
            confirmText:decline?'确认忽略':pay.incoming?'确认收款':'确认发出'
          });
          if(approved&&live())await dispatch('storyPayment',{threadId:id,messageId:m.id,id:pay.id,confirm:!decline,decline});
        };
        batch.appendChild(el('div',{className:'jh-wx-msg-row'+(mine?' is-me':'')},[
          el('div',{className:'jh-wx-redpacket'+(caption?' is-done':'')},[
            el('div',{className:'jh-wx-rp-top'},[el('span',{className:'jh-wx-rp-ico',text:'¥'}),
              el('strong',{text:label+' · ¥'+amount})]),
            el('div',{className:'jh-wx-rp-foot'},caption?[el('span',{text:caption})]:[
              el('button',{type:'button',className:'jh-wx-rp-btn',text:pay.incoming?'查看收款':'核对付款',onClick:()=>action(false)}),
              el('button',{type:'button',className:'jh-wx-rp-btn',text:'忽略',onClick:()=>action(true)})
            ])
          ])
        ]));
        continue;
      }
      if(m.auto&&m.channel)batch.appendChild(el('div',{className:'jh-wx-sys-tip',text:'接着聊 · '+m.channel}));
      const bubbleChildren = [];
      if (ref) bubbleChildren.push(el('div', { className: 'jh-wx-quote-box', text: `${ref.sender === 'me' ? '我' : name(ref.sender)}：${ref.text}` }));
      let voiceTranscript = '';
      const sc=mine&&sharedCards.find(c=>c.messageId===m.id&&c.shareText===m.text);
      if(sc){
        bubbleChildren.push(el('div', { className: 'jh-wx-share-card' }, [
              el('div', { className: 'jh-wx-share-hd', text: `${sc.platform} · ${sc.author}` }),
              el('div', { className: 'jh-wx-share-body' }, [
                el('div', { className: 'jh-wx-share-txt' }, [
                  el('strong', { text: sc.title }),
                  sc.note ? el('span', { text: `附言：${sc.note}` }) : null,
                ]),
                sc.imageUrl
                  ? el('img', {
                      src: sc.imageUrl,
                      alt: sc.title,
                      className: 'jh-wx-share-thumb',
                      onClick: () => openImageLightbox(sc.imageUrl, `${sc.platform} · ${sc.title}`),
                    })
                  : null,
              ]),
            ]));
      }else if (m.text) {
        const vm = String(m.text).match(/^\[语音\s*(\d+)"\]\s*(.*)$/s);
        if (vm) {
          const secs = vm[1];
          voiceTranscript = (vm[2] || '').trim();
          const waveNode = el('span', { className: 'jh-wx-voice-waves', text: mine ? '(((' : ')))' });
          const voiceNode = el('div', {
            className: 'jh-wx-voice-msg',
            title: '点击播放/停止语音朗读',
            onClick: async (ev) => {
              ev.stopPropagation();
              const spokenText = voiceTranscript || m.text;
              try {
                const tts = await import('../core/phone_tts.js');
                const r = await tts.toggleSpeakText(`wx_voice_${m.id}`, spokenText, {
                  actorName: mine ? '' : name(m.sender),
                  force: true,
                  onStart: () => {
                    voiceNode.classList.add('is-playing');
                    waveNode.textContent = '⏹ 播音中';
                  },
                  onEnd: () => {
                    voiceNode.classList.remove('is-playing');
                    waveNode.textContent = mine ? '(((' : ')))';
                  },
                  onError: () => {
                    voiceNode.classList.remove('is-playing');
                    waveNode.textContent = mine ? '(((' : ')))';
                  },
                });
                if (r?.stopped) {
                  voiceNode.classList.remove('is-playing');
                  waveNode.textContent = mine ? '(((' : ')))';
                } else if (!r?.ok && r?.error) {
                  toast(r.error, 'warning');
                }
              } catch {
                toast('语音模块加载失败', 'warning');
              }
            },
          }, [
            waveNode,
            el('span', { className: 'jh-wx-voice-sec', text: `${secs}"` }),
          ]);
          bubbleChildren.push(voiceNode);
        } else {
          bubbleChildren.push(el('div', { className: 'jh-wx-btext', text: m.text }));
        }
      }
      if (m.photo) {
        const pic = pics.find((x) => x.id === m.photo);
        if (pic) {
          bubbleChildren.push(
            el('img', {
              src: pic.url,
              alt: pic.title,
              className: 'jh-wx-bimg',
              onClick: () => openImageLightbox(pic.url, pic.title),
            }),
          );
        }
      }

      const bubble = el('div', {
        className: `jh-wx-bubble${mine ? ' is-me' : ' is-peer'}`,
        onClick: async () => {
          if (multiSel.size > 0) {
            if (multiSel.has(m.id)) multiSel.delete(m.id); else multiSel.add(m.id);
            refresh();
            return;
          }
          const opts = [];
          if (m.text) opts.push({ id: 'speak', label: '🔊 朗读这条消息' });
          if (!m.attachment) opts.push({ id: 'quote', label: '引用回复' });
          if (m.text) opts.push({ id: 'copy', label: '复制文字' });
          if (m.text) opts.push({ id: 'favorite', label: '收藏这条消息' });
          if (m.text) opts.push({ id: 'forward', label: '转发给其他好友' });
          if (m.text) opts.push({ id: 'multi', label: '多选消息' });
          if (mine) opts.push({ id: 'recall', label: '撤回消息', danger: true });
          if (!mine && !g && !m.source) opts.push({ id: 'polish', label: '副手润色试读语气' });
          if (!opts.length) return;
          const act = await openChoiceSheet(root, { title: '消息操作', subtitle: (m.text || '').slice(0, 36), options: opts });
          if (!act || !live()) return;
          if (act === 'speak') {
            try {
              const tts = await import('../core/phone_tts.js');
              const r = await tts.toggleSpeakText(`wx_msg_${m.id}`, voiceTranscript || m.text || '', {
                actorName: mine ? '' : name(m.sender),
                force: true,
              });
              if (!r?.ok && r?.error) toast(r.error, 'warning');
            } catch {
              toast('语音模块加载失败', 'warning');
            }
          } else if (act === 'quote') {
            quoteId = m.id;
            quoteBar.hidden = false;
            quoteBar.textContent = `引用 ${mine ? '我' : name(m.sender)}：${(m.text || '').slice(0, 40)}`;
            input.focus();
          } else if (act === 'recall') {
            await dispatch('recall', { threadId: id, id: m.id });
          } else if (act === 'polish') {
            const result = await api.phone.polishLine({ threadId: id, id: m.id, stamp });
            if (live()) toast(result.data?.text || m.text, 'info');
          } else if (act === 'copy') {
            try {
              await navigator.clipboard.writeText(String(m.text || ''));
              toast('已复制消息文字', 'info');
            } catch {
              toast('当前环境不允许读剪贴板，请长按文字手动复制', 'warning');
            }
          } else if (act === 'favorite') {
            toast(saveFavorite(id, m) ? '已收藏到本档微信收藏' : '这条消息已收藏过', 'info');
          } else if (act === 'multi') {
            multiSel.add(m.id);
            refresh();
          } else if (act === 'forward') {
            const targets = listForwardTargets(id);
            if (!targets.length) { toast('还没有其他可转发的好友或群聊', 'info'); }
            else {
              const target = await openChoiceSheet(root, { title: '转发消息', subtitle: (m.text || '').slice(0, 36), options: targets });
              if (target && live()) await forwardTextTo(target, m.text || '');
            }
          }
        },
      }, bubbleChildren);

      const peerAvNode = av
        ? el('img', {
            src: av,
            alt: name(m.sender),
            className: 'jh-wx-msg-av',
            title: '双击头像拍一拍',
            onDblclick: () => {
              const tip = `你拍了拍「${name(m.sender)}」并说今晚一起出去逛逛`;
              msgStream.appendChild(el('div', { className: 'jh-wx-sys-tip', text: tip }));
              msgStream.scrollTop = msgStream.scrollHeight;
              toast(tip, 'info');
            },
          })
        : el('span', { className: 'jh-wx-msg-av is-fallback', text: name(m.sender).slice(0, 1) });

      batch.appendChild(
        el('div', { className: `jh-wx-msg-row${mine ? ' is-me' : ''}` }, [
          !mine ? peerAvNode : null,
          el('div', { className: 'jh-wx-msg-col' }, [
            g && !mine ? el('span', { className: 'jh-wx-msg-sender', text: name(m.sender) }) : null,
            bubble,
            voiceTranscript ? el('div', { className: 'jh-wx-voice-stt', text: voiceTranscript }) : null,
          ]),
          mine ? el('span', { className: 'jh-wx-msg-av is-me-av', text: '我' }) : null,
        ]),
      );
    }
  });

  // OS 8.3 · P3.2：多选操作条（只作用于本局已选消息；点击任意气泡继续增减选择）
  if (multiSel.size > 0) {
    const picked = rows.filter((m) => multiSel.has(m.id));
    msgStream.appendChild(
      el('div', { className: 'jh-wx-multi-bar jh-wx-sys-tip' }, [
        el('span', { text: `已选 ${multiSel.size} 条` }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '合并转发',
          onClick: async () => {
            if (!picked.length) return;
            const targets = listForwardTargets(id);
            if (!targets.length) { toast('还没有其他可转发的好友或群聊', 'info'); return; }
            const target = await openChoiceSheet(root, { title: `合并转发 ${picked.length} 条`, options: targets });
            if (!target || !live()) return;
            const merged = picked.map((m) => `${m.sender === 'me' ? '我' : name(m.sender)}：${m.text || ''}`).join('\n').slice(0, 500);
            if (await forwardTextTo(target, merged)) { multiSel.clear(); refresh(); }
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '收藏所选',
          onClick: () => {
            let added = 0;
            for (const m of picked) if (m.text && saveFavorite(id, m)) added += 1;
            toast(added ? `已收藏 ${added} 条消息` : '所选消息都已在收藏中', 'info');
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-ghost',
          text: '取消多选',
          onClick: () => { multiSel.clear(); refresh(); },
        }),
      ]),
    );
  }

  // 微信橙色红包 / 转账卡片
  for (const r of ph.receipts.filter((x) => (x.actorId === id || x.groupId === id)&&!rows.some(m=>m.payment?.id===x.id))) {
    const statusMap = { pending: '待对方领取', accepted: '已被领取', returned: '已退回' };
    msgStream.appendChild(
      el('div', { className: 'jh-wx-msg-row is-me' }, [
        el('div', { className: 'jh-wx-msg-col' }, [
          el('div', { className: `jh-wx-redpacket${r.status !== 'pending' ? ' is-done' : ''}` }, [
            el('div', { className: 'jh-wx-rp-top' }, [
              el('span', { className: 'jh-wx-rp-ico', text: '¥' }),
              el('div', { className: 'jh-wx-rp-info' }, [
                el('strong', { text: `${r.label} ¥${r.amount / 100}` }),
                el('span', { text: statusMap[r.status] || '已入账' }),
              ]),
            ]),
            el('div', { className: 'jh-wx-rp-foot' }, [
              el('span', { text: '微信红包' }),
              r.status === 'pending'
                ? el('button', {
                    type: 'button',
                    className: 'jh-wx-rp-btn',
                    text: '撤回',
                    onClick: () => dispatch('returnGift', { actorId: id, original: r.id }),
                  })
                : null,
            ]),
          ]),
        ]),
        el('span', { className: 'jh-wx-msg-av is-me-av', text: '我' }),
      ]),
    );
  }

  const authorize=async choice=>{
    if(wxApproval.get(conversation)===choice)return true;
    const ok=await openConfirmSheet(root,{title:'让酒馆模型回复这段对话？',details:[
      '将发送本会话近期文字与角色资料，可能计费。以后可在右上角切换为只发送。',
      choice==='memory'?'还会带上本局双方可知的共同经历。':'不附带其他会话的共同经历。'
    ],confirmText:'允许本会话'});
    if(!ok||!live()||!root.isConnected)return false;
    wxApproval.set(conversation,choice);return true;
  };
  const waiting=ph.waiting?.[id];
  if(waiting&&!pendingWx.has(conversation)&&mode!=='silent'){
    msgStream.appendChild(el('button',{type:'button',className:'jh-wx-sys-tip',disabled:!waiting.ready,
      text:waiting.ready?'让 AI 回复上一条':'等待剧情时间推进',onClick:async()=>{
        const choice=mode==='memory'?mode:'model';
        if(pendingWx.has(conversation)||!await authorize(choice))return;
        pendingWx.add(conversation);
        try{
          const r=await api.phone.dispatch({type:'replyNow',mode:choice,sent:waiting.sent,stamp,threadId:id});
          if(live()&&!r.ok)toast(r.error.message,'warning');
        }finally{pendingWx.delete(conversation);if(live())await refresh();}
      }}));
  }
  if(pendingWx.has(conversation))msgStream.appendChild(el('div',{className:'jh-wx-sys-tip',text:'对方正在输入…'}));
  root.appendChild(msgStream);

  const quoteBar = el('div', { className: 'jh-wx-quote-preview', hidden: true });
  const input = el('input', {
    type: 'text',
    className: 'jh-wx-input',
    placeholder: '发消息…',
    value: ph.drafts[id] || '',
  });

  let writing=false;
  const send = async (attachment, photo,override) => {
    if(writing||!live()||!root.isConnected)return;
    const text=override??input.value;
    if(!text.trim()&&!attachment)return;
    const frame=root.closest('#jinhe-phone-frame');
    writing=true;
    try{
      if(!attachment&&['model','memory'].includes(mode)&&!await authorize(mode))return;
      const sent=await api.phone.dispatch({type:'send',stamp,threadId:id,text,quote:quoteId||undefined,attachment,photo,replyMode:mode});
      if(!live())return;
      if(!sent.ok){toast(sent.error.message,'warning');return;}
      const stillHere=()=>live()&&frame?.querySelector('[data-current-thread]')?.dataset.currentThread===id;
      if(attachment||mode==='clock'||mode==='silent'){
        toast(attachment?'附件已发送，不自动交给模型':mode==='silent'?'已发送，不自动生成回复':'推进时间后可在本会话生成回复','info');
        if(stillHere())await refresh();
        return;
      }
      if(['model','memory'].includes(mode)&&!attachment)pendingWx.add(conversation);
      if(stillHere())await refresh();
      if(!live())return;
      const res=await api.phone.dispatch({type:'replyNow',stamp,mode,threadId:id,sent:sent.data.sent});
      pendingWx.delete(conversation);
      if(!live())return;
      if(!res.ok)toast(res.error.message,'warning');
      
      if(stillHere()){
        await api.phone.dispatch({type:'read',stamp,threadId:id});
        if(stillHere())await refresh();
      }
    }finally{writing=false;pendingWx.delete(conversation);}
  };

  if (!g || g.active) {
    const plusBtn = el('button', {
      type: 'button',
      className: 'jh-wx-plus-toggle',
      text: '+',
      title: '更多功能',
    });
    const sendBtn = el('button', {
      type: 'button',
      className: 'jh-wx-send-btn',
      text: '发送',
      hidden: !String(input.value || '').trim(),
      onClick: () => send(),
    });
    plusBtn.hidden = Boolean(String(input.value || '').trim());

    const syncSendState = () => {
      const hasText = Boolean(String(input.value || '').trim());
      sendBtn.hidden = !hasText;
      plusBtn.hidden = hasText;
    };

    input.addEventListener('input', () => {
      syncSendState();
      dispatch('draft', { threadId: id, text: input.value }, false);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        void send();
      }
    });

    const emojiDrawer = el(
      'div',
      { className: 'jh-wx-emoji-drawer', hidden: true },
      WX_STICKERS.map((st) =>
        el('button', {
          type: 'button',
          className: 'jh-wx-sticker-btn',
          text: st,
          onClick: () => {
            input.value = `${input.value}${input.value ? ' ' : ''}${st}`;
            syncSendState();
            input.focus();
          },
        }),
      ),
    );

    const plusCell = (ico, lbl, fn) =>
      el('button', { type: 'button', className: 'jh-wx-plus-tile', onClick: fn }, [
        el('span', { className: 'jh-wx-plus-ico', text: ico }),
        el('span', { className: 'jh-wx-plus-lbl', text: lbl }),
      ]);

    const plusDrawer = el('div', { className: 'jh-wx-plus-grid', hidden: true }, [
      plusCell('🖼', '相册', async () => {
        const chosen = await openPhotoPickerSheet(root, { title: '选择照片发送', photos: readPhotos() });
        if (chosen && live()) await send('photo', chosen.id);
      }),
      !g
        ? plusCell('📷', '要私房自拍', () => {
            const selfie = pickGirlSelfieUrl(realName(id));
            if (!selfie) return toast('暂未找到可用图库立绘', 'info');
            openImageLightbox(selfie.url, `${name(id)} · ${selfie.title}`);
            compose(`（我在微信里让${realName(id)}发张现在穿什么的自拍过来，她没一会儿就发了张「${selfie.title}」给我。）`);
          })
        : null,
      plusCell('🧧', g ? '群红包' : '红包', () => runPaySheet(g ? 'group' : 'gift', id)),
      !g ? plusCell('⇄', '转账', () => runPaySheet('transfer', id)) : null,
      !g
        ? plusCell('📞', '语音通话', () => {
            plusDrawerOpen = false;
            plusDrawer.hidden = true;
            openPhoneCallModal(root, {
              county: true,
              api,
              actorId: id,
              actorName: realName(id),
              displayName: name(id),
              mode: 'voice',
              avatarUrl: avatarOf(id),
              placeName: ph?.place || '金河县',
              onSaveToChat: async (chatLine) => {
                if (live()) await send(undefined, undefined, chatLine);
              },
              onSendToStory: (storyLine) => compose(storyLine),
              onToast: toast,
            });
          })
        : null,
      !g
        ? plusCell('📹', '视频通话', () => {
            plusDrawerOpen = false;
            plusDrawer.hidden = true;
            openPhoneCallModal(root, {
              county: true,
              api,
              actorId: id,
              actorName: realName(id),
              displayName: name(id),
              mode: 'video',
              avatarUrl: avatarOf(id),
              placeName: ph?.place || '金河县',
              onSaveToChat: async (chatLine) => {
                if (live()) await send(undefined, undefined, chatLine);
              },
              onSendToStory: (storyLine) => compose(storyLine),
              onToast: toast,
            });
          })
        : null,
      plusCell('📍', '位置', () => send('location')),
      !g
        ? plusCell('🎁', '送礼提案', async () => {
            const inp = await openInputSheet(root, {
              title: `给 ${name(id)} 送礼（生成待剧情结算的提案）`,
              fields: [
                { key: 'name', label: '礼物内容', placeholder: '例如：一束向日葵' },
                { key: 'note', label: '卡片附言（可留空）', placeholder: '例如：今天辛苦了' },
              ],
              confirmText: '生成送礼提案',
            });
            if (!inp?.name || !live()) return;
            compose(`（我在微信里给${name(id)}送了一份礼物：${inp.name}${inp.note ? `，附言：「${inp.note}」` : ''}。这份礼物是否花费与交付，以原卡剧情结算为准。）`);
          })
        : null,
      plusCell('👤', '名片', async () => {
        const candidates = ph.people.filter((p) => p.id !== id && !p.blocked).slice(0, 12).map((p) => ({ id: p.id, label: `推荐 ${name(p.id)}` }));
        if (!candidates.length) { toast('当前没有可推荐的其他联系人', 'info'); return; }
        const target = await openChoiceSheet(root, { title: '发送名片', options: candidates });
        if (target && live()) await send(undefined, undefined, `[名片：${name(target)}]`);
      }),
      plusCell('⭐', '收藏', async () => {
        const favs = readWxFavorites(scopeKey);
        if (!favs.length) { toast('还没有收藏消息。点击任意消息文字 →「收藏这条消息」即可加入本档收藏。', 'info'); return; }
        const pick = await openChoiceSheet(root, {
          title: `本档微信收藏 (${favs.length})`,
          options: favs.slice(-20).reverse().map((f) => ({ id: f.fid, label: `${f.threadName}：${String(f.text || '').slice(0, 24)}` })),
        });
        if (!pick) return;
        const item = favs.find((f) => f.fid === pick);
        if (item && live()) {
          try { await navigator.clipboard.writeText(item.text || ''); toast('已复制收藏消息', 'info'); }
          catch { toast(item.text || '收藏内容为空', 'info'); }
        }
      }),
      !g
        ? plusCell('📋', '暂存队列', async () => {
            if (!input.value.trim()) return toast('请先输入内容', 'info');
            if (await dispatch('tray', { add: { recipient: id, content: input.value } }, false)) {
              await dispatch('draft', { threadId: id, text: '' });
              toast('已暂存至待发队列', 'info');
            }
          })
        : null,
      plusCell('📖', '写进剧情', () => {
        if (!input.value.trim()) return toast('请先输入要写进主剧情的话', 'info');
        compose(`（我在微信里给${name(id)}发消息：「${input.value.trim()}」）`);
      }),
    ]);

    plusBtn.addEventListener('click', () => {
      plusDrawerOpen = !plusDrawerOpen;
      emojiDrawerOpen = false;
      plusDrawer.hidden = !plusDrawerOpen;
      emojiDrawer.hidden = true;
    });

    const composeBox = el('div', { className: 'jh-wx-compose' }, [
      quoteBar,
      el('div', { className: 'jh-wx-compose-row' }, [
        el('button', {
          type: 'button',
          className: 'jh-wx-round-btn',
          text: '声',
          title: '发送仿真语音消息',
          onClick: async () => {
            const inp = await openInputSheet(root, {
              title: `给 ${name(id)} 发语音条`,
              fields: [{ key: 'text', label: '语音内容（自动带转文字）', placeholder: '例如：喂，你在哪儿呢，我过去找你' }],
              confirmText: '发送语音',
            });
            if (!inp?.text || !live()) return;
            const secs = Math.max(2, Math.min(59, Math.ceil(inp.text.length / 3)));
            await send(undefined,undefined,`[语音 ${secs}"] ${inp.text}`);
          },
        }),
        input,
        el('button', {
          type: 'button',
          className: 'jh-wx-round-btn',
          text: '☺',
          title: '表情包',
          onClick: () => {
            emojiDrawerOpen = !emojiDrawerOpen;
            plusDrawerOpen = false;
            emojiDrawer.hidden = !emojiDrawerOpen;
            plusDrawer.hidden = true;
          },
        }),
        plusBtn,
        sendBtn,
      ]),
      emojiDrawer,
      plusDrawer,
    ]);
    root.appendChild(composeBox);
    requestAnimationFrame(() => { msgStream.scrollTop = msgStream.scrollHeight; });
  } else {
    root.appendChild(el('div', { className: 'jh-wx-sys-tip', text: '你已退出该群聊，仅保留历史记录查看。' }));
  }

  return root;
}
