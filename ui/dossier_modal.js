/**
 * 金河宇宙 OS · 四时代纯 DOM 「细察密档」全幅卷宗弹窗（零 innerHTML）
 *
 * 视觉与结构借鉴 unified-statusbar/renderers/investigation-themed.ts：
 * - 古风（ancient）：卷轴杆 + 双丝带 + 朱砂砸印「金河密档」+ 倾斜赤章品级 + 壹～捌章节方框 + 圆圈评分条 + 密印纯洁环 + 竖线时间线
 * - 绯夜（carnation）：丝绒暗底 + 玫红烫金流光边框
 * - 现代（modern）：私密加密档案卡 + 现代胶囊标签 + 玻璃态大字统计卡
 * - 废土（wasteland）：绝密战术终端密件 + 琥珀/荧光绿分段仪表条
 * - 顶部工具条支持：历史快照切换、🔄 接续细察（<DIFF>/<NEW> 增量演化）、✨ 新建全量细察、三档风味、★ 收入手账、📋 复制、🗑 删除。
 */

import { DOSSIER_DIRECTIONS, DOSSIER_SPICE_LEVELS, parseDossierText, splitFieldsOrdered } from '../core/dossier_engine.js';
import { bindFloatingDrag, bindFloatingResize } from './floating_drag.js';
import { openImageLightbox } from './image_lightbox.js';
import { captureFocusTrigger, enhanceImageEl, focusContainer, restoreFocus } from './modal_a11y.js';
import { fillActiveComposer } from './composer_bridge.js';

const DOSSIER_POS_KEY = 'jinhe-dossier-window-pos-v1';
const CN_NUMS = ['壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'dataset' && v && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else if (k.startsWith('on') && typeof v === 'function') {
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

function buildSection(idx, title, bodyChildren = []) {
  const sec = el('section', { className: 'jh-iv-section' }, [
    el('div', { className: 'jh-iv-sec-head' }, [
      el('span', { className: 'jh-iv-sec-num', text: CN_NUMS[idx] || String(idx + 1) }),
      el('span', { className: 'jh-iv-sec-title', text: title }),
    ]),
  ]);
  for (const child of bodyChildren) {
    if (child) sec.appendChild(child);
  }
  return sec;
}

function buildScoreRow(label, scoreObj) {
  if (!scoreObj) return null;
  const fill = el('div', { className: 'jh-iv-score-fill' });
  fill.style.width = `${Math.max(4, Math.min(100, scoreObj.score))}%`;
  return el('div', { className: 'jh-iv-score-wrap' }, [
    el('div', { className: 'jh-iv-score-row' }, [
      el('span', { className: 'jh-iv-score-lbl', text: label }),
      el('div', { className: 'jh-iv-score-bar' }, [fill]),
      el('span', { className: 'jh-iv-score-num', text: String(scoreObj.score) }),
    ]),
    scoreObj.desc ? el('div', { className: 'jh-iv-score-desc', text: scoreObj.desc }) : null,
  ]);
}

function buildPercentBars(title, items = [], rawText = '') {
  if (items.length === 0 && !rawText) return null;
  const wrap = el('div', { className: 'jh-iv-pct-block' }, [
    el('div', { className: 'jh-iv-sub-lbl', text: title }),
  ]);
  if (items.length > 0) {
    for (const it of items) {
      const fill = el('div', { className: 'jh-iv-pct-fill' });
      fill.style.width = `${Math.max(4, Math.min(100, it.pct))}%`;
      wrap.appendChild(
        el('div', { className: 'jh-iv-pct-row' }, [
          el('span', { className: 'jh-iv-pct-name', text: it.name }),
          el('div', { className: 'jh-iv-pct-track' }, [fill]),
          el('span', { className: 'jh-iv-pct-val', text: `${it.pct}%` }),
        ]),
      );
    }
  } else {
    wrap.appendChild(el('div', { className: 'jh-iv-body', text: rawText }));
  }
  return wrap;
}

function draftDossierHookToMainInput(promptText, onToast, toastMsg) {
  return fillActiveComposer(promptText, {
    append: true,
    focus: true,
    onToast,
    toastMsg: toastMsg || '已把试探钩子拟入主线输入框',
  });
}

function renderDossierDocument(parsed, { era = 'ancient', entry = null, actorName = '', portraitUrl = '', onToast = null } = {}) {
  const stampText =
    era === 'wasteland'
      ? '绝密终端档案'
      : era === 'modern'
        ? '私密人物档案'
        : era === 'carnation'
          ? '午夜丝绒密档'
          : '金河卷宗密档';

  const docWrap = el('div', {
    className: 'jh-iv-wrap',
    dataset: { dossierEra: era },
  });

  if (era === 'ancient') {
    docWrap.appendChild(el('div', { className: 'jh-iv-scroll-rod' }));
    docWrap.appendChild(el('div', { className: 'jh-iv-ribbon jh-iv-ribbon-l' }));
    docWrap.appendChild(el('div', { className: 'jh-iv-ribbon jh-iv-ribbon-r' }));
  }

  // 卷宗头部：大印 + 直连立绘缩略图 + 姓名 + 品级赤章 + 来源徽章 + 特写
  const portraitNode = portraitUrl
    ? el(
        'button',
        {
          type: 'button',
          className: 'jh-iv-portrait-btn',
          title: '点击查看大图',
          onClick: () => {
            openImageLightbox({
              items: [{ floorId: 1, imageUrl: portraitUrl, caption: `${parsed.name || actorName || '人物'} · 立绘` }],
              startIndex: 0,
            });
          },
        },
        [
          enhanceImageEl(el('img', { src: portraitUrl, alt: parsed.name || actorName || '立绘', className: 'jh-iv-portrait-img' }), {
            fallbackText: (parsed.name || actorName || '人').slice(0, 1),
          }),
        ],
      )
    : null;
  const header = el('div', { className: 'jh-iv-header' }, [
    el('div', { className: 'jh-iv-stamp', text: stampText }),
    portraitNode,
    el('div', { className: 'jh-iv-name', text: parsed.name || actorName || '无名氏' }),
    parsed.grade ? el('div', { className: 'jh-iv-grade', text: parsed.grade }) : null,
    el('div', {
      className: 'jh-iv-rank',
      text: [
        parsed.globalRank,
        entry?.timestamp ? `归档于 ${entry.timestamp}` : '',
        entry?.source === 'sub_model' ? '文房副手实录' : entry?.localFacts ? '本局资料 · 本地整理' : '本地初勘 · 历史卷',
      ]
        .filter(Boolean)
        .join(' · '),
    }),
    parsed.description ? el('div', { className: 'jh-iv-desc', text: parsed.description }) : null,
  ]);
  docWrap.appendChild(header);

  if (entry?.localFacts) {
    const rows = splitFieldsOrdered(entry.content).filter(r=> !['姓名','综合品级','特写'].includes(r.name));
    const details = rows.map(row=>el('div',{className:'jh-fact-row'},[
      el('strong',{text:row.name==='角色自评'?'当下心声':row.name}),el('div',{text:row.content})
    ]));
    docWrap.appendChild(buildSection(0,'本局人物记录',[
      ...details,el('p',{text:'只显示原卡已有资料和与此人有关的公开经历。接续细察保存新卷，不覆盖上一卷。'})
    ]));
    return docWrap;
  }

  let secIdx = 0;

  // 壹 · 基础与身段
  docWrap.appendChild(
    buildSection(secIdx++, '基础身段 · 仪容底细', [
      el('div', { className: 'jh-iv-basic-row' }, [
        parsed.sex
          ? el('span', {}, [el('span', { className: 'jh-iv-lbl', text: '性别 ' }), el('span', { className: 'jh-iv-val', text: parsed.sex })])
          : null,
        parsed.age
          ? el('span', {}, [el('span', { className: 'jh-iv-lbl', text: '年岁 ' }), el('span', { className: 'jh-iv-val', text: parsed.age })])
          : null,
        parsed.orientation
          ? el('span', {}, [el('span', { className: 'jh-iv-lbl', text: '倾向 ' }), el('span', { className: 'jh-iv-val', text: parsed.orientation })])
          : null,
      ]),
      parsed.body ? el('div', { className: 'jh-iv-body', text: parsed.body }) : null,
    ]),
  );

  // 贰 · 衣容与私密风格（三栏）
  if (parsed.dailyClothes || parsed.privateClothes || parsed.makeup) {
    docWrap.appendChild(
      buildSection(secIdx++, '外貌衣容 · 贴身风情', [
        el('div', { className: 'jh-iv-3col' }, [
          el('div', { className: 'jh-iv-col-card' }, [
            el('h5', { text: '日常衣容' }),
            el('p', { text: parsed.dailyClothes || '暂无记录' }),
          ]),
          el('div', { className: 'jh-iv-col-card is-accent' }, [
            el('h5', { text: '贴身私密' }),
            el('p', { text: parsed.privateClothes || '暂无记录' }),
          ]),
          el('div', { className: 'jh-iv-col-card' }, [
            el('h5', { text: '妆容神采' }),
            el('p', { text: parsed.makeup || '暂无记录' }),
          ]),
        ]),
      ]),
    );
  }

  // 叁 · 心防与欲念指数
  if (parsed.shameIndex || parsed.confidenceIndex || parsed.opennessIndex || parsed.coreFetishes.length) {
    docWrap.appendChild(
      buildSection(secIdx++, '心防深浅 · 隐秘偏好', [
        buildScoreRow('羞耻矜持', parsed.shameIndex),
        buildScoreRow('魅力自信', parsed.confidenceIndex),
        buildScoreRow('心防开放', parsed.opennessIndex),
        parsed.coreFetishes.length > 0
          ? el(
              'div',
              { className: 'jh-iv-tags' },
              parsed.coreFetishes.map((t) => el('span', { className: 'jh-iv-tag', text: `#${t}` })),
            )
          : null,
      ]),
    );
  }

  // 肆 · 纯洁与亲密统计
  const pureRing = el('div', { className: 'jh-iv-pure-ring' }, [
    el('span', { className: 'jh-iv-pure-num', text: `${parsed.purityNum}%` }),
  ]);
  pureRing.style.background = `conic-gradient(var(--jh-iv-accent, #b5362e) ${parsed.purityNum * 3.6}deg, rgba(160,130,100,0.18) 0deg)`;

  const statsRow = el('div', { className: 'jh-iv-stats-grid' }, [
    el('div', { className: 'jh-iv-pure-wrap' }, [
      pureRing,
      el('div', { className: 'jh-iv-stat-lbl', text: parsed.isVirgin ? `纯洁评分 · ${parsed.isVirgin.slice(0, 6)}` : '纯洁综合评分' }),
    ]),
    el('div', { className: 'jh-iv-stat-cards' }, [
      el('div', { className: 'jh-iv-stat-card' }, [
        el('div', { className: 'jh-iv-stat-num', text: parsed.sexCountNum }),
        el('div', { className: 'jh-iv-stat-lbl', text: '亲密次数' }),
      ]),
      el('div', { className: 'jh-iv-stat-card' }, [
        el('div', { className: 'jh-iv-stat-num', text: parsed.partnerCountNum }),
        el('div', { className: 'jh-iv-stat-lbl', text: parsed.partnerGenderRatio || '对象人数' }),
      ]),
    ]),
  ]);

  const purityList = parsed.purityDetails.length > 0
    ? el(
        'ul',
        { className: 'jh-iv-bullet-list' },
        parsed.purityDetails.map((line) => el('li', { text: line })),
      )
    : null;

  let partnerTable = null;
  if (parsed.partnerList.length > 0) {
    partnerTable = el('table', { className: 'jh-iv-tbl' }, [
      el('thead', {}, [
        el('tr', {}, [
          el('th', { text: '对象' }),
          el('th', { text: '身份' }),
          el('th', { text: '关系' }),
          el('th', { text: '意愿' }),
          el('th', { text: '占比' }),
        ]),
      ]),
      el(
        'tbody',
        {},
        parsed.partnerList.map((row) =>
          el('tr', {}, [
            el('td', { text: row.name }),
            el('td', { text: row.identity }),
            el('td', { text: row.relationship }),
            el('td', { text: row.forced }),
            el('td', { text: row.percentage }),
          ]),
        ),
      ),
    ]);
  }

  docWrap.appendChild(
    buildSection(secIdx++, '守身印记 · 亲密统计', [
      statsRow,
      parsed.defloration && !/^(无|暂无)$/.test(parsed.defloration)
        ? el('div', { className: 'jh-iv-body', text: `初次记录：${parsed.defloration}` })
        : null,
      purityList,
      partnerTable,
      parsed.frequency ? el('div', { className: 'jh-iv-body', text: `频率：${parsed.frequency}` }) : null,
      buildPercentBars('偏好方式 / 体位', parsed.positionItems, parsed.positionsRaw),
      buildPercentBars('常驻场所分布', parsed.locationItems, parsed.locationsRaw),
    ]),
  );

  // 伍 · 身体细部与感官细察
  if (parsed.devParts.length > 0) {
    docWrap.appendChild(
      buildSection(
        secIdx++,
        '细部感官 · 肌肤与敏感',
        parsed.devParts.map((part) =>
          el('div', { className: 'jh-iv-dev-row' }, [
            el('div', { className: 'jh-iv-dev-label', text: part.label }),
            el('div', { className: 'jh-iv-dev-body' }, [
              part.stat ? el('div', { className: 'jh-iv-dev-stat', text: part.stat }) : null,
              part.detail ? el('div', { className: 'jh-iv-dev-detail', text: part.detail }) : null,
            ]),
          ]),
        ),
      ),
    );
  }

  // 陆 · 经历时间线
  if (parsed.timeline.length > 0) {
    docWrap.appendChild(
      buildSection(secIdx++, '往事脉络 · 关键印记', [
        el(
          'div',
          { className: 'jh-iv-exp-wrap' },
          parsed.timeline.map((item) =>
            el('div', { className: 'jh-iv-exp-item' }, [
              el('h6', { text: item.label }),
              el('p', { text: item.text }),
            ]),
          ),
        ),
      ]),
    );
  }

  // 柒 · 综合评定、评语与自评
  const summaryChildren = [];
  if (parsed.charmTypes.length || parsed.pornTags.length) {
    summaryChildren.push(
      el('div', { className: 'jh-iv-tags' }, [
        ...parsed.charmTypes.map((t) => el('span', { className: 'jh-iv-tag is-gold', text: `#${t}` })),
        ...parsed.pornTags.map((t) => el('span', { className: 'jh-iv-tag', text: `#${t}` })),
      ]),
    );
  }
  const kvPairs = [
    parsed.bestPart ? ['最绝之处', parsed.bestPart, `我目光不经意停在她最勾人的细节（${parsed.bestPart.slice(0, 28)}）上，凑近低声夸了一句，看她耳根什么反应。`] : null,
    parsed.voice ? ['声线气息', parsed.voice, null] : null,
    parsed.rankAdvantages ? ['核心优势', parsed.rankAdvantages, null] : null,
    parsed.rankDisadvantages ? ['隐秘软肋', parsed.rankDisadvantages, `我若有所指地贴近${parsed.name || actorName}耳边，轻轻点破她藏着的那点软肋（${parsed.rankDisadvantages.slice(0, 32)}），看她会不会当场失守。`] : null,
  ].filter(Boolean);
  for (const [k, v, hookText] of kvPairs) {
    summaryChildren.push(
      el('div', { className: 'jh-iv-kv' }, [
        el('span', { className: 'jh-iv-lbl', text: `${k}：` }),
        el('span', { className: 'jh-iv-body', text: v }),
        hookText
          ? el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              style: 'margin-left:8px;',
              text: '⚡ 带回主线试探',
              onClick: () => draftDossierHookToMainInput(hookText, onToast, `已将「${k}」试探钩子拟入主线输入框`),
            })
          : null,
      ]),
    );
  }
  if (parsed.reviews.length > 0) {
    summaryChildren.push(
      el(
        'div',
        { className: 'jh-iv-rev-list' },
        parsed.reviews.map((r) => el('div', { className: 'jh-iv-rev', text: `「${r}」` })),
      ),
    );
  }
  if (parsed.protagonistNote) {
    summaryChildren.push(
      el('div', { className: 'jh-iv-note-prot', text: `【你的印象】${parsed.protagonistNote}` }),
    );
  }
  if (parsed.characterSelfNote) {
    summaryChildren.push(
      el('div', { className: 'jh-iv-note-self' }, [
        el('div', { text: `【${parsed.name || actorName}自评】${parsed.characterSelfNote}` }),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          style: 'margin-top:6px;',
          text: '⚡ 顺着这份心声撩拨主线',
          onClick: () =>
            draftDossierHookToMainInput(
              `我盯着${parsed.name || actorName}微微泛红的眼尾，像是看穿了她嘴硬心软的那点心思，故意靠得更近了一步，低声逗她：“嘴上装得这么硬，心里其实早就盼着我靠过来了吧？”`,
              onToast,
              '已将心声试探动作拟入主线输入框',
            ),
        }),
      ]),
    );
  }
  if (summaryChildren.length > 0) {
    docWrap.appendChild(buildSection(secIdx++, '风月总评 · 暗记落款', summaryChildren));
  }

  return docWrap;
}

let activeModalOverlay = null;
let activeUnbindDrag = null;
let activeUnbindResize = null;
let activeFocusTrigger = null;

export function isDossierModalOpen() {
  return Boolean(activeModalOverlay && activeModalOverlay.parentNode);
}

export function closeDossierModal() {
  if (typeof activeUnbindDrag === 'function') activeUnbindDrag();
  activeUnbindDrag = null;
  if (typeof activeUnbindResize === 'function') activeUnbindResize();
  activeUnbindResize = null;
  if (activeModalOverlay && activeModalOverlay.parentNode) {
    activeModalOverlay.parentNode.removeChild(activeModalOverlay);
  }
  activeModalOverlay = null;
  const prev = activeFocusTrigger;
  activeFocusTrigger = null;
  restoreFocus(prev);
}

let dossierOpenSeq = 0;

export async function openDossierModal({
  api,
  actor,
  era = 'ancient',
  onBack,
} = {}) {
  const mySeq = ++dossierOpenSeq;
  const trigger = captureFocusTrigger();
  closeDossierModal();
  activeFocusTrigger = trigger;
  const actorName = actor?.name || '无名氏';
  const actorId = actor?.actorId || actorName;
  const profile = { ...actor?.profile, sharedEvents:actor?.blocks?.sharedEvents, memories:actor?.blocks?.memories };
  let portraitUrl = '';
  try {
    const pRes = await api?.characterStudio?.getDisplayedPortrait?.({ actorKey: actorId, name: actorName });
    if (pRes?.ok && pRes.data?.imageUrl) portraitUrl = pRes.data.imageUrl;
  } catch {
    portraitUrl = '';
  }
  if (mySeq !== dossierOpenSeq) return;

  let history = [];
  let selectedIdx = 0;
  let spiceLevel = 'full';
  let direction = 'grounded'; // 'creative_spicy' | 'grounded'
  let dossierSkin = 'carnation'; // 默认以高对比微醺绯夜呈现色气密档，也可一键切回古风宣纸/现代/废土
  let busy = false;

  // 酒馆的全局提示会遮住浮窗右上角的返回键。把本卷反馈留在卷内。
  const feedback = el('div', { className: 'jh-guide-note', role: 'status', hidden: true });
  const contentHost = el('div', { className: 'jh-iv-modal-body' });
  function onToast(message) {
    feedback.textContent = message;
    feedback.hidden = !message;
  }
  const historySelect = el('select', {
    className: 'jh-input jh-iv-select',
    'aria-label': '切换历史细察卷宗',
    onChange: () => {
      selectedIdx = Math.max(0, Number(historySelect.value) || 0);
      renderCurrent();
    },
  });

  const directionSelect = el('select', {
    className: 'jh-input jh-iv-select',
    'aria-label': '选择细察调查方向',
    title: '选择 1 随心发散（读世界书往更瑟瑟方向深挖）或 2 考据还原（严守本局记忆+世界书）',
    onChange: () => {
      direction = directionSelect.value || 'grounded';
    },
  }, DOSSIER_DIRECTIONS.map((d) => {
    const opt = el('option', { value: d.id, text: d.label });
    if (d.id === direction) opt.selected = true;
    return opt;
  }));

  const spiceSelect = el('select', {
    className: 'jh-input jh-iv-select',
    'aria-label': '选择细察风味尺度',
    onChange: () => {
      spiceLevel = spiceSelect.value || 'full';
    },
  }, DOSSIER_SPICE_LEVELS.map((s) => {
    const opt = el('option', { value: s.id, text: s.label });
    if (s.id === spiceLevel) opt.selected = true;
    return opt;
  }));

  const skinSelect = el('select', {
    className: 'jh-input jh-iv-select',
    'aria-label': '切换密档视觉皮肤',
    onChange: () => {
      dossierSkin = skinSelect.value || 'carnation';
      renderCurrent();
    },
  }, [
    { id: 'carnation', label: '绯夜暗绒' },
    { id: 'auto', label: '随时代' },
    { id: 'ancient', label: '宣纸古卷' },
    { id: 'modern', label: '现代私档' },
    { id: 'wasteland', label: '废土终端' },
  ].map((s) => {
    const opt = el('option', { value: s.id, text: s.label });
    if (s.id === dossierSkin) opt.selected = true;
    return opt;
  }));

  const continueBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-primary',
    text: '🔄 接续细察',
    title: '以当前卷宗为基线，只更新最新剧情变化（增量 DIFF/NEW 更省消耗）',
    onClick: () => runGenerate(true),
  });

  const freshBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs',
    text: '✨ 重新全量细察',
    onClick: () => runGenerate(false),
  });

  const favBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs',
    text: '★ 收入手账',
    onClick: async () => {
      const cur = history[selectedIdx];
      if (!cur) return;
      const parsed = parseDossierText(cur.content);
      const quote = parsed.characterSelfNote || parsed.description || parsed.protagonistNote || `${actorName} 细察密档已归卷`;
      const res = await api?.journal?.addMoment?.({
        title: `${actorName} · 细察密档`,
        quote: quote.slice(0, 220),
        actorName,
        tags: ['细察密档', parsed.grade || '人物卷宗'],
      });
      if (res?.ok && typeof onToast === 'function') {
        onToast(`已将「${actorName}」密档精华收入手账`);
      }
    },
  });

  const copyBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-ghost',
    text: '📋 复制',
    onClick: async () => {
      const cur = history[selectedIdx];
      if (!cur) return;
      try {
        await globalThis.navigator?.clipboard?.writeText?.(cur.content);
        if (typeof onToast === 'function') onToast('已复制密档原文');
      } catch {
        if (typeof onToast === 'function') onToast('当前环境不支持自动剪贴板');
      }
    },
  });

  const delBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-ghost',
    text: '🗑 删除此份',
    onClick: async () => {
      if (!history[selectedIdx]) return;
      const res = await api?.wanxiang?.deleteActorDossier?.({ actorId, actorName, index: selectedIdx });
      if (res?.ok) {
        history = res.data?.history || [];
        selectedIdx = Math.max(0, history.length - 1);
        renderCurrent();
        if (typeof onToast === 'function') onToast('已移除该份历史密档');
      }
    },
  });

  let isExpanded = false;
  let isFolded = false;

  const expandBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-ghost',
    text: '⤢ 放大',
    title: '切换宽屏阅读 / 轻巧浮窗',
    onClick: () => {
      isExpanded = !isExpanded;
      isFolded = false;
      dialog.classList.toggle('is-expanded', isExpanded);
      dialog.classList.remove('is-folded');
      expandBtn.textContent = isExpanded ? '⤡ 还原' : '⤢ 放大';
      foldBtn.textContent = '— 折起';
    },
  });

  const foldBtn = el('button', {
    type: 'button',
    className: 'jh-btn jh-btn-xs jh-btn-ghost',
    text: '— 折起',
    title: '只留标题条，不挡聊天',
    onClick: () => {
      isFolded = !isFolded;
      dialog.classList.toggle('is-folded', isFolded);
      foldBtn.textContent = isFolded ? '展开' : '— 折起';
    },
  });

  const dragBar = el('div', {
    className: 'jh-iv-dragbar',
    title: '按住此处自由拖动密档浮窗（右下角可拉大缩小）',
  }, [
    el('div', { className: 'jh-iv-dragbar-left' }, [
      el('span', { className: 'jh-iv-drag-grip', text: '⋮⋮' }),
      el('strong', { className: 'jh-iv-modal-title', text: `🔍 ${actorName} · 细察密档` }),
      el('span', { className: 'jh-iv-drag-hint', text: '可拖移 · 不遮主屏' }),
    ]),
    el('div', { className: 'jh-iv-dragbar-right' }, [
      foldBtn,
      expandBtn,
      el('button', {
        type: 'button',
        className: 'jh-btn jh-btn-xs jh-btn-ghost',
        text: onBack ? '← 返回图谱' : '← 返回人物',
        onClick: () => { closeDossierModal(); onBack?.(); },
      }),
    ]),
  ]);

  function stepVolume(offset) {
    if (busy || !history[selectedIdx+offset]) return;
    selectedIdx += offset;
    renderCurrent();
    contentHost.scrollTop = 0;
  }
  const prev = el('button',{type:'button',className:'jh-btn jh-btn-xs',text:'上一卷',onClick:()=>stepVolume(-1)});
  const next = el('button',{type:'button',className:'jh-btn jh-btn-xs',text:'下一卷',onClick:()=>stepVolume(1)});
  const toolbar = el('div', { className: 'jh-iv-toolbar' }, [
    el('div', { className: 'jh-iv-toolbar-left' }, [
      prev, historySelect, next,
      directionSelect,
      spiceSelect,
      skinSelect,
    ]),
    el('div', { className: 'jh-iv-toolbar-right' }, [
      continueBtn,
      freshBtn,
      favBtn,
      copyBtn,
      delBtn,
    ]),
  ]);

  const dialog = el('div', {
    id: 'jinhe-dossier-overlay',
    className: 'jh-iv-modal-dialog jh-iv-floating',
    role: 'dialog',
    'aria-modal': 'false',
    'aria-label': `${actorName} 细察密档（可拖拽浮窗）`,
  }, [dragBar, toolbar, feedback, contentHost]);

  // 关键定位兜底：即使浏览器暂缓存了旧版 style.css，浮窗仍保证立即可见且可拖拽
  dialog.style.position = 'fixed';
  dialog.style.zIndex = '10010';
  if ((Number(globalThis.innerWidth) || 1280) >= 768) {
    dialog.style.top = '56px';
    dialog.style.left = '24px';
  }

  activeModalOverlay = dialog;
  document.body.appendChild(dialog);
  focusContainer(dialog);
  activeUnbindDrag = bindFloatingDrag(
    dragBar,
    dialog,
    DOSSIER_POS_KEY,
    () => dialog.offsetWidth || 540,
    () => dialog.offsetHeight || 560,
    {
      onDragStart: () => dialog.classList.add('is-dragging'),
      onDragEnd: () => dialog.classList.remove('is-dragging'),
    },
  );
  activeUnbindResize = bindFloatingResize(dialog, 'jinhe-dossier-window-size-v1', {
    minWidth: 340,
    minHeight: 320,
    pad: 8,
    centered: false,
    posKey: DOSSIER_POS_KEY,
  });

  function syncToolbarState() {
    historySelect.textContent = '';
    if (history.length === 0) {
      historySelect.appendChild(el('option', { value: '0', text: '暂无存档' }));
      historySelect.disabled = true;
    } else {
      historySelect.disabled = false;
      history.forEach((h, idx) => {
        const label = `第 ${idx + 1} 卷 · ${h.timestamp || '留痕'}${h.mode === 'continue' ? '（接续）' : ''}`;
        const opt = el('option', { value: String(idx), text: label });
        if (idx === selectedIdx) opt.selected = true;
        historySelect.appendChild(opt);
      });
    }
    prev.disabled = busy || selectedIdx <= 0;
    next.disabled = busy || selectedIdx >= history.length-1;
    continueBtn.disabled = busy || history.length === 0;
    freshBtn.disabled = busy;
    favBtn.disabled = busy || history.length === 0;
    copyBtn.disabled = busy || history.length === 0;
    delBtn.disabled = busy || history.length === 0;
  }

  function renderCurrent() {
    syncToolbarState();
    onToast('');
    contentHost.textContent = '';
    contentHost.scrollTop = 0;
    if (busy) {
      contentHost.appendChild(
        el('div', { className: 'jh-iv-loading' }, [
          el('div', { className: 'jh-iv-loading-title', text: `正在细察「${actorName}」卷宗…` }),
          el('div', { className: 'jh-muted', text: '顶部 AI 活动条可随时查看进度或一键终止；绝不推进或污染主线剧情。' }),
        ]),
      );
      return;
    }
    const cur = history[selectedIdx];
    if (!cur) {
      contentHost.appendChild(
        el('div', { className: 'jh-iv-loading' }, [
          el('div', { className: 'jh-iv-loading-title', text: `尚未为「${actorName}」建立细察密档` }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-primary',
            text: '✨ 立即生成首份密档',
            onClick: () => runGenerate(false),
          }),
        ]),
      );
      return;
    }
    if (!cur.localFacts && cur.source==='local') {
      contentHost.appendChild(el('div',{className:'jh-guide-note',text:'这是先前存下的模板卷。点「重新全量细察」按当前人物资料另建一卷，旧卷会保留。'}));
    }
    const parsed = parseDossierText(cur.content);
    const effectiveEra = dossierSkin === 'auto' ? era : dossierSkin;
    dialog.dataset.dossierSkin = effectiveEra;
    contentHost.appendChild(renderDossierDocument(parsed, { era: effectiveEra, entry: cur, actorName, portraitUrl, onToast }));
  }

  async function runGenerate(isContinue) {
    if (busy) return;
    busy = true;
    let message = '';
    renderCurrent();
    try {
      const live = api?.wanxiang?.buildSnapshot?.()?.data;
      const current = [...(live?.cast || []), ...(live?.offStageCast || [])].find(a => a.actorId === actorId);
      const resp = await api?.wanxiang?.investigateActor?.({
        actorName,
        actorId,
        actorProfile: current ? {...current.profile, sharedEvents:current.blocks?.sharedEvents, memories:current.blocks?.memories} : profile,
        era,
        spiceLevel,
        direction,
        continueFromIndex: isContinue ? selectedIdx : null,
      });
      if (resp?.ok && resp.data) {
        history = resp.data.history || history;
        selectedIdx = Math.max(0, history.length - 1);
        api?.sound?.play?.('page');
        message = resp.data.entry?.source === 'sub_model'
          ? `已生成「${actorName}」${isContinue ? '接续' : '完整'}密档`
          : `已根据本局资料整理「${actorName}」第 ${history.length} 卷`;
      } else {
        message = resp?.error?.message || '本次未能生成密档，请重试。';
      }
    } finally {
      busy = false;
      renderCurrent();
      onToast(message);
    }
  }

  // 加载已有历史；若首次打开且尚无历史，自动建立首份密档做到开箱即看
  const listRes = await api?.wanxiang?.listActorDossiers?.({ actorId, actorName });
  if (dialog !== activeModalOverlay) return {close:()=>{}};
  history = listRes?.ok && Array.isArray(listRes.data?.history) ? listRes.data.history : [];
  selectedIdx = Math.max(0, history.length - 1);
  if (history.length === 0) {
    await runGenerate(false);
  } else {
    renderCurrent();
  }

  return { close: closeDossierModal };
}
