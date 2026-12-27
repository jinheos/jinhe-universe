/**
 * 金河宇宙 OS 7.0 · 旗舰资料片 1 涌现式动态世界服务
 *
 * 严格遵循：
 * - 未启用主线 DLC 时，getPromptSlice() 严格返回 ""（0 字符、0 Token）。
 * - 无固定 A/B 选项，通过 rollNextDrama + recordFreeformOutcome 驱动无穷变化。
 */

import {
  ADULT_CONTRAST_MOTIFS,
  DLC1_CAMPAIGN_ID,
  DLC1_GIRL_PROFILES,
  DLC1_HIGH_CONTRAST_VENUES,
  DLC_CAMPAIGNS,
  FACTION_MOVES,
  composeAdultDirectorSlice,
  createDefaultDlcCampaignState,
  getCorruptionStage,
  recordFreeformOutcome,
  rollEmergentDrama,
} from '../../core/dlc_rpg_campaigns.js';

const DEFAULT_STORAGE_KEY = 'jinhe_os7_dlc_rpg_campaigns_v2';

function cloneJson(obj) {
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch {
    return null;
  }
}

export function createDlcCampaignService({ memStore, okResp, errResp, storageKey, getPresetFilter } = {}) {
  const storeMap = memStore || new Map();
  const key = storageKey || DEFAULT_STORAGE_KEY;
  const ok = okResp || ((data) => ({ ok: true, data }));
  const err = errResp || ((error) => ({ ok: false, error }));

  function excluded() {
    const filter = getPresetFilter?.();
    return filter?.active ? DLC1_GIRL_PROFILES.filter(p => filter.hit(p.name)).map(p => p.id) : [];
  }

  function unavailable(camp, ids) {
    const drama = camp.currentDrama;
    return [camp.focusGirlId, drama?.primaryGirlId, drama?.coStarGirlId].some(id => ids.includes(id));
  }

  function visiblePrompt(state, options = {}) {
    const ids = excluded();
    if (!ids.length) return composeAdultDirectorSlice(state, options);
    if (ids.includes(options.girlId) || unavailable(state.campaigns[DLC1_CAMPAIGN_ID], ids)) return '';
    return getPresetFilter().mask(composeAdultDirectorSlice(state, { ...options, excludedIds: ids }));
  }

  function resolveKey(scopeKey) {
    const clean = String(scopeKey || '').trim();
    return clean ? `${key}::${clean}` : key;
  }

  function loadState(scopeKey = '') {
    const base = createDefaultDlcCampaignState();
    const k = resolveKey(scopeKey);
    try {
      const raw = typeof localStorage !== 'undefined'
        ? localStorage.getItem(k)
        : storeMap.get(k) || null;
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return base;
      return {
        ...base,
        ...parsed,
        campaigns: {
          ...base.campaigns,
          ...(parsed.campaigns || {}),
          [DLC1_CAMPAIGN_ID]: {
            ...base.campaigns[DLC1_CAMPAIGN_ID],
            ...(parsed.campaigns?.[DLC1_CAMPAIGN_ID] || {}),
            girls: {
              ...base.campaigns[DLC1_CAMPAIGN_ID].girls,
              ...(parsed.campaigns?.[DLC1_CAMPAIGN_ID]?.girls || {}),
            },
          },
        },
      };
    } catch {
      return base;
    }
  }

  function saveState(state, scopeKey = '') {
    const serialized = JSON.stringify(state);
    const k = resolveKey(scopeKey);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(k, serialized);
      } else {
        storeMap.set(k, serialized);
      }
    } catch {
      storeMap.set(k, serialized);
    }
    return state;
  }

  function getSnapshot({ scopeKey = '' } = {}) {
    const state = loadState(scopeKey);
    const camp = state.campaigns[DLC1_CAMPAIGN_ID];
    const isActive = state.activeCampaignId === DLC1_CAMPAIGN_ID;
    const ids = excluded();
    const visibleCamp = cloneJson(camp);
    if (unavailable(camp, ids)) visibleCamp.currentDrama = null;
    if (ids.includes(camp.focusGirlId)) visibleCamp.focusGirlId = null;
    if (ids.includes(camp.coStarGirlId)) visibleCamp.coStarGirlId = null;
    for (const id of ids) delete visibleCamp.girls[id];
    const snapshot = {
      scopeKey,
      activeCampaignId: state.activeCampaignId,
      isActive,
      catalog: DLC_CAMPAIGNS,
      campaign: visibleCamp,
      meta: {
        profiles: DLC1_GIRL_PROFILES,
        factionMoves: FACTION_MOVES,
        motifs: ADULT_CONTRAST_MOTIFS,
        venues: DLC1_HIGH_CONTRAST_VENUES,
      },
      promptSlice: visiblePrompt(state),
    };
    return ok(getPresetFilter?.().view(snapshot) ?? snapshot);
  }

  function activateCampaign(campaignId = DLC1_CAMPAIGN_ID, { scopeKey = '' } = {}) {
    if (!DLC_CAMPAIGNS[campaignId]) return err(`未知资料片 ID: ${campaignId}`);
    const state = loadState(scopeKey);
    state.activeCampaignId = campaignId;
    const camp = state.campaigns[DLC1_CAMPAIGN_ID];
    if (!camp.currentDrama) {
      rollEmergentDrama(camp, { excludedIds: excluded() });
    }
    saveState(state, scopeKey);
    return getSnapshot({ scopeKey });
  }

  function deactivateCampaign({ scopeKey = '' } = {}) {
    const state = loadState(scopeKey);
    state.activeCampaignId = null;
    saveState(state, scopeKey);
    return getSnapshot({ scopeKey });
  }

  function rollNextDrama(options = {}) {
    const scopeKey = options.scopeKey || '';
    const state = loadState(scopeKey);
    if (state.activeCampaignId !== DLC1_CAMPAIGN_ID) {
      return err('请先启用《暗涌金河 · 欲海假面》资料片');
    }
    const camp = state.campaigns[DLC1_CAMPAIGN_ID];
    const ids = excluded();
    if (ids.includes(options.girlId) || ids.includes(options.coStarGirlId)) return err('该人物在本局已隐藏。');
    const drama = rollEmergentDrama(camp, { ...options, excludedIds: ids });
    saveState(state, scopeKey);
    return ok({
      drama,
      factions: cloneJson(camp.factions),
      promptSlice: visiblePrompt(state),
    });
  }

  function recordOutcome(payload = {}) {
    const scopeKey = payload.scopeKey || '';
    const state = loadState(scopeKey);
    if (state.activeCampaignId !== DLC1_CAMPAIGN_ID) {
      return err('资料片未启用，无法写入因果账本');
    }
    const camp = state.campaigns[DLC1_CAMPAIGN_ID];
    const ids = excluded();
    if (ids.includes(payload.girlId || camp.focusGirlId) || ids.includes(payload.coStarGirlId) ||
        getPresetFilter?.().hit(payload.note)) return err('当前记录涉及已隐藏人物。');
    const res = recordFreeformOutcome(camp, payload);
    if (!res.ok) return err(res.error);
    saveState(state, scopeKey);
    return ok({
      ...res,
      promptSlice: visiblePrompt(state, { girlId: payload.girlId }),
    });
  }

  function getPromptSlice(context = {}) {
    const scopeKey = context.scopeKey || '';
    const state = loadState(scopeKey);
    return visiblePrompt(state, context);
  }

  function getGirlDetail(girlId) {
    if (excluded().includes(girlId)) return err('该人物在本局已隐藏。');
    const state = loadState();
    const girl = state.campaigns[DLC1_CAMPAIGN_ID]?.girls?.[girlId];
    const profile = DLC1_GIRL_PROFILES.find((g) => g.id === girlId);
    if (!girl || !profile) return err(`未知角色: ${girlId}`);
    return ok({
      ...profile,
      state: { ...girl, stage: getCorruptionStage(girl.corrupt) },
    });
  }

  return {
    getSnapshot,
    activateCampaign,
    deactivateCampaign,
    rollNextDrama,
    recordOutcome,
    getPromptSlice,
    getGirlDetail,
  };
}
