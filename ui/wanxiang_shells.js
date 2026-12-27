/**
 * 金河宇宙 OS · 万相三套彻底解耦的布局壳渲染器（v3.0.1 Phase 3）
 *
 * 严格遵循第 11.4 节“消除廉价换皮感”三项解耦：
 * 1. 古风家乘（ledger）：竖向节气朱砂印 + 左右账册分栏 + 本旬入账微文案
 * 2. 现代手机（phone）：顶栏信号/时刻 + 横向胶囊核心指标 + 联系人头像条 + 刚刚同步微文案
 * 3. 废土终端（terminal）：等宽系统头 + 10 格分段仪表盘 + 读数已刷新微文案
 * 4. 一次性高光纪念卡片（renderMilestoneCard）：支持「珍藏此刻」收入留痕手账
 *
 * 100% 纯文本 DOM 构造（零 innerHTML）。
 */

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
  for (const c of list) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

function formatMetricValue(m) {
  if (m.value === null || m.value === undefined) return '—';
  return m.max ? `${m.value} / ${m.max}` : String(m.value);
}

/**
 * 1. 古风家乘壳（ledger）：竖向朱砂印章 + 四格账册
 */
export function renderLedgerShellHeader(snap, { onNavigate } = {}) {
  const wrap = el('div', { className: 'jh-wx-shell jh-wx-shell-ledger' });
  const stampText = snap.meta.timeText ? snap.meta.timeText.slice(-4) : '本旬入账';

  const banner = el('div', { className: 'jh-ledger-banner' }, [
    el('div', { className: 'jh-ledger-seal-col' }, [
      el('div', { className: 'jh-ledger-stamp', text: stampText }),
    ]),
    el('div', { className: 'jh-ledger-meta-col' }, [
      el('div', {
        className: 'jh-card-title',
        text: `${snap.meta.placeName || '宗族正堂'} · ${snap.meta.timeText || snap.meta.eraLabel}`,
      }),
      el('div', {
        className: 'jh-muted',
        text: `${snap.theme.updateMicrocopy} ｜ 楼层 #${snap.meta.floorIndex}`,
      }),
      snap.meta.stoneHitCount > 0
        ? el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary',
            text: `朱砂印 · 命中 ${snap.meta.stoneHitCount} 处跨世遗痕`,
            onClick: () => {
              if (typeof onNavigate === 'function') onNavigate('stones');
            },
          })
        : null,
    ]),
  ]);
  wrap.appendChild(banner);

  const cells = (snap.metrics.length > 0 ? snap.metrics.slice(0, 4) : snap.pinnedMetrics).map((m) =>
    el('div', { className: 'jh-ledger-cell' }, [
      el('div', { className: 'jh-muted', text: m.label }),
      el('strong', { text: formatMetricValue(m) }),
    ]),
  );
  if (cells.length > 0) {
    wrap.appendChild(el('div', { className: 'jh-ledger-grid' }, cells));
  }
  return wrap;
}

/**
 * 2. 现代手机壳（phone）：顶栏状态 + 横向胶囊指标 + 联系人头像条
 */
export function renderPhoneShellHeader(snap, { onNavigate, onSelectActor } = {}) {
  const wrap = el('div', { className: 'jh-wx-shell jh-wx-shell-phone' });

  wrap.appendChild(
    el('div', { className: 'jh-phone-statusbar' }, [
      el('span', { text: `5G · ${snap.meta.timeText || snap.theme.updateMicrocopy}` }),
      el('span', { text: `${snap.meta.placeName || '金河县'} · #${snap.meta.floorIndex}` }),
    ]),
  );

  if (snap.pinnedMetrics.length > 0) {
    wrap.appendChild(
      el(
        'div',
        { className: 'jh-phone-pills' },
        snap.pinnedMetrics.map((m) =>
          el('div', { className: 'jh-phone-pill' }, [
            el('div', { className: 'jh-muted', text: m.label }),
            el('strong', { text: formatMetricValue(m) }),
          ]),
        ),
      ),
    );
  }

  if (snap.meta.stoneHitCount > 0) {
    wrap.appendChild(
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-primary',
        text: `跨世通知 · 命中 ${snap.meta.stoneHitCount} 处遗痕`,
        onClick: () => {
          if (typeof onNavigate === 'function') onNavigate('stones');
        },
      }),
    );
  }

  if (snap.cast.length > 0) {
    wrap.appendChild(
      el(
        'div',
        { className: 'jh-phone-contacts' },
        snap.cast.slice(0, 6).map((a) =>
          el(
            'button',
            {
              type: 'button',
              className: 'jh-phone-avatar-btn',
              onClick: () => {
                if (typeof onSelectActor === 'function') onSelectActor(a);
              },
            },
            [
              el('span', { className: 'jh-phone-avatar-circle', text: String(a.name || '?').slice(0, 1) }),
              el('span', { className: 'jh-muted', text: a.name }),
            ],
          ),
        ),
      ),
    );
  }

  return wrap;
}

/**
 * 3. 废土终端壳（terminal）：等宽系统头 + 10 格分段仪表盘 + 告警行
 */
export function renderTerminalShellHeader(snap, { onNavigate } = {}) {
  const wrap = el('div', { className: 'jh-wx-shell jh-wx-shell-terminal' });

  wrap.appendChild(
    el('div', { className: 'jh-term-syshead' }, [
      el('span', { text: `LOC: ${snap.meta.placeName || 'SECTOR_00'}` }),
      el('span', { text: `SYNC: ${snap.theme.updateMicrocopy} #${snap.meta.floorIndex}` }),
    ]),
  );

  for (const m of snap.pinnedMetrics) {
    const numVal = Number(m.value);
    const maxVal = Number(m.max) || 100;
    const isNumericMeter = Number.isFinite(numVal) && (m.kind === 'meter' || m.kind === 'counter');
    if (isNumericMeter) {
      const filled = Math.max(0, Math.min(10, Math.round((numVal / maxVal) * 10)));
      const segs = [];
      for (let i = 0; i < 10; i += 1) {
        const cls = i < filled ? (filled <= 3 ? 'jh-term-seg is-warn' : 'jh-term-seg is-on') : 'jh-term-seg';
        segs.push(el('span', { className: cls }));
      }
      wrap.appendChild(
        el('div', { className: 'jh-term-gauge' }, [
          el('div', { className: 'jh-term-gauge-top' }, [
            el('span', { text: m.label }),
            el('strong', { text: formatMetricValue(m) }),
          ]),
          el('div', { className: 'jh-term-segs' }, segs),
        ]),
      );
    } else {
      wrap.appendChild(
        el('div', { className: 'jh-term-alert-line', text: `[SENSOR] ${m.label}: ${formatMetricValue(m)}` }),
      );
    }
  }

  if (snap.meta.stoneHitCount > 0) {
    wrap.appendChild(
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-primary',
        text: `[SIGNAL] 检测到 ${snap.meta.stoneHitCount} 处旧世遗痕`,
        onClick: () => {
          if (typeof onNavigate === 'function') onNavigate('stones');
        },
      }),
    );
  }

  return wrap;
}

/**
 * 按 shellId 分发到 3 套彻底解耦的壳渲染器
 */
export function renderDecoupledShellHeader(snap, handlers = {}) {
  const shellId = snap?.theme?.shellId || 'paper';
  if (shellId === 'ledger') return renderLedgerShellHeader(snap, handlers);
  if (shellId === 'phone') return renderPhoneShellHeader(snap, handlers);
  if (shellId === 'terminal') return renderTerminalShellHeader(snap, handlers);
  return renderLedgerShellHeader(snap, handlers);
}

/**
 * 一次性高光纪念卡片（婚礼 / 放榜 / 诞子 / 获传家宝 / 地标建成），支持「珍藏此刻」
 */
export function renderMilestoneCard(milestone, { onTreasure, onCollect } = {}) {
  if (!milestone || !milestone.title) return null;
  const collectFn = typeof onTreasure === 'function' ? onTreasure : onCollect;
  return el('div', { className: 'jh-card jh-milestone-card' }, [
    el('div', { className: 'jh-row-actions' }, [
      el('span', { className: 'jh-badge', text: '一次性纪念时刻' }),
      el('strong', { text: String(milestone.title) }),
    ]),
    milestone.summary ? el('div', { className: 'jh-muted', text: String(milestone.summary) }) : null,
    el('div', { className: 'jh-row-actions' }, [
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-primary',
        text: '珍藏此刻（收入留痕手账）',
        onClick: () => {
          if (typeof collectFn === 'function') collectFn(milestone);
        },
      }),
    ]),
  ]);
}
