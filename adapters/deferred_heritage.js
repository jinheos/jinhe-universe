/**
 * 金河宇宙 OS · 刻碑传世延迟服务（从 adapters/bridge.js 拆出）
 */
import { decodeStoneV1, encodeStoneV1 } from '../core/protocol_v1.js';
import { getCardMeta } from '../core/registry.js';
import { buildHistoricalDistortions } from '../core/transformer.js';

export function createService({ currentCapabilities, errResp, getSessionContext, getSessionEpoch, hostMode, okResp, store, withIdempotency }) {
  return {
      /**
       * 预览刻碑草稿（只校验、算指纹与失真预览，绝不写入）
       */
      async preview(stoneDraft, { requestId = null } = {}) {
        const encoded = await encodeStoneV1(stoneDraft);
        if (!encoded.ok) {
          return errResp(requestId, encoded.error.code, encoded.error.message, false, {
            errors: encoded.error.errors,
          });
        }
        return okResp(requestId, {
          ...encoded.data,
          distortions: buildHistoricalDistortions(encoded.data.stone),
        });
      },

      /**
       * 正式刻碑（幂等写库，仅存入本机收藏，绝不自动改绑其他旧聊天）
       */
      async publish(stoneObj, { expectedParent = undefined, requestId = null } = {}) {
        const epochAtStart = getSessionEpoch();
        const startCtx = hostMode ? getSessionContext() : null;
        return withIdempotency(requestId, 'heritage.publish', { stoneObj, expectedParent }, async () => {
          // 内核级隐私红线拦截：凡 canPublish === false 的卡片严禁导出公开石碑；《康乃馨俱乐部》允许发布公开街区石碑但强制剥离私密/会员字段
          const srcCardId = stoneObj?.source?.cardId || (hostMode ? startCtx?.cardId : null);
          const srcMeta = getCardMeta(srcCardId);
          if (srcMeta && srcMeta.canPublish === false) {
            return errResp(
              requestId,
              'FORBIDDEN_PUBLISH',
              `卡片「${srcMeta.title}」已锁定隐私保护红线，禁止刻录公开石碑`,
              false,
            );
          }
          if (hostMode) {
            const ctx = getSessionContext();
            if (
              getSessionEpoch() !== epochAtStart ||
              !ctx.cardId ||
              !ctx.chatKey ||
              ctx.isGroup ||
              ctx.source === 'group_disabled' ||
              (startCtx && (ctx.cardId !== startCtx.cardId || ctx.chatKey !== startCtx.chatKey))
            ) {
              return errResp(requestId, 'WRONG_SESSION', '仅允许在有效且未切换的单人会话中刻录石碑', false);
            }
            const curMeta = getCardMeta(ctx.cardId);
            if (curMeta && curMeta.canPublish === false) {
              return errResp(requestId, 'FORBIDDEN_PUBLISH', `当前卡片「${curMeta.title}」禁止刻录公开石碑`, false);
            }
            if (stoneObj?.source?.cardId && stoneObj.source.cardId !== ctx.cardId) {
              return errResp(requestId, 'WRONG_SESSION', '石碑来源卡片与当前会话卡片不一致，已拒绝跨卡刻碑', false);
            }
            if (!currentCapabilities().includes('heritage.publish')) {
              return errResp(requestId, 'NOT_ENABLED', '当前会话未启用 heritage.publish 刻碑能力', false);
            }
            // 写入前再次核验会话未发生切换且能力仍在
            const latestCtx = getSessionContext();
            if (
              getSessionEpoch() !== epochAtStart ||
              latestCtx.cardId !== ctx.cardId ||
              latestCtx.chatKey !== ctx.chatKey ||
              !currentCapabilities().includes('heritage.publish')
            ) {
              return errResp(requestId, 'WRONG_SESSION', '刻碑前检测到会话或授权状态变化，已取消写入', false);
            }
          }
          const verifySession = hostMode
            ? () => {
                const cur = getSessionContext();
                return (
                  getSessionEpoch() === epochAtStart &&
                  Boolean(startCtx) &&
                  cur.cardId === startCtx.cardId &&
                  cur.chatKey === startCtx.chatKey &&
                  currentCapabilities().includes('heritage.publish')
                );
              }
            : null;
          let sanitizedStoneObj = stoneObj;
          if (srcCardId === 'jinhe.modern.carnation' && stoneObj && typeof stoneObj === 'object') {
            const PRIVATE_CARNATION_TEST_RE = /(?:私密|包厢|会员名单|陪侍|暗室|秘约|VIP|私人关系|过夜|交易记录)/i;
            const PRIVATE_CARNATION_REPLACE_RE = /(?:私密|包厢|会员名单|陪侍|暗室|秘约|VIP|私人关系|过夜|交易记录)/gi;
            const scrubCarnationText = (val) => String(val ?? '').replace(PRIVATE_CARNATION_REPLACE_RE, '（公开街区传闻）');
            sanitizedStoneObj = JSON.parse(JSON.stringify(stoneObj));
            if (typeof sanitizedStoneObj.summary === 'string') sanitizedStoneObj.summary = scrubCarnationText(sanitizedStoneObj.summary);
            if (typeof sanitizedStoneObj.law === 'string') sanitizedStoneObj.law = scrubCarnationText(sanitizedStoneObj.law);
            else if (sanitizedStoneObj.law && typeof sanitizedStoneObj.law === 'object' && typeof sanitizedStoneObj.law.text === 'string') {
              sanitizedStoneObj.law.text = scrubCarnationText(sanitizedStoneObj.law.text);
            }
            if (Array.isArray(sanitizedStoneObj.sites)) {
              sanitizedStoneObj.sites = sanitizedStoneObj.sites
                .filter((s) => !(s && (s.isPrivate || s.private || PRIVATE_CARNATION_TEST_RE.test(String(typeof s === 'string' ? s : s.name || '')))))
                .map((s) => {
                  if (typeof s === 'string') return scrubCarnationText(s);
                  const next = { ...s };
                  if (typeof next.name === 'string') next.name = scrubCarnationText(next.name);
                  if (typeof next.note === 'string') next.note = scrubCarnationText(next.note);
                  return next;
                });
            }
            if (Array.isArray(sanitizedStoneObj.relics)) {
              sanitizedStoneObj.relics = sanitizedStoneObj.relics
                .filter((r) => !(r && (r.isPrivate || r.private || PRIVATE_CARNATION_TEST_RE.test(String(typeof r === 'string' ? r : r.name || '')))))
                .map((r) => {
                  if (typeof r === 'string') return scrubCarnationText(r);
                  const next = { ...r };
                  if (typeof next.name === 'string') next.name = scrubCarnationText(next.name);
                  return next;
                });
            }
            if (Array.isArray(sanitizedStoneObj.events)) {
              sanitizedStoneObj.events = sanitizedStoneObj.events
                .filter((ev) => !(ev && (ev.isPrivate || ev.private)))
                .map((ev) => {
                  if (typeof ev === 'string') return scrubCarnationText(ev);
                  const next = { ...ev };
                  if (typeof next.title === 'string') next.title = scrubCarnationText(next.title);
                  if (typeof next.text === 'string') next.text = scrubCarnationText(next.text);
                  return next;
                });
            }
          }
          const res = await store.saveStone(sanitizedStoneObj, { origin: 'local', expectedParent, verifySession });
          if (!res.ok) {
            return errResp(requestId, res.error.code, res.error.message, Boolean(res.error.retryable), res.error);
          }
          return okResp(requestId, res.data);
        });
      },

      async getBranchHead({ timelineId = '', branchId = 'main' } = {}, { requestId = null } = {}) {
        const tl = String(timelineId || '').trim();
        const br = String(branchId || 'main').trim() || 'main';
        if (!tl) return errResp(requestId, 'BAD_PARAMS', '缺少 timelineId');
        const head = await store.getHead(tl, br);
        return okResp(requestId, { head: head || null });
      },

      async export(sha256, { requestId = null } = {}) {
        const rec = await store.getStone(sha256);
        if (!rec) return errResp(requestId, 'BAD_CODE', '未找到指定石碑指纹');
        return okResp(requestId, { code: rec.code, sha256: rec.sha256, byteLength: rec.byteLength, stone: rec.stone });
      },

      async import(rawCode, { forceForeignSlot = false, requestId = null } = {}) {
        return withIdempotency(requestId, 'heritage.import', { rawCode, forceForeignSlot }, async () => {
          let codeToDecode = rawCode;
          let declaredSha256 = null;
          let declaredStone = null;
          if (rawCode && typeof rawCode === 'object') {
            codeToDecode = rawCode.code;
            declaredSha256 = rawCode.sha256 || null;
            declaredStone = rawCode.stone || null;
          } else if (typeof rawCode === 'string' && rawCode.trim().startsWith('{')) {
            try {
              const parsed = JSON.parse(rawCode.trim());
              if (parsed && typeof parsed === 'object' && typeof parsed.code === 'string') {
                if (parsed.format && parsed.format !== 'jinhe-stone-v1') {
                  return errResp(requestId, 'BAD_CODE', `不支持的石碑文件格式：${parsed.format}`);
                }
                codeToDecode = parsed.code;
                declaredSha256 = parsed.sha256 || null;
                declaredStone = parsed.stone || null;
              }
            } catch {
              return errResp(requestId, 'BAD_CODE', '石碑 JSON 文件格式损坏，无法解析');
            }
          }
          const decoded = await decodeStoneV1(codeToDecode);
          if (!decoded.ok) {
            return errResp(requestId, decoded.error.code, decoded.error.message, false, decoded.error);
          }
          if (declaredSha256 && String(declaredSha256).toLowerCase() !== String(decoded.data.sha256).toLowerCase()) {
            return errResp(requestId, 'BAD_CODE', '石碑文件中的 sha256 与石碑码内容不一致，已拒绝导入');
          }
          if (declaredStone && typeof declaredStone === 'object') {
            const reEnc = await encodeStoneV1(declaredStone);
            if (!reEnc.ok || reEnc.data.sha256 !== decoded.data.sha256) {
              return errResp(requestId, 'BAD_CODE', '石碑文件中的明文 stone 与石碑码不一致，已拒绝导入');
            }
          }
          const saved = await store.saveStone(decoded.data.stone, {
            origin: 'imported',
            forceForeignSlot,
          });
          if (!saved.ok) {
            return errResp(requestId, saved.error.code, saved.error.message, false, saved.error);
          }
          return okResp(requestId, {
            ...saved.data,
            distortions: buildHistoricalDistortions(decoded.data.stone),
          });
        });
      },
  };
}
