/**
 * 金河宇宙 OS 8.3 · 随身机沉浸外观与主题工坊（纯 DOM 节点构建，无原始 HTML 注入，无原生弹窗）
 *
 * 完整支持：
 * 1. 四套程序化整机主题（蓝调金河 / 远山青瓷 / 暮光琉璃 / 日落留白）实时 Canvas 缩略图预览 + 一键应用整套 / 只换壁纸保留图标；
 * 2. 先预览、取消还原、恢复默认、保存个人主题、按角色卡独立覆盖外观（账号+实例隔离）或设为全局默认；
 * 3. 单独调节时钟样式、图标风格/形状/圆角/尺寸、壁纸遮罩与亮度、浅色/深色应用内页、毛玻璃/低功耗模式、桌面组件组合、沉浸/经典布局回退；
 * 4. 完整保留原有 6 套经典主题、8 套旧壁纸、本机上传壁纸、单 App 改名换图、PC/手机窗口三态及安全 JSON 主题包导入导出。
 */

import { resolveCountySceneBackdrop } from '../core/county_scene_pool.js';
import {
  PHONE_WALLPAPER_DIMS,
  PHONE_WALLPAPER_PRESETS,
  loadPhoneWallpaperConfig,
  resetCardPhoneWallpaperOverride,
  resolvePhoneWallpaperStyle,
  savePhoneWallpaperConfig,
} from '../core/phone_wallpaper.js';
import {
  DEFAULT_CUSTOMIZABLE_APPS,
  PHONE_CLOCK_STYLES,
  PHONE_ICON_SHAPES,
  PHONE_ICON_STYLES,
  PHONE_THEME_PRESETS,
  applyPresetToThemeConfig,
  exportPhoneThemeBundle,
  getDefaultPhoneThemeConfig,
  getDefaultPhoneWindowConfig,
  hasCardPhoneThemeOverride,
  importPhoneThemeBundle,
  loadPhoneThemeConfig,
  loadPhoneWindowConfig,
  resetCardPhoneThemeOverride,
  saveAsCustomTheme,
  savePhoneThemeConfig,
  savePhoneWindowConfig,
} from '../core/phone_theme.js';

function compressImageFile(file, maxEdge = 900, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('无法解析该图片'));
      img.onload = () => {
        try {
          const longest = Math.max(img.width || 1, img.height || 1);
          const scale = longest > maxEdge ? maxEdge / longest : 1;
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * scale));
          c.height = Math.max(1, Math.round(img.height * scale));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL(maxEdge <= 256 ? 'image/png' : 'image/jpeg', quality));
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function toHexColor(val, fallback = '#121923') {
  const s = String(val || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  return fallback;
}

export function createPhoneThemeStudio({ el, toast, onChanged, getCardScope } = {}) {
  let activeTab = 'theme'; // 'theme' | 'wallpaper' | 'icons' | 'window'
  let selectedAppId = 'u8_chat';
  let wallpaperOnlyMode = false;
  let applyToCardOnly = false;
  let previewBaseline = null; // 打开工坊时的快照，支持「取消并还原」
  let artModPromise = null;
  let artModLoaded = null;

  function ensureArtModule(rerender) {
    if (artModLoaded) return artModLoaded;
    if (!artModPromise) {
      artModPromise = import('../core/phone_art_themes.js')
        .then((m) => {
          artModLoaded = m;
          rerender?.();
          return m;
        })
        .catch(() => null);
    }
    return null;
  }

  function currentScope(model) {
    if (typeof getCardScope === 'function') {
      const s = String(getCardScope(model) || '').trim();
      if (s) return s;
    }
    const sess = model?.session || {};
    const cardPart = String(sess.cardId || sess.instanceId || sess.avatar || '').trim();
    if (!cardPart) return '';
    return `${String(sess.userSpace || 'default')}::${cardPart}`;
  }

  function activeWriteScope(model) {
    return applyToCardOnly ? currentScope(model) : '';
  }

  function captureBaselineIfNeeded(model) {
    const scope = currentScope(model);
    if (!previewBaseline || previewBaseline.scope !== scope) {
      previewBaseline = {
        scope,
        hadCardOverride: hasCardPhoneThemeOverride(scope),
        themeGlobal: loadPhoneThemeConfig(''),
        wpGlobal: loadPhoneWallpaperConfig(''),
        themeCard: scope ? loadPhoneThemeConfig(scope) : null,
        wpCard: scope ? loadPhoneWallpaperConfig(scope) : null,
      };
    }
  }

  function setTab(tabId) {
    if (['theme', 'wallpaper', 'icons', 'window'].includes(tabId)) {
      activeTab = tabId;
    }
  }

  function render(model, rerender) {
    captureBaselineIfNeeded(model);
    const artMod = ensureArtModule(rerender);
    const cardScope = currentScope(model);
    const readScope = cardScope;
    const writeScope = activeWriteScope(model);

    const notify = () => {
      onChanged?.();
      rerender?.();
    };

    const body = el('div', { className: 'jh-phone-body jh-ts-page', dataset: { phoneThemeStudio: '1' } });
    const tabs = [
      ['theme', '整机主题'],
      ['wallpaper', '壁纸亮度'],
      ['icons', '图标组件'],
      ['window', '窗口备份'],
    ];

    // 作用范围与预览/取消操作条
    const scopeBar = el('div', { className: 'jh-ts-scope-bar' }, [
      cardScope
        ? el('div', { className: 'jh-gp-pills' }, [
            el('button', {
              type: 'button',
              className: `jh-gp-pill${!applyToCardOnly ? ' is-active' : ''}`,
              text: '应用到全局',
              onClick: () => { applyToCardOnly = false; rerender?.(); },
            }),
            el('button', {
              type: 'button',
              className: `jh-gp-pill${applyToCardOnly ? ' is-active' : ''}`,
              text: hasCardPhoneThemeOverride(cardScope) ? '仅本卡（已独立）' : '仅应用到本卡',
              onClick: () => { applyToCardOnly = true; rerender?.(); },
            }),
          ])
        : null,
      el('div', { className: 'jh-gp-pills' }, [
        el('button', {
          type: 'button',
          className: 'jh-gp-pill',
          text: '取消还原',
          title: '恢复到本次打开主题工坊前的样子',
          onClick: () => {
            if (!previewBaseline) return;
            savePhoneThemeConfig(previewBaseline.themeGlobal, '');
            savePhoneWallpaperConfig(previewBaseline.wpGlobal, '');
            if (previewBaseline.scope) {
              if (previewBaseline.hadCardOverride && previewBaseline.themeCard) {
                savePhoneThemeConfig(previewBaseline.themeCard, previewBaseline.scope);
                savePhoneWallpaperConfig(previewBaseline.wpCard, previewBaseline.scope);
              } else {
                resetCardPhoneThemeOverride(previewBaseline.scope);
                resetCardPhoneWallpaperOverride(previewBaseline.scope);
              }
            }
            toast('已取消本次更改并恢复原样', 'info');
            notify();
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-gp-pill',
          text: '恢复默认',
          onClick: () => {
            if (applyToCardOnly && cardScope) {
              resetCardPhoneThemeOverride(cardScope);
              resetCardPhoneWallpaperOverride(cardScope);
              toast('已清除本卡独立外观，恢复跟随全局默认', 'info');
            } else {
              savePhoneThemeConfig(getDefaultPhoneThemeConfig(), '');
              savePhoneWallpaperConfig({ presetId: 'blue_river', customUrl: '', dim: 'none', brightness: 1 }, '');
              toast('已恢复默认「蓝调金河」主题', 'info');
            }
            notify();
          },
        }),
      ]),
    ]);
    body.appendChild(scopeBar);

    body.appendChild(
      el('div', { className: 'jh-ts-tabs' }, tabs.map(([id, label]) =>
        el('button', {
          type: 'button',
          className: `jh-ts-tab${activeTab === id ? ' is-active' : ''}`,
          text: label,
          onClick: () => {
            activeTab = id;
            rerender?.();
          },
        }),
      )),
    );

    if (activeTab === 'theme') renderThemeTab(body, readScope, writeScope, artMod, notify);
    else if (activeTab === 'wallpaper') renderWallpaperTab(body, readScope, writeScope, artMod, notify);
    else if (activeTab === 'icons') renderIconsTab(body, model, readScope, writeScope, notify);
    else renderWindowTab(body, readScope, writeScope, notify);

    return body;
  }

  function renderThemeTab(body, readScope, writeScope, artMod, notify) {
    const cfg = loadPhoneThemeConfig(readScope);
    const wpCfg = loadPhoneWallpaperConfig(readScope);
    const os83Presets = PHONE_THEME_PRESETS.filter((p) => p.os83);
    const legacyPresets = PHONE_THEME_PRESETS.filter((p) => !p.os83);

    body.appendChild(
      el('div', { className: 'jh-ts-row-between' }, [
        el('span', { className: 'jh-phone-section-title', text: 'OS 8.3 沉浸主题（纯本地算法绘制）' }),
        el('button', {
          type: 'button',
          className: `jh-gp-pill${wallpaperOnlyMode ? ' is-active' : ''}`,
          text: wallpaperOnlyMode ? '当前：只换壁纸' : '只换壁纸，保留图标',
          onClick: () => {
            wallpaperOnlyMode = !wallpaperOnlyMode;
            notify();
          },
        }),
      ]),
    );

    // 2x2 大卡展示四套新主题（原生 Canvas 缩略图）
    const artGrid = el('div', { className: 'jh-os83-theme-grid' });
    for (const p of os83Presets) {
      const isSelected = wallpaperOnlyMode ? wpCfg.presetId === p.id : cfg.presetId === p.id;
      const thumbWrap = el('div', { className: 'jh-os83-theme-thumb', style: `background:${p.screenBg};` });
      const canvas = artMod?.createArtWallpaperCanvas?.(p.id, { thumb: true, lowPower: cfg.lowPowerMode });
      if (canvas) {
        thumbWrap.appendChild(canvas);
      }
      artGrid.appendChild(
        el('button', {
          type: 'button',
          className: `jh-os83-theme-card${isSelected ? ' is-active' : ''}`,
          dataset: { themePreset: p.id, os83ThemeCard: p.id },
          onClick: () => {
            if (wallpaperOnlyMode) {
              savePhoneWallpaperConfig({ ...wpCfg, presetId: p.id, dim: 'none' }, writeScope);
              toast(`已更换壁纸为「${p.name}」（图标与内页配色保持不变）`, 'info');
            } else {
              savePhoneThemeConfig(applyPresetToThemeConfig(cfg, p.id), writeScope);
              savePhoneWallpaperConfig({ ...wpCfg, presetId: p.id, dim: 'none' }, writeScope);
              toast(`已切换整套主题：${p.name}`, 'info');
            }
            notify();
          },
        }, [
          thumbWrap,
          el('div', { className: 'jh-os83-theme-meta' }, [
            el('strong', { text: p.name }),
            el('span', { text: p.desc || '' }),
          ]),
        ]),
      );
    }
    body.appendChild(artGrid);

    // 快捷外观开关（布局回退 / 明暗 / 毛玻璃 / 低功耗）
    body.appendChild(
      el('div', { className: 'jh-ts-card' }, [
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: '桌面形态' }),
          el('div', { className: 'jh-gp-pills' }, [
            el('button', {
              type: 'button',
              className: `jh-gp-pill${cfg.desktopLayout !== 'classic' ? ' is-active' : ''}`,
              text: '沉浸桌面',
              onClick: () => { savePhoneThemeConfig({ ...cfg, desktopLayout: 'immersive' }, writeScope); notify(); },
            }),
            el('button', {
              type: 'button',
              className: `jh-gp-pill${cfg.desktopLayout === 'classic' ? ' is-active' : ''}`,
              text: '经典 8.2 布局',
              onClick: () => { savePhoneThemeConfig({ ...cfg, desktopLayout: 'classic' }, writeScope); notify(); },
            }),
          ]),
        ]),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: '应用内页明暗' }),
          el('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs${cfg.isLight ? ' jh-btn-primary' : ''}`,
            text: cfg.isLight ? '浅色内页（开）' : '深色内页（开）',
            onClick: () => {
              const nextLight = !cfg.isLight;
              savePhoneThemeConfig({
                ...cfg,
                presetId: 'custom',
                isLight: nextLight,
                paperBg: nextLight ? '#f4f5f8' : '#1b1628',
                tileBg: nextLight ? '#ffffff' : '#2c243d',
                textColor: nextLight ? '#142531' : '#f8f4ff',
                subTextColor: nextLight ? '#536271' : '#c4b6d4',
                frameBg: nextLight ? '#e9ecf2' : '#141926',
              }, writeScope);
              notify();
            },
          }),
        ]),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: '毛玻璃与透光效果' }),
          el('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs${cfg.glassEffect && !cfg.lowPowerMode ? ' jh-btn-primary' : ''}`,
            text: cfg.glassEffect && !cfg.lowPowerMode ? '毛玻璃（开）' : '纯色实底（省电）',
            onClick: () => {
              savePhoneThemeConfig({ ...cfg, glassEffect: !cfg.glassEffect }, writeScope);
              notify();
            },
          }),
        ]),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: '低功耗流畅模式' }),
          el('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs${cfg.lowPowerMode ? ' jh-btn-primary' : ''}`,
            text: cfg.lowPowerMode ? '已开启（关闭模糊与粒子）' : '标准画质',
            onClick: () => {
              savePhoneThemeConfig({ ...cfg, lowPowerMode: !cfg.lowPowerMode }, writeScope);
              notify();
            },
          }),
        ]),
      ]),
    );

    // 保留旧 6 套经典主题
    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '经典配色主题（保留原有 6 套）' }));
    const presetGrid = el('div', { className: 'jh-ts-preset-grid' });
    for (const p of legacyPresets) {
      presetGrid.appendChild(
        el('button', {
          type: 'button',
          className: `jh-ts-preset${cfg.presetId === p.id ? ' is-active' : ''}`,
          dataset: { themePreset: p.id },
          onClick: () => {
            savePhoneThemeConfig(applyPresetToThemeConfig(cfg, p.id), writeScope);
            toast(`已切换经典主题：${p.name}`, 'info');
            notify();
          },
        }, [
          el('span', {
            className: 'jh-ts-swatch',
            style: `background:${p.screenBg};border-color:${p.accent};color:${p.textColor};`,
          }, [
            el('span', { className: 'jh-ts-swatch-dot', style: `background:${p.accent};` }),
            el('span', { className: 'jh-ts-swatch-bar', style: `background:${p.frameBg};` }),
          ]),
          el('span', { className: 'jh-ts-preset-name', text: p.name }),
        ]),
      );
    }
    body.appendChild(presetGrid);

    // 个人自定义主题库
    if (cfg.customThemes.length > 0) {
      body.appendChild(el('div', { className: 'jh-phone-section-title', text: '我保存的个人主题' }));
      const myList = el('div', { className: 'jh-ts-custom-list' });
      for (const ct of cfg.customThemes) {
        myList.appendChild(
          el('div', { className: `jh-ts-custom-row${cfg.presetId === ct.id ? ' is-active' : ''}` }, [
            el('button', {
              type: 'button',
              className: 'jh-ts-custom-pick',
              onClick: () => {
                savePhoneThemeConfig(applyPresetToThemeConfig(cfg, ct.id), writeScope);
                if (ct.wallpaperId) savePhoneWallpaperConfig({ ...wpCfg, presetId: ct.wallpaperId }, writeScope);
                toast(`已应用个人主题：${ct.name}`, 'info');
                notify();
              },
            }, [
              el('span', { className: 'jh-ts-mini-dot', style: `background:${ct.accent};` }),
              el('span', { text: ct.name }),
            ]),
            el('button', {
              type: 'button',
              className: 'jh-btn jh-btn-xs jh-btn-ghost',
              text: '删除',
              onClick: () => {
                savePhoneThemeConfig({ ...cfg, customThemes: cfg.customThemes.filter((x) => x.id !== ct.id) }, writeScope);
                toast(`已删除主题「${ct.name}」`, 'info');
                notify();
              },
            }),
          ]),
        );
      }
      body.appendChild(myList);
    }

    // 自由调色 + 存为个人主题
    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '自定义取色与保存个人主题' }));
    const colorRow = (label, key, fallback) => {
      const inp = el('input', {
        type: 'color',
        className: 'jh-ts-color-input',
        value: toHexColor(cfg[key], fallback),
      });
      inp.addEventListener('change', () => {
        savePhoneThemeConfig({ ...cfg, presetId: 'custom', [key]: inp.value }, writeScope);
        notify();
      });
      return el('label', { className: 'jh-ts-color-cell' }, [
        el('span', { text: label }),
        inp,
      ]);
    };

    const colorGrid = el('div', { className: 'jh-ts-color-grid' }, [
      colorRow('强调色', 'accent', '#1378ca'),
      colorRow('内页底色', 'paperBg', '#f4f5f8'),
      colorRow('卡片底色', 'tileBg', '#ffffff'),
      colorRow('主文字色', 'textColor', '#142531'),
    ]);

    const radiusRange = el('input', {
      type: 'range',
      min: '12',
      max: '42',
      step: '2',
      value: String(cfg.frameRadius),
    });
    radiusRange.addEventListener('change', () => {
      savePhoneThemeConfig({ ...cfg, presetId: 'custom', frameRadius: Number(radiusRange.value) });
      notify();
    });

    const saveNameInput = el('input', {
      type: 'text',
      className: 'jh-wx-search',
    placeholder: '给当前搭配起个名，存为我的主题（个人主题）',
      maxlength: 20,
    });

    body.appendChild(
      el('div', { className: 'jh-ts-card' }, [
        colorGrid,
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: `电脑机身圆角：${cfg.frameRadius}px` }),
          radiusRange,
        ]),
        el('div', { className: 'jh-wp-url-row' }, [
          saveNameInput,
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
    text: '存为我的主题',
            onClick: () => {
              const res = saveAsCustomTheme(loadPhoneThemeConfig(readScope), saveNameInput.value, writeScope);
              if (!res.ok) return toast(res.error || '请输入名称', 'info');
              toast(`已保存个人主题「${saveNameInput.value.trim()}」`, 'info');
              notify();
            },
          }),
        ]),
      ]),
    );
  }

  function renderWallpaperTab(body, readScope, writeScope, artMod, notify) {
    const cfg = loadPhoneWallpaperConfig(readScope);
    const cur = resolvePhoneWallpaperStyle(cfg);

    body.appendChild(
      el('div', { className: 'jh-wp-card' }, [
        el('div', { className: 'jh-wp-head' }, [
          el('strong', { text: `当前壁纸：${cur.label}` }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '恢复默认',
            onClick: () => {
              savePhoneWallpaperConfig({ presetId: 'blue_river', customUrl: '', dim: 'none', brightness: 1 }, writeScope);
              toast('已恢复默认「蓝调金河」壁纸', 'info');
              notify();
            },
          }),
        ]),
        el('div', { className: 'jh-wp-sub', text: '单独换壁纸不会改变图标风格、排列与内页颜色；本地绘制壁纸断网也可用。' }),
      ]),
    );

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '四套程序化壁纸 + 实景/渐变壁纸' }));
    const grid = el('div', { className: 'jh-wp-grid' });
    for (const p of PHONE_WALLPAPER_PRESETS) {
      const thumbEl = el('span', { className: 'jh-wp-thumb' });
      if (p.kind === 'procedural') {
        const c = artMod?.createArtWallpaperCanvas?.(p.id, { thumb: true, lowPower: true });
        if (c) thumbEl.appendChild(c);
        else thumbEl.setAttribute('style', `background:${p.preview};`);
      } else if (p.kind === 'scene') {
        const u = resolveCountySceneBackdrop({ placeName: p.placeName });
        thumbEl.setAttribute('style', u ? `background-image:url("${u}");background-size:cover;background-position:center;` : `background:${p.preview};`);
      } else {
        thumbEl.setAttribute('style', `background:${p.preview};`);
      }
      grid.appendChild(
        el('button', {
          type: 'button',
          className: `jh-wp-tile${cfg.presetId === p.id ? ' is-active' : ''}`,
          dataset: { wpPreset: p.id },
          onClick: () => {
            savePhoneWallpaperConfig({ ...cfg, presetId: p.id, dim: p.kind === 'procedural' ? 'none' : cfg.dim }, writeScope);
            toast(`已更换壁纸：${p.name}`, 'info');
            notify();
          },
        }, [
          thumbEl,
          el('span', { className: 'jh-wp-name', text: p.name }),
        ]),
      );
    }
    body.appendChild(grid);

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '壁纸遮罩与亮度' }));
    const brightRange = el('input', {
      type: 'range',
      min: '65',
      max: '120',
      step: '5',
      value: String(Math.round((cfg.brightness ?? 1) * 100)),
    });
    brightRange.addEventListener('change', () => {
      savePhoneWallpaperConfig({ ...cfg, brightness: Number(brightRange.value) / 100 }, writeScope);
      notify();
    });
    body.appendChild(
      el('div', { className: 'jh-ts-card' }, [
        el('div', { className: 'jh-gp-pills' }, PHONE_WALLPAPER_DIMS.map((d) =>
          el('button', {
            type: 'button',
            className: `jh-gp-pill${cfg.dim === d.id ? ' is-active' : ''}`,
            text: d.label,
            onClick: () => {
              savePhoneWallpaperConfig({ ...cfg, dim: d.id }, writeScope);
              notify();
            },
          }),
        )),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: `壁纸亮度：${Math.round((cfg.brightness ?? 1) * 100)}%` }),
          brightRange,
        ]),
      ]),
    );

    const fileInput = el('input', { type: 'file', accept: 'image/*', hidden: true });
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file, 900, 0.82);
        const res = savePhoneWallpaperConfig({ ...cfg, presetId: 'custom', customUrl: dataUrl }, writeScope);
        if (!res.ok) return toast(res.error || '壁纸保存失败', 'error');
        toast('已应用本机上传壁纸', 'info');
        notify();
      } catch (err) {
        toast(err?.message || '处理图片失败', 'error');
      }
    });

    const urlInput = el('input', {
      type: 'url',
      className: 'jh-wx-search',
      placeholder: '粘贴图片链接 https://...',
      value: cfg.customUrl && !cfg.customUrl.startsWith('data:') ? cfg.customUrl : '',
    });

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '自定义壁纸（仅存本机，不随公开包导出）' }));
    body.appendChild(
      el('div', { className: 'jh-wp-custom-box' }, [
        fileInput,
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-sm jh-btn-primary',
          text: '从本机相册上传壁纸',
          onClick: () => fileInput.click(),
        }),
        el('div', { className: 'jh-wp-url-row' }, [
          urlInput,
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '应用链接',
            onClick: () => {
              const u = urlInput.value.trim();
              if (!u) return toast('请先粘贴图片网址', 'info');
              savePhoneWallpaperConfig({ ...cfg, presetId: 'custom', customUrl: u }, writeScope);
              toast('已应用自定义链接壁纸', 'info');
              notify();
            },
          }),
        ]),
      ]),
    );
  }

  function renderIconsTab(body, model, readScope, writeScope, notify) {
    const cfg = loadPhoneThemeConfig(readScope);
    const widgets = cfg.widgets || { clock: true, weather: true, todo: true };

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '时钟排版与桌面组件' }));
    body.appendChild(
      el('div', { className: 'jh-ts-card' }, [
        el('div', { className: 'jh-gp-pills' }, PHONE_CLOCK_STYLES.map((c) =>
          el('button', {
            type: 'button',
            className: `jh-gp-pill${cfg.clockStyle === c.id ? ' is-active' : ''}`,
            text: c.label,
            onClick: () => { savePhoneThemeConfig({ ...cfg, clockStyle: c.id }, writeScope); notify(); },
          }),
        )),
        el('div', { className: 'jh-gp-pills' }, [
          ['clock', '时钟组件'],
          ['weather', '天气与地点'],
          ['todo', '本档待办条'],
        ].map(([wk, wlbl]) =>
          el('button', {
            type: 'button',
            className: `jh-gp-pill${widgets[wk] !== false ? ' is-active' : ''}`,
            text: `${widgets[wk] !== false ? '✓ ' : ''}${wlbl}`,
            onClick: () => {
              savePhoneThemeConfig({ ...cfg, widgets: { ...widgets, [wk]: widgets[wk] === false } }, writeScope);
              notify();
            },
          }),
        )),
      ]),
    );

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '图标形状与风格' }));
    body.appendChild(
      el('div', { className: 'jh-gp-pills' }, PHONE_ICON_SHAPES.map((s) =>
        el('button', {
          type: 'button',
          className: `jh-gp-pill${cfg.iconShape === s.id ? ' is-active' : ''}`,
          text: s.label,
          onClick: () => { savePhoneThemeConfig({ ...cfg, iconShape: s.id }, writeScope); notify(); },
        }),
      )),
    );
    body.appendChild(
      el('div', { className: 'jh-gp-pills' }, PHONE_ICON_STYLES.map((s) =>
        el('button', {
          type: 'button',
          className: `jh-gp-pill${cfg.iconStyle === s.id ? ' is-active' : ''}`,
          text: s.label,
          onClick: () => { savePhoneThemeConfig({ ...cfg, iconStyle: s.id }, writeScope); notify(); },
        }),
      )),
    );

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '桌面排版、尺寸与状态栏' }));
    const carrierInput = el('input', {
      type: 'text',
      className: 'jh-wx-search',
      placeholder: '状态栏运营商（留空默认）',
      value: cfg.carrierText || '',
      maxlength: 24,
    });
    const brandInput = el('input', {
      type: 'text',
      className: 'jh-wx-search',
      placeholder: '设备名称（留空沿用题材名）',
      value: cfg.brandText || '',
      maxlength: 20,
    });

    body.appendChild(
      el('div', { className: 'jh-ts-card' }, [
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: '每行图标列数' }),
          el('div', { className: 'jh-gp-pills' }, [3, 4, 5].map((cols) =>
            el('button', {
              type: 'button',
              className: `jh-gp-pill${cfg.gridCols === cols ? ' is-active' : ''}`,
              text: `${cols} 列`,
              onClick: () => { savePhoneThemeConfig({ ...cfg, gridCols: cols }, writeScope); notify(); },
            }),
          )),
        ]),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: '图标大小' }),
          el('div', { className: 'jh-gp-pills' }, [[0.88, '紧凑'], [1, '标准'], [1.12, '偏大'], [1.22, '超大']].map(([sc, lbl]) =>
            el('button', {
              type: 'button',
              className: `jh-gp-pill${Math.abs(cfg.iconScale - sc) < 0.04 ? ' is-active' : ''}`,
              text: lbl,
              onClick: () => { savePhoneThemeConfig({ ...cfg, iconScale: sc }, writeScope); notify(); },
            }),
          )),
        ]),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: '文字大小' }),
          el('div', { className: 'jh-gp-pills' }, [[0.9, '小'], [1, '标准'], [1.1, '大'], [1.18, '特大']].map(([sc, lbl]) =>
            el('button', {
              type: 'button',
              className: `jh-gp-pill${Math.abs(cfg.fontScale - sc) < 0.04 ? ' is-active' : ''}`,
              text: lbl,
              onClick: () => { savePhoneThemeConfig({ ...cfg, fontScale: sc }, writeScope); notify(); },
            }),
          )),
        ]),
        carrierInput,
        brandInput,
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-primary',
          text: '保存状态栏与设备名',
          onClick: () => {
            savePhoneThemeConfig({ ...cfg, carrierText: carrierInput.value.trim(), brandText: brandInput.value.trim() }, writeScope);
            toast('已保存自定义文案', 'info');
            notify();
          },
        }),
      ]),
    );

    // 单个 App 自定义图标/名称/底色
    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '单个 App 图标与名称自定义' }));
    const customApps = (model?.countyPhone?.market?.apps || [])
      .filter((a) => a.pinned && a.enabled)
      .map((a) => [`market:${a.id}`, `${a.spec.title}（自建）`]);
    const allChoices = [...DEFAULT_CUSTOMIZABLE_APPS, ...customApps];
    if (!allChoices.some(([id]) => id === selectedAppId)) selectedAppId = allChoices[0][0];

    const appSel = el('select', { className: 'jh-wx-search' }, allChoices.map(([id, lbl]) => {
      const opt = el('option', { value: id, text: lbl });
      if (id === selectedAppId) opt.selected = true;
      return opt;
    }));
    appSel.addEventListener('change', () => {
      selectedAppId = appSel.value;
      notify();
    });

    const curOv = cfg.appOverrides[selectedAppId] || {};
    const ovLabel = el('input', { type: 'text', className: 'jh-wx-search', placeholder: '自定义 App 显示名（留空用原名）', value: curOv.label || '', maxlength: 14 });
    const ovIcon = el('input', { type: 'text', className: 'jh-wx-search', placeholder: '自定义图标符号（如 ★）', value: curOv.icon || '', maxlength: 6 });
    const ovUrl = el('input', { type: 'url', className: 'jh-wx-search', placeholder: '或粘贴图标图片链接', value: curOv.iconUrl && !curOv.iconUrl.startsWith('data:') ? curOv.iconUrl : '' });
    const ovBg = el('input', { type: 'color', className: 'jh-ts-color-input', value: toHexColor(curOv.bg, '#2563eb') });

    const iconFile = el('input', { type: 'file', accept: 'image/*', hidden: true });
    iconFile.addEventListener('change', async () => {
      const file = iconFile.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file, 192, 0.86);
        const nextOv = { ...cfg.appOverrides, [selectedAppId]: { ...curOv, iconUrl: dataUrl } };
        const res = savePhoneThemeConfig({ ...cfg, appOverrides: nextOv }, writeScope);
        if (!res.ok) return toast(res.error || '图标保存失败', 'error');
        toast('已替换该 App 图标图片', 'info');
        notify();
      } catch (err) {
        toast(err?.message || '处理图标失败', 'error');
      }
    });

    body.appendChild(
      el('div', { className: 'jh-ts-card' }, [
        appSel,
        ovLabel,
        el('div', { className: 'jh-wp-url-row' }, [
          ovIcon,
          el('label', { className: 'jh-ts-color-inline' }, [el('span', { text: '底色' }), ovBg]),
        ]),
        ovUrl,
        iconFile,
        el('div', { className: 'jh-row-actions' }, [
          el('button', { type: 'button', className: 'jh-btn jh-btn-xs', text: '本机上传图标', onClick: () => iconFile.click() }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '应用修改',
            onClick: () => {
              const entry = {
                ...(curOv.iconUrl?.startsWith('data:') && !ovUrl.value.trim() ? { iconUrl: curOv.iconUrl } : {}),
                ...(ovLabel.value.trim() ? { label: ovLabel.value.trim() } : {}),
                ...(ovIcon.value.trim() ? { icon: ovIcon.value.trim() } : {}),
                ...(ovUrl.value.trim() ? { iconUrl: ovUrl.value.trim() } : {}),
                bg: ovBg.value,
              };
              const res = savePhoneThemeConfig({ ...cfg, appOverrides: { ...cfg.appOverrides, [selectedAppId]: entry } }, writeScope);
              if (!res.ok) return toast(res.error || '保存失败', 'error');
              toast('已更新该 App 图标与名称', 'info');
              notify();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '还原',
            onClick: () => {
              const nextOv = { ...cfg.appOverrides };
              delete nextOv[selectedAppId];
              savePhoneThemeConfig({ ...cfg, appOverrides: nextOv }, writeScope);
              toast('已还原默认图标', 'info');
              notify();
            },
          }),
        ]),
      ]),
    );
  }

  function renderWindowTab(body, readScope, writeScope, notify) {
    const winCfg = loadPhoneWindowConfig();

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '电脑端：自由拖拽、缩放与边聊边玩' }));
    body.appendChild(
      el('div', { className: 'jh-ts-card' }, [
        el('div', { className: 'jh-wp-sub', text: '按住手机顶部栏可拖动到任意位置，拖动右下角手柄可调整大小。' }),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: '边聊边玩（背景穿透）' }),
          el('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs${winCfg.passThrough ? ' jh-btn-primary' : ''}`,
            text: winCfg.passThrough ? '已开启（悬浮可穿透）' : '专注模式（点外部收起）',
            onClick: () => {
              savePhoneWindowConfig({ ...winCfg, passThrough: !winCfg.passThrough });
              toast(!winCfg.passThrough ? '已开启悬浮穿透' : '已切回专注模式', 'info');
              notify();
            },
          }),
        ]),
        el('div', { className: 'jh-gp-pills' }, [
          [360, 720, '迷你 360'],
          [420, 820, '标准 420'],
          [500, 860, '大屏 500'],
          [580, 900, '宽屏 580'],
        ].map(([w, h, lbl]) =>
          el('button', {
            type: 'button',
            className: `jh-gp-pill${Math.abs(winCfg.width - w) < 25 ? ' is-active' : ''}`,
            text: lbl,
            onClick: () => {
              savePhoneWindowConfig({ ...winCfg, width: w, height: h });
              toast(`已调整窗口为 ${w}×${h}`, 'info');
              notify();
            },
          }),
        )),
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-ghost',
          text: '重置窗口位置并居中',
          onClick: () => {
            savePhoneWindowConfig({ ...getDefaultPhoneWindowConfig(), mobileMode: winCfg.mobileMode });
            toast('已恢复默认窗口位置与大小', 'info');
            notify();
          },
        }),
      ]),
    );

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '手机端形态（全屏 / 半屏 / 贴边球）' }));
    const pctRange = el('input', {
      type: 'range',
      min: '48',
      max: '92',
      step: '2',
      value: String(winCfg.sheetHeightPct),
    });
    pctRange.addEventListener('change', () => {
      savePhoneWindowConfig({ ...winCfg, sheetHeightPct: Number(pctRange.value) });
      notify();
    });

    body.appendChild(
      el('div', { className: 'jh-ts-card' }, [
        el('div', { className: 'jh-gp-pills' }, [
          ['full', '全屏沉浸'],
          ['sheet', '半屏抽屉'],
          ['pip', '贴边悬浮球'],
        ].map(([mode, lbl]) =>
          el('button', {
            type: 'button',
            className: `jh-gp-pill${winCfg.mobileMode === mode ? ' is-active' : ''}`,
            text: lbl,
            onClick: () => {
              savePhoneWindowConfig({ ...winCfg, mobileMode: mode });
              toast(`手机端已切为：${lbl}`, 'info');
              notify();
            },
          }),
        )),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: `半屏高度：${winCfg.sheetHeightPct}%` }),
          pctRange,
        ]),
      ]),
    );

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '主题参数导出 / 导入（不含私有图片）' }));
    const jsonArea = el('textarea', {
      className: 'jh-ts-json-area',
      rows: 4,
      placeholder: '点「生成导出码」复制样式参数 JSON，或粘贴他人主题 JSON 点「导入」。',
    });

    body.appendChild(
      el('div', { className: 'jh-ts-card' }, [
        jsonArea,
        el('div', { className: 'jh-row-actions' }, [
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '生成导出码',
            onClick: async () => {
              const txt = exportPhoneThemeBundle(readScope);
              jsonArea.value = txt;
              try {
                await navigator.clipboard?.writeText?.(txt);
                toast('已复制主题参数 JSON', 'info');
              } catch {
                toast('已生成主题参数 JSON', 'info');
              }
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '导入主题包',
            onClick: () => {
              const res = importPhoneThemeBundle(jsonArea.value, writeScope);
              if (!res.ok) return toast(res.error || '导入失败', 'error');
              toast('已导入并应用主题', 'info');
              notify();
            },
          }),
        ]),
      ]),
    );
  }

  return { render, setTab };
}
