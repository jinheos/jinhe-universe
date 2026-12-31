import {visibleExcerpt} from '../core/universal_links.js';
import {resolveFeatureMaxTokens,responseOptions,inputLimits} from '../core/prompt_budget_center.js';
import { captureChatScope } from '../core/chat_scope.js';
import { evaluateLuanhongVisibility, scrubLuanhongLeak } from '../core/luanhong_gate.js';
import { stripReasoningTags } from '../core/scribe_assistants.js';
import { DEFAULT_BRANCH_KEY, resolveEffectiveBehavior, exploredScopeKey } from '../core/store.js';
import { getCardMeta } from '../core/registry.js';

export function createService({ getSessionContext, getSTContext, store, scribeAssistants, runRoutedCompletion, errResp, okResp, resolveScopedChatKey, loadDomain, api, hostMode, currentCapabilities }) {
  return {
    async scoutLocation(
        { buildingId = '', buildingName = '', timeText = '', openLabel = '', girlsSummary = '', spaceSummary = '' } = {},
        { requestId = null } = {},
      ) {
        const ctx = getSessionContext();
        const stCtx = getSTContext();
        const scopeGuard = captureChatScope(ctx);
        const settings = await store.getSettings();
        const lim = inputLimits(settings.promptBudgetCenter);
        const maxTokens = resolveFeatureMaxTokens(settings.promptBudgetCenter,'atlas');
        const scribeCfg = settings.scribeAssistants || {};
        const visibility = evaluateLuanhongVisibility({
          cardId: ctx?.cardId || null,
          campusStage: ctx?.campusStage ?? 0,
          explicitlyUnlocked: Boolean(ctx?.luanhongUnlocked),
        });
        const scrub = (s) => scrubLuanhongLeak(String(s || ''), visibility);

        const chatMessages = Array.isArray(stCtx?.chat)
          ? stCtx.chat
          : Array.isArray(ctx?.messages)
            ? ctx.messages
            : [];
        const recentExcerpt = chatMessages
          .slice(-lim.mapFloors)
          .map((m, idx) => {
            const raw = visibleExcerpt({...m,mes:m?.mes ?? m?.text ?? m?.content ?? ''});
            if (!raw) return '';
            const who = m?.is_user ? '玩家' : String(m?.name || '剧情');
            return `[近楼${idx + 1}·${who}] ${scrub(raw).slice(0, lim.mapText||Infinity)}`;
          })
          .filter(Boolean)
          .join('\n');

        const systemContent = [
          '你是金河县城活态世界踩点侦察员。请结合当前剧情、时刻与该建筑的营业状态、常驻人物和 L1/L2/L3 空间结构，生成一段身临其境的「此时此刻该建筑实况风声」（120~180字）以及 2 个可直接进场开演的切入行动选项。',
          '严格输出纯 JSON 对象，不要任何前后解释：{"summary":"此刻店内外气氛、谁在里面正在干嘛、有什么可乘之机","hooks":[{"label":"简短行动名(8~14字)","prompt":"以第一人称我开头的可直接发送的生动进场动作(35~70字)"}]}',
        ].join('\n');

        const userContent = [
          `目标建筑：${scrub(buildingName || buildingId)}`,
          `当前时间：${scrub(timeText || ctx?.timeText || '今晚')}｜营业状态：${scrub(openLabel)}`,
          girlsSummary ? `此地相关人物：${scrub(girlsSummary)}` : '',
          spaceSummary ? `空间层级：${scrub(spaceSummary)}` : '',
          recentExcerpt ? `最近主剧情：\n${recentExcerpt}` : '',
          '请输出严格合法的 JSON：',
        ].filter(Boolean).join('\n\n');

        const promptMessages = [
          { role: 'system', content: systemContent },
          { role: 'user', content: userContent },
        ];

        let rawOut = '';
        let aiSource = 'assistant';
        let subRes = await runRoutedCompletion('tingfeng', 'diaryClerk', promptMessages, scribeCfg, {
          timeoutMs: 22000,
          maxTokens,
          temperature: 0.85,
        });
        if (!subRes?.ok && subRes?.reason === 'UNCONFIGURED') {
          subRes = await scribeAssistants.runCompletion('chiefEditor', promptMessages, scribeCfg, {
            timeoutMs: 22000,
            maxTokens,
            temperature: 0.85,
          });
        }
        if (subRes?.ok && String(subRes.text || '').trim()) {
          rawOut = String(subRes.text);
        } else if (typeof stCtx?.generateRaw === 'function') {
          aiSource = 'st_main_raw';
          try {
            const hostRes = await stCtx.generateRaw({ prompt: userContent, systemPrompt: systemContent, ...responseOptions(maxTokens), quietToLoud: false });
            if (typeof hostRes === 'string' && hostRes.trim()) rawOut = hostRes;
          } catch {}
        }
        if (!rawOut && typeof stCtx?.generateQuietPrompt === 'function') {
          aiSource = 'st_main_quiet';
          try {
            const hostRes = await stCtx.generateQuietPrompt({quietPrompt:`${systemContent}\n\n${userContent}`,quietToLoud:false,skipWIAN:true,...responseOptions(maxTokens)});
            if (typeof hostRes === 'string' && hostRes.trim()) rawOut = hostRes;
          } catch {}
        }
        if (!scopeGuard.isCurrent(getSessionContext())) {
          return errResp(requestId, 'SESSION_CHANGED', '聊天会话已切换，已丢弃过期踩点情报');
        }
        if (!rawOut.trim()) {
          return errResp(
            requestId,
            'AI_UNAVAILABLE',
            '未检测到可用 AI 模型：请确认酒馆主模型已连接，或在「金河中枢 → 文房副手」配置轻量副模型后再探听实时风声。',
          );
        }
        const cleaned = scrub(stripReasoningTags(rawOut)).trim();
        const m = cleaned.match(/\{[\s\S]*\}/);
        if (!m) return errResp(requestId, 'BAD_AI_JSON', '模型返回格式未对齐 JSON，请重试');
        try {
          const parsed = JSON.parse(m[0]);
          return okResp(requestId, {
            buildingId,
            buildingName,
            source: aiSource,
            summary: scrub(parsed.summary || '').slice(0, lim.mapSummary||Infinity),
            hooks: Array.isArray(parsed.hooks)
              ? parsed.hooks.slice(0, 3).map((x) => ({
                  label: scrub(x?.label || '').slice(0, 32),
                  prompt: scrub(x?.prompt || '').slice(0, 160),
                })).filter((x) => x.label && x.prompt)
              : [],
          });
        } catch {
          return errResp(requestId, 'BAD_AI_JSON', '模型返回的 JSON 解析失败，请重试');
        }
      },
    async setLocalMapImageUrl({ mapId = '', url = '', variant = 'day' } = {}, { requestId = null } = {}) {
        const cleanId = String(mapId || '').trim().slice(0, 48);
        if (!cleanId || cleanId === '__proto__' || cleanId === 'constructor' || cleanId === 'prototype') {
          return errResp(requestId, 'BAD_CODE', '缺少有效的地图编号');
        }
        const isNight = String(variant || 'day').trim().toLowerCase() === 'night';
        const storeKey = isNight ? 'localMapNightImageUrls' : 'localMapImageUrls';
        const rawUrl = String(url || '').trim().replace(/\\/g, '/').slice(0, 600);
        if (rawUrl) {
          const safe =
            !rawUrl.startsWith('//') &&
            !/(?:^|\/)\.\.(?:\/|$)/.test(rawUrl) &&
            !/^(?:javascript|vbscript|file):/i.test(rawUrl) &&
            !/\.svg(?:[?#]|$)/i.test(rawUrl) &&
            !/svg\+xml/i.test(rawUrl) &&
            (/^(?:https?:\/\/|\/(?!\/))/i.test(rawUrl) || /^assets\/[A-Za-z0-9_.\-\/]+\.(?:png|jpe?g|webp|avif|gif)$/i.test(rawUrl));
          if (!safe) {
            return errResp(requestId, 'UNSAFE_URL', '请输入合法的 http(s) 图床图片外链或站内图片路径（不支持 svg 或脚本协议）');
          }
        }
        const updated = await store.updateSettings((s) => {
          const map = s[storeKey] && typeof s[storeKey] === 'object' ? { ...s[storeKey] } : {};
          if (rawUrl) map[cleanId] = rawUrl;
          else delete map[cleanId];
          s[storeKey] = map;
          return s;
        });
        return okResp(requestId, { mapId: cleanId, variant: isNight ? 'night' : 'day', url: updated[storeKey]?.[cleanId] || '' });
      },
    async markExplored({ cardId, chatKey, branchKey = null, nodeId }, { requestId = null } = {}) {
        const ctx = getSessionContext();
        const res = await store.markExploredNode({
          cardId: cardId || ctx.cardId || 'none',
          chatKey: resolveScopedChatKey(chatKey, ctx) || 'standalone',
          branchKey: branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY,
          nodeId,
        });
        if (!res.ok) return errResp(requestId, res.error.code, res.error.message);
        return okResp(requestId, res.data);
      },
    async getOverlayState({
        cardId,
        chatKey,
        branchKey = null,
        creatorFullView = false,
        volumeIndex,
        campusStage,
        luanhongUnlocked,
      } = {}) {
        const ctx = getSessionContext();
        const cid = cardId || ctx.cardId || 'jinhe.modern.county';
        const ckey = resolveScopedChatKey(chatKey, ctx) || 'standalone';
        const bkey = branchKey || ctx.branchKey || DEFAULT_BRANCH_KEY;
        const { loadAtlasData, buildAtlasOverlayState } = await loadDomain('atlas_engine');
        const [atlas, lmRes, chList, settings, wbBind, allCanons] = await Promise.all([
          loadAtlasData(),
          api.landmarks.resolve({ cardId: cid, chatKey: ckey, branchKey: bkey }),
          store.listChronicles({ cardId: cid, chatKey: ckey, branchAnchor: bkey, includeVoided: false }),
          store.getSettings(),
          store.getWorldbookBinding ? store.getWorldbookBinding({ cardId: cid, chatKey: ckey, branchKey: bkey }) : Promise.resolve(null),
          store.listEraCanons ? store.listEraCanons() : Promise.resolve([]),
        ]);
        const effective = resolveEffectiveBehavior(settings, {
          cardId: cid,
          chatKey: ckey,
          branchKey: bkey,
          capabilities: hostMode ? currentCapabilities() : null,
          hostMode,
        });
        const allowCrossEra = Boolean(effective.allowCrossEraHistory);
        const cardEra = getCardMeta(cid)?.era || (cid === 'jinhe.wasteland.torch' ? 'wasteland' : 'modern');
        let eraCanons = [];
        if (allowCrossEra && Array.isArray(allCanons) && allCanons.length > 0) {
          if (wbBind?.canonKey) {
            const bound = allCanons.find((c) => c.canonKey === wbBind.canonKey);
            if (bound) eraCanons = [bound];
          } else {
            eraCanons = allCanons.filter((c) => c.locked && c.targetEra === cardEra);
          }
        }
        const exploredNodeIds = settings.exploredNodesByChat?.[exploredScopeKey(cid, ckey, bkey)] || [];
        return okResp(
          null,
          buildAtlasOverlayState({
            atlas,
            cardId: cid,
            landmarks: lmRes.data || [],
            chronicles: chList || [],
            capsules: settings.capsules || [],
            eraCanons,
            allowCrossEraHistory: allowCrossEra,
            exploredNodeIds,
            creatorFullView,
            ...(volumeIndex !== undefined ? { volumeIndex } : {}),
            campusStage: campusStage ?? ctx.campusStage ?? 0,
            luanhongUnlocked: luanhongUnlocked ?? Boolean(ctx.luanhongUnlocked),
          }),
        );
      }
  };
}
