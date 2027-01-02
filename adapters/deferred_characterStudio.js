import { buildStudioRoster, normalizeActorKey, createBlankCharacterRecord, normalizeCharacterRecord, extractLocalDnaSuggestion, withFixedDna, PROTAGONIST_ACTOR_KEY, buildCharacterPortraitPrompt, applyPromptPresetToPrompt, addCharacterPortrait, setCurrentPortrait, toggleRandomPoolPortrait, removeCharacterPortrait, resolveDisplayedPortrait, normalizePromptPreset, BUILT_IN_PROMPT_PRESETS, mergePromptPresets, buildVisualDiffExtractionMessages, parseVisualDiffCandidates, extractLocalVisualDiffCandidates, applyVisualDiffChanges, listCharacterOutfits, saveCharacterOutfit, deleteCharacterOutfit, applyCharacterOutfit, toggleCharacterOutfitFavorite, bindOutfitPreviewImage } from '../core/character_studio.js';
import { resolveCountyBuiltinPortrait, COUNTY_DEFAULT_PORTRAITS, resolveCountyPresetDna } from '../core/county_portrait_pool.js';
import { captureChatScope } from '../core/chat_scope.js';
import { deletePromptPreset, applyFeaturePromptPreset, resolveFeatureMaxTokens } from '../core/prompt_budget_center.js';

export function createService({ getSessionContext, api, okResp, errResp, store, getSTContext, runRoutedCompletion, scribeAssistants, loadDomain }) {
  function applyPresetDnaFallback(rec, cid) {
    if (!rec || rec.role === 'protagonist') return rec;
    const hasDna = Boolean(rec.charTags?.appearance || rec.charTags?.body);
    if (hasDna) return rec;
    const preset = cid === 'jinhe.modern.county' ? resolveCountyPresetDna(rec.name || rec.actorKey) : null;
    if (preset) {
      return {
        ...rec,
        summary: rec.summary || preset.summary || '',
        useCharTags: true,
        charTags: {
          appearance: preset.appearance,
          body: preset.body,
          updatedAt: rec.charTags?.updatedAt || 0,
        },
        dnaPresetSource: 'county_worldbook',
      };
    }
    const wbSnippet = api.characterStudio._readWorldbookCharacterSnippet(rec.name, { includeNsfw: false, maxChars: 650 });
    if (wbSnippet || rec.summary) {
      const suggested = extractLocalDnaSuggestion({
        name: rec.name,
        summary: `${rec.summary || ''} ${wbSnippet}`.trim(),
        visualFields: rec.visualFields,
      });
      if (suggested?.appearance || suggested?.body) {
        return {
          ...rec,
          summary: rec.summary || wbSnippet.slice(0, 140),
          useCharTags: true,
          charTags: {
            appearance: suggested.appearance || '',
            body: suggested.body || '',
            updatedAt: rec.charTags?.updatedAt || 0,
          },
          dnaPresetSource: 'worldbook_auto',
        };
      }
    }
    return rec;
  }

  return {
    async list({ cardId = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = api.characterStudio._resolveScopeId(cardId, ctx);
        const { data } = await api.characterStudio._loadStore(cid);
        const inspected = await api.media.inspectCardSubjects({ cardId: cid });
        const subjects = inspected?.ok ? inspected.data?.characters || [] : [];
        const roster = buildStudioRoster(data, subjects);
        if (Array.isArray(roster.characters)) {
          roster.characters = roster.characters.map((row) => {
            if (!row) return row;
            let nextRow = applyPresetDnaFallback(row, cid);
            if (cid === 'jinhe.modern.county' && !nextRow.packAvatarUrl && (!Array.isArray(nextRow.portraits) || nextRow.portraits.length === 0)) {
              const builtinUrl = resolveCountyBuiltinPortrait(nextRow.name || nextRow.actorKey);
              if (builtinUrl) nextRow = { ...nextRow, packAvatarUrl: builtinUrl };
            }
            return nextRow;
          });
        }
        const visibility = api.countyControl.getPresetFilter();
        if (visibility.active && cid === api.characterStudio._resolveScopeId(null,ctx)) {
          for (const field of ['characters', 'hiddenActors']) {
            if (Array.isArray(roster[field])) roster[field] = roster[field].filter(row => !visibility.blocked(row));
          }
        }
        return okResp(requestId, { cardId: cid, ...roster });
      },
    async manageRoster({ cardId = null, action, actorKeys, expected = [] } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = api.characterStudio._resolveScopeId(null, ctx);
        const scope = captureChatScope(ctx);
        const stale = () => errResp(requestId, 'STALE_SESSION', '会话已切换，请重新打开人物名册');
        const scopeMatches = (passedId, resolvedCid, liveCtx) => {
          if (!passedId || passedId === resolvedCid || passedId === liveCtx?.cardId) return true;
          if (passedId === 'global' && !liveCtx?.cardId) return true;
          return false;
        };
        if (!scopeMatches(cardId, cid, ctx) || ctx.source === 'group_disabled' || !scope.isCurrent(ctx)) return stale();
        const keys = [...new Set(Array.isArray(actorKeys) ? actorKeys : [])];
        if (!['hide', 'restore', 'reset', 'delete'].includes(action) || !keys.length || !Array.isArray(expected) ||
            keys.some(key => !key || key !== normalizeActorKey(key))) {
          return errResp(requestId, 'BAD_ROSTER_ACTION', '请选择人物和有效操作');
        }
        const inspected = await api.media.inspectCardSubjects({ cardId: cid });
        if (!inspected?.ok) return errResp(requestId, 'ROSTER_UNAVAILABLE', '暂时无法核对人物来源，请稍后重试');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const live = getSessionContext();
        if (!scope.isCurrent(live) || api.characterStudio._resolveScopeId(null, live) !== cid || live.source === 'group_disabled') return stale();
        const roster = buildStudioRoster(data, inspected.data?.characters || []);
        const rows = action === 'restore' ? roster.hiddenActors : roster.characters;
        const byKey = new Map(rows.map(row => [row.actorKey, row]));
        const selected = keys.map(key => byKey.get(key));
        // 整批校验通过后才写入一次，防止部分成功或确认期间误删新生成的立绘。
        if (selected.some(row => !row) || expected.some(({ actorKey, name, updatedAt }) => {
          const row = byKey.get(actorKey);
          return !row || row.name !== name || row.updatedAt !== updatedAt;
        })) return errResp(requestId, 'ROSTER_CHANGED', '人物资料已变动，请刷新后重新选择');
        if (action === 'delete' && selected.some(row => !row.manual)) {
          return errResp(requestId, 'PROTECTED_ACTOR', '只能删除手动新增的人物。主角和自动识别的人物可以隐藏或重置。');
        }
        if (action === 'restore') {
          const chosen = new Set(keys);
          data.hiddenActors = data.hiddenActors.filter(row => !chosen.has(row.actorKey));
        } else if (action === 'hide') {
          data.hiddenActors.push(...selected.map(({ actorKey, name }) => ({ actorKey, name })));
        } else {
          for (const row of selected) {
            if (action === 'reset' && !row.automatic) {
              data.records[row.actorKey] = createBlankCharacterRecord(row.actorKey, row.name, row.role);
            } else {
              delete data.records[row.actorKey];
            }
          }
        }
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { action, count: keys.length });
      },
    async get({ cardId = null, actorKey = '', name = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey, name);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '缺少人物标识');
        const { data } = await api.characterStudio._loadStore(cid);
        const rec = applyPresetDnaFallback(
          data.records[key] || createBlankCharacterRecord(key, name),
          cid,
        );
        return okResp(requestId, rec);
      },
    async saveProfile({ cardId = null, actorKey = '', patch = {} } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const profileScope = captureChatScope(ctx);
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey || patch.actorKey, patch.name);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '缺少人物标识');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const existing = data.records[key] || createBlankCharacterRecord(key, patch.name, patch.role);
        const merged = normalizeCharacterRecord({
          ...existing,
          ...patch,
          actorKey: key,
          charTags: patch.charTags ? { ...existing.charTags, ...patch.charTags, updatedAt: Date.now() } : existing.charTags,
          fanTags: patch.fanTags ? { ...existing.fanTags, ...patch.fanTags } : existing.fanTags,
          visualFields: patch.visualFields ? { ...existing.visualFields, ...patch.visualFields } : existing.visualFields,
          updatedAt: Date.now(),
        }, key);
        if (['packAvatarUrl', 'dnaReference', 'charTags'].some(k => Object.hasOwn(patch, k)) &&
            ((ctx.cardId && ctx.cardId !== cid) || !profileScope.isCurrent(getSessionContext()))) {
          return errResp(requestId, 'STALE_SESSION', '会话已切换，请重新选择人物');
        }
        if (patch.packAvatarUrl && !merged.packAvatarUrl) {
          return errResp(requestId, 'INVALID_AVATAR', '该图片没有可长期保存的图包地址');
        }
        if (patch.dnaReference && !merged.dnaReference) {
          return errResp(requestId, 'INVALID_REFERENCE', '参考图无效或过大，请重新选择');
        }
        data.records[key] = merged;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, merged);
      },
    async suggestDna({ cardId = null, actorKey = '', name = '', summary = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey, name);
        const { data } = await api.characterStudio._loadStore(cid);
        const rec = (key && data.records[key]) || createBlankCharacterRecord(key || 'actor:tmp', name);
        const suggestion = extractLocalDnaSuggestion({
          name: rec.name || name,
          summary: summary || rec.summary,
          visualFields: rec.visualFields,
        });
        return okResp(requestId, suggestion);
      },
    async applyFixedDna({ cardId, actorKey, name, prompt } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = api.characterStudio._resolveScopeId(null, ctx);
        const scope = captureChatScope(ctx);
        const scopeMatches = (passedId, resolvedCid, liveCtx) => {
          if (!passedId || passedId === resolvedCid || passedId === liveCtx?.cardId) return true;
          if (passedId === 'global' && !liveCtx?.cardId) return true;
          return false;
        };
        if (!scopeMatches(cardId, cid, ctx)) return errResp(requestId, 'STALE_SESSION', '请重新选择当前卡的人物');
        const { data } = await api.characterStudio._loadStore(cid);
        if (!scope.isCurrent(getSessionContext())) return errResp(requestId, 'STALE_SESSION', '聊天已切换，请重新选择人物');
        // 在场人物的序号会变动，按姓名匹配新档和旧档，避免沿用上一个人的特征。
        const raw = /^present_\d+$/.test(actorKey) && name ? 'present:' + name : normalizeActorKey(actorKey, name);
        const key = api.characterStudio._resolveRecordKey(data.records, raw, name);
        const rec = data.records[key];
        const match = rec && (!name || rec.name === name) ? rec : null;
        return okResp(requestId, { prompt: withFixedDna(prompt, match, ctx), reference: match?.dnaReference || null });
      },
    async buildPortraitPrompt(
        {
          cardId = null,
          actorKey = '',
          name = '',
          preset = 'halfbody',
          theme = 'default',
          emotion = 'auto',
          styleId = '',
          promptPresetId = '',
          outfitId = '',
          includeProtagonist = false,
          allowNsfwTheme = false,
          extraPrompt = '',
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        const { data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name) || rawKey;
        const rec = (key && data.records[key]) || createBlankCharacterRecord(key || 'actor:tmp', name);
        const protagonistRec = data.records[PROTAGONIST_ACTOR_KEY] || null;
        const stylesRes = await api.media.listStyles({ cardId: cid });
        const allStyles = stylesRes?.ok ? stylesRes.data || [] : [];
        const styleObj = allStyles.find((s) => s.id === styleId) || allStyles[0] || null;
        let built = buildCharacterPortraitPrompt({
          record: rec,
          cardId: cid,
          preset,
          theme,
          emotion,
          style: styleObj,
          outfitId,
          includeProtagonist: Boolean(includeProtagonist),
          allowNsfwTheme: Boolean(allowNsfwTheme),
          extraPrompt,
          recentContext: ctx.recentText || '',
          protagonistInfo: protagonistRec,
          campusStage: ctx.campusStage || 0,
          luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
        });
        if (promptPresetId) {
          const pRes = await api.characterStudio.listPromptPresets();
          const foundPreset = (pRes?.data?.all || []).find((p) => p.id === promptPresetId);
          if (foundPreset) built = applyPromptPresetToPrompt(built, foundPreset);
        }
        return okResp(requestId, built);
      },
    async generatePortrait(
        {
          cardId = null,
          actorKey = '',
          name = '',
          preset = 'halfbody',
          theme = 'default',
          emotion = 'auto',
          styleId = '',
          promptPresetId = '',
          outfitId = '',
          aspect = '',
          includeProtagonist = false,
          allowNsfwTheme = false,
          extraPrompt = '',
          customPrompt = '',
          customNegative = '',
          track = 'auto',
          channel = '',
          regenerateKey = null,
          seed = -1,
          fetchImpl = null,
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const scope = captureChatScope(ctx);
        const preLoaded = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(preLoaded.data.records, rawKey, name) || rawKey;
        const builtRes = await api.characterStudio.buildPortraitPrompt({
          cardId: cid,
          actorKey: key,
          name,
          preset,
          theme,
          emotion,
          styleId,
          promptPresetId,
          outfitId,
          includeProtagonist,
          allowNsfwTheme,
          extraPrompt,
        });
        const built = builtRes.data;
        const finalPrompt = withFixedDna(String(customPrompt || '').trim() || built.prompt, preLoaded.data.records[key], ctx);
        const finalNegative = String(customNegative || built.negativePrompt || '').trim();
        const finalAspect = aspect || built.aspect || 'portrait';
        const aspectDims =
          finalAspect === 'square'
            ? { width: 1024, height: 1024 }
            : finalAspect === 'landscape'
              ? { width: 1216, height: 832 }
              : { width: 832, height: 1216 };
        if (!scope.isCurrent(getSessionContext())) return errResp(requestId, 'STALE_SESSION', '会话已切换，已取消生图');
        const reference = preLoaded.data.records[key]?.dnaReference;
        const genRes = await api.media.generateImage(
          {
            prompt: finalPrompt,
            isPortrait: true,
            task: 'portrait',
            referenceImageBase64: reference?.image || '',
            referenceType: reference?.type || 'character',
            referenceStrength: reference?.strength ?? 1,
            referenceFidelity: reference?.fidelity ?? 1,
            negativePrompt: finalNegative,
            width: aspectDims.width,
            height: aspectDims.height,
            track,
            channel,
            seed,
            regenerateKey: regenerateKey || requestId || null,
            fetchImpl,
          },
          { requestId },
        );
        if (!genRes?.ok) return genRes;
        const imageUrl = String(genRes.data?.imageUrl || '').trim();
        if (!imageUrl) return errResp(requestId, 'MEDIA_EMPTY_IMAGE', '生图未返回有效图片');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        if (!scope.isCurrent(getSessionContext())) return errResp(requestId, 'STALE_SESSION', '会话已切换，未写入图库');
        const existing = data.records[key] || createBlankCharacterRecord(key, name);
        const { record: updated, added } = addCharacterPortrait(existing, {
          imageUrl,
          preset: built.preset,
          theme: built.theme,
          emotion: built.emotion,
          aspect: finalAspect,
          includeProtagonist: built.includeProtagonist,
          nsfw: built.nsfw,
          styleName: styleId || '',
          gen: {
            prompt: finalPrompt,
            negativePrompt: finalNegative,
            channel: genRes.data?.channel || channel || '',
            model: genRes.data?.model || '',
            width: genRes.data?.width || aspectDims.width,
            height: genRes.data?.height || aspectDims.height,
            steps: genRes.data?.steps || 0,
            cfgScale: genRes.data?.cfgScale || 0,
            seed: genRes.data?.seed ?? -1,
          },
        });
        if (!added) return errResp(requestId, 'IMAGE_NOT_SAVED', '图片过大或格式不支持，未写入图库，请调小出图尺寸');
        data.records[key] = updated;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { record: updated, portrait: added, track: genRes.data?.track || '', usedReference: Boolean(reference) });
      },
    async uploadPortrait(
        {
          cardId = null,
          actorKey = '',
          name = '',
          imageUrl = '',
          preset = 'default',
          theme = 'default',
          emotion = 'auto',
          aspect = 'portrait',
          styleName = '本机上传',
          setAsCurrent = true,
        } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = api.characterStudio._resolveScopeId(cardId, ctx);
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const cleanUrl = String(imageUrl || '').trim();
        if (!cleanUrl) return errResp(requestId, 'BAD_IMAGE', '请先选择有效的本地图片');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name) || rawKey;
        const existing = data.records[key] || createBlankCharacterRecord(key, name);
        const { record: addedRec, added } = addCharacterPortrait(existing, {
          imageUrl: cleanUrl,
          preset,
          theme,
          emotion,
          aspect,
          styleName: String(styleName || '本机上传').slice(0, 80),
          gen: { channel: 'local_upload', model: 'local' },
        });
        if (!added) return errResp(requestId, 'IMAGE_NOT_SAVED', '图片过大或格式不支持，请换一张常见格式图片');
        const finalRec = setAsCurrent ? setCurrentPortrait(addedRec, added.id) : addedRec;
        data.records[key] = finalRec;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { record: finalRec, portrait: added });
      },
    async setCurrentPortrait({ cardId = null, actorKey = '', portraitId = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '缺少人物标识');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        if (!data.records[key]) return errResp(requestId, 'NOT_FOUND', '未找到该人物档案');
        data.records[key] = setCurrentPortrait(data.records[key], portraitId);
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, data.records[key]);
      },
    async toggleRandomPool({ cardId = null, actorKey = '', portraitId = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '缺少人物标识');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        if (!data.records[key]) return errResp(requestId, 'NOT_FOUND', '未找到该人物档案');
        data.records[key] = toggleRandomPoolPortrait(data.records[key], portraitId);
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, data.records[key]);
      },
    async deletePortrait({ cardId = null, actorKey = '', portraitId = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '缺少人物标识');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        if (!data.records[key]) return errResp(requestId, 'NOT_FOUND', '未找到该人物档案');
        data.records[key] = removeCharacterPortrait(data.records[key], portraitId);
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, data.records[key]);
      },
    async getDisplayedPortrait({ cardId = null, actorKey = '', name = '', rng = Math.random } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey, name);
        const cleanName = String(name || '').trim();
        const { data } = await api.characterStudio._loadStore(cid);
        const rec =
          (key && data.records[key]) ||
          (cleanName && data.records[`actor:${cleanName}`]) ||
          (cleanName && Object.values(data.records || {}).find((r) => r && r.name === cleanName)) ||
          null;
        const displayed = rec ? resolveDisplayedPortrait(rec, { rng }) : null;
        if (displayed?.imageUrl) return okResp(requestId, displayed);
        if (cid === 'jinhe.modern.county' && cleanName) {
          const builtinUrl = resolveCountyBuiltinPortrait(cleanName);
          if (builtinUrl) {
            return okResp(requestId, { id: `builtin:${cleanName}`, imageUrl: builtinUrl, source: 'builtin_pack' });
          }
        }
        return okResp(requestId, null);
      },
    async savePromptPreset(rawPreset = {}, { requestId = null } = {}) {
        const item = normalizePromptPreset({ ...rawPreset, builtIn: false });
        if (!item) return errResp(requestId, 'BAD_PRESET', '请填写有效的预设名称');
        if (BUILT_IN_PROMPT_PRESETS.some((b) => b.id === item.id)) {
          return errResp(requestId, 'PRESET_READONLY', '内置预设不可覆盖，请另存为新名称');
        }
        let savedAll = null;
        await store.updateSettings((s) => {
          const prev = Array.isArray(s.characterPromptPresets) ? s.characterPromptPresets : [];
          const next = [item, ...prev.filter((x) => x && x.id !== item.id)].slice(0, 30);
          s.characterPromptPresets = next;
          savedAll = mergePromptPresets(next);
          return s;
        });
        return okResp(requestId, { preset: item, ...savedAll });
      },
    async deletePromptPreset({ id = '' } = {}, { requestId = null } = {}) {
        const cleanId = String(id || '').trim();
        if (!cleanId) return errResp(requestId, 'BAD_PRESET', '缺少预设编号');
        if (BUILT_IN_PROMPT_PRESETS.some((b) => b.id === cleanId)) {
          return errResp(requestId, 'PRESET_READONLY', '内置预设不可删除');
        }
        let savedAll = null;
        await store.updateSettings((s) => {
          const prev = Array.isArray(s.characterPromptPresets) ? s.characterPromptPresets : [];
          const next = prev.filter((x) => x && x.id !== cleanId);
          s.characterPromptPresets = next;
          if (s.characterActivePromptPresetId === cleanId) s.characterActivePromptPresetId = '';
          savedAll = mergePromptPresets(next);
          return s;
        });
        return okResp(requestId, savedAll);
      },
    async applyPromptPreset({ id = '', channel = '' } = {}, { requestId = null } = {}) {
        const listRes = await api.characterStudio.listPromptPresets();
        const all = listRes?.data?.all || [];
        const target = id ? all.find((p) => p.id === id) : null;
        if (id && !target) return errResp(requestId, 'NOT_FOUND', '未找到指定命名预设');
        await store.updateSettings((s) => {
          s.characterActivePromptPresetId = target ? target.id : '';
          return s;
        });
        let appliedChannel = '';
        if (target && channel && ['novel', 'openai', 'comfy', 'chatu8', 'baibai'].includes(channel)) {
          const curStatus = await api.media.getStatus();
          const prevCh = curStatus?.data?.config?.channels?.[channel] || {};
          await api.media.configure({
            channels: {
              [channel]: {
                ...prevCh,
                artistPrompt: target.artistPrompt,
                positivePrompt: target.positivePrompt,
                negativePrompt: target.negativePrompt,
              },
            },
          });
          appliedChannel = channel;
        }
        return okResp(requestId, { activePresetId: target ? target.id : '', preset: target, appliedChannel });
      },
    async extractVisualDiff(
        { cardId = null, actorKey = '', name = '', recentMessages = null, maxFloors = 6, slot = 'diaryClerk', stContext = null } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey, name);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { data } = await api.characterStudio._loadStore(cid);
        const rec = data.records[key] || createBlankCharacterRecord(key, name);
        const charName = rec.name || name;

        let msgs = Array.isArray(recentMessages) ? recentMessages : null;
        if (!msgs) {
          const liveST = stContext || getSTContext();
          const rawChat = Array.isArray(liveST?.chat) ? liveST.chat : [];
          const limit = Math.max(1, Math.min(12, Number(maxFloors) || 6));
          msgs = rawChat
            .map((m, idx) => ({ floor: idx, text: String(m?.mes || m?.text || '').trim(), isSystem: Boolean(m?.is_system) }))
            .filter((m) => m.text && !m.isSystem)
            .slice(-limit);
        }
        if (!msgs.length) {
          return okResp(requestId, { mode: 'empty', reason: 'NO_RECENT_MESSAGES', candidates: [] });
        }

        const settings = await store.getSettings();
        const rawPromptMsgs = buildVisualDiffExtractionMessages({ characterName: charName, record: rec, recentMessages: msgs });
        const appliedDiff = applyFeaturePromptPreset(
          'portraitDiff',
          {
            system: rawPromptMsgs.find((m) => m.role === 'system')?.content || '',
            user: rawPromptMsgs.find((m) => m.role === 'user')?.content || '',
          },
          settings.promptBudgetCenter,
        );
        const promptMsgs = [
          { role: 'system', content: appliedDiff.system },
          { role: 'user', content: appliedDiff.user },
        ];
        const diffMaxTokens = resolveFeatureMaxTokens(settings.promptBudgetCenter, 'portraitDiff');
        const trySlots = slot === 'chiefEditor' ? ['chiefEditor', 'diaryClerk'] : ['diaryClerk', 'chiefEditor'];
        let lastReason = 'UNCONFIGURED';
        for (const sName of trySlots) {
          try {
            const aiRes = await runRoutedCompletion('portraitDiff', sName, promptMsgs, settings.scribeAssistants, {
              timeoutMs: 18000,
              maxTokens: diffMaxTokens,
              temperature: 0.2,
            }, settings.aiRouter);
            if (aiRes?.ok && aiRes.text) {
              const candidates = parseVisualDiffCandidates(aiRes.text, rec, msgs, {
                campusStage: ctx.campusStage || 0,
                luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
              });
              return okResp(requestId, {
                mode: 'scribe',
                slot: sName,
                modelId: aiRes.modelId || '',
                candidates,
                scannedFloors: msgs.length,
              });
            }
            lastReason = aiRes?.reason || 'DEGRADED';
          } catch {
            lastReason = 'EXCEPTION';
          }
        }

        const localCandidates = extractLocalVisualDiffCandidates({
          characterName: charName,
          record: rec,
          recentMessages: msgs,
          campusStage: ctx.campusStage || 0,
          luanhongUnlocked: Boolean(ctx.luanhongUnlocked),
        });
        return okResp(requestId, {
          mode: 'local_fallback',
          reason: lastReason,
          candidates: localCandidates,
          scannedFloors: msgs.length,
        });
      },
    async applyVisualDiff({ cardId = null, actorKey = '', changes = [] } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '缺少人物标识');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const existing = data.records[key] || createBlankCharacterRecord(key, '');
        const { record: updated, appliedCount } = applyVisualDiffChanges(existing, changes);
        data.records[key] = updated;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { record: updated, appliedCount });
      },
    async exportPortraitsZip({ cardId = null, actorKey = '', portraitIds = null, fetchImpl = null } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const key = normalizeActorKey(actorKey);
        if (!key) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { data } = await api.characterStudio._loadStore(cid);
        const rec = data.records[key];
        if (!rec || !rec.portraits?.length) return errResp(requestId, 'EMPTY_GALLERY', '该人物暂无可导出的立绘');
        const { buildCharacterGalleryZip } = await loadDomain('zip_pack');
        const zipRes = await buildCharacterGalleryZip({
          characterName: rec.name,
          actorKey: rec.actorKey,
          portraits: rec.portraits,
          selectedIds: Array.isArray(portraitIds) && portraitIds.length ? portraitIds : null,
          fetchImpl,
        });
        return okResp(requestId, zipRes);
      },
    async listOutfits({ cardId = null, actorKey = '', name = '', category = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name);
        const rec = data.records[key] || createBlankCharacterRecord(key, name);
        const listed = listCharacterOutfits(rec, { category });
        const mapOutfit = (o) => ({
          ...o,
          isFavorite: Boolean(o.favorite),
          prompt: [o.clothing, o.accessories, o.tags].filter(Boolean).join(', '),
        });
        const outfits = (listed.all || []).map(mapOutfit);
        return okResp(requestId, {
          actorKey: key,
          outfits,
          custom: (listed.custom || []).map(mapOutfit),
          builtIn: (listed.builtIn || []).map(mapOutfit),
          categories: listed.categories || [],
        });
      },
    async saveOutfit({ cardId = null, actorKey = '', name = '', outfit = {} } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name);
        const existing = data.records[key] || createBlankCharacterRecord(key, name);
        const res = saveCharacterOutfit(existing, outfit);
        if (!res.ok) return errResp(requestId, 'BAD_OUTFIT', res.error || '保存穿搭套组失败');
        data.records[key] = res.record;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { outfit: res.outfit, record: res.record, outfits: listCharacterOutfits(res.record) });
      },
    async deleteOutfit({ cardId = null, actorKey = '', name = '', outfitId = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name);
        const existing = data.records[key];
        if (!existing) return errResp(requestId, 'NOT_FOUND', '未找到该人物档案');
        const res = deleteCharacterOutfit(existing, outfitId);
        if (!res.ok) return errResp(requestId, 'OUTFIT_READONLY', res.error || '删除穿搭套组失败');
        data.records[key] = res.record;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { record: res.record, outfits: listCharacterOutfits(res.record) });
      },
    async applyOutfit({ cardId = null, actorKey = '', name = '', outfitId = '', writeToVisualFields = false } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name);
        const existing = data.records[key] || createBlankCharacterRecord(key, name);
        const res = applyCharacterOutfit(existing, outfitId, { writeToVisualFields: Boolean(writeToVisualFields) });
        if (!res.ok) return errResp(requestId, 'NOT_FOUND', res.error || '未找到该穿搭套组');
        data.records[key] = res.record;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { outfit: res.outfit, record: res.record, outfits: listCharacterOutfits(res.record) });
      },
    async toggleOutfitFavorite({ cardId = null, actorKey = '', name = '', outfitId = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name);
        const existing = data.records[key];
        if (!existing) return errResp(requestId, 'NOT_FOUND', '未找到该人物档案');
        const res = toggleCharacterOutfitFavorite(existing, outfitId);
        if (!res.ok) return errResp(requestId, 'OUTFIT_READONLY', res.error || '切换收藏失败');
        data.records[key] = res.record;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { outfit: res.outfit, record: res.record, outfits: listCharacterOutfits(res.record) });
      },
    async bindOutfitPreview({ cardId = null, actorKey = '', name = '', outfitId = '', imageId = '' } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const rawKey = normalizeActorKey(actorKey, name);
        if (!rawKey) return errResp(requestId, 'BAD_ACTOR_KEY', '请先选择一位人物');
        const { key: storageKey, data } = await api.characterStudio._loadStore(cid);
        const key = api.characterStudio._resolveRecordKey(data.records, rawKey, name);
        const existing = data.records[key];
        if (!existing) return errResp(requestId, 'NOT_FOUND', '未找到该人物档案');
        const res = bindOutfitPreviewImage(existing, outfitId, imageId);
        if (!res.ok) return errResp(requestId, 'NOT_FOUND', res.error || '绑定衣柜定妆照失败');
        data.records[key] = res.record;
        await api.characterStudio._saveStore(storageKey, data);
        return okResp(requestId, { outfit: res.outfit, record: res.record, outfits: listCharacterOutfits(res.record) });
      },
    async resolveActorPortraitMap({ cardId = null, rng = Math.random } = {}, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'global';
        const { data } = await api.characterStudio._loadStore(cid);
        const byKey = {};
        const byName = {};
        for (const rec of Object.values(data.records || {})) {
          if (!rec || (!rec.packAvatarUrl && !rec.portraits?.length)) continue;
          const displayed = resolveDisplayedPortrait(rec, { rng });
          if (!displayed?.imageUrl) continue;
          const entry = {
            actorKey: rec.actorKey,
            name: rec.name,
            imageUrl: displayed.imageUrl,
            portrait: displayed,
            poolSize: rec.randomPoolIds?.length || 0,
          };
          byKey[rec.actorKey] = entry;
          if (rec.name) byName[rec.name] = entry;
        }
        if (cid === 'jinhe.modern.county') {
          for (const [girlName, defaultUrl] of Object.entries(COUNTY_DEFAULT_PORTRAITS)) {
            if (byName[girlName]) continue;
            const entry = {
              actorKey: `actor:${girlName}`,
              name: girlName,
              imageUrl: defaultUrl,
              portrait: { id: `builtin:${girlName}`, imageUrl: defaultUrl, source: 'builtin_pack' },
              poolSize: 1,
            };
            byName[girlName] = entry;
            if (!byKey[entry.actorKey]) byKey[entry.actorKey] = entry;
          }
        }
        return okResp(requestId, { byKey, byName });
      }
  };
}
