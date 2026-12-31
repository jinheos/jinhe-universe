import { normalizeMediaHubConfig, adoptLegacyCountyConfig, extractCardSubjects, MAX_GALLERY_DATA_URL_CHARS, normalizePortraitGalleryItem, MAX_GALLERY_INLINE_DATA_URL_CHARS, DEFAULT_CARD_STYLES, MEDIA_CHANNELS, buildStudioPrompt } from '../core/media_hub.js';
import { aggregateEnabledPacks } from '../core/pack_workshop.js';
import { sha256Hex } from '../core/protocol_v1.js';
import { DEFAULT_BRANCH_KEY } from '../core/store.js';
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from '../core/luanhong_gate.js';
import { captureChatScope } from '../core/chat_scope.js';
import { beginAiActivity } from '../core/ai_activity.js';

export function createService({ errResp, mediaPackRegistry, autoLoadedMediaPackUrls, saveMediaPackUrl, okResp, getSessionContext, BUILTIN_CARD_MEDIA_PACKS, readSavedMediaPackUrls, api, store, mediaSecretVault, syncDailyBudgetFromSettings, scribeAssistants, getSTContext, generateScheduledImage }) {
  return {
    async registerPack(manifestOrUrl, { baseUrl = '', requestId = null } = {}) {
        try {
          let raw = manifestOrUrl;
          let inferredBase = baseUrl;
          if (typeof manifestOrUrl === 'string') {
            const url = manifestOrUrl.trim();
            if (!url) return errResp(requestId, 'MEDIA_PACK_URL_EMPTY', '图包索引地址为空');
            if (!/^(?:https?:\/\/|\/(?!\/))/i.test(url)) {
              return errResp(requestId, 'MEDIA_PACK_UNSAFE_URL', '图包索引地址仅允许 http(s):// 或同源相对路径');
            }
            const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch {} }, 10000) : null;
            let res;
            try {
              res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
            } finally {
              if (timer) clearTimeout(timer);
            }
            if (!res.ok) return errResp(requestId, 'MEDIA_PACK_FETCH_FAILED', `加载图包索引失败 (${res.status})`);
            const text = typeof res.text === 'function' ? await res.text() : JSON.stringify(await res.json());
            if (text.length > 4 * 1024 * 1024) {
              return errResp(requestId, 'MEDIA_PACK_TOO_LARGE', '图包索引体积超过 4 MiB 上限');
            }
            raw = JSON.parse(text);
            if (!inferredBase && url.includes('/')) {
              inferredBase = url.slice(0, url.lastIndexOf('/'));
            }
          }
          const pack = mediaPackRegistry.register(raw, { baseUrl: inferredBase });
          if (pack.packId === 'nightmarket_v1') {
            mediaPackRegistry.unregister('nightmarket_builtin_v1');
          }
          if (typeof manifestOrUrl === 'string') {
            const trimmed = manifestOrUrl.trim();
            if (trimmed) {
              autoLoadedMediaPackUrls.add(trimmed);
              saveMediaPackUrl(trimmed);
            }
          }
          return okResp(requestId, {
            packId: pack.packId,
            cardId: pack.cardId,
            title: pack.title,
            baseUrl: pack.baseUrl,
            counts: pack.counts,
          });
        } catch (err) {
          return errResp(requestId, 'MEDIA_PACK_REGISTER_FAILED', err?.message || '图包注册失败');
        }
      },
    async ensureCardPacks({ cardId = '', requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = String(cardId || ctx?.cardId || '').trim();
        const builtin = BUILTIN_CARD_MEDIA_PACKS[cid] || [];
        const saved = readSavedMediaPackUrls();
        const urls = [...new Set([...builtin, ...saved])];
        const pending = [];
        for (const u of urls) {
          if (!u || autoLoadedMediaPackUrls.has(u)) continue;
          autoLoadedMediaPackUrls.add(u);
          pending.push(
            api.media.registerPack(u).catch(() => {
              autoLoadedMediaPackUrls.delete(u);
            }),
          );
        }
        if (pending.length) await Promise.all(pending);
        return okResp(requestId, mediaPackRegistry.list({}));
      },
    async configure(configPatch = {}, keysPatch = {}, { requestId = null } = {}) {
        const prev = (await store.getSettings()).mediaHub;
        const merged = normalizeMediaHubConfig({
          ...prev,
          ...configPatch,
          channels: { ...(prev?.channels || {}), ...(configPatch.channels || {}) },
          tasks: { ...(prev?.tasks || {}), ...(configPatch.tasks || {}) },
          cardProfiles: { ...(prev?.cardProfiles || {}), ...(configPatch.cardProfiles || {}) },
          aiRouter: { ...(prev?.aiRouter || {}), ...(configPatch.aiRouter || {}) },
          sceneSwitch: { ...(prev?.sceneSwitch || {}), ...(configPatch.sceneSwitch || {}) },
        });
        await store.updateSettings((s) => {
          s.mediaHub = merged;
          return s;
        });
        if (keysPatch?.channels && typeof keysPatch.channels === 'object') {
          for (const [cid, keyVal] of Object.entries(keysPatch.channels)) {
            if (typeof keyVal === 'string') mediaSecretVault.setChannelKey(cid, keyVal);
          }
        }
        if (keysPatch?.router && typeof keysPatch.router === 'object') {
          for (const [pid, keyVal] of Object.entries(keysPatch.router)) {
            if (typeof keyVal === 'string') mediaSecretVault.setRouterKey(pid, keyVal);
          }
        }
        return okResp(requestId, {
          config: merged,
          keyPresence: mediaSecretVault.getPresenceSummary(),
        });
      },
    async fetchChannelModels({ baseUrl = '', channelId = 'openai', apiKey = '' } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        syncDailyBudgetFromSettings(settings);
        const cfg = normalizeMediaHubConfig(settings.mediaHub);
        const targetUrl = String(baseUrl || cfg.channels?.[channelId]?.base || '').trim();
        const key = String(apiKey || '').trim() || mediaSecretVault.getChannelKey(channelId);
        const res = await scribeAssistants.fetchModels(targetUrl, key);
        if (!res.ok) {
          return errResp(requestId, res.reason || 'FETCH_MODELS_FAILED', `拉取模型失败（${res.status || res.reason || '网络异常'}）`);
        }
        return okResp(requestId, { models: res.models, latencyMs: res.latencyMs });
      },
    async adoptLegacyCounty({ storageObj = null } = {}, { requestId = null } = {}) {
        const res = adoptLegacyCountyConfig({ storageObj, vault: mediaSecretVault });
        if (!res.adopted) {
          return errResp(requestId, 'NOT_FOUND', `未检测到可收编的《金河县的精神小妹们》旧配置（${res.reason}）`);
        }
        await store.updateSettings((s) => {
          s.mediaHub = res.config;
          s.legacyAdoptedAt = new Date().toISOString();
          return s;
        });
        return okResp(requestId, {
          adopted: true,
          stats: res.stats,
          config: res.config,
          keyPresence: mediaSecretVault.getPresenceSummary(),
        });
      },
    async inspectCardSubjects(
        {
          cardId = null,
          campusStage = null,
          luanhongUnlocked = null,
          presentActorIds = null,
          placeName = null,
          stContext = null,
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const stones = await store.listStones();
        const cid = cardId ?? ctx.cardId ?? null;
        const stage = campusStage ?? ctx.campusStage ?? 0;
        const unlocked = luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked);
        const actors = presentActorIds ?? ctx.presentActorIds ?? [];
        const place = placeName ?? ctx.placeName ?? '';
        const liveST = stContext || getSTContext();
        const data = extractCardSubjects(liveST, {
          cardId: cid,
          campusStage: stage,
          luanhongUnlocked: unlocked,
          presentActorIds: actors,
          placeName: place,
          stones,
        });
        return okResp(requestId, data);
      },
    async listStyles({ cardId = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId ?? ctx.cardId ?? null;
        const [settings, packs] = await Promise.all([store.getSettings(), store.listPacks()]);
        const cfg = normalizeMediaHubConfig(settings.mediaHub);
        const packAgg = aggregateEnabledPacks(packs, { cardId: cid });
        const merged = [];
        const seen = new Set();
        for (const st of cfg.styles || []) {
          if (!st?.id || seen.has(st.id)) continue;
          seen.add(st.id);
          merged.push({ ...st, source: 'builtin' });
        }
        for (const pst of packAgg.styles || []) {
          if (!pst?.id || seen.has(pst.id)) continue;
          seen.add(pst.id);
          merged.push({ ...pst, source: 'pack' });
        }
        return okResp(requestId, merged);
      },
    async generateImage(
        {
          characterSubject = null,
          isPortrait = false,
          task = '',
          track = 'auto',
          channel = '',
          prompt = '',
          negativePrompt = '',
          width = null,
          height = null,
          steps = 28,
          scale = 6,
          seed = null,
          regenerateKey = null,
          requestId: paramRequestId = null,
          referenceImageBase64 = '',
          referenceStrength = null,
          referenceFidelity = null,
          referenceType = '',
          stContext = null,
          fetchImpl = null,
          onProgress = null,
        } = {},
        { requestId = null } = {},
      ) {
        const settings = await store.getSettings();
        syncDailyBudgetFromSettings(settings);
        const cfg = normalizeMediaHubConfig(settings.mediaHub);
        const liveST = stContext || getSTContext();
        if (characterSubject) {
          const prepared = await api.characterStudio.applyFixedDna({ ...characterSubject, prompt });
          if (!prepared.ok) return prepared;
          prompt = prepared.data.prompt;
          if (prepared.data.reference) {
            referenceImageBase64 = prepared.data.reference.image;
            referenceType = referenceType || prepared.data.reference.type || 'character';
            referenceStrength = referenceStrength ?? prepared.data.reference.strength ?? 1;
            referenceFidelity = referenceFidelity ?? prepared.data.reference.fidelity ?? 1;
          }
        }
        const resolvedRefType = referenceType || 'character&style';
        const resolvedRefStrength = referenceStrength ?? 0.6;
        const resolvedRefFidelity = referenceFidelity ?? 0.6;
        const resolvedTask = task || (isPortrait || characterSubject ? 'portrait' : '');
        if (!channel) {
          channel =
            (resolvedTask && cfg.tasks?.[resolvedTask]?.channel) ||
            cfg.cardProfiles?.[getSessionContext().cardId]?.channel ||
            '';
        }
        const effectiveReqId = paramRequestId ?? requestId ?? null;
        if (referenceImageBase64) {
          const refHash = await sha256Hex(new TextEncoder().encode(referenceImageBase64));
          regenerateKey = (regenerateKey || effectiveReqId || '') + ':ref:' + refHash;
        }
        const res = await generateScheduledImage({
          track,
          channel,
          prompt,
          negativePrompt,
          width,
          height,
          steps,
          scale,
          seed,
          regenerateKey,
          requestId: effectiveReqId,
          referenceImageBase64,
          referenceStrength: resolvedRefStrength,
          referenceFidelity: resolvedRefFidelity,
          referenceType: resolvedRefType,
          config: cfg,
          vault: mediaSecretVault,
          stContext: liveST,
          fetchImpl,
          onProgress,
        });
        if (!res.ok) {
          return errResp(requestId, res.code || 'MEDIA_ERROR', res.message || '生图失败');
        }
        await store.updateSettings((s) => {
          s.achievementMetrics = { ...(s.achievementMetrics || {}), imageGenerated: true };
          return s;
        });
        return okResp(requestId, res);
      },
    async saveGalleryItem(rawItem = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const rawImg = typeof rawItem?.imageUrl === 'string' ? rawItem.imageUrl.trim() : '';
        if (rawImg.startsWith('data:image/') && rawImg.length > MAX_GALLERY_DATA_URL_CHARS) {
          return errResp(requestId, 'MEDIA_TOO_LARGE', '单张内联图片超过 10 MiB 上限，已拒绝静默截断');
        }
        const item = normalizePortraitGalleryItem({
          ...rawItem,
          cardId: rawItem.cardId || ctx.cardId || 'global',
        });
        let storedItem = item;
        const embedded = /^data:(image\/[\w.+-]+);base64,([\s\S]+)$/i.exec(item.imageUrl || '');
        if (embedded && item.imageUrl.length > MAX_GALLERY_INLINE_DATA_URL_CHARS) {
          const mimeType = embedded[1];
          const bytesBase64 = embedded[2];
          let bytes;
          if (typeof Buffer !== 'undefined') {
            bytes = new Uint8Array(Buffer.from(bytesBase64, 'base64'));
          } else {
            const bin = globalThis.atob(bytesBase64);
            bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
          }
          const digest = await sha256Hex(bytes);
          const originalsKey = `${store.userSpace}::backupOriginals`;
          const curOriginals = (await store.driver.get('settings', originalsKey))?.assets || [];
          const nextAssets = curOriginals.filter((a) => a && a.id !== item.id);
          nextAssets.push({
            id: item.id,
            name: item.subjectName,
            mimeType,
            bytesBase64,
            sha256: digest,
          });
          await store.driver.put('settings', originalsKey, {
            userSpace: store.userSpace,
            assets: nextAssets,
          });
          item.originalSha256 = digest;
          item.originalAssetId = item.id;
          // 设置表仅存轻元数据指针，原件完整保存在 backupOriginals（listGallery 与 v4 备份自动无损回读）
          storedItem = { ...item, imageUrl: '' };
        }
        await store.updateSettings((s) => {
          const list = Array.isArray(s.portraitGallery) ? [...s.portraitGallery] : [];
          list.unshift(storedItem);
          s.portraitGallery = list.slice(0, 60);
          return s;
        });
        return okResp(requestId, item);
      },
    async listGallery({ cardId = null, subjectName = '' } = {}, { requestId = null } = {}) {
        const settings = await store.getSettings();
        const list = Array.isArray(settings.portraitGallery) ? settings.portraitGallery : [];
        const filtered = list.filter(it => (!cardId || it.cardId === cardId) &&
          (!subjectName || (it.mode === 'character' && it.subjectName === subjectName)));
        const needsHydrate = filtered.some((it) => it?.originalAssetId && !it.imageUrl);
        if (!needsHydrate) return okResp(requestId, filtered);
        const originalsKey = `${store.userSpace}::backupOriginals`;
        const assets = (await store.driver.get('settings', originalsKey))?.assets || [];
        const byId = new Map(assets.map((a) => [a.id, a]));
        const hydrated = filtered.map((it) => {
          if (it?.originalAssetId && !it.imageUrl) {
            const orig = byId.get(it.originalAssetId);
            if (orig?.mimeType && orig?.bytesBase64) {
              return { ...it, imageUrl: `data:${orig.mimeType};base64,${orig.bytesBase64}` };
            }
          }
          return it;
        });
        return okResp(requestId, hydrated);
      },
    async deleteGalleryItem(id, { requestId = null } = {}) {
        let removedAssetIds = [];
        let remainingAssetIds = new Set();
        await store.updateSettings((s) => {
          const prev = Array.isArray(s.portraitGallery) ? s.portraitGallery : [];
          const next = [];
          for (const it of prev) {
            if (it.id === id) {
              if (it.originalAssetId) removedAssetIds.push(it.originalAssetId);
            } else {
              next.push(it);
              if (it.originalAssetId) remainingAssetIds.add(it.originalAssetId);
            }
          }
          s.portraitGallery = next;
          return s;
        });
        const orphanIds = removedAssetIds.filter((aid) => !remainingAssetIds.has(aid));
        if (orphanIds.length > 0) {
          const originalsKey = `${store.userSpace}::backupOriginals`;
          const curOriginals = (await store.driver.get('settings', originalsKey))?.assets || [];
          const nextAssets = curOriginals.filter((a) => a && !orphanIds.includes(a.id));
          await store.driver.put('settings', originalsKey, {
            userSpace: store.userSpace,
            assets: nextAssets,
          });
        }
        return okResp(requestId, { deleted: true, id });
      },
    async generateFloorIllustration(
        { floorId = 0, mesText = '', track = 'auto', channel = '', regenerateKey = null, seed = null, fetchImpl = null } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cardId = ctx.cardId || 'generic';
        const chatKey = ctx.chatKey || 'default';
        const branchKey = ctx.branchKey || DEFAULT_BRANCH_KEY;
        const vis = evaluateLuanhongVisibility({
          cardId,
          campusStage: ctx.campusStage ?? 0,
          explicitlyUnlocked: Boolean(ctx.luanhongUnlocked),
        });
        const scopeGuard = captureChatScope(ctx);
        const cleanScene = scrubLuanhongLeak(
          String(mesText || '')
            .replace(/<thinking>[\s\S]*?<\/thinking>/gi, ' ')
            .replace(/<UpdateVariable>[\s\S]*?<\/UpdateVariable>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 220),
          vis,
        );

        const settings = await store.getSettings();
        syncDailyBudgetFromSettings(settings);
        const cfg = normalizeMediaHubConfig(settings.mediaHub);
        const liveST = getSTContext();

        const sceneStyleId = cfg.tasks?.scene?.style || cfg.cardProfiles?.[ctx.cardId]?.style || '';
        const activeStyle =
          (cfg.styles || []).find((s) => s.id === sceneStyleId) || DEFAULT_CARD_STYLES[sceneStyleId] || null;
        const resolvedChannel = channel || cfg.tasks?.scene?.channel || cfg.cardProfiles?.[ctx.cardId]?.channel || '';

        // 融入在场人物固定文字 DNA（最多取 2 位避免提示词过长）；仅单人在场且目标渠道支持时附带参考图
        const presentNames = [
          ...new Set(
            [...(ctx.presentActorNames || []), ...(ctx.presentActorIds || [])]
              .map((x) => String(x || '').trim())
              .filter((x) => x && x !== 'player'),
          ),
        ];
        let characterDna = '';
        let floorRef = null;
        if (presentNames.length > 0 && api.characterStudio?._loadStore) {
          const studioCid = api.characterStudio._resolveScopeId(ctx.cardId, ctx);
          const { data: studioData } = await api.characterStudio._loadStore(studioCid);
          const matchedRecords = [];
          for (const pName of presentNames) {
            const recKey = api.characterStudio._resolveRecordKey(studioData.records, `actor:${pName}`, pName);
            const rec = recKey ? studioData.records[recKey] : null;
            if (rec && !matchedRecords.includes(rec)) matchedRecords.push(rec);
          }
          const dnaParts = [];
          for (const rec of matchedRecords.slice(0, 2)) {
            if (rec.useCharTags === false || (rec.fanwork && (rec.fanTags?.character || rec.fanTags?.copyright))) continue;
            const tags = [rec.charTags?.appearance, rec.charTags?.body].filter(Boolean).join(', ');
            if (tags) dnaParts.push(tags);
          }
          characterDna = dnaParts.join(', ');
          const singlePresent = presentNames.length === 1 && matchedRecords.length === 1;
          const singleRec = singlePresent ? matchedRecords[0] : null;
          const refBlockedByLuanhong =
            singleRec &&
            !vis.canMentionName &&
            /(?:乱红|绯鸢|luanhong)/i.test(`${singleRec.name || ''} ${singleRec.actorKey || ''}`);
          if (singleRec?.dnaReference?.image && !refBlockedByLuanhong) {
            floorRef = singleRec.dnaReference;
          }
        }

        const isChannelReady = (cid) => {
          const c = cfg.channels?.[cid];
          if (!c) return false;
          if (cid === 'comfy') return Boolean(c.comfyWorkflow || (c.base && c.useStProxy === false));
          return Boolean(c.base);
        };
        const effectiveChannel =
          resolvedChannel && isChannelReady(resolvedChannel)
            ? resolvedChannel
            : MEDIA_CHANNELS.find((cid) => isChannelReady(cid)) || '';
        const canUseFloorRef = (() => {
          if (!floorRef || track === 'st_sd' || !cfg.enabled || !effectiveChannel) return false;
          const chCfg = cfg.channels?.[effectiveChannel];
          if (!chCfg?.base) return false;
          if (effectiveChannel === 'novel') {
            return /^nai-diffusion-(?:4-5|5)(?:-|$)/i.test(chCfg.model || 'nai-diffusion-4-5-full');
          }
          if (effectiveChannel === 'openai') {
            if (/wavespeed/i.test(chCfg.base) || /wavespeed[-_]?ai\//i.test(chCfg.model || '')) return false;
            if (chCfg.method === 'chat') return true;
            return !/^dall-e/i.test(chCfg.model || '');
          }
          return false;
        })();

        const built = buildStudioPrompt({
          cardId: ctx.cardId || null,
          campusStage: ctx.campusStage ?? 0,
          luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
          mode: 'scene',
          style: activeStyle,
          aspect: 'landscape',
          sceneNote: cleanScene || ctx.placeName || '金河剧情一幕',
          characterDna,
        });

        const act = beginAiActivity({
          label: `第 ${floorId} 楼绘卷`,
          phase: 'requesting',
          chatKey,
          cancelable: false,
        });
        const effRegenKey =
          regenerateKey || `floor_${floorId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const effSeed =
          seed !== null && seed !== undefined && Number.isInteger(Number(seed)) && Number(seed) >= 0
            ? Number(seed)
            : Math.floor(Math.random() * 2147483647);
        let res = null;
        try {
          res = await generateScheduledImage({
            track,
            channel: resolvedChannel,
            prompt: built?.prompt || cleanScene || 'cinematic eastern illustration',
            negativePrompt: built?.negativePrompt || '',
            width: 1024,
            height: 768,
            steps: 24,
            scale: 6,
            seed: effSeed,
            regenerateKey: effRegenKey,
            referenceImageBase64: canUseFloorRef ? floorRef.image : '',
            referenceType: canUseFloorRef ? floorRef.type || 'character' : 'character',
            referenceStrength: canUseFloorRef ? floorRef.strength ?? 1 : 0.6,
            referenceFidelity: canUseFloorRef ? floorRef.fidelity ?? 1 : 0.6,
            config: cfg,
            vault: mediaSecretVault,
            stContext: liveST,
            fetchImpl,
          });
        } finally {
          act.end();
        }
        if (!res?.ok) {
          return errResp(requestId, res?.code || 'MEDIA_ERROR', res?.message || '请先在「大中枢 → 立绘与场景」配置生图通道');
        }
        if (!scopeGuard.isCurrent(getSessionContext())) {
          return errResp(requestId, 'STALE_SESSION', '生图期间已切换聊天或分支，已丢弃迟到绘卷防串聊');
        }
        const finalImageUrl = String(res.imageUrl || res.dataUrl || res.url || '').trim();
        if (!finalImageUrl) {
          return errResp(requestId, 'MEDIA_EMPTY_IMAGE', '本次生图未返回有效图片地址，已保留该楼层原有绘卷');
        }
        const item = {
          id: `fl_${floorId}_${Date.now()}`,
          floorId: Number(floorId),
          imageUrl: finalImageUrl,
          prompt: built?.prompt || '',
          caption: cleanScene.slice(0, 80),
          createdAt: Date.now(),
        };
        const history = await store.saveFloorIllustration({ cardId, chatKey, branchKey, item });
        return okResp(requestId, { item, history });
      }
  };
}
