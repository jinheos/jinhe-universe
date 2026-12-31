import { el, button } from './universal.js';
import { skins } from '../core/universal_var_bridge.js';
import {visibleExcerpt,savedExcerpt,sourceCurrent,storyInbox} from '../core/universal_links.js';

const CHANNELS = {
  wuxia: '飞鸽',
  ancient: '尺牍',
  xianxia: '传音',
  modern: '消息',
  fantasy: '传信',
  waste: '电台',
  scifi: '通讯',
  neutral: '留言',
};

const GENRE_DEVICE_HEADER = {
  modern: { status: '5G · 信号满格', tagline: '随身消息与同城记录' },
  ancient: { status: '紫檀锁扣 · 密缄', tagline: '往来尺牍与府内记事' },
  wuxia: { status: '江湖行囊 · 轻装', tagline: '飞鸽传书与沿途见闻' },
  xianxia: { status: '灵犀玉简 · 传音', tagline: '同道传音与游历录' },
  fantasy: { status: '火漆封缄 · 手册', tagline: '同伴传信与旅途札记' },
  scifi: { status: 'UPLINK · 加密信道', tagline: '终端通讯与任务日志' },
  waste: { status: 'CH-07 · 短波频段', tagline: '幸存者电台与路线志' },
  neutral: { status: '本档手账 · 私密', tagline: '仅限当前存档可见' },
};

const GENRE_FURNITURE = {
  xianxia: [
    ['蒲团', 'velvet_bench', '蒲'],
    ['丹案', 'guzheng_desk', '案'],
    ['灵架', 'outfit_wardrobe', '架'],
    ['铜镜', 'vanity_mirror', '镜'],
  ],
  ancient: [
    ['琴桌', 'guzheng_desk', '琴'],
    ['衣橱', 'outfit_wardrobe', '橱'],
    ['绣墩', 'velvet_bench', '墩'],
    ['妆台', 'vanity_mirror', '妆'],
  ],
  wuxia: [
    ['案几', 'guzheng_desk', '案'],
    ['兵架', 'outfit_wardrobe', '架'],
    ['长凳', 'velvet_bench', '凳'],
    ['铜镜', 'vanity_mirror', '镜'],
  ],
  scifi: [
    ['控制台', 'guzheng_desk', '台'],
    ['装备柜', 'outfit_wardrobe', '柜'],
    ['休眠座', 'velvet_bench', '座'],
    ['全息屏', 'vanity_mirror', '屏'],
  ],
  waste: [
    ['工作台', 'guzheng_desk', '台'],
    ['物资箱', 'outfit_wardrobe', '箱'],
    ['铁凳', 'velvet_bench', '凳'],
    ['工具墙', 'vanity_mirror', '墙'],
  ],
  default: [
    ['书桌', 'guzheng_desk', '桌'],
    ['衣柜', 'outfit_wardrobe', '柜'],
    ['沙发凳', 'velvet_bench', '凳'],
    ['梳妆台', 'vanity_mirror', '台'],
  ],
};

const panel = (title, body, extraCls = '') => {
  const box = el('section', '', extraCls ? `jh8-section ${extraCls}` : 'jh8-section');
  const h = el('h3', title);
  box.append(h, ...body);
  return box;
};

function inlineInput(placeholder, submit, label = '保存') {
  const wrap = el('div', '', 'jh8-input-row');
  const input = el('textarea');
  input.placeholder = placeholder;
  input.maxLength = 1200;
  input.rows = 2;
  const b = button(
    label,
    async () => {
      if (input.value.trim()) await submit(input.value.trim());
    },
    'primary',
  );
  wrap.append(input, b);
  return { wrap, input, button: b };
}

function image(src, alt) {
  const img = el('img', '', 'jh8-img');
  img.alt = alt;
  img.src = src;
  return img;
}

export function components({
  main,
  host,
  api,
  s,
  local,
  fields,
  deviceLabel,
  valid,
  active,
  genre,
  native,
  save,
  show,
  session,
  onSyncPortraits = () => {},
}) {
  const selected = fields.selected;
  const list = (k) => selected[k]?.[0]?.entries || [];
  const messages = session().messages;
  const last = messages.at(-1);
  const marker = JSON.stringify([messages.length, last?.send_date, last?.swipe_id, last?.mes]);
  const current = () => {
    const m = session().messages;
    const l = m.at(-1);
    return valid() && marker === JSON.stringify([m.length, l?.send_date, l?.swipe_id, l?.mes]);
  };
  const update = async () => {
    await save();
    show();
  };
  const add = (title, children, toolKey = '', extraCls = '') => {
    const area = panel(title, children, extraCls);
    if (toolKey) area.dataset.tool = toolKey;
    main.append(area);
  };

  // 1. 阅读摘录
  if (active('reading') && last?.mes && !last.is_system) {
    const visible = session().generating?'':visibleExcerpt(last);
    if (visible && !/<(?:script|style|html|iframe|details|UpdateVariable|status)/i.test(last.mes)) {
      const excerpt = el('details', '', 'jh8-section');
      excerpt.append(el('summary', '读最新一段'), el('p', visible.slice(0, 3000), 'jh8-excerpt'));
      if (active('notes')) {
        excerpt.append(
          button('摘到手记', () => {
            if (!current()) return;
            const selection=window.getSelection?.();
            const part=selection?.anchorNode&&excerpt.contains(selection.anchorNode)&&excerpt.contains(selection.focusNode)?selection.toString().trim():'';
            (local.notes ??= []).unshift(savedExcerpt(last,messages.length,(part&&visible.includes(part)?part:visible).slice(0,900)));
            return update();
          }),
        );
      }
      main.append(excerpt);
    }
  }

  // 2. 本档立绘（上传即支持同步到正文无框插画/侧边立绘，按卡隔离）
  if (active('portrait')) {
    const names = [{ key: 'card', name: s.cardName }, ...list('actors')];
    const sel = el('select');
    sel.setAttribute('aria-label', '选择人物');
    names.forEach((r, i) => sel.add(new Option(r.name, String(i))));

    const file = el('input');
    file.type = 'file';
    file.accept = 'image/png,image/jpeg,image/webp';
    const frame = el('div', '', 'jh8-portrait-frame');
    const person = () => JSON.stringify(names[sel.selectedIndex]);

    function display() {
      const src = local.images?.[person()];
      frame.replaceChildren(
        src
          ? image(src, names[sel.selectedIndex].name)
          : el('span', names[sel.selectedIndex].name + ' · 选择本机图片', 'jh8-portrait-empty'),
      );
    }
    sel.onchange = display;
    display();

    file.onchange = async () => {
      try {
        const target = person();
        const f = file.files?.[0];
        if (!f) return;
        if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 5 * 1024 * 1024) {
          throw Error('请选 5 MB 以内的 JPG、PNG 或 WebP');
        }
        const bitmap = await createImageBitmap(f);
        const c = el('canvas');
        const scale = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
        c.width = bitmap.width * scale;
        c.height = bitmap.height * scale;
        c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height);
        bitmap.close();
        if (!current() || target !== person()) return;
        (local.images ??= {})[target] = c.toDataURL('image/webp', 0.82);
        await save();
        display();
        onSyncPortraits();
      } catch {
        frame.replaceChildren(el('p', '图片未保存，请检查格式或剩余空间。', 'jh8-error'));
      }
    };

    const opsBar = el('div', '', 'jh8-bar');
    opsBar.append(
      button('同步到正文立绘', () => onSyncPortraits()),
      button('移除这张图', async () => {
        delete local.images?.[person()];
        await save();
        display();
        onSyncPortraits();
      }),
    );

    add('本档立绘', [sel, frame, file, opsBar, el('small', '仅保存于本存档，自动同步正文无框插画，绝不混入其他角色卡图库。')], 'portrait');
  }

  // 3. 手记（时间线卡片）
  if (active('notes')) {
    const composer = inlineInput('记下一个名字或约定', (text) => {
      (local.notes ??= []).unshift({ text });
      return update();
    }, '记下来');

    const listEl = el('div', '', 'jh8-note-list');
    for (const [i, n] of (local.notes || []).entries()) {
      const cardItem = el('div', '', 'jh8-note-card');
      cardItem.append(el('p', n.text));
      const foot = el('div', '', 'jh8-note-foot');
      if (n.floor) {
        const same=sourceCurrent(n,messages);
        foot.append(el('small', same ? '摘自第 ' + n.floor + ' 楼' : '旧版摘录 · 原回答已变化'));
      } else {
        foot.append(el('small', '本档私记'));
      }
      foot.append(
        button(
          '删除这条',
          () => {
            local.notes.splice(i, 1);
            return update();
          },
          'jh8-mini-btn',
        ),
      );
      cardItem.append(foot);
      listEl.append(cardItem);
    }
    add('手记 · 只在此存档', [composer.wrap, listEl], 'notes');
  }

  // 4. 足迹（地点胶囊云 + 当前位置一键打卡）
  if (active('places')) {
    const place = selected.place?.[0]?.value;
    const placeTools = [];
    if (place) {
      placeTools.push(
        button(
          '记住当前位置 · ' + place,
          () => {
            local.places = [...new Set([...(local.places || []), place])];
            return update();
          },
          'primary',
        ),
      );
    }
    const tagCloud = el('ul', '', 'jh8-place-cloud');
    for (const [idx, t] of (local.places || []).entries()) {
      const li = el('li', '', 'jh8-place-tag');
      li.append(
        el('span', t),
        button(
          '×',
          () => {
            local.places.splice(idx, 1);
            return update();
          },
          'jh8-tag-del',
        ),
      );
      tagCloud.append(li);
    }
    const placeInput = inlineInput('添加地点', (text) => {
      local.places = [...new Set([...(local.places || []), text])];
      return update();
    }, '标记地点');
    add('足迹', [...placeTools, tagCloud, placeInput.wrap], 'places');
  }

  // 5. 8 套题材差异化设备外壳 + 真气泡私聊
  if (active('device') && !native) {
    const devMeta = GENRE_DEVICE_HEADER[genre] || GENRE_DEVICE_HEADER.neutral;
    const devHeader = el('div', '', 'jh8-device-status');
    devHeader.append(el('span', devMeta.status, 'jh8-dev-signal'), el('span', CHANNELS[genre] + ' · 不写入原卡', 'jh8-dev-ch'));

    const box = panel(deviceLabel || skins[genre], [devHeader, el('small', devMeta.tagline, 'jh8-muted')], 'jh8-device-shell');
    box.dataset.genre = genre;

    const commitments = list('memory');
    if (commitments.length > 0) {
      const memBox = el('div', '', 'jh8-device-card');
      for (const item of commitments) memBox.append(el('p', '约定 · ' + item.name));
      box.append(memBox);
    }

    const contacts = list('contacts');
    if (!contacts.length) {
      box.append(el('p', '还没有已确认的联系人。可以查看本局公开的通信记录。', 'jh8-muted'));
    }

    const scanMsgBtn = button('查看正文里的消息', async () => {
      if (!current()) return;
      const lines=storyInbox(messages,100,local.hiddenLetters,session().generating);
      const logBox = el('div', '', 'jh8-device-card');
      if (lines.length === 0) {
        logBox.append(el('p', '最近 100 楼没有明确来信。'));
      } else {
        for (const m of lines) {
          const row = el('div', '', 'jh8-msg is-peer');
          row.append(el('small', m.sender), el('p', m.text));
          logBox.append(row);
        }
      }
      scanMsgBtn.replaceWith(logBox);
    });
    box.append(scanMsgBtn);

    if (contacts.length > 0) {
      const contactGrid = el('div', '', 'jh8-contact-list');
      for (const contact of contacts) {
        const key = JSON.stringify({key:contact.key||contact.name,name:contact.name});
        const name = contact.name;
        contactGrid.append(
          button(CHANNELS[genre] + ' · ' + name, () => {
            const chat = el('section', '', 'jh8-section jh8-device-shell jh8-chat-screen');
            chat.dataset.genre = genre;
            const thread = ((local.threads ??= {})[key] ??= { lines: [], draft: '' });

            const chatHead = el('div', '', 'jh8-chat-head');
            chatHead.append(el('span', name.slice(0, 1), 'jh8-avatar-badge'), el('h3', name), el('span', CHANNELS[genre], 'jh8-pill'));

            const msgFeed = el('div', '', 'jh8-msg-feed');
            const appendBubble = (mine, text) => {
              const b = el('div', '', mine ? 'jh8-msg is-mine' : 'jh8-msg is-peer');
              b.append(el('small', mine ? '我' : name), el('p', (mine ? '我' : name) + ' · ' + text));
              msgFeed.append(b);
            };
            if (thread.lines.length === 0) {
              msgFeed.append(el('p', `尚未与 ${name} 往来，发一条${CHANNELS[genre]}试试。`, 'jh8-muted'));
            } else {
              for (const line of thread.lines) appendBubble(line.mine, line.text);
            }

            const composer = inlineInput(
              '写给' + name,
              async (text) => {
                if (!current()) throw Error('回答已更新，请重新进入');
                thread.draft = text;
                await save();
                composer.input.disabled = true;
                try {
                  const res = await api.phone.requestCardReply({ name, text, history: thread.lines });
                  if (!current()) return;
                  if (!res?.ok) throw Error('未收到回复，草稿已保留。请检查酒馆模型。');
                  if (thread.lines.length === 0) msgFeed.replaceChildren();
                  thread.lines.push({ mine: true, text }, { mine: false, text: res.text });
                  thread.draft = '';
                  await save();
                  composer.input.value = '';
                  appendBubble(true, text);
                  appendBubble(false, res.text);
                  msgFeed.scrollTop = msgFeed.scrollHeight;
                } finally {
                  composer.input.disabled = false;
                }
              },
              '发送并请 AI 回复',
            );
            composer.input.value = thread.draft;
            composer.input.oninput = () => {
              thread.draft = composer.input.value;
              void save().catch(e => globalThis.toastr?.warning(e.message));
            };

            chat.append(
              chatHead,
              msgFeed,
              composer.wrap,
              el('small', '发送对方姓名、本条消息和近四条私聊给当前模型。'),
            );
            main.replaceChildren(button('返回工具', show), chat);
          }),
        );
      }
      box.append(contactGrid);
    }
    main.append(box);
  }

  // 6. 本地可视居所布置（按题材命名摆件，绝不动用原卡资产）
  if (active('home')) {
    main.append(
      button('布置居所 · 仅本地预览', async () => {
        const { validateFurniturePlacement, INTERIOR_GRID_COLS: w, INTERIOR_GRID_ROWS: h } = await import('../core/county_interior_engine.js');
        if (!current()) return;
        const catalog = GENRE_FURNITURE[genre] || GENRE_FURNITURE.default;
        const grid = el('div', '', 'jh8-grid');
        const select = el('select');
        for (const [label, id] of catalog) select.add(new Option(label, id));
        let rotated = false;
        const placed = (local.layout ??= []);
        const feedback = el('p', '点空格放置，点已摆家具移除。当前已放 ' + placed.length + ' 件。', 'jh8-muted');

        const render = () => {
          grid.replaceChildren();
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const obj = placed.find((a) => x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h);
              const b = button(
                obj?.label || '·',
                async () => {
                  if (obj) {
                    placed.splice(placed.indexOf(obj), 1);
                  } else {
                    const r = validateFurniturePlacement(placed, select.value, x, y, { rotated });
                    if (!r.ok) {
                      feedback.textContent = r.reason;
                      return;
                    }
                    const chosenItem = catalog.find((c) => c[1] === select.value);
                    placed.push({
                      itemId: select.value,
                      x,
                      y,
                      w: r.w,
                      h: r.h,
                      rotated,
                      label: chosenItem ? chosenItem[2] : select.selectedOptions[0].text[0],
                    });
                  }
                  await save();
                  feedback.textContent = '已保存布局，未动用资产（当前 ' + placed.length + ' 件）。';
                  render();
                },
                obj ? 'is-occupied' : '',
              );
              b.setAttribute('aria-label', '格 ' + x + ' ' + y);
              grid.append(b);
            }
          }
        };

        const controls = el('div', '', 'jh8-bar');
        controls.append(
          button('旋转方向', (b) => {
            rotated = !rotated;
            b.textContent = rotated ? '已旋转 · 还原' : '旋转方向';
          }),
          button('清空布局', async () => {
            placed.length = 0;
            await save();
            feedback.textContent = '已清空本地预览布局，未动用资产。';
            render();
          }),
        );

        const canvas = el('div', '', 'jh8-grid-wrap');
        canvas.append(grid);
        const homeSec = el('section', '', 'jh8-section');
        homeSec.append(button('返回工具', show), el('h2', '居所 · 仅本地预览'), select, controls, feedback, canvas);
        main.replaceChildren(homeSec);
        render();
      }),
    );
  }

  // 7. 本地只读小工具
  if (active('apps')) {
    const box = panel('本地应用工坊', [el('small', '从本卡的可见资料生成一个小工具，不写账。')]);
    const select = el('select');
    for (const [id, name] of Object.entries({
      quests: '任务清单',
      actors: '人物名录',
      inventory: '随身物品',
      memory: '约定簿',
    })) {
      select.add(new Option(name, id));
    }
    const addRow = el('div', '', 'jh8-bar');
    addRow.append(
      select,
      button('添加应用', () => {
        local.tools = [...new Set([...(local.tools || []), select.value])];
        return update();
      }),
    );
    box.append(addRow);

    for (const id of local.tools || []) {
      const app = el('details', '', 'jh8-mini-app');
      app.open = true;
      app.append(el('summary', Array.from(select.options).find((o) => o.value === id)?.text || id));
      const rows = list(id);
      if (!rows.length) app.append(el('p', '本局还没有已确认的记录。', 'jh8-muted'));
      for (const r of rows) app.append(el('p', r.name));
      app.append(
        button(
          '移除此应用',
          () => {
            local.tools = local.tools.filter((x) => x !== id);
            return update();
          },
          'jh8-mini-btn',
        ),
      );
      box.append(app);
    }
    main.append(box);
  }
}
