/**
 * 金河宇宙 OS · v3.0.1 MVU 变量护航器与一键脱敏客服报告 UI（独立模块，零 innerHTML）
 */

import { FLOOR_VAR_STATES } from '../core/v3_contracts.js';
import { hashContentFingerprint } from '../core/mvu_guard.js';

function el(tag, attrs = {}, children = []) {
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
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

const STATE_LABEL = {
  [FLOOR_VAR_STATES.UPDATED]: '当前楼层已更新',
  [FLOOR_VAR_STATES.PENDING_MVU]: '正在等待 MVU 结算…',
  [FLOOR_VAR_STATES.NO_CHANGE]: '当前楼层无变量变动',
  [FLOOR_VAR_STATES.FALLBACK_PREV]: '暂时沿用上一楼数据',
  [FLOOR_VAR_STATES.WARN]: '检测到变量更新异常',
};

function collectAuthorizedPaths(curStat, targetStat) {
  const keys = new Set([
    ...Object.keys(curStat && typeof curStat === 'object' ? curStat : {}),
    ...Object.keys(targetStat && typeof targetStat === 'object' ? targetStat : {}),
  ]);
  const changed = [];
  for (const k of keys) {
    if (JSON.stringify(curStat?.[k]) !== JSON.stringify(targetStat?.[k])) {
      changed.push(k);
    }
  }
  if (changed.length > 0) return changed;
  return Object.keys(targetStat && typeof targetStat === 'object' ? targetStat : {});
}

function buildTargetFingerprint(session, messages, floorIndex) {
  const msg = Array.isArray(messages) ? messages[floorIndex] : null;
  const swipeId = Number(msg?.swipe_id ?? 0);
  const mesText = String(msg?.mes || '');
  return {
    chatKey: session.chatKey || 'default',
    branchKey: session.branchKey || 'b.main',
    floorIndex: Number(floorIndex),
    swipeId,
    contentHash: hashContentFingerprint(mesText),
  };
}

function makeApplyStatCallback(messages, floorIndex) {
  return (nextStat) => {
    const curMsg = Array.isArray(messages) ? messages[floorIndex] : null;
    if (!curMsg || typeof curMsg !== 'object') return;
    const swipeId = Number(curMsg.swipe_id ?? 0);
    if (!Array.isArray(curMsg.variables)) curMsg.variables = [];
    if (!curMsg.variables[swipeId] || typeof curMsg.variables[swipeId] !== 'object') {
      curMsg.variables[swipeId] = {};
    }
    curMsg.variables[swipeId].stat_data = nextStat;
    try {
      const saveChat = globalThis.SillyTavern?.getContext?.()?.saveChat;
      if (typeof saveChat === 'function') saveChat();
    } catch {
      // ignore host save errors in offline tests
    }
  };
}

export function renderMvuGuardPanel({ container, api, session = {}, messages = [], toast = null }) {
  if (!container || !api?.mvuGuard) return;
  const diagResp = api.mvuGuard.diagnose({
    cardId: session.cardId || null,
    messages,
  });
  const diag = diagResp?.data || {};
  if(session.cardId==='jinhe.modern.county' && session.declaration?.os7?.floorRecoveryVersion===1){
    const gap=countyMissingInput(messages);
    if(gap){
      const area=el('details',{className:'jh-card',open:true});
      area.append(el('summary',{text:'第 '+(gap.floor+1)+' 楼缺少原玩家输入 · 恢复预览'}),
        el('p',{text:gap.saved?'本回答有变量记录。重算时优先保留已结算状态，不重复扣款。':'没有可核实的本楼记录。只接受明确的经过分钟数，不执行消费或产权操作。'}),
        el('p',{text:'先备份聊天。要按原意重算，请将原话以玩家身份插回这条回答之前，再处理变量。直接补发到末尾无效。'}),
        el('small',{text:'仅预览，不改聊天。位置以当前消息编号为准。'}));
      container.appendChild(area);
    }
  }
  const stateLabel = STATE_LABEL[diag.state] || diag.state || '未检测';

  const diffBox = el('div', { className: 'jh-muted', text: '' });
  const canRollback =
    !diag.readonlyCard &&
    Array.isArray(messages) &&
    diag.latestFloorIndex >= 0 &&
    diag.effectiveFloorIndex >= 0 &&
    diag.effectiveFloorIndex < diag.latestFloorIndex;
  const hasUndo = Boolean(
    !diag.readonlyCard &&
      api.mvuGuard.hasUndoSnapshot?.(session.chatKey || 'default', session.branchKey || 'b.main'),
  );

  const actionBtns = [
    el('button', {
      type: 'button',
      className: 'jh-btn',
      text: '复制脱敏客服报告 JSON',
      onClick: async () => {
        const repResp = api.doctor.buildSupportReport({
          hostVersion: session.hostInfo?.stVersion || '1.19.1',
          tavernHelperVersion: globalThis.TavernHelper?.version || 'unknown',
          mvuStatus: globalThis.Mvu ? 'loaded' : 'not_loaded',
          mvuVersion: globalThis.Mvu?.version || 'unknown',
          cardId: session.cardId || 'none',
          updateMode: diag.isDuringExtraAnalysis ? 'extra_model' : 'standard',
          abnormalFloorIndex: diag.state === FLOOR_VAR_STATES.WARN ? diag.latestFloorIndex : null,
          floorVarState: diag.state || 'UNKNOWN',
          errorCategory: diag.errorCategory || 'NONE',
          attemptedActions: ['readonly_diagnose'],
        });
        const text = JSON.stringify(repResp.data, null, 2);
        try {
          if (navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            if (toast) toast('已复制脱敏客服报告（不含聊天正文、人物摘要与 API Key）');
          }
        } catch {
          if (toast) toast('剪贴板不可用，请手动复制诊断信息', 'error');
        }
      },
    }),
  ];

  if (!diag.readonlyCard && typeof api.mvuGuard.previewRollback === 'function') {
    let expectedTarget = canRollback
      ? buildTargetFingerprint(session, messages, diag.latestFloorIndex)
      : null;
    let expectedCurStatJson = canRollback
      ? JSON.stringify(
          messages[diag.latestFloorIndex]?.variables?.[messages[diag.latestFloorIndex]?.swipe_id ?? 0]?.stat_data || {},
        )
      : null;

    const undoBtn = el('button', {
      type: 'button',
      className: 'jh-btn',
      disabled: !hasUndo,
      text: '撤销上次回退',
      onClick: () => {
        const curMsg = messages[diag.latestFloorIndex];
        const curStat = curMsg?.variables?.[curMsg?.swipe_id ?? 0]?.stat_data || {};
        const fp = buildTargetFingerprint(session, messages, diag.latestFloorIndex);
        const undoResp = api.mvuGuard.undoLastRollback({
          cardId: session.cardId || null,
          liveTarget: { ...fp, currentStat: curStat },
          applyStat: makeApplyStatCallback(messages, diag.latestFloorIndex),
        });
        if (undoResp?.ok) {
          undoBtn.disabled = true;
          expectedTarget = buildTargetFingerprint(session, messages, diag.latestFloorIndex);
          expectedCurStatJson = JSON.stringify(
            messages[diag.latestFloorIndex]?.variables?.[messages[diag.latestFloorIndex]?.swipe_id ?? 0]?.stat_data || {},
          );
          diffBox.textContent = '已撤销上一次变量回退并恢复原快照。';
          if (toast) toast('已撤销上一次变量回退');
        } else if (toast) {
          toast(undoResp?.error?.message || '当前没有可撤销的回退快照', 'error');
        }
      },
    });

    actionBtns.push(
      el('button', {
        type: 'button',
        className: 'jh-btn',
        disabled: !canRollback,
        text: '预览回退差异',
        onClick: () => {
          const curMsg = messages[diag.latestFloorIndex];
          const targetMsg = messages[diag.effectiveFloorIndex];
          const curStat = curMsg?.variables?.[curMsg?.swipe_id ?? 0]?.stat_data || {};
          const targetStat = targetMsg?.variables?.[targetMsg?.swipe_id ?? 0]?.stat_data || {};
          const authorizedPaths = collectAuthorizedPaths(curStat, targetStat);
          const prevResp = api.mvuGuard.previewRollback({
            currentStat: curStat,
            targetSnapshotStat: targetStat,
            authorizedPaths,
          });
          if (prevResp?.ok && prevResp.data) {
            expectedTarget = buildTargetFingerprint(session, messages, diag.latestFloorIndex);
            expectedCurStatJson = JSON.stringify(curStat);
            const changes = prevResp.data.changes || [];
            diffBox.textContent =
              changes.length > 0
                ? `回退预览（#${diag.latestFloorIndex} → #${diag.effectiveFloorIndex}，共 ${changes.length} 项差异）：${changes.slice(0, 4).map((d) => `${d.path}: ${JSON.stringify(d.before)}→${JSON.stringify(d.after)}`).join('；')}`
                : `回退预览（#${diag.latestFloorIndex} → #${diag.effectiveFloorIndex}）：未发现字段差异。`;
            if (toast) toast(`已生成回退差异预览（${changes.length} 项变化）`);
          } else if (toast) {
            toast(prevResp?.error?.message || '无法生成回退预览', 'error');
          }
        },
      }),
      el('button', {
        type: 'button',
        className: 'jh-btn',
        disabled: !canRollback,
        text: '安全回退到上一有效楼层',
        onClick: () => {
          const curMsg = messages[diag.latestFloorIndex];
          const targetMsg = messages[diag.effectiveFloorIndex];
          const curStat = curMsg?.variables?.[curMsg?.swipe_id ?? 0]?.stat_data || {};
          const targetStat = targetMsg?.variables?.[targetMsg?.swipe_id ?? 0]?.stat_data || {};
          const liveFp = buildTargetFingerprint(session, messages, diag.latestFloorIndex);
          if (expectedCurStatJson !== null && JSON.stringify(curStat) !== expectedCurStatJson) {
            const msg = '当前楼层变量已发生变化，已自动中止旧回退以防覆盖新数据，请重新预览后再操作。';
            diffBox.textContent = msg;
            if (toast) toast(msg, 'error');
            return;
          }
          const authorizedPaths = collectAuthorizedPaths(curStat, targetStat);
          const rbResp = api.mvuGuard.executeSafeRollback({
            cardId: session.cardId || null,
            expectedTarget: expectedTarget || liveFp,
            liveTarget: { ...liveFp, currentStat: curStat },
            targetSnapshotStat: targetStat,
            authorizedPaths,
            applyStat: makeApplyStatCallback(messages, diag.latestFloorIndex),
          });
          if (rbResp?.ok) {
            undoBtn.disabled = false;
            expectedTarget = buildTargetFingerprint(session, messages, diag.latestFloorIndex);
            expectedCurStatJson = JSON.stringify(
              messages[diag.latestFloorIndex]?.variables?.[messages[diag.latestFloorIndex]?.swipe_id ?? 0]?.stat_data || {},
            );
            diffBox.textContent = `已完成安全回退（#${diag.latestFloorIndex} → #${diag.effectiveFloorIndex}，恢复 ${rbResp.data?.changeCount ?? 0} 项），并已保存撤销快照。`;
            if (toast) toast('已执行安全回退，可随时点击「撤销上次回退」恢复');
          } else if (toast) {
            diffBox.textContent = rbResp?.error?.message || '安全回退被拦截';
            toast(rbResp?.error?.message || '安全回退被拦截', 'error');
          }
        },
      }),
      undoBtn,
    );
  }

  const card = el('div', { className: 'jh-card' }, [
    el('div', { className: 'jh-card-title', text: 'MVU 变量护航与一键脱敏客服报告（v3.0 Phase 1）' }),
    el('div', {
      className: 'jh-kv',
      text: `楼层变量状态：${stateLabel} ｜ 最新楼层：${diag.latestFloorIndex >= 0 ? `#${diag.latestFloorIndex}` : '无'} ｜ 有效变量楼层：${diag.effectiveFloorIndex >= 0 ? `#${diag.effectiveFloorIndex}` : '无'}`,
    }),
    el('div', {
      className: 'jh-muted',
      text: diag.summary || '尚未检测到异常。',
    }),
    diag.readonlyCard
      ? el('div', {
          className: 'jh-muted',
          text: '旧卡只读保护：当前为现役旧卡，插件仅做只读体检与脱敏报告，绝不越权写回旧卡变量。',
        })
      : null,
    el('div', { className: 'jh-row-actions' }, actionBtns),
    diffBox,
  ]);

  container.appendChild(card);
}

// Keep detection read-only. A previous round must never stand in for a deleted player message.
export function countyMissingInput(messages){
  if (!Array.isArray(messages)) return null;
  for(let i=messages.length-1;i>0;i--){
    const row=messages[i];
    if(!row||row.is_user||row.is_system||row.is_hidden||!/<UpdateVariable|<!--jinhe-floor:/i.test(row.mes||''))continue;
    let j=i-1;
    while(j>=0 && (!messages[j] || messages[j].is_system))j--;
    const prev=messages[j];
    const marker=row.mes.match(/<!--jinhe-floor:\d+:[a-f0-9]{32}-->/)?.[0]||'plain';
    const link=row.extra?.jinhe811?.['s'+(row.swipe_id??0)+':'+marker];
    if(prev?.is_user&&!prev.is_hidden){
      if(!link||prev.extra?.jinhe811User===link.id)continue;
      let hash=2166136261;
      for(const c of String(prev.mes||'').trim())hash=Math.imul(hash^c.codePointAt(0),16777619);
      if(!prev.extra?.jinhe811User && (hash>>>0).toString(36)===link.check)continue;
    }
    return {floor:i,saved:!!row.variables?.[row.swipe_id||0]?.stat_data?.player};
  }
  return null;
}
