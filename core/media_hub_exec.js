/**
 * 金河宇宙 OS · 双轨真实生图执行器（按需懒加载模块）
 * 从 core/media_hub.js 剥离，仅在触发实际生图请求时动态加载，避免首屏加载约 30 KiB 执行逻辑。
 */

import {
  MAX_GALLERY_DATA_URL_CHARS,
  MEDIA_CHANNELS,
  SAFE_IMAGE_RESPONSE_URL_RE,
  sanitizeImagePrompt,
  validateMediaBinary,
} from './media_hub.js';

const MEDIA_ERR_SECRET_RE = /(sk-[A-Za-z0-9_-]{6,}|AIza[0-9A-Za-z_-]{20,}|pst-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{20,}|Bearer\s+[A-Za-z0-9._-]+|[?&](?:sig|signature|token|key|api_key|auth)=[^&\s]+)/gi;

function extractImageUrlFromText(text) {
  const str = String(text || '').trim();
  if (!str) return '';
  const dataMatch = str.match(/data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+/i);
  if (dataMatch) return dataMatch[0];
  const mdMatch = str.match(/!\[[^\]]*\]\(([^)\s]+)\)/);
  if (mdMatch && SAFE_IMAGE_RESPONSE_URL_RE.test(mdMatch[1].trim())) return mdMatch[1].trim();
  const urlMatch = str.match(/(?:https?:\/\/|\/user\/images\/|\/img\/)[^\s"'<>)]+/i);
  if (urlMatch && SAFE_IMAGE_RESPONSE_URL_RE.test(urlMatch[0].trim())) return urlMatch[0].trim();
  return '';
}

// 人物面板只持久化一份轻量副本，发送前才做 NAI 画布适配，不裁脸、不拉伸。
async function prepareNaiReference(input) {
  if (typeof document === 'undefined' || typeof Image === 'undefined' || !/^data:image\//i.test(input)) {
    return input.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
  }
  const image = new Image();
  image.src = input;
  await image.decode();
  const aspect = image.naturalWidth / image.naturalHeight;
  const [width, height] = aspect < 0.82 ? [1024, 1536] : aspect > 1.22 ? [1536, 1024] : [1472, 1472];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const w = Math.round(image.naturalWidth * scale);
    const h = Math.round(image.naturalHeight * scale);
    ctx.drawImage(image, Math.floor((width - w) / 2), Math.floor((height - h) / 2), w, h);
    const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!png || !png.size) throw new Error('PNG');
    const encoded = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(png);
    });
    return encoded.split(',')[1];
  } finally {
    canvas.width = canvas.height = 0;
  }
}

/**
 * 双轨真实生图执行器：
 * - 轨 1（零配置）：直连酒馆自带 /sd 斜杠命令（executeSlashCommandsWithOptions / executeSlashCommands）
 * - 轨 2（独立密钥仓）：直连已配置的 OpenAI / NovelAI / ComfyUI / Chatu8 / Baibai 渠道
 */

export async function executeImageGeneration({
  track = 'auto', // 'auto' | 'st_sd' | 'channel'
  channel = '',
  prompt = '',
  negativePrompt = '',
  width = null,
  height = null,
  steps = 28,
  scale = 6,
  seed = null,
  referenceImageBase64 = '',
  referenceStrength = 0.6,
  referenceFidelity = 0.6,
  referenceType = 'character&style',
  config = null,
  vault = null,
  stContext = null,
  fetchImpl = null,
  signal = null,
  timeoutMs = 120000,
  onProgress = null,
} = {}) {
  // 专用于生图提示词的轻量清洗：保留 \n、{} 与 {{}} 权重语法及 NAI V4+ 多角色分行格式
  const cleanPrompt = sanitizeImagePrompt(prompt, 7500);
  if (!cleanPrompt) {
    return { ok: false, code: 'BAD_CODE', message: '生图提示词不能为空' };
  }
  const cleanNeg = sanitizeImagePrompt(negativePrompt, 2000);

  const hasSlashFn =
    typeof stContext?.executeSlashCommandsWithOptions === 'function' ||
    typeof stContext?.executeSlashCommands === 'function' ||
    typeof globalThis.executeSlashCommandsWithOptions === 'function' ||
    typeof globalThis.executeSlashCommands === 'function';

  const isChannelReady = (cid) => {
    const c = config?.channels?.[cid];
    if (!c) return false;
    if (cid === 'comfy') return Boolean(c.comfyWorkflow || (c.base && c.useStProxy === false));
    return Boolean(c.base);
  };
  // 自动选择可用自定义渠道
  const pickConfiguredChannel = () => {
    if (channel && MEDIA_CHANNELS.includes(channel)) {
      return channel;
    }
    for (const cid of MEDIA_CHANNELS) {
      if (isChannelReady(cid)) return cid;
    }
    return '';
  };

  const chosenChannel = pickConfiguredChannel();
  const hasReference = Boolean(referenceImageBase64);
  const unsupportedRef = { ok: false, code: 'REFERENCE_UNSUPPORTED',
    message: '该渠道不能传人物参考图，未发起生图。请切到支持参考图的直连渠道，或先解除参考图。' };
  const useStSd = track === 'st_sd' || (track === 'auto' && (!chosenChannel || !config?.enabled));

  // 轨 1：零配置直连酒馆自带 /sd
  if (hasReference && (useStSd || (channel && chosenChannel !== channel))) return unsupportedRef;
  if (useStSd) {
    if (!hasSlashFn) {
      if (track === 'auto' && chosenChannel) {
        // 自动降级到轨 2
      } else {
        return {
          ok: false,
          code: 'HOST_API_UNAVAILABLE',
          message: '当前环境未暴露酒馆 /sd 斜杠命令，请先在酒馆启用生图扩展或在下方配置独立渠道',
        };
      }
    } else {
      const slashSafePrompt = cleanPrompt.replace(/[\r\n|]+/g, ' ').replace(/^\//, '').trim();
      const cmd = `/sd quiet=true ${slashSafePrompt}`;
      try {
        let rawRes = null;
        if (typeof stContext?.executeSlashCommandsWithOptions === 'function') {
          rawRes = await stContext.executeSlashCommandsWithOptions(cmd, { handleExecutionErrors: false });
        } else if (typeof stContext?.executeSlashCommands === 'function') {
          rawRes = await stContext.executeSlashCommands(cmd);
        } else if (typeof globalThis.executeSlashCommandsWithOptions === 'function') {
          rawRes = await globalThis.executeSlashCommandsWithOptions(cmd, { handleExecutionErrors: false });
        } else {
          rawRes = await globalThis.executeSlashCommands(cmd);
        }
        const pipeVal = typeof rawRes === 'string' ? rawRes : String(rawRes?.pipe || rawRes?.result || '');
        const imageUrl = extractImageUrlFromText(pipeVal);
        if (!imageUrl || !SAFE_IMAGE_RESPONSE_URL_RE.test(imageUrl.trim())) {
          return {
            ok: false,
            code: imageUrl ? 'UNSAFE_IMAGE_URL' : 'SD_EMPTY_IMAGE',
            message: imageUrl ? '酒馆 /sd 返回的图片地址协议不安全，已拦截' : '酒馆 /sd 未返回有效图片地址，已保留原有图片',
            pipeText: pipeVal.slice(0, 240),
          };
        }
        return {
          ok: true,
          track: 'st_sd',
          channel: 'st_sd',
          imageUrl,
          pipeText: pipeVal.slice(0, 240),
          prompt: cleanPrompt,
          negativePrompt: cleanNeg,
          width: Number(width) > 0 ? Number(width) : 832,
          height: Number(height) > 0 ? Number(height) : 1216,
        };
      } catch (err) {
        return {
          ok: false,
          code: 'SD_EXEC_FAILED',
          message: `酒馆 /sd 生图执行失败：${err?.message || '未知错误'}`,
        };
      }
    }
  }

  // 轨 2：独立密钥仓直连多渠道真实请求
  const targetChannel = chosenChannel || (MEDIA_CHANNELS.includes(channel) ? channel : '');
  if (targetChannel === 'comfy' && !config?.channels?.comfy?.comfyWorkflow && (!config?.channels?.comfy?.base || config.channels.comfy.useStProxy !== false)) {
    return {ok:false,code:'MISSING_COMFY_WORKFLOW',message:'请点击「读取酒馆配置」或导入 ComfyUI API 工作流。'};
  }
  if (!targetChannel || !isChannelReady(targetChannel)) {
    return {
      ok: false,
      code: 'CHANNEL_NOT_CONFIGURED',
      message: '尚未配置有效的生图渠道接口地址（请在底部「高级生图渠道」中填写 Base URL）',
    };
  }

  const chCfg = config.channels[targetChannel];
  const apiKey = vault ? vault.getChannelKey(targetChannel) : '';
  const doFetch = fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
  if (!doFetch) {
    return { ok: false, code: 'FETCH_UNAVAILABLE', message: '当前运行环境不支持 fetch 网络请求' };
  }

  const base = String(chCfg.base || '').replace(/\/+$/, '');
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const mergePromptParts = (...parts) => {
    const out = [];
    for (const p of parts) {
      const s = String(p || '').trim().replace(/^,+|,+$/g, '').trim();
      if (!s) continue;
      if (!out.some((prev) => prev.toLowerCase() === s.toLowerCase())) out.push(s);
    }
    return out.join(', ');
  };
  const finalPrompt = mergePromptParts(chCfg.artistPrompt, chCfg.positivePrompt, cleanPrompt);
  const finalNeg = mergePromptParts(chCfg.negativePrompt, cleanNeg);
  const effWidth = Number(width) > 0 ? Number(width) : (chCfg.width || 832);
  const effHeight = Number(height) > 0 ? Number(height) : (chCfg.height || 1216);
  const effSteps = Number(chCfg.steps) || Number(steps) || 28;
  const effScale = Number(chCfg.scale) || Number(scale) || (targetChannel === 'novel' ? 5.5 : 6);
  const parsedSeed = seed === null || seed === undefined || seed === '' ? -1 : Number(seed);
  const effSeed = Number.isInteger(parsedSeed) && parsedSeed >= 0
    ? parsedSeed
    : Math.floor(Math.random() * 2147483647);
  let effModel = chCfg.model || '';
  const mapOpenAiImageSize = (modelName, w, h) => {
    const m = String(modelName || '').toLowerCase();
    if (/^dall-e-2$/.test(m)) return '1024x1024';
    if (/^dall-e-3$/.test(m)) return w === h ? '1024x1024' : w > h ? '1792x1024' : '1024x1792';
    return w === h ? '1024x1024' : w > h ? '1536x1024' : '1024x1536';
  };

  let directJob = null;
  let endpoint = base;
  let bodyPayload = {};
  let isWaveSpeed = false;
  let editForm = null;
  if (hasReference && !['novel', 'openai'].includes(targetChannel)) return unsupportedRef;

  if (targetChannel === 'openai') {
    if (/wavespeed/i.test(base) || /wavespeed[-_]?ai\//i.test(chCfg.model || '')) {
      if (hasReference) return unsupportedRef;
      isWaveSpeed = true;
      const wsModel = String(chCfg.model || '').replace(/^\/+/, '');
      if (!/^[a-z0-9_-]+(?:\/[a-z0-9_.-]+)+$/i.test(wsModel)) {
        return { ok: false, code: 'BAD_WAVESPEED_MODEL', message: '请填写合法的 WaveSpeed 模型路径（如 wavespeed-ai/flux-dev）' };
      }
      effModel = wsModel;
      endpoint = `${base.replace(/\/api\/v3\/?.*$/i, '').replace(/\/+$/, '')}/api/v3/${wsModel}`;
      bodyPayload = {
        prompt: finalPrompt,
        negative_prompt: finalNeg,
        size: `${effWidth}*${effHeight}`,
        seed: effSeed,
        enable_base64_output: true,
      };
    } else if (chCfg.method === 'chat') {
      effModel = chCfg.model || 'gpt-image-1';
      endpoint = /\/chat\/completions$/i.test(base) ? base : `${base}/chat/completions`;
      bodyPayload = {
        model: effModel,
        messages: [{ role: 'user', content: hasReference ? [
          { type: 'text', text: 'Use the reference for character identity and facial features. ' + finalPrompt },
          { type: 'image_url', image_url: { url: referenceImageBase64 } },
        ] : finalPrompt }],
      };
    } else if (hasReference) {
      if (/^dall-e/i.test(chCfg.model || '')) return unsupportedRef;
      const ref = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i.exec(referenceImageBase64);
      if (!ref) return { ok: false, code: 'BAD_REFERENCE', message: '参考图格式无效，请重新选择图片' };
      effModel = chCfg.model || 'gpt-image-1';
      endpoint = base.replace(/\/images\/(?:generations|edits)\/?$/i, '').replace(/\/$/, '') + '/images/edits';
      delete headers['Content-Type'];
      editForm = new FormData();
      editForm.append('model', effModel);
      editForm.append('prompt', 'Keep the identity and facial features of the reference person. ' + finalPrompt);
      editForm.append('size', mapOpenAiImageSize(effModel, effWidth, effHeight));
      const bytes = Uint8Array.from(atob(ref[2]), c => c.charCodeAt(0));
      editForm.append('image', new Blob([bytes], { type: ref[1] }), 'reference.' + ref[1].split('/')[1]);
    } else {
      effModel = chCfg.model || 'dall-e-3';
      endpoint = /\/images\/generations$/i.test(base) ? base : `${base}/images/generations`;
      bodyPayload = {
        model: effModel,
        prompt: finalPrompt,
        n: 1,
        size: mapOpenAiImageSize(effModel, effWidth, effHeight),
      };
    }
  } else if (targetChannel === 'novel') {
    endpoint = /\/generate-image$/i.test(base) ? base : `${base}/ai/generate-image`;
    const naiModel = chCfg.model || 'nai-diffusion-4-5-full';
    effModel = naiModel;
    const isV4 = /^nai-diffusion-[45]/i.test(naiModel);
    const parseNaiCenter = (val) => {
      const m = /^([A-E])([1-5])$/i.exec(String(val || '').trim());
      return m ? { x: (2 * (m[1].toUpperCase().charCodeAt(0) - 65) + 1) / 10, y: (2 * Number(m[2]) - 1) / 10 } : { x: 0.5, y: 0.5 };
    };
    const parseNaiCharacters = (rawPrompt) => {
      const discovered = [
        ...String(rawPrompt || '').matchAll(
          /(?:^|\n)\s*Character\s+\d+\s+Prompt\s*[:：]\s*([^|\r\n]+)(?:\|[ \t]*centers\s*:\s*([A-E][1-5]))?/gi,
        ),
      ].map((m) => ({ prompt: m[1].trim(), center: m[2] || '' }));
      return discovered
        .slice(0, 6)
        .map((item) => ({ char_caption: item.prompt.slice(0, 1200), centers: [parseNaiCenter(item.center)] }))
        .filter((item) => item.char_caption);
    };
    const characters = isV4 ? parseNaiCharacters(finalPrompt) : [];
    const sceneCaption = characters.length
      ? finalPrompt
          .replace(/\n\s*Character\s+\d+\s+Prompt[\s\S]*/i, '')
          .replace(/^Scene Composition\s*[:：]\s*/i, '')
          .trim() || finalPrompt
      : finalPrompt;
    const naiParams = {
      params_version: 3,
      width: effWidth,
      height: effHeight,
      steps: effSteps,
      scale: effScale,
      seed: effSeed,
      sampler: chCfg.sampler || 'k_euler_ancestral',
      noise_schedule: chCfg.noiseSchedule || 'karras',
      sm: isV4 ? false : Boolean(chCfg.sm),
      sm_dyn: isV4 ? false : Boolean(chCfg.smDyn),
      cfg_rescale: Number(chCfg.cfgRescale) || 0,
      dynamic_thresholding: Boolean(chCfg.dynamicThresholding),
      ucPreset: Number.isInteger(chCfg.ucPreset) ? chCfg.ucPreset : 0,
      qualityToggle: chCfg.qualityToggle !== false,
      n_samples: 1,
      legacy: false,
      legacy_v3_extend: false,
      negative_prompt: finalNeg,
    };
    if (isV4) {
      naiParams.v4_prompt = {
        caption: { base_caption: sceneCaption, char_captions: characters },
        use_coords: characters.length > 0,
        use_order: true,
      };
      naiParams.v4_negative_prompt = {
        caption: {
          base_caption: finalNeg,
          char_captions: characters.map((item) => ({ ...item, char_caption: '' })),
        },
      };
      if (characters.length > 0) {
        naiParams.characterPrompts = characters.map((item) => ({
          prompt: item.char_caption,
          uc: '',
          center: item.centers[0],
        }));
      }
    }
    if (hasReference) {
      const v5 = /^nai-diffusion-5(?:-|$)/i.test(naiModel);
      if (!v5 && !/^nai-diffusion-4-5(?:-|$)/i.test(naiModel)) {
        return { ok: false, code: 'NAI_REFERENCE_MODEL',
          message: '此模型不支持精准参考。请选择 NAI V4.5 或 V5，或解除参考图。未发起生图。' };
      }
      let image;
      try { image = await prepareNaiReference(String(referenceImageBase64)); } catch { /* 下方统一提示 */ }
      if (!image) return { ok: false, code: 'BAD_REFERENCE', message: '无法转换参考图，请重新选图。未发起生图。' };
      const strength = Math.min(v5 ? 5 : 1, Math.max(0, Number(referenceStrength) || 0));
      const fidelity = Math.min(1, Math.max(0, Number(referenceFidelity) || 0));
      naiParams.director_reference_images = [image];
      naiParams.director_reference_descriptions = [
        { caption: { base_caption: String(referenceType || 'character'), char_captions: [] }, legacy_uc: false },
      ];
      naiParams.director_reference_information_extracted = [1];
      naiParams.director_reference_strength_values = [strength];
      naiParams.director_reference_secondary_strength_values = [v5 ? 0 : Math.round((1 - fidelity) * 100) / 100];
    }
    bodyPayload = {
      input: sceneCaption,
      model: naiModel,
      action: 'generate',
      parameters: naiParams,
    };
  } else if (targetChannel === 'comfy' && chCfg.comfyWorkflow) {
    try {
      const adapter = await import('./comfy_workflow.js');
      ({endpoint,bodyPayload,directJob,effModel} = adapter.prepareComfy({
        base,chCfg,stContext,headers,finalPrompt,finalNeg,effWidth,effHeight,effSteps,effScale,effSeed
      }));
    } catch (err) {
      return {ok:false,code:err.code || 'BAD_COMFY_WORKFLOW',message:err.message};
    }
  } else {
    // comfy(直连) / chatu8 / baibai 通用 JSON 生图接口
    bodyPayload = {
      model: chCfg.model || undefined,
      prompt: finalPrompt,
      negative_prompt: finalNeg,
      width: effWidth,
      height: effHeight,
      steps: effSteps,
      cfg_scale: effScale,
      seed: effSeed,
    };
  }

  const extractImageFromZipBytes = async (zipBytes) => {
    if (zipBytes.length < 30 || zipBytes[0] !== 0x50 || zipBytes[1] !== 0x4b || zipBytes[2] !== 0x03 || zipBytes[3] !== 0x04) {
      return null;
    }
    const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
    const method = view.getUint16(8, true);
    let compSize = view.getUint32(18, true);
    const nameLen = view.getUint16(26, true);
    const extraLen = view.getUint16(28, true);
    const dataStart = 30 + nameLen + extraLen;
    if (dataStart >= zipBytes.length) return null;
    if (compSize === 0) {
      // 流式 ZIP（Data Descriptor）从 Central Directory 读真实压缩长度，兜底查找 PK\x01\x02 / PK\x07\x08
      for (let i = zipBytes.length - 22; i >= Math.max(0, zipBytes.length - 65558); i -= 1) {
        if (zipBytes[i] === 0x50 && zipBytes[i + 1] === 0x4b && zipBytes[i + 2] === 0x05 && zipBytes[i + 3] === 0x06) {
          const cdOffset = view.getUint32(i + 16, true);
          if (cdOffset + 46 <= zipBytes.length && zipBytes[cdOffset] === 0x50 && zipBytes[cdOffset + 1] === 0x4b && zipBytes[cdOffset + 2] === 0x01 && zipBytes[cdOffset + 3] === 0x02) {
            compSize = view.getUint32(cdOffset + 20, true);
          }
          break;
        }
      }
      if (compSize === 0) {
        for (let i = dataStart; i <= zipBytes.length - 4; i += 1) {
          if (zipBytes[i] === 0x50 && zipBytes[i + 1] === 0x4b && ((zipBytes[i + 2] === 0x07 && zipBytes[i + 3] === 0x08) || (zipBytes[i + 2] === 0x01 && zipBytes[i + 3] === 0x02))) {
            compSize = i - dataStart;
            break;
          }
        }
      }
    }
    const sliceEnd = compSize > 0 && dataStart + compSize <= zipBytes.length ? dataStart + compSize : zipBytes.length;
    const payload = zipBytes.subarray(dataStart, sliceEnd);
    if (method === 0) return payload;
    if (method === 8 && typeof DecompressionStream === 'function') {
      const MAX_DECOMPRESSED_ZIP_BYTES = 32 * 1024 * 1024;
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      const reader = ds.readable.getReader();
      const writeTask = (async () => {
        try {
          await writer.write(payload);
          await writer.close();
        } catch {
          // 忽略 reader 提前取消引发的写端异常
        }
      })();
      const chunks = [];
      let total = 0;
      let overflow = false;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) {
            total += value.length;
            if (total > MAX_DECOMPRESSED_ZIP_BYTES) {
              overflow = true;
              await reader.cancel().catch(() => {});
              break;
            }
            chunks.push(value);
          }
        }
      } catch {
        await writeTask.catch(() => {});
        return null;
      }
      await writeTask.catch(() => {});
      if (overflow) return null;
      const merged = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) {
        merged.set(c, off);
        off += c.length;
      }
      return merged;
    }
    return null;
  };

  const encodeBinaryImage = (bytes, declaredMime) => {
    const check = validateMediaBinary({ bytes, declaredMime });
    if (!check.ok) {
      return {
        ok: false,
        code: check.code,
        message: `生图渠道 ${targetChannel} 返回的图片数据无效：${check.message}`,
      };
    }
    let b64;
    if (typeof btoa === 'function') {
      const parts = [];
      const CHUNK = 8192;
      for (let i = 0; i < bytes.length; i += CHUNK) {
        parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK)));
      }
      b64 = btoa(parts.join(''));
    } else {
      b64 = Buffer.from(bytes).toString('base64');
    }
    return {
      ok: true,
      track: 'channel',
      channel: targetChannel,
      model: effModel,
      imageUrl: `data:${check.mime};base64,${b64}`,
      prompt: finalPrompt,
      negativePrompt: finalNeg,
      width: check.width || effWidth,
      height: check.height || effHeight,
      steps: effSteps,
      cfgScale: effScale,
      seed: effSeed,
    };
  };

  const trimmedEndpoint = String(endpoint || '').trim();
  if (!/^(?:https?:\/\/|\/(?!\/))/i.test(trimmedEndpoint)) {
    return {
      ok: false,
      code: 'INVALID_ENDPOINT_PROTOCOL',
      message: `生图渠道 ${targetChannel} 地址协议不受支持，仅允许 http(s):// 或同源相对路径`,
    };
  }

  const reqController = typeof AbortController === 'function' ? new AbortController() : null;
  let abortedByUser = Boolean(signal?.aborted);
  let timedOut = false;
  const onExternalAbort = () => {
    abortedByUser = true;
    try { reqController?.abort(); } catch {}
  };
  if (signal && typeof signal.addEventListener === 'function') {
    if (signal.aborted) onExternalAbort();
    else signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const effectiveTimeout = Math.max(5000, Math.min(300000, Number(timeoutMs) || 120000));
  const reqTimer = reqController
    ? setTimeout(() => {
        timedOut = true;
        try { reqController.abort(); } catch {}
      }, effectiveTimeout)
    : null;

  try {
    if (abortedByUser) {
      return { ok: false, code: 'ABORTED', message: `生图渠道 ${targetChannel} 请求已取消` };
    }
    onProgress?.(directJob ? '正在提交至 ComfyUI' : '已提交请求，等待生图服务返回');
    const resp = directJob ? await directJob({headers,fetchImpl:doFetch,signal:reqController?.signal,progress:onProgress}) : await doFetch(trimmedEndpoint, {
      method: 'POST',
      headers,
      body: editForm || JSON.stringify(bodyPayload),
      signal: reqController ? reqController.signal : undefined,
    });
    if (!resp || !resp.ok) {
      let detail = '';
      try {
        if (resp && typeof resp.text === 'function') {
          const errRaw = (await resp.text()).trim();
          if (errRaw && !/^\s*(?:<!doctype\s+html|<html\b)/i.test(errRaw)) {
            try {
              const errJson = JSON.parse(errRaw);
              detail = String(
                errJson?.error?.message ||
                  errJson?.message ||
                  errJson?.detail ||
                  (typeof errJson?.error === 'string' ? errJson.error : '') ||
                  '',
              ).trim();
            } catch {
              detail = errRaw;
            }
          }
        }
      } catch {}
      const safeDetail = detail
        .replace(MEDIA_ERR_SECRET_RE, '***')
        .replace(/\s+/g, ' ')
        .slice(0, 240);
      return {
        ok: false,
        code: 'UPSTREAM_ERROR',
        message: targetChannel==='comfy'
          ? `ComfyUI 生成失败（HTTP ${resp?.status ?? '未知'}）。请先检查连接和模型，再核对工作流节点与输出。${safeDetail}`
          : `生图渠道 ${targetChannel} 返回异常（HTTP ${resp?.status ?? 'unknown'}）${safeDetail ? `：${safeDetail}` : ''}`,
      };
    }
    onProgress?.('正在校验图片');
    const contentType = String(resp.headers?.get?.('content-type') || '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
      return {
        ok: false,
        code: 'UPSTREAM_HTML_ERROR',
        message: `生图渠道 ${targetChannel} 返回了网页错误页（HTML），未生成图片`,
      };
    }
    if (contentType.startsWith('image/')) {
      const buf = await resp.arrayBuffer();
      return encodeBinaryImage(new Uint8Array(buf), contentType.split(';')[0]);
    }
    if (contentType.includes('zip') || contentType.includes('octet-stream')) {
      const buf = await resp.arrayBuffer();
      const rawBytes = new Uint8Array(buf);
      const pngBytes = (await extractImageFromZipBytes(rawBytes)) || rawBytes;
      // 传空 declaredMime 交由二进制魔数头识别真实格式（PNG/JPEG/WebP），避免误拒非 PNG
      return encodeBinaryImage(pngBytes, '');
    }
    let json = null;
    if (typeof resp.text === 'function') {
      const rawText = await resp.text();
      if (/^\s*(?:<!doctype\s+html|<html\b)/i.test(rawText)) {
        return {
          ok: false,
          code: 'UPSTREAM_HTML_ERROR',
          message: `生图渠道 ${targetChannel} 返回了网页错误页（HTML），未生成图片`,
        };
      }
      try {
        json = JSON.parse(rawText);
      } catch {
        return {
          ok: false,
          code: 'UPSTREAM_INVALID_RESPONSE',
          message: `生图渠道 ${targetChannel} 返回了非 JSON 响应，解析失败`,
        };
      }
    } else {
      json = await resp.json();
    }
    if (targetChannel === 'comfy' && typeof json?.data === 'string') {
      const {decodeComfy} = await import('./comfy_workflow.js');
      return decodeComfy(json,encodeBinaryImage,MAX_GALLERY_DATA_URL_CHARS);
    }
    let imageUrl = '';
    if (isWaveSpeed) {
      let wsData = json?.data || json;
      const pollBase = base.replace(/\/api\/v3\/?.*$/i, '').replace(/\/+$/, '');
      if (!wsData?.outputs?.length && /^[\w-]+$/.test(String(wsData?.id || ''))) {
        const pollUrl = `${pollBase}/api/v3/predictions/${wsData.id}/result`;
        const pollHeaders = apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
        for (let attempt = 0; attempt < 45; attempt += 1) {
          if (abortedByUser || timedOut || reqController?.signal?.aborted) break;
          await new Promise((r) => setTimeout(r, 1500));
          if (abortedByUser || timedOut || reqController?.signal?.aborted) break;
          const pResp = await doFetch(pollUrl, {
            method: 'GET',
            headers: pollHeaders,
            signal: reqController ? reqController.signal : undefined,
          });
          if (!pResp.ok) break;
          const pJson = await pResp.json();
          wsData = pJson?.data || pJson;
          if (wsData?.outputs?.length) break;
          if (/failed|canceled/i.test(String(wsData?.status || ''))) {
            return { ok: false, code: 'WAVESPEED_FAILED', message: 'WaveSpeed 生成失败或已取消' };
          }
        }
      }
      const firstOut = Array.isArray(wsData?.outputs) ? String(wsData.outputs[0] || '') : '';
      if (firstOut) {
        imageUrl = firstOut.startsWith('data:') || firstOut.startsWith('http') || firstOut.startsWith('/')
          ? firstOut
          : `data:image/png;base64,${firstOut}`;
      }
    }
    if (!imageUrl && json?.data?.[0]?.b64_json) {
      imageUrl = `data:image/png;base64,${json.data[0].b64_json}`;
    } else if (!imageUrl && json?.data?.[0]?.url) {
      imageUrl = String(json.data[0].url);
    } else if (!imageUrl && (json?.url || json?.image_url)) {
      imageUrl = String(json.url || json.image_url);
    } else if (!imageUrl && json?.image) {
      const rawImg = String(json.image);
      imageUrl = rawImg.startsWith('data:') || rawImg.startsWith('http') || rawImg.startsWith('/')
        ? rawImg
        : `data:image/png;base64,${rawImg}`;
    } else if (!imageUrl && Array.isArray(json?.images) && json.images[0]) {
      const first = String(json.images[0]);
      imageUrl = first.startsWith('data:') || first.startsWith('http') || first.startsWith('/')
        ? first
        : `data:image/png;base64,${first}`;
    } else if (!imageUrl && json?.choices?.[0]?.message) {
      const msg = json.choices[0].message;
      const image = msg.images?.[0] || (Array.isArray(msg.content) && msg.content.find(x => x?.image_url));
      imageUrl = image?.image_url?.url || image?.image_url || extractImageUrlFromText(msg.content);
      if (typeof imageUrl !== 'string') imageUrl = '';

    }

    if (!imageUrl || !SAFE_IMAGE_RESPONSE_URL_RE.test(imageUrl.trim())) {
      return {
        ok: false,
        code: imageUrl ? 'UNSAFE_IMAGE_URL' : 'EMPTY_IMAGE_RESPONSE',
        message: imageUrl
          ? `渠道 ${targetChannel} 返回的图片地址协议不安全，已拦截`
          : `渠道 ${targetChannel} 请求成功但未解析到图片地址`,
      };
    }

    return {
      ok: true,
      track: 'channel',
      channel: targetChannel,
      model: effModel,
      imageUrl,
      prompt: cleanPrompt,
      negativePrompt: cleanNeg,
      width: effWidth,
      height: effHeight,
      steps: effSteps,
      cfgScale: effScale,
      seed: effSeed,
    };
  } catch (err) {
    if (abortedByUser) {
      return { ok: false, code: 'ABORTED', message: `生图渠道 ${targetChannel} 请求已取消` };
    }
    if (timedOut) {
      return { ok: false, code: 'TIMEOUT', message: `生图渠道 ${targetChannel} 请求超时` };
    }
    if (directJob && err?.code?.startsWith?.('COMFY_')) return {ok:false,code:err.code,message:err.message};
    if (directJob) return {ok:false,code:'NETWORK_ERROR',message:'直连 ComfyUI 失败，请核对地址和浏览器跨域限制，或勾选酒馆代理。'};
    const safeMsg = String(err?.message || '网络异常').replace(MEDIA_ERR_SECRET_RE, '[REDACTED]');
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: `连接生图渠道 ${targetChannel} 失败：${safeMsg}`,
    };
  } finally {
    if (reqTimer) clearTimeout(reqTimer);
    if (signal && typeof signal.removeEventListener === 'function') {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}
