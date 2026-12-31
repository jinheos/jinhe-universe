import { COPY_MODULES, describeModules, moduleRecords } from '../core/copy_modules.js';
import { readUniversalState, fieldOptions, activeFeatures, toolStatus } from '../core/chat_scope.js';
import { createScopedWriter } from '../core/universal_store.js';
import { scanFields, domains, skins, recognize, extractFloorSnapshot } from '../core/universal_var_bridge.js';
import { captureChatScope } from '../core/chat_scope.js';

export const features = {
  reading: '阅读',
  actors: '人物',
  portrait: '立绘',
  notes: '手记',
  device: '随身工具',
  places: '地点',
  home: '居所',
  apps: '应用',
};

const FEATURE_HINTS = {
  reading: '读取当前回答的地点、时间、属性与状态栏，不改动原卡',
  actors: '汇总本局已出场、已核实的人物卡片与往来',
  portrait: '为当前卡人物绑定本机立绘，并同步显示到正文插画/侧边栏',
  notes: '按当前存档隔离保存随手摘录与个人备忘',
  device: '按本卡题材切换 8 套随身外观（手机/锦匣/行囊/玉简等）与私聊',
  places: '记录探索过的地点足迹并一键打卡当前位置',
  home: '本地可视网格布置房间或洞府，绝不动用原卡资产',
  apps: '从已核实字段派生轻量只读小工具或导入作者附加页',
};

const GENRE_META = {
  neutral: { badge: '通用', subtitle: '安静记录本档见闻与状态', deviceTitle: '私人手账' },
  modern: { badge: '都市', subtitle: '轻量化随身消息与状态终端', deviceTitle: '随身手机' },
  ancient: { badge: '古风', subtitle: '尺牍手札与府邸见闻录', deviceTitle: '紫檀锦匣' },
  wuxia: { badge: '武侠', subtitle: '江湖行囊、飞鸽传书与游历录', deviceTitle: '江湖行囊' },
  xianxia: { badge: '修仙', subtitle: '灵识玉简、洞府记事与道友录', deviceTitle: '传音玉简' },
  fantasy: { badge: '西幻', subtitle: '冒险日志、同行同伴与委托簿', deviceTitle: '冒险手册' },
  scifi: { badge: '科幻', subtitle: '个人终端、航图记录与加密通讯', deviceTitle: '个人终端' },
  waste: { badge: '废土', subtitle: '短波电台、生存补给与路线志', deviceTitle: '生存终端' },
};

export function el(tag, text = '', cls = '') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== '' && text !== null && text !== undefined) e.textContent = String(text);
  return e;
}

export function button(label, action, cls = '') {
  const b = el('button', label, cls);
  b.type = 'button';
  b.onclick = async () => {
    if (b.disabled) return;
    b.disabled = true;
    try {
      await action(b);
    } catch (err) {
      if (b.isConnected) b.after(el('p', err?.message || '未完成，请重试', 'jh8-error'));
    } finally {
      b.disabled = false;
    }
  };
  return b;
}

let standalonePortraitDirector = null;
async function syncUniversalPortraitsOnChat({ api, session }) {
  try {
    const { ensureStyleSheet } = await import('../core/style_loader.js');
    await ensureStyleSheet('immersive').catch(() => {});
    if (!standalonePortraitDirector) {
      const mod = await import('./story_portrait_director.js');
      standalonePortraitDirector = mod.createStoryPortraitDirector({ api, getSession: session });
    }
    standalonePortraitDirector.sync(document.body);
  } catch {}
}

function container(title, close, mount, onExit) {
  const d = el('dialog', '', 'jh8');
  if(mount)d.classList.add('jh8-inline');else d.id = 'jh8-panel';
  const head = el('header');
  const titleWrap = el('div', '', 'jh8-head-title');
  titleWrap.append(el('strong', title));
  head.append(titleWrap, button(mount?'返回设备':'返回故事', close, 'jh8-close-btn'));
  const main = el('main');
  d.append(head, main);
  if(mount){
    mount.replaceChildren(d);
    d.open=true;
    d.onclose=()=>{if(d.isConnected)onExit?.();};
    return {d,main};
  }
  document.body.append(d);
  d.oncancel = close;
  d.onclose = () => d.remove();
  d.showModal();
  return { d, main };
}

export function openTools({ host, session, api, suggested, mount, initial, onExit }) {
  document.getElementById('jh8-panel')?.close();
  const s = session();
  const ctx = host();
  if (!s?.instanceId || !s.rawChatId || ctx?.groupId) {
    throw Error('请先打开一张单人卡的聊天');
  }
  const guard = captureChatScope(s);
  const card = ctx.characters[ctx.characterId]?.data || {};
  const detected = recognize(card);
  const base = [s.userSpace, s.instanceId];
  const integrity = ctx.chatMetadata?.integrity || '';
  const { keys, prefs, local } = readUniversalState(s, integrity);
  if (!keys) throw Error('无法确认本卡存档，请重新打开聊天');
  const { d, main } = container('本卡功能 · ' + s.cardName, () => d.close(), mount, onExit);
  const valid = () => d.open && d.isConnected && guard.isCurrent(session()) && (host()?.chatMetadata?.integrity || '') === integrity;

  // Routine stage refreshes must not tear down an editor while the player is typing.
  if(mount)d.keepOnRefresh=()=>{
    if(!valid())return false;
    const fresh=readUniversalState(session(),integrity);
    return fresh.keys?.chat===keys.chat && fresh.prefs.revision===prefs.revision && fresh.local.revision===local.revision;
  };
  const save = createScopedWriter({keys, prefs, local, valid});

  function applyDialogTheme(genreKey) {
    d.dataset.jh8Genre = Object.hasOwn(GENRE_META, genreKey) ? genreKey : 'neutral';
  }

  function start() {
    if (!valid()) return;
    const initGenre = Object.hasOwn(skins, prefs.genre) ? prefs.genre : detected.genre;
    applyDialogTheme(initGenre);
    const gm = GENRE_META[initGenre] || GENRE_META.neutral;

    const hero = el('section', '', 'jh8-hero');
    const metaRow = el('div', '', 'jh8-meta-row');
    metaRow.append(
      el('span', gm.badge + ' · ' + gm.deviceTitle, 'jh8-pill'),
      s.nativePhoneDetected ? el('span', '原卡设备优先', 'jh8-pill is-warn') : el('span', '零改卡只读接入', 'jh8-pill is-ok'),
    );
    hero.append(
      metaRow,
      el('h2', '想怎么读这张卡？'),
      el('p', '原卡、原世界书与原变量均保持原样。这里的选择只作用于当前角色卡，随时可改或退出。', 'jh8-muted'),
      el('small', s.rawChatId, 'jh8-sub'),
    );

    const choicesBox = el('div', '', 'jh8-start-actions');
    choicesBox.append(
      button(
        '直接体验',
        async () => {
          prefs.enabled = true;
          prefs.features = ['reading', 'actors', 'notes', 'device', 'apps'];
          await save('card');
          show();
        },
        'primary',
      ),
      button('选择功能', () => settings()),
      button('保持原样', async () => {
        prefs.enabled = false;
        await save('card');
        syncUniversalPortraitsOnChat({ api, session });
        d.close();
      }),
    );
    main.replaceChildren(hero, choicesBox);
  }

  function settings() {
    revision++;
    const selected = new Set(prefs.features || []);
    const curGenre = Object.hasOwn(skins, prefs.genre) ? prefs.genre : detected.genre;
    applyDialogTheme(curGenre);

    const wrap = el('section', '', 'jh8-settings-box');
    wrap.append(el('h2', '选择这张卡要用的功能'), el('p', '按需勾选用得到的组件，绝不捆绑未选功能。', 'jh8-muted'));

    const listBox = el('div', '', 'jh8-feature-list');
    for (const [id, name] of Object.entries(features)) {
      const row = el('label', '', 'jh8-feature-row');
      const check = el('input');
      check.type = 'checkbox';
      check.checked = selected.has(id);
      check.onchange = () => (check.checked ? selected.add(id) : selected.delete(id));
      const textCol = el('div', '', 'jh8-feature-meta');
      textCol.append(el('span', name, 'jh8-feature-name'), el('small', FEATURE_HINTS[id] || '', 'jh8-feature-desc'));
      row.append(check, textCol);
      listBox.append(row);
    }

    const skinWrap = el('div', '', 'jh8-skin-picker');
    skinWrap.append(el('small', '设备外观与题材皮肤（仅影响显示风格，不授予额外权限）'));
    const skin = el('select');
    skin.setAttribute('aria-label', '设备外观');
    for (const [id, name] of Object.entries({ auto: `自动识别外观（当前：${skins[detected.genre] || '私人手账'}）`, ...skins })) {
      skin.add(new Option(name, id));
    }
    skin.value = prefs.genre || 'auto';
    skin.onchange = () => applyDialogTheme(skin.value === 'auto' ? detected.genre : skin.value);
    skinWrap.append(skin);

    const actionRow = el('div', '', 'jh8-bar');
    actionRow.append(
      button(
        '保存并打开',
        async () => {
          Object.assign(prefs, { features: [...selected], enabled: true, genre: skin.value });
          await save('card');
          syncUniversalPortraitsOnChat({ api, session });
          show();
        },
        'primary',
      ),
      button('保持原样', async () => {
        prefs.enabled = false;
        await save('card');
        syncUniversalPortraitsOnChat({ api, session });
        d.close();
      }),
    );

    wrap.append(listBox, skinWrap, actionRow);
    main.replaceChildren(wrap);
  }

  let revision = 0;

  async function show() {
    const pass = ++revision;
    if (!valid()) return;

    const curSession = session();
    const floorSnap = extractFloorSnapshot({
      messages: curSession.messages,
      chatMetadata: host()?.chatMetadata,
    });
    const fields = scanFields(floorSnap.data, {
      ...fieldOptions(prefs),
      textFacts: floorSnap.textFacts,
    });

    const genre = Object.hasOwn(skins, prefs.genre)
      ? prefs.genre
      : prefs.pack?.appearance?.genre || detected.genre;
    applyDialogTheme(genre);
    const gm = GENRE_META[genre] || GENRE_META.neutral;

    const native = !!(curSession.nativePhoneDetected || s.cardId);
    const active = (id) => activeFeatures({prefs, local}, native).includes(id);

    // 顶部概览条：存档标识 + 题材皮肤徽章 + 快捷操作
    const headerCard = el('div', '', 'jh8-top-strip');
    const stripInfo = el('div', '', 'jh8-strip-info');
    stripInfo.append(
      el('span', `${gm.badge} · ${prefs.pack?.appearance?.deviceLabel || gm.deviceTitle}`, 'jh8-pill'),
      floorSnap.hasStructured
        ? el('span', '变量已读取', 'jh8-pill is-ok')
        : floorSnap.hasTextFacts
          ? el('span', '状态栏已解析', 'jh8-pill is-ok')
          : el('span', '纯文字模式', 'jh8-pill'),
    );
    const actions = el('div', '', 'jh8-bar');
    actions.append(
      button('沉浸舞台', () => {
        d.close();
        api?.enterImmersive?.('stage');
      }, 'primary'),
      button('自由掌控',async()=>{const m=await import('./control_center.js');if(valid())m.openControl({host,session,api});}),
      button('选择功能', settings),
      button('本局开关', () => {
        const box = el('section', '', 'jh8-settings-box');
        box.append(el('h2', '只影响这个存档'), el('p', '暂停某个组件只作用于当前聊天分支，不影响本卡其他存档。', 'jh8-muted'));
        for (const id of prefs.features || []) {
          if (id==='device'&&native){box.append(el('p','随身工具 · 原卡接管'));continue;}
          box.append(
            button(features[id] + (active(id) ? ' · 已开启' : ' · 已暂停'), async () => {
              const paused = new Set(local.paused || []);
              paused.has(id) ? paused.delete(id) : paused.add(id);
              local.paused = [...paused];
              await save();
              syncUniversalPortraitsOnChat({ api, session });
              show();
            }),
          );
        }
        box.append(button('返回', show));
        main.replaceChildren(box);
      }),
    );
    const status=toolStatus(prefs,local,native);
    const overview=el('details','','jh8-source-details');
    overview.append(el('summary','本卡可用 · '+Object.keys(status).filter(k=>status[k]==='可用').map(k=>features[k]).join('、')));
    for (const [id,state] of Object.entries(status)) overview.append(el('p',features[id]+' · '+state));
    overview.append(el('small','浏览与记事无需配置。请求 AI 回复或生成规则需要酒馆模型。'));
    headerCard.append(el('small', s.rawChatId, 'jh8-sub'), stripInfo, actions,overview);
    main.replaceChildren(headerCard);

    const devices=el('details','','jh8-source-details');
    devices.append(el('summary','设备选择 · '+(native?'原机优先':'金河工具')));
    const evidence=curSession.deviceEvidence;
    if (evidence?.mounted) devices.append(button('打开原机',()=>{
      if(!valid()||!session().deviceEvidence?.mounted)throw Error('设备已切换，请刷新');
      d.close();globalThis.__twUniPhoneExt?.togglePhone?.();
    }));
    else if(evidence?.hint)devices.append(el('p','发现手机标记，尚未确认运行。可先使用金河，或保留原机入口。'));
    for(const [key,title] of Object.entries({auto:'自动判断',native:'只用原机',jinhe:'使用金河',both:'两者并存'})){
      devices.append(button(title,async()=>{
        prefs.deviceChoice=key;
        if(['both','jinhe'].includes(key)&&prefs.features&&!prefs.features.includes('device'))prefs.features.push('device');
        await save('card');show();
      }, (prefs.deviceChoice||'auto')===key?'primary':''));
    }
    main.append(devices);
    if (native && prefs.features?.includes('device')) {
      main.append(el('p', '继续使用原卡已有的设备。', 'jh8-tip'));
    }

    // 1. 阅读与状态卡片栅格
    if (active('reading')) {
      const block = el('section', '', 'jh8-section');
      const kpiGrid = el('div', '', 'jh8-kpi-grid');
      const pickers = [];

      for (const [domain, rows] of Object.entries(fields.candidates)) {
        const chosen = fields.selected[domain];
        if (chosen) {
          for (const r of chosen) {
            const tile = el('div', '', 'jh8-kpi');
            const labelText = r.label === r.unit ? domains[domain] : r.label;
            const valText = String(r.value) + (r.unit ? ' ' + r.unit : '');
            tile.append(
              el('span', labelText, 'jh8-kpi-label'),
              el('strong', valText, 'jh8-kpi-val'),
            );
            kpiGrid.append(tile);
          }
        }
        if (!chosen || rows.length > 1 || prefs.choices?.[domain]) {
          const pick = el('details', '', 'jh8-picker');
          pick.append(el('summary', domains[domain] + (chosen ? ' · 更换来源' : ' · '+fields.sources[domain].reason)));
          for (const row of rows) {
            pick.append(
              button(row.path.join(' › ') + '　' + row.value, async () => {
                (prefs.choices ??= {})[domain] = row.signature;
                await save('card');
                show();
              }),
            );
          }
          pick.append(
            button('恢复自动识别', async () => {
              delete prefs.choices?.[domain];
              await save('card');
              show();
            }),
          );
          pickers.push(pick);
        }
      }

      if (kpiGrid.childElementCount > 0 || pickers.length > 0) {
        block.append(el('h3', '当前态势'));
        if (kpiGrid.childElementCount > 0) block.append(kpiGrid);
        for (const pk of pickers) block.append(pk);
        if (fields.limited) block.append(el('small', '资料较多，仅展示本次核实的部分。'));
        main.append(block);
      } else {
        const emptyBox = el('section', '', 'jh8-section');
        emptyBox.append(el('p', '可以直接读故事。原文和输入框都在原处。'));
        main.append(emptyBox);
      }
    }

    if (active('reading') && Object.keys(fields.selected).length) {
      const source = el('details', '', 'jh8-source-details');
      source.append(el('summary', '这些资料来自哪里？'));
      for (const [id, group] of Object.entries(fields.selected)) {
        for (const r of group) {
          const tag = r.sourceKind === 'status_block' ? ' [状态栏]' : ' [变量]';
          source.append(el('p', domains[id] + ' ← ' + r.path.join(' › ') + tag + ' · ' + r.owner + ' · 只读'));
        }
      }
      main.append(source);
    }

    // 2. 已遇见人物卡片区
    if (active('actors') && fields.selected.actors) {
      const actorEntries = fields.selected.actors[0]?.entries || [];
      const actorSection = el('section', '', 'jh8-section');
      actorSection.dataset.tool = 'actors';
      actorSection.append(el('h3', '在场与已遇见人物'));
      if (actorEntries.length > 0) {
        const chips = el('div', '', 'jh8-actor-chips');
        for (const a of actorEntries) {
          const cardChip = el('div', '', 'jh8-actor-chip');
          cardChip.append(el('span', a.name.slice(0, 1), 'jh8-avatar-badge'), el('span', a.name));
          chips.append(cardChip);
        }
        actorSection.append(chips);
      }
      actorSection.append(el('p', '已遇见 · ' + fields.selected.actors[0].value, 'jh8-muted'));
      main.append(actorSection);
    }

    // 3. 挂载全部可选组件（立绘、手记、足迹、8 套题材设备、本地居所、本地小工具）
    const { components } = await import('./universal_components.js');
    if (!valid() || pass !== revision || !actions.isConnected) return;
    components({
      main,
      host,
      api,
      s,
      local,
      fields,
      deviceLabel: prefs.pack?.appearance?.deviceLabel,
      valid: () => valid() && pass === revision,
      active,
      genre,
      native,
      save,
      show,
      session,
      onSyncPortraits: () => syncUniversalPortraitsOnChat({ api, session }),
    });

    // 4. M3 增强副本与任务簿
    const copy = card.extensions?.jh8Copy;
    if (copy?.active && active('apps')) {
      for (const spec of COPY_MODULES) {
        if (!(copy.modules || ['quests']).includes(spec.id)) continue;
        const rows = moduleRecords(session().messages, spec.id);
        const section = el('section', '', 'jh8-section');
        section.append(el('h3', '本档'+spec.label), el('small', '按当前回答整理，不会自动发奖或扣款。'));
        if (!rows.length) section.append(el('p', '故事中出现'+spec.start+'记录后，会显示在这里。'));
        for (const r of rows) section.append(el('p', spec.states[Number(r.done)] + ' · ' + r.title + ' · 第 ' + r.floor + ' 楼'));
        main.append(section);
      }
    } else if (!copy && active('apps')) {
      main.append(el('small', '可选任务簿、约定簿和足迹簿。只在增强副本上生效。'));
      const copyButton=button('任务簿 · 预览增强副本', async () => {
          const { createInstaller } = await import('../adapters/enhanced_copy.js');
          const installer = createInstaller({ host, valid, scope: base });
          const p = await installer.plan();
          const job = installer.status();
          if (!valid() || pass !== revision) return;
          const previewSec = el('section', '', 'jh8-section');
          previewSec.append(
            button('返回工具', show),
            el('h2', '任务簿 · ' + p.title),
            el('p', '仅改副本。保留原来的 ' + p.scripts + ' 段脚本、' + p.regex + ' 条正则和 ' + p.entries + ' 条世界书记录。'),
            el('p', p.embedded ? '写入副本的内嵌世界书。' : '为副本新建独立世界书。'),
          );
          const selected = new Set(p.modules);
          const quote = el('p', '', 'jh8-quote'), cost = el('small');
          const install = button(job ? '修复或重新启用' : '确认创建增强副本', () => apply('install'), 'primary');
          const refresh = () => {
            const plan = selected.size ? describeModules([...selected]) : null;
            install.disabled = !plan;
            quote.textContent = plan?.content || '至少选择一本记录簿';
            cost.textContent = plan ? '增加约 ' + plan.tokens + ' 个提示词单位。不转移存档，不新增脚本。再次应用会替换副本上的组合。' : '';
          };
          for (const m of COPY_MODULES) {
            const row = el('label', '', 'jh8-feature-row');
            const check = el('input');
            check.type = 'checkbox';
            check.checked = selected.has(m.id);
            check.onchange = () => {
              if (check.checked) selected.add(m.id); else selected.delete(m.id);
              refresh();
            };
            row.append(check, el('span', m.label));
            previewSec.append(row);
          }
          previewSec.append(quote, cost);
          refresh();
          const apply = async (action) => {
            const result = await installer.apply(p.fingerprint, action, [...selected]);
            if (!valid()) return;
            const resSec = el('section', '', 'jh8-section');
            resSec.append(
              button('返回工具', show),
              el('h2', result.step === '完成' ? '副本已写入并读回' : p.titleText+'已停用'),
              el('p', result.avatar),
              el('p', '保留原件和已有进度。请在角色列表打开副本验证实际效果。'),
            );
            main.replaceChildren(resSec);
          };
          if (job) previewSec.append(el('p', '上次进度 · ' + job.step + ' ' + (job.avatar || '')));
          previewSec.append(install);
          if (job?.step === '完成') {
            previewSec.append(button('卸载'+p.titleText+' · 影响副本所有聊天', () => apply('remove')));
          }
          main.replaceChildren(previewSec);
          main.scrollTop=0;
        });
      main.append(copyButton);
      if(initial==='u8_copy'){initial=null;copyButton.click();return;}
    }

    // 5. 作者适配包声明的附加只读页
    for (const page of prefs.pack?.pages || []) {
      if (!active('apps') || (page.when && !fields.selected[page.when])) continue;
      const area = el('details', '', 'jh8-section');
      area.append(el('summary', page.title));
      if (page.image) {
        const img = el('img', '', 'jh8-img');
        img.src = page.image;
        img.alt = page.title;
        area.append(img);
      }
      for (const item of fields.selected[page.domain] || []) {
        area.append(el('p', item.label + ' · ' + item.value));
      }
      if (page.action && active(page.action)) {
        area.append(
          button('查看' + features[page.action], () => {
            const target = main.querySelector('[data-tool="' + page.action + '"]');
            if (target) target.scrollIntoView({ block: 'nearest' });
            else area.append(el('small', '当前没有对应资料。'));
          }),
        );
      }
      main.append(area);
    }

    // 6. M4 作者适配工坊入口
    if(active('apps') && prefs.customPages?.length){
      const {mountPages}=await import('./adapter_workshop.js');
      if(!valid()||pass!==revision)return;
      if(initial==='pages')main.replaceChildren();
      mountPages({main,fields,local,prefs,active,save,valid});
      if(initial==='pages'){
        if(!main.firstChild)main.append(el('small','对应资料已暂停，请先在本局开关里开启。'));
        else main.firstChild.open=true;
        return;
      }
    }
    if (active('apps') || prefs.pack || prefs.previous || suggested) {
      const workshopButton=button('作者工具 · 适配工坊', async () => {
        const { workshop } = await import('./adapter_workshop.js');
        if (!valid() || pass !== revision) return;
        workshop({
          main,
          prefs,
          valid,
          show,
          fields,
          genre,
          save,
          api,
          suggestion:
            suggested ||
            (card.extensions?.jinheAdapter ? JSON.stringify(card.extensions.jinheAdapter) : null),
        });
      });
      main.append(workshopButton);
      if(initial==='u8_workshop'){initial=null;workshopButton.click();return;}
    }

    if (active('portrait')) {
      syncUniversalPortraitsOnChat({ api, session });
    }
  }

  if (prefs.enabled) show();
  else start();
}
