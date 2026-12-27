/**
 * 金河宇宙 OS 7.5 · 小手机外观与主题工坊（纯 DOM 构建，零原始 HTML 注入，零原生弹窗）
 *
 * 整合四大能力：
 * 1. 主题配色：6 套精选预设 + 全自由取色（强调色/机身/边框/屏幕/文字/圆角）+ 保存为个人自定义主题库；
 * 2. 桌面壁纸：8 套内置实景/渐变壁纸 + 三档遮罩 + 本机相册压缩上传 + 图片 URL；
 * 3. 图标与文字：图标形状/风格/列数/大小/字号 + 顶部大卡开关 + 状态栏文案 + 任意单 App 改名/换图标/上传图标图/改底色；
 * 4. 窗口与分享：PC 自由尺寸/穿透模式/居中复位 + 手机酒馆三态（全屏/半屏可拉抽屉/贴边悬浮球）+ 主题包 JSON 导出导入。
 */

import { resolveCountySceneBackdrop } from '../core/county_scene_pool.js';
import {
  PHONE_WALLPAPER_DIMS,
  PHONE_WALLPAPER_PRESETS,
  loadPhoneWallpaperConfig,
  resolvePhoneWallpaperStyle,
  savePhoneWallpaperConfig,
} from '../core/phone_wallpaper.js';
import {
  DEFAULT_CUSTOMIZABLE_APPS,
  PHONE_ICON_SHAPES,
  PHONE_ICON_STYLES,
  PHONE_THEME_PRESETS,
  applyPresetToThemeConfig,
  exportPhoneThemeBundle,
  getDefaultPhoneThemeConfig,
  getDefaultPhoneWindowConfig,
  importPhoneThemeBundle,
  loadPhoneThemeConfig,
  loadPhoneWindowConfig,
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

export function createPhoneThemeStudio({ el, toast, onChanged } = {}) {
  let activeTab = 'theme'; // 'theme' | 'wallpaper' | 'icons' | 'window'
  let selectedAppId = 'chat';

  function setTab(tabId) {
    if (['theme', 'wallpaper', 'icons', 'window'].includes(tabId)) {
      activeTab = tabId;
    }
  }

  function render(model, rerender) {
    const notify = () => {
      onChanged?.();
      rerender?.();
    };
    const body = el('div', { className: 'jh-phone-body jh-ts-page', dataset: { phoneThemeStudio: '1' } });
    const tabs = [
      ['theme', '主题配色'],
      ['wallpaper', '桌面壁纸'],
      ['icons', '图标文字'],
      ['window', '窗口备份'],
    ];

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

    if (activeTab === 'theme') renderThemeTab(body, notify);
    else if (activeTab === 'wallpaper') renderWallpaperTab(body, notify);
    else if (activeTab === 'icons') renderIconsTab(body, model, notify);
    else renderWindowTab(body, notify);

    return body;
  }

  function renderThemeTab(body, notify) {
    const cfg = loadPhoneThemeConfig();

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '精选整机主题（一键切换）' }));
    const presetGrid = el('div', { className: 'jh-ts-preset-grid' });
    for (const p of PHONE_THEME_PRESETS) {
      presetGrid.appendChild(
        el('button', {
          type: 'button',
          className: `jh-ts-preset${cfg.presetId === p.id ? ' is-active' : ''}`,
          dataset: { themePreset: p.id },
          onClick: () => {
            savePhoneThemeConfig(applyPresetToThemeConfig(cfg, p.id));
            toast(`已切换主题：${p.name}`, 'info');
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
      body.appendChild(el('div', { className: 'jh-phone-section-title', text: '我保存的自定义主题' }));
      const myList = el('div', { className: 'jh-ts-custom-list' });
      for (const ct of cfg.customThemes) {
        myList.appendChild(
          el('div', { className: `jh-ts-custom-row${cfg.presetId === ct.id ? ' is-active' : ''}` }, [
            el('button', {
              type: 'button',
              className: 'jh-ts-custom-pick',
              onClick: () => {
                savePhoneThemeConfig(applyPresetToThemeConfig(cfg, ct.id));
                toast(`已应用自定义主题：${ct.name}`, 'info');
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
                savePhoneThemeConfig({ ...cfg, customThemes: cfg.customThemes.filter((x) => x.id !== ct.id) });
                toast(`已删除主题「${ct.name}」`, 'info');
                notify();
              },
            }),
          ]),
        );
      }
      body.appendChild(myList);
    }

    // 自由调色面板
    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '自定义调色与机身材质' }));
    const colorRow = (label, key, fallback) => {
      const inp = el('input', {
        type: 'color',
        className: 'jh-ts-color-input',
        value: toHexColor(cfg[key], fallback),
      });
      inp.addEventListener('change', () => {
        savePhoneThemeConfig({ ...cfg, presetId: 'custom', [key]: inp.value });
        notify();
      });
      return el('label', { className: 'jh-ts-color-cell' }, [
        el('span', { text: label }),
        inp,
      ]);
    };

    const colorGrid = el('div', { className: 'jh-ts-color-grid' }, [
      colorRow('主题强调色', 'accent', '#f5c66c'),
      colorRow('机身外框色', 'frameBg', '#121923'),
      colorRow('屏幕底色', 'screenBg', '#0d1822'),
      colorRow('主文字色', 'textColor', '#fff6e6'),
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

    const lightToggle = el('button', {
      type: 'button',
      className: `jh-btn jh-btn-xs${cfg.isLight ? ' jh-btn-primary' : ''}`,
      text: cfg.isLight ? '浅色外观（开）' : '深色外观（开）',
      onClick: () => {
        const nextLight = !cfg.isLight;
        savePhoneThemeConfig({
          ...cfg,
          presetId: 'custom',
          isLight: nextLight,
          screenBg: nextLight ? '#f7f8fa' : '#0d1822',
          frameBg: nextLight ? '#eceef3' : '#121923',
          textColor: nextLight ? '#111827' : '#fff6e6',
          dockBg: nextLight ? 'rgba(255,255,255,0.82)' : 'rgba(16,22,32,0.72)',
        });
        notify();
      },
    });

    const saveNameInput = el('input', {
      type: 'text',
      className: 'jh-wx-search',
      placeholder: '给这套配色起个名，如「金河粉金」',
      maxlength: 20,
    });

    body.appendChild(
      el('div', { className: 'jh-ts-card' }, [
        colorGrid,
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: `机身圆角：${cfg.frameRadius}px` }),
          radiusRange,
        ]),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: '明暗模式' }),
          lightToggle,
        ]),
        el('div', { className: 'jh-wp-url-row' }, [
          saveNameInput,
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '存为我的主题',
            onClick: () => {
              const res = saveAsCustomTheme(loadPhoneThemeConfig(), saveNameInput.value);
              if (!res.ok) return toast(res.error || '请输入名称', 'info');
              toast(`已保存自定义主题「${saveNameInput.value.trim()}」`, 'info');
              notify();
            },
          }),
        ]),
      ]),
    );
  }

  function renderWallpaperTab(body, notify) {
    const cfg = loadPhoneWallpaperConfig();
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
              savePhoneWallpaperConfig({ presetId: 'default', customUrl: '', dim: 'medium' });
              toast('已恢复默认壁纸', 'info');
              notify();
            },
          }),
        ]),
        el('div', { className: 'jh-wp-sub', text: '选一套实景/渐变壁纸，或上传本机照片、贴图床链接铺满桌面。' }),
      ]),
    );

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '精选壁纸' }));
    const grid = el('div', { className: 'jh-wp-grid' });
    for (const p of PHONE_WALLPAPER_PRESETS) {
      const thumbStyle = p.kind === 'scene'
        ? (() => {
            const u = resolveCountySceneBackdrop({ placeName: p.placeName });
            return u ? `background-image:url("${u}");background-size:cover;background-position:center;` : `background:${p.preview};`;
          })()
        : `background:${p.preview};`;
      grid.appendChild(
        el('button', {
          type: 'button',
          className: `jh-wp-tile${cfg.presetId === p.id ? ' is-active' : ''}`,
          dataset: { wpPreset: p.id },
          onClick: () => {
            savePhoneWallpaperConfig({ ...cfg, presetId: p.id });
            toast(`已更换壁纸：${p.name}`, 'info');
            notify();
          },
        }, [
          el('span', { className: 'jh-wp-thumb', style: thumbStyle }),
          el('span', { className: 'jh-wp-name', text: p.name }),
        ]),
      );
    }
    body.appendChild(grid);

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '护眼遮罩浓度' }));
    body.appendChild(
      el('div', { className: 'jh-gp-pills' }, PHONE_WALLPAPER_DIMS.map((d) =>
        el('button', {
          type: 'button',
          className: `jh-gp-pill${cfg.dim === d.id ? ' is-active' : ''}`,
          text: d.label,
          onClick: () => {
            savePhoneWallpaperConfig({ ...cfg, dim: d.id });
            notify();
          },
        }),
      )),
    );

    const fileInput = el('input', { type: 'file', accept: 'image/*', hidden: true });
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file, 900, 0.82);
        const res = savePhoneWallpaperConfig({ ...cfg, presetId: 'custom', customUrl: dataUrl });
        if (!res.ok) return toast(res.error || '壁纸保存失败', 'error');
        toast('已应用本机壁纸', 'info');
        notify();
      } catch (err) {
        toast(err?.message || '处理图片失败', 'error');
      }
    });

    const urlInput = el('input', {
      type: 'url',
      className: 'jh-wx-search',
      placeholder: '粘贴任意图片链接 https://...jpg / webp',
      value: cfg.customUrl && !cfg.customUrl.startsWith('data:') ? cfg.customUrl : '',
    });

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '自定义壁纸（本机选图 / 图片链接）' }));
    body.appendChild(
      el('div', { className: 'jh-wp-custom-box' }, [
        fileInput,
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-sm jh-btn-primary',
          text: '从本机相册选图当壁纸',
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
              savePhoneWallpaperConfig({ ...cfg, presetId: 'custom', customUrl: u });
              toast('已应用自定义链接壁纸', 'info');
              notify();
            },
          }),
        ]),
      ]),
    );
  }

  function renderIconsTab(body, model, notify) {
    const cfg = loadPhoneThemeConfig();

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '图标形状与视觉风格' }));
    body.appendChild(
      el('div', { className: 'jh-gp-pills' }, PHONE_ICON_SHAPES.map((s) =>
        el('button', {
          type: 'button',
          className: `jh-gp-pill${cfg.iconShape === s.id ? ' is-active' : ''}`,
          text: s.label,
          onClick: () => {
            savePhoneThemeConfig({ ...cfg, iconShape: s.id });
            notify();
          },
        }),
      )),
    );
    body.appendChild(
      el('div', { className: 'jh-gp-pills' }, PHONE_ICON_STYLES.map((s) =>
        el('button', {
          type: 'button',
          className: `jh-gp-pill${cfg.iconStyle === s.id ? ' is-active' : ''}`,
          text: s.label,
          onClick: () => {
            savePhoneThemeConfig({ ...cfg, iconStyle: s.id });
            notify();
          },
        }),
      )),
    );

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '桌面排版、图标大小与状态栏定制' }));
    const carrierInput = el('input', {
      type: 'text',
      className: 'jh-wx-search',
      placeholder: '状态栏运营商（留空默认 5G · 金河）',
      value: cfg.carrierText || '',
      maxlength: 24,
    });
    const brandInput = el('input', {
      type: 'text',
      className: 'jh-wx-search',
      placeholder: '左上设备名（留空默认 九号机 OS 7.5）',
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
              onClick: () => { savePhoneThemeConfig({ ...cfg, gridCols: cols }); notify(); },
            }),
          )),
        ]),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: '图标大小' }),
          el('div', { className: 'jh-gp-pills' }, [[0.86, '紧凑'], [1, '标准'], [1.14, '偏大'], [1.24, '超大']].map(([sc, lbl]) =>
            el('button', {
              type: 'button',
              className: `jh-gp-pill${Math.abs(cfg.iconScale - sc) < 0.04 ? ' is-active' : ''}`,
              text: lbl,
              onClick: () => { savePhoneThemeConfig({ ...cfg, iconScale: sc }); notify(); },
            }),
          )),
        ]),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: '桌面字号' }),
          el('div', { className: 'jh-gp-pills' }, [[0.9, '小'], [1, '标准'], [1.1, '大'], [1.18, '特大']].map(([sc, lbl]) =>
            el('button', {
              type: 'button',
              className: `jh-gp-pill${Math.abs(cfg.fontScale - sc) < 0.04 ? ' is-active' : ''}`,
              text: lbl,
              onClick: () => { savePhoneThemeConfig({ ...cfg, fontScale: sc }); notify(); },
            }),
          )),
        ]),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: '桌面顶部状态大卡片' }),
          el('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs${cfg.showHeroCard ? ' jh-btn-primary' : ''}`,
            text: cfg.showHeroCard ? '显示中（点此隐藏）' : '已隐藏（纯图标桌面）',
            onClick: () => { savePhoneThemeConfig({ ...cfg, showHeroCard: !cfg.showHeroCard }); notify(); },
          }),
        ]),
        carrierInput,
        brandInput,
        el('button', {
          type: 'button',
          className: 'jh-btn jh-btn-xs jh-btn-primary',
          text: '保存状态栏与设备名',
          onClick: () => {
            savePhoneThemeConfig({ ...cfg, carrierText: carrierInput.value.trim(), brandText: brandInput.value.trim() });
            toast('已保存自定义状态栏文案', 'info');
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
    const ovIcon = el('input', { type: 'text', className: 'jh-wx-search', placeholder: '自定义图标文字/符号（如 桃、★）', value: curOv.icon || '', maxlength: 6 });
    const ovUrl = el('input', { type: 'url', className: 'jh-wx-search', placeholder: '或粘贴自定义图标图片链接', value: curOv.iconUrl && !curOv.iconUrl.startsWith('data:') ? curOv.iconUrl : '' });
    const ovBg = el('input', { type: 'color', className: 'jh-ts-color-input', value: toHexColor(curOv.bg, '#2563eb') });

    const iconFile = el('input', { type: 'file', accept: 'image/*', hidden: true });
    iconFile.addEventListener('change', async () => {
      const file = iconFile.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file, 192, 0.86);
        const nextOv = { ...cfg.appOverrides, [selectedAppId]: { ...curOv, iconUrl: dataUrl } };
        const res = savePhoneThemeConfig({ ...cfg, appOverrides: nextOv });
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
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs',
            text: '本机上传图标',
            onClick: () => iconFile.click(),
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '应用此 App 修改',
            onClick: () => {
              const entry = {
                ...(curOv.iconUrl?.startsWith('data:') && !ovUrl.value.trim() ? { iconUrl: curOv.iconUrl } : {}),
                ...(ovLabel.value.trim() ? { label: ovLabel.value.trim() } : {}),
                ...(ovIcon.value.trim() ? { icon: ovIcon.value.trim() } : {}),
                ...(ovUrl.value.trim() ? { iconUrl: ovUrl.value.trim() } : {}),
                bg: ovBg.value,
              };
              const res = savePhoneThemeConfig({ ...cfg, appOverrides: { ...cfg.appOverrides, [selectedAppId]: entry } });
              if (!res.ok) return toast(res.error || '保存失败', 'error');
              toast('已更新该 App 图标与名称', 'info');
              notify();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '还原该图标',
            onClick: () => {
              const nextOv = { ...cfg.appOverrides };
              delete nextOv[selectedAppId];
              savePhoneThemeConfig({ ...cfg, appOverrides: nextOv });
              toast('已还原默认图标与名称', 'info');
              notify();
            },
          }),
        ]),
      ]),
    );
  }

  function renderWindowTab(body, notify) {
    const winCfg = loadPhoneWindowConfig();

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '电脑端：自由拖拽、缩放与边聊边玩' }));
    body.appendChild(
      el('div', { className: 'jh-ts-card' }, [
        el('div', { className: 'jh-wp-sub', text: '按住手机顶部栏可直接拖动到屏幕任意位置，拖动右下角手柄可自由调大小。' }),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: '边聊边玩（背景穿透）' }),
          el('button', {
            type: 'button',
            className: `jh-btn jh-btn-xs${winCfg.passThrough ? ' jh-btn-primary' : ''}`,
            text: winCfg.passThrough ? '已开启（可边看正文边玩手机）' : '专注模式（点外部收起）',
            onClick: () => {
              savePhoneWindowConfig({ ...winCfg, passThrough: !winCfg.passThrough });
              toast(!winCfg.passThrough ? '已开启悬浮穿透：现在可以直接操作外部聊天框' : '已切回专注遮罩模式', 'info');
              notify();
            },
          }),
        ]),
        el('div', { className: 'jh-gp-pills' }, [
          [360, 680, '迷你 360'],
          [440, 820, '标准 440'],
          [520, 860, '大屏 520'],
          [600, 900, '宽屏 600'],
        ].map(([w, h, lbl]) =>
          el('button', {
            type: 'button',
            className: `jh-gp-pill${Math.abs(winCfg.width - w) < 25 ? ' is-active' : ''}`,
            text: lbl,
            onClick: () => {
              savePhoneWindowConfig({ ...winCfg, width: w, height: h });
              toast(`已调整手机尺寸为 ${w}×${h}`, 'info');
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
            toast('已将小手机居中并恢复默认尺寸', 'info');
            notify();
          },
        }),
      ]),
    );

    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '手机酒馆端：触屏三态表现' }));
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
        el('div', { className: 'jh-wp-sub', text: '在手机竖屏上，不用费力拽边角：一键切换全屏、半屏可上下拉动抽屉（上方露出聊天正文），或缩成贴边悬浮球。' }),
        el('div', { className: 'jh-gp-pills' }, [
          ['full', '全屏沉浸'],
          ['sheet', '半屏浮窗（边看正文）'],
          ['pip', '缩成贴边悬浮球'],
        ].map(([mode, lbl]) =>
          el('button', {
            type: 'button',
            className: `jh-gp-pill${winCfg.mobileMode === mode ? ' is-active' : ''}`,
            text: lbl,
            onClick: () => {
              savePhoneWindowConfig({ ...winCfg, mobileMode: mode });
              toast(`手机端形态已切为：${lbl}`, 'info');
              notify();
            },
          }),
        )),
        el('div', { className: 'jh-ts-row-between' }, [
          el('span', { text: `半屏浮窗高度：${winCfg.sheetHeightPct}%` }),
          pctRange,
        ]),
      ]),
    );

    // 导出 / 导入整套主题包
    body.appendChild(el('div', { className: 'jh-phone-section-title', text: '自定义主题包导出 / 导入 / 恢复出厂' }));
    const jsonArea = el('textarea', {
      className: 'jh-ts-json-area',
      rows: 4,
      placeholder: '点「生成导出码」复制整套主题/壁纸/图标配置，或粘贴他人分享的 JSON 点「导入」。',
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
              const txt = exportPhoneThemeBundle();
              jsonArea.value = txt;
              try {
                await navigator.clipboard?.writeText?.(txt);
                toast('已生成并复制整套主题 JSON 到剪贴板', 'info');
              } catch {
                toast('已生成主题 JSON，可在输入框内全选复制', 'info');
              }
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-primary',
            text: '导入此主题包',
            onClick: () => {
              const res = importPhoneThemeBundle(jsonArea.value);
              if (!res.ok) return toast(res.error || '导入失败', 'error');
              toast('已成功导入并应用整套自定义主题', 'info');
              notify();
            },
          }),
          el('button', {
            type: 'button',
            className: 'jh-btn jh-btn-xs jh-btn-ghost',
            text: '恢复全部默认',
            onClick: () => {
              savePhoneThemeConfig(getDefaultPhoneThemeConfig());
              savePhoneWallpaperConfig({ presetId: 'default', customUrl: '', dim: 'medium' });
              savePhoneWindowConfig(getDefaultPhoneWindowConfig());
              toast('已恢复默认主题、壁纸、图标与窗口尺寸', 'info');
              notify();
            },
          }),
        ]),
      ]),
    );
  }

  return { render, setTab };
}
