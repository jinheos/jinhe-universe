/**
 * 金河宇宙 OS 7.0 · 90° 正俯视多层室内装修改造工坊（纯 DOM，零 innerHTML）
 *
 * 视觉与交互全面升级：
 * 1. 彻底淘汰简陋 Emoji 框——全部 29 件家具使用 `core/furniture_sprites_svg.js` 90° 正俯视写实建筑矢量图元；
 * 2. 浏览模式下自动隐藏杂乱虚线网格，完整呈现 2K 俯视写实平面图；仅在摆放/移位家具时柔和浮现网格与禁摆门洞提示；
 * 3. 支持家具 0° / 90° 旋转贴墙、已摆家具一键移位、清空本层、分房间独立开关灯、无窗暗室与防堵门校验。
 */

import {
  FURNITURE_CATEGORIES,
  INTERIOR_FLOORS,
  INTERIOR_FURNITURE_CATALOG,
  INTERIOR_GRID_COLS,
  INTERIOR_GRID_ROWS,
  LOCKED_DOOR_CELLS,
  LOCKED_STAIR_CELLS,
  RENOVATION_THEMES,
  clearFloorFurniture,
  computeInteriorMetrics,
  getBuildingInteriorState,
  getFloorsForBuilding,
  getFurnitureById,
  moveFurnitureOnFloor,
  placeFurnitureOnFloor,
  removeFurnitureFromFloor,
  saveBuildingInteriorState,
} from '../core/county_interior_engine.js';
import { getInteriorsCdnBaseUrl, setInteriorsCdnBaseUrl } from '../core/county_purchasable_properties.js';
import { renderFurnitureTopdownSvg } from '../core/furniture_sprites_svg.js';
import { COUNTY_DEFAULT_PORTRAITS, resolveCountyBuiltinPortrait } from '../core/county_portrait_pool.js';
import { openImageLightbox } from './image_lightbox.js';

function h(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'value') node.value = String(v);
    else if (k === 'disabled' || k === 'checked' || k === 'hidden') {
      node[k] = Boolean(v);
      if (v) node.setAttribute(k, '');
    } else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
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

export function createCountyInteriorStudio({ api, toast, onDraftPrompt }) {
  const uiState = {
    floorId: '2F',
    selectedCat: 'all',
    selectedCatalogId: '',
    placeRotated: false,
    selectedPlacedUid: '',
    movingUid: '',
    showRealisticBackdrop: true,
    showUrlEditor: false,
    showR2Editor: false,
  };

  function renderInto(host, { scopeKey = 'default', building, onBack, preview = false } = {}) {
    if (!host || !building) return;
    const rerender = () => renderInto(host, { scopeKey, building, onBack });
    host.textContent = '';

    const buildingFloors = getFloorsForBuilding(building.id);
    if (!buildingFloors.some((f) => f.id === uiState.floorId)) {
      uiState.floorId = buildingFloors[0].id;
    }
    const interior = getBuildingInteriorState(scopeKey, building.id, building.preset || '');
    const showFloor = (f) => openImageLightbox({
      items: [{ imageUrl: interior.floorImages[f.id], title: `${building.name} · ${f.label} 俯视平面图` }],
    });
    if (preview) {
      host.appendChild(h('div', { className: 'jh-card' }, [
        h('button', {type:'button', className:'jh-btn', text:'← 返回大地图', onClick:() => onBack?.()}),
        h('h3', {text:building.name + ' · 户型预览'}),
        h('p', {text:'当前回答尚未登记产权。买断后才能改造。'}),
        ...buildingFloors.map(f => h('div', {}, [
          h('strong', {text:f.label}),
          interior.floorImages?.[f.id] ? h('button', {
            type: 'button',
            className: 'jh-int-preview',
            'aria-label': `放大查看${f.label}户型图`,
            onClick: () => showFloor(f),
          }, [h('img', { src: interior.floorImages[f.id], alt: f.label })]) : null,
        ])),
      ]));
      return;
    }
    const metrics = computeInteriorMetrics(interior);
    const floor = buildingFloors.find((f) => f.id === uiState.floorId) || buildingFloors[0];
    const floorIdx = buildingFloors.findIndex((f) => f.id === floor.id);
    const theme = RENOVATION_THEMES.find((t) => t.id === interior.themeId) || RENOVATION_THEMES[0];
    const placedList = Array.isArray(interior.furniture?.[floor.id]) ? interior.furniture[floor.id] : [];
    const floorImgUrl = String(interior.floorImages?.[floor.id] || '').trim();
    const usePhotoBg = Boolean(floorImgUrl && uiState.showRealisticBackdrop);
    const isEditingGrid = Boolean(uiState.selectedCatalogId || uiState.movingUid);

    // 顶部栏
    const topCard = h('div', { className: 'jh-card jh-int-header' }, [
      h('div', { className: 'jh-int-top-row' }, [
        h('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '← 返回大地图',
          onClick: () => onBack?.(),
        }),
        h('strong', { className: 'jh-int-title', text: `👑 ${building.icon || '🏢'} ${building.name} · 90° 多层室内改造` }),
        h('span', { className: 'jh-int-stat-pill', text: `★ ${metrics.starLevel}星 · 日收益 ¥${metrics.dailyIncome} · 氛围 ${metrics.vibeScore}` }),
      ]),
      h('div', { className: 'jh-int-floor-row' }, [
        ...buildingFloors.map((f) =>
          h('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs${floor.id === f.id ? ' jh-btn-primary' : ''}`,
            dataset: { interiorFloor: f.id },
            text: `${f.label}（${(interior.furniture?.[f.id] || []).length}件）`,
            onClick: () => {
              uiState.floorId = f.id;
              uiState.selectedPlacedUid = '';
              uiState.movingUid = '';
              rerender();
            },
          }),
        ),
        floorImgUrl
          ? h('button', {
              type: 'button',
              className: `jh-btn jh-btn-xs${usePhotoBg ? ' jh-btn-primary' : ''}`,
              text: usePhotoBg ? '🖼 写实底图：开' : '📐 蓝图模式',
              onClick: () => { uiState.showRealisticBackdrop = !uiState.showRealisticBackdrop; rerender(); },
            })
          : null,
        h('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs',
          text: '🔗 换本层俯视图',
          onClick: () => { uiState.showUrlEditor = !uiState.showUrlEditor; uiState.showR2Editor = false; rerender(); },
        }),
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${getInteriorsCdnBaseUrl() ? ' jh-btn-primary' : ''}`,
          text: getInteriorsCdnBaseUrl() ? '☁️ R2 图床：已连' : '☁️ R2 图床基底',
          title: '可把全套俯视室内图托管到 Cloudflare R2，不占插件体积也不占角色卡大小',
          onClick: () => { uiState.showR2Editor = !uiState.showR2Editor; uiState.showUrlEditor = false; rerender(); },
        }),
        placedList.length > 0
          ? h('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: '🧹 清空本层家具',
              onClick: () => {
                clearFloorFurniture(scopeKey, building.id, floor.id);
                uiState.selectedPlacedUid = '';
                uiState.movingUid = '';
                toast?.(`已清空 ${floor.id} 摆放的家具`, 'info');
                rerender();
              },
            })
          : null,
      ]),
      h('div', { className: 'jh-int-theme-row' }, [
        h('span', { className: 'jh-muted', text: '装修风格：' }),
        ...RENOVATION_THEMES.map((t) =>
          h('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs${interior.themeId === t.id ? ' jh-btn-primary' : ''}`,
            text: `${t.icon} ${t.name}`,
            onClick: () => {
              saveBuildingInteriorState(scopeKey, building.id, { ...interior, themeId: t.id });
              toast?.(`已切换装修风格：${t.name}`, 'info');
              rerender();
            },
          }),
        ),
      ]),
    ]);

    if (uiState.showUrlEditor) {
      const urlInput = h('input', {
        type: 'url',
        className: 'jh-input',
        value: floorImgUrl,
        placeholder: `粘贴 ${floor.id} 的 Nano Banana 3 / R2 90° 正俯视平面图直链…`,
      });
      topCard.appendChild(
        h('div', { className: 'jh-int-url-bar' }, [
          urlInput,
          h('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '保存底图',
            onClick: () => {
              const v = String(urlInput.value || '').trim();
              const nextImgs = { ...(interior.floorImages || {}) };
              if (v) nextImgs[floor.id] = v;
              else delete nextImgs[floor.id];
              saveBuildingInteriorState(scopeKey, building.id, { ...interior, floorImages: nextImgs });
              uiState.showRealisticBackdrop = true;
              uiState.showUrlEditor = false;
              rerender();
            },
          }),
        ]),
      );
    }
    if (uiState.showR2Editor) {
      const r2Input = h('input', {
        type: 'url',
        className: 'jh-input',
        value: getInteriorsCdnBaseUrl(),
        placeholder: '粘贴 Cloudflare R2 目录前缀（如 https://pub-xxx.r2.dev/interiors），留空用本地插件目录',
      });
      topCard.appendChild(
        h('div', { className: 'jh-int-url-bar' }, [
          r2Input,
          h('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '保存 R2 前缀',
            onClick: () => {
              setInteriorsCdnBaseUrl(r2Input.value || '');
              uiState.showR2Editor = false;
              toast?.(r2Input.value ? '已切换至 Cloudflare R2 图床加载室内俯视图' : '已切回本地插件目录加载', 'info');
              rerender();
            },
          }),
        ]),
      );
    }
    host.appendChild(topCard);

    const layout = h('div', { className: 'jh-int-layout' });

    // === 左侧：清爽 90° 正俯视平面图舞台 ===
    const leftCol = h('div', { className: 'jh-int-left' });

    // 分房间独立开关灯条
    leftCol.appendChild(
      h('div', { className: 'jh-int-light-bar' }, [
        h('span', { className: 'jh-muted', text: '分房灯光：' }),
        ...floor.rooms.map((rm) => {
          const lk = `${floor.id}/${rm.id}`;
          const curLight = interior.roomLights?.[lk] || rm.defaultLight || 'dim';
          const icon = curLight === 'bright' ? '💡' : curLight === 'dim' ? '🌙' : '⚫';
          const lbl = curLight === 'bright' ? '明亮' : curLight === 'dim' ? '暧昧' : '熄灯';
          return h('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs jh-int-light-btn is-${curLight}`,
            text: `${icon} ${rm.name}${rm.windowless ? '(无窗)' : ''}·${lbl}`,
            onClick: () => {
              const nextVal = curLight === 'bright' ? 'dim' : curLight === 'dim' ? 'off' : 'bright';
              const nextLights = { ...(interior.roomLights || {}), [lk]: nextVal };
              saveBuildingInteriorState(scopeKey, building.id, { ...interior, roomLights: nextLights });
              rerender();
            },
          });
        }),
      ]),
    );

    const board = h('div', {
      className: `jh-int-board${usePhotoBg ? ' has-photo' : ''}${isEditingGrid ? ' is-placing' : ''}`,
      dataset: { interiorBoard: floor.id, themeId: theme.id },
    });
    board.style.background = theme.floorBg;
    board.style.borderColor = theme.wallColor;

    if (usePhotoBg) {
      board.appendChild(
        h('img', {
          src: floorImgUrl,
          alt: `${building.name} ${floor.label} 90° 正俯视平面图`,
          className: 'jh-int-photo-bg',
          onLoad: ({ target }) => {
            // 图片、房间和人物共用一个坐标系，竖图也按原比例布局。
            if (!target.naturalWidth || !target.naturalHeight) return;
            const ratio = target.naturalWidth / target.naturalHeight;
            board.style.aspectRatio = String(ratio);
            board.style.setProperty('--jh-floor-ratio', String(ratio));
          },
        }),
      );
    }

    // 房间独立灯光遮罩（浏览写实图时不画多余边框和干扰大字，干净呈现光影）
    for (const rm of floor.rooms) {
      const lk = `${floor.id}/${rm.id}`;
      const curLight = interior.roomLights?.[lk] || rm.defaultLight || 'dim';
      const rmDiv = h('div', {
        className: `jh-int-room-zone is-${curLight}${rm.windowless ? ' is-windowless' : ''}${usePhotoBg && !isEditingGrid ? ' is-subtle' : ''}`,
      }, [
        (!usePhotoBg || isEditingGrid)
          ? h('span', { className: 'jh-int-room-lbl', text: `${rm.name}${rm.windowless ? '·无窗' : ''}` })
          : null,
      ]);
      rmDiv.style.left = `${(rm.x / INTERIOR_GRID_COLS) * 100}%`;
      rmDiv.style.top = `${(rm.y / INTERIOR_GRID_ROWS) * 100}%`;
      rmDiv.style.width = `${(rm.w / INTERIOR_GRID_COLS) * 100}%`;
      rmDiv.style.height = `${(rm.h / INTERIOR_GRID_ROWS) * 100}%`;
      board.appendChild(rmDiv);
    }

    // 12×8 网格层：浏览时透明无虚线，仅摆放/移位家具时柔和显示可落点与禁摆门洞提示
    const gridLayer = h('div', { className: `jh-int-grid-layer${isEditingGrid ? ' is-visible' : ''}` });
    for (let gy = 0; gy < INTERIOR_GRID_ROWS; gy += 1) {
      for (let gx = 0; gx < INTERIOR_GRID_COLS; gx += 1) {
        const isStair = LOCKED_STAIR_CELLS.some((s) => s.x === gx && s.y === gy);
        const isDoor = LOCKED_DOOR_CELLS.some((d) => d.x === gx && d.y === gy);
        const cell = h('button', {
          type: 'button',
          className: `jh-int-cell${isStair ? ' is-stair' : ''}${isDoor ? ' is-door' : ''}`,
          dataset: { gx, gy },
          title: isStair ? '楼梯口（禁摆）' : isDoor ? '门洞通道（禁摆）' : `网格 (${gx + 1},${gy + 1})`,
          text: isEditingGrid ? (isStair && gx === 0 && gy === 6 ? '🪜' : isDoor && (gx === 5 || gx === 7) ? '🚪' : '') : '',
          onClick: () => {
            if (uiState.movingUid) {
              const res = moveFurnitureOnFloor(scopeKey, building.id, floor.id, uiState.movingUid, gx, gy);
              if (!res.ok) {
                toast?.(res.reason || '无法移动到该位置', 'error');
                return;
              }
              uiState.selectedPlacedUid = uiState.movingUid;
              uiState.movingUid = '';
              toast?.('已移位到新格', 'info');
              rerender();
              return;
            }
            if (!uiState.selectedCatalogId) {
              if (uiState.selectedPlacedUid) {
                uiState.selectedPlacedUid = '';
                rerender();
              }
              return;
            }
            const res = placeFurnitureOnFloor(scopeKey, building.id, floor.id, uiState.selectedCatalogId, gx, gy, { rotated: uiState.placeRotated });
            if (!res.ok) {
              toast?.(res.reason || '此处无法摆放', 'error');
              return;
            }
            uiState.selectedPlacedUid = res.placed.uid;
            toast?.(`已摆放「${getFurnitureById(res.placed.itemId)?.name || '家具'}」`, 'info');
            rerender();
          },
        });
        gridLayer.appendChild(cell);
      }
    }
    board.appendChild(gridLayer);

    // 写实 90° 正俯视建筑矢量家具层（告别 Emoji 方块！）
    for (const p of placedList) {
      const meta = getFurnitureById(p.itemId);
      if (!meta) continue;
      const isSel = uiState.selectedPlacedUid === p.uid;
      const isMoving = uiState.movingUid === p.uid;
      const rot = Boolean(p.rotated);
      const effW = rot ? meta.h : meta.w;
      const effH = rot ? meta.w : meta.h;
      const spriteSvg = renderFurnitureTopdownSvg(meta, { rotated: rot });
      const tile = h('button', {
        type: 'button',
        className: `jh-int-furn-sprite${isSel ? ' is-selected' : ''}${isMoving ? ' is-moving' : ''}`,
        dataset: { furnUid: p.uid, furnId: p.itemId },
        title: `${meta.name}（点击触发剧情 / 旋转 / 移位 / 撤下）`,
        onClick: (ev) => {
          ev.stopPropagation();
          uiState.selectedPlacedUid = isSel ? '' : p.uid;
          uiState.selectedCatalogId = '';
          uiState.movingUid = '';
          rerender();
        },
      }, [
        spriteSvg,
        h('span', { className: 'jh-int-furn-hover-tag', text: meta.name }),
      ]);
      tile.style.left = `${(p.x / INTERIOR_GRID_COLS) * 100}%`;
      tile.style.top = `${(p.y / INTERIOR_GRID_ROWS) * 100}%`;
      tile.style.width = `${(effW / INTERIOR_GRID_COLS) * 100}%`;
      tile.style.height = `${(effH / INTERIOR_GRID_ROWS) * 100}%`;
      board.appendChild(tile);
    }

    // 多层建筑左下角「真楼梯口上下楼交互入口」（点一下直接走上/走下一层！）
    if (buildingFloors.length > 1 && !isEditingGrid) {
      const hasUp = floorIdx < buildingFloors.length - 1;
      const hasDown = floorIdx > 0;
      const stairBox = h('div', { className: 'jh-int-stair-portal', dataset: { stairPortal: floor.id } }, [
        hasUp
          ? h('button', {
              type: 'button',
              className: 'jh-int-stair-btn is-up',
              text: `🪜 上 ${buildingFloors[floorIdx + 1].id}`,
              onClick: (ev) => {
                ev.stopPropagation();
                const nextF = buildingFloors[floorIdx + 1];
                uiState.floorId = nextF.id;
                uiState.selectedPlacedUid = '';
                toast?.(`已沿楼梯上至 ${nextF.label}`, 'info');
                rerender();
              },
            })
          : null,
        hasDown
          ? h('button', {
              type: 'button',
              className: 'jh-int-stair-btn is-down',
              text: `🪜 下 ${buildingFloors[floorIdx - 1].id}`,
              onClick: (ev) => {
                ev.stopPropagation();
                const prevF = buildingFloors[floorIdx - 1];
                uiState.floorId = prevF.id;
                uiState.selectedPlacedUid = '';
                toast?.(`已沿楼梯下至 ${prevF.label}`, 'info');
                rerender();
              },
            })
          : null,
      ]);
      board.appendChild(stairBox);
    }

    // 驻店/同居小妹头像落点
    const savedResidents = Array.isArray(interior.residentGirls) ? interior.residentGirls : [];
    const filter = api?.countyControl?.getPresetFilter?.();
    const residentList = savedResidents.filter(name => !filter?.hit(name));
    const anchorSlots = [
      { left: 32, top: 38 },
      { left: 78, top: 26 },
      { left: 78, top: 72 },
    ];
    residentList.slice(0, 3).forEach((gn, idx) => {
      const avUrl = resolveCountyBuiltinPortrait(gn);
      const pos = anchorSlots[idx % anchorSlots.length];
      const avBtn = h('button', {
        type: 'button',
        className: 'jh-int-actor-pin',
        title: `点击在 ${floor.label} 与 ${gn} 直接开演`,
        onClick: (ev) => {
          ev.stopPropagation();
          const fNames = placedList.map((p) => getFurnitureById(p.itemId)?.name).filter(Boolean).slice(0, 4).join('、');
          const prompt = `我推开自己买下并按「${theme.name}」改造好的「${building.name}」${floor.label}的门${fNames ? `（屋里摆着${fNames}）` : ''}，走向正在等我的${gn}，笑着将她拉进怀里。`;
          onDraftPrompt?.(prompt, ev.currentTarget, gn);
        },
      }, [
        avUrl ? h('img', { src: avUrl, alt: gn }) : null,
        h('span', { text: gn }),
      ]);
      avBtn.style.left = `${pos.left}%`;
      avBtn.style.top = `${pos.top}%`;
      board.appendChild(avBtn);
    });

    leftCol.appendChild(board);

    // 选中已摆家具的交互条（含旋转 90° / 移位 / 剧情 / 撤下）
    const selectedPlaced = placedList.find((p) => p.uid === uiState.selectedPlacedUid);
    const selectedMeta = selectedPlaced ? getFurnitureById(selectedPlaced.itemId) : null;
    if (selectedMeta) {
      leftCol.appendChild(
        h('div', { className: 'jh-card jh-int-selected-bar' }, [
          h('div', { className: 'jh-int-sel-info' }, [
            h('strong', { text: `${selectedMeta.icon} ${selectedMeta.name}` }),
            h('span', { text: `日收益 +¥${selectedMeta.dailyIncome} · 氛围 +${selectedMeta.vibe}` }),
          ]),
          h('div', { className: 'jh-row-actions' }, [
            h('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-primary',
              text: '✨ 触发家具剧情',
              onClick: (ev) => onDraftPrompt?.(`（在「${building.name}」${floor.label}·${theme.name}装修里）${selectedMeta.prompt}`, ev.currentTarget, '✨ 触发家具剧情'),
            }),
            selectedMeta.w !== selectedMeta.h
              ? h('button', {
                  type: 'button',
                  className: 'jh-btn jh-btn-xs',
                  text: '🔄 旋转90°',
                  onClick: () => {
                    const res = moveFurnitureOnFloor(scopeKey, building.id, floor.id, selectedPlaced.uid, selectedPlaced.x, selectedPlaced.y, { rotated: !selectedPlaced.rotated });
                    if (!res.ok) toast?.(res.reason || '旋转后会挡住门洞或重叠，请先移到宽敞空位', 'error');
                    rerender();
                  },
                })
              : null,
            h('button', {
              type: 'button',
              className: `jh-btn jh-btn-xs${uiState.movingUid === selectedPlaced.uid ? ' jh-btn-warn' : ''}`,
              text: uiState.movingUid === selectedPlaced.uid ? '📍 点新空位落脚' : '📦 移位',
              onClick: () => {
                uiState.movingUid = uiState.movingUid === selectedPlaced.uid ? '' : selectedPlaced.uid;
                uiState.selectedCatalogId = '';
                rerender();
              },
            }),
            h('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-warn',
              text: '🗑 撤下',
              onClick: () => {
                removeFurnitureFromFloor(scopeKey, building.id, floor.id, selectedPlaced.uid);
                uiState.selectedPlacedUid = '';
                uiState.movingUid = '';
                rerender();
              },
            }),
          ]),
        ]),
      );
    }

    const footActions = [
      h('button', {
        type: 'button',
        className: 'jh-btn jh-btn-primary',
        text: `⚡ 把 ${floor.id} 装修场景带入主线`,
        onClick: (ev) => {
          const fNames = placedList.map((p) => getFurnitureById(p.itemId)?.name).filter(Boolean).join('、') || '精致高定陈设';
          const gNames = residentList.length > 0 ? `，驻店/常在的${residentList.join('、')}正迎上来` : '';
          onDraftPrompt?.(`我步入自己名下改造为「${theme.name}」风格的「${building.name}」${floor.label}，屋内精心布置了${fNames}${gNames}。`, ev.currentTarget, `⚡ 把 ${floor.id} 装修场景带入主线`);
        },
      }),
    ];
    if (floorImgUrl) {
      footActions.push(
        h('button', {
          type: 'button',
          className: 'jh-btn jh-btn-ghost',
          text: '🔍 全屏看 2K 俯视室内图',
          onClick: () => showFloor(floor),
        }),
      );
    }
    leftCol.appendChild(h('div', { className: 'jh-row-actions' }, footActions));
    layout.appendChild(leftCol);

    // === 右侧：29 件写实俯视矢量预览家具库 ===
    const rightCol = h('div', { className: 'jh-card jh-int-catalog' });
    const pickedMeta = uiState.selectedCatalogId ? getFurnitureById(uiState.selectedCatalogId) : null;
    rightCol.appendChild(
      h('div', { className: 'jh-int-cat-head' }, [
        h('strong', { text: pickedMeta ? `已选：${pickedMeta.name}（点左侧摆放）` : '🛋 29 件写实俯视家具库' }),
        pickedMeta && pickedMeta.w !== pickedMeta.h
          ? h('button', {
              type: 'button',
              className: `jh-btn jh-btn-xs${uiState.placeRotated ? ' jh-btn-primary' : ''}`,
              text: uiState.placeRotated ? '🔄 竖向(90°)' : '🔄 横向(0°)',
              onClick: () => { uiState.placeRotated = !uiState.placeRotated; rerender(); },
            })
          : null,
        pickedMeta
          ? h('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs',
              text: '取消选件',
              onClick: () => { uiState.selectedCatalogId = ''; rerender(); },
            })
          : null,
      ]),
    );
    rightCol.appendChild(
      h('div', { className: 'jh-aerial-zone-row' }, FURNITURE_CATEGORIES.map((c) =>
        h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${uiState.selectedCat === c.id ? ' jh-btn-primary' : ''}`,
          text: c.label,
          onClick: () => { uiState.selectedCat = c.id; rerender(); },
        }),
      )),
    );

    const catItems = uiState.selectedCat === 'all'
      ? INTERIOR_FURNITURE_CATALOG
      : INTERIOR_FURNITURE_CATALOG.filter((f) => f.cat === uiState.selectedCat);

    const furnGrid = h('div', { className: 'jh-int-furn-list' });
    for (const f of catItems) {
      const picked = uiState.selectedCatalogId === f.id;
      const thumbSvg = renderFurnitureTopdownSvg(f, { rotated: false });
      furnGrid.appendChild(
        h('button', {
          type: 'button',
          className: `jh-int-cat-item${picked ? ' is-picked' : ''}`,
          dataset: { catalogFurn: f.id },
          onClick: () => {
            uiState.selectedCatalogId = picked ? '' : f.id;
            uiState.placeRotated = false;
            uiState.selectedPlacedUid = '';
            uiState.movingUid = '';
            rerender();
          },
        }, [
          h('span', { className: 'jh-int-cat-thumb' }, [thumbSvg]),
          h('div', { className: 'jh-int-cat-meta' }, [
            h('strong', { text: `${f.name}` }),
            h('span', { text: `¥${f.price} · 日+¥${f.dailyIncome} · ${f.w}×${f.h}` }),
          ]),
        ]),
      );
    }
    rightCol.appendChild(furnGrid);

    rightCol.appendChild(h('div', { className: 'jh-aerial-sec-title', text: '指派驻店 / 同居小妹（最多3人）' }));
    rightCol.appendChild(
      h('div', { className: 'jh-aerial-zone-row' }, Object.keys(COUNTY_DEFAULT_PORTRAITS).filter(name => !filter?.hit(name)).map((gn) => {
        const active = residentList.includes(gn);
        return h('button', {
          type: 'button',
          className: `jh-btn jh-btn-xs${active ? ' jh-btn-primary' : ''}`,
          text: active ? `★ ${gn}` : gn,
          onClick: () => {
            const nextGirls = active
              ? savedResidents.filter((x) => x !== gn)
              : [...savedResidents, gn].slice(0, 3);
            saveBuildingInteriorState(scopeKey, building.id, { ...interior, residentGirls: nextGirls });
            rerender();
          },
        });
      })),
    );

    layout.appendChild(rightCol);
    host.appendChild(layout);
  }

  return { renderInto };
}
