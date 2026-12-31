/**
 * 金河宇宙 OS 8.5 · P8 县城特色玩法（谁是卧底 + 11 应用群映射）与钱包只结算一次引擎（懒加载，零 DOM）
 */

export const COUNTY_P8_APP_GROUPS = Object.freeze([
  { id: 'browser_news', label: '金河浏览器/县报/热词', route: 'county_browser', reuse: ['core/phone_media_suite.js', 'core/phone_v85_history.js'] },
  { id: 'undercover', label: '谁是卧底', route: 'app_undercover', reuse: ['core/phone_v85_life.js'] },
  { id: 'commissions', label: '同城委托', route: 'county_commissions', reuse: ['ui/county_gameplay_apps.js'] },
  { id: 'shop_delivery', label: '美团/金河淘货/外卖/礼物', route: 'app_meituan', reuse: ['ui/phone_county_apps.js'] },
  { id: 'night_market', label: '金河江湖/不夜城/风声黑市', route: 'app_jianghu', reuse: ['ui/phone_county_apps.js'] },
  { id: 'garage_estate', label: '车库/车行/房产', route: 'county_garage', reuse: ['core/county_gameplay_engine.js', 'core/county_purchasable_properties.js'] },
  { id: 'investigate', label: '大调查/大采访/攻略', route: 'county_media_suite', reuse: ['core/phone_media_suite.js'] },
  { id: 'wardrobe_camera', label: '衣柜/相机/手机相册', route: 'app_camera', reuse: ['core/phone_image_gen.js'] },
  { id: 'notes_calendar', label: '私人备忘录与生活日历', route: 'app_notes', reuse: ['core/phone_v85_history.js', 'core/phone_v85_trip.js'] },
  { id: 'app_store', label: '应用商店（推荐/分类/创作/我的）', route: 'app_store', reuse: ['ui/market.js', 'core/market_compiler.js', 'core/market_scene.js'] },
]);

/** 应用商店（原「应用工坊」正式改名）：普通玩家默认逛推荐，想做应用再进创作 */
export const PHONE_APP_STORE_SPEC = Object.freeze({
  displayName: '应用商店',
  route: 'app_store',
  defaultTab: 'recommended',
  tabs: Object.freeze([
    { id: 'recommended', label: '推荐' },
    { id: 'categories', label: '分类' },
    { id: 'create', label: '创作' },
    { id: 'mine', label: '我的' },
  ]),
});

/** 手机相册边界：保留真实手机照片体验，立绘库/图床维护/废图清单导出/生图配置归大中枢 */
export const PHONE_ALBUM_SCOPE = Object.freeze({
  phoneFeatures: Object.freeze([
    'player_photos', 'friend_received_images', 'wechat_saved_images',
    'player_saved_story_images', 'favorites', 'album_categories', 'share_image', 'more_menu_mark_junk',
  ]),
  hubOnlyFeatures: Object.freeze([
    'full_portrait_library', 'portrait_asset_admin', 'image_host_maintenance',
    'export_junk_manifest', 'image_channel_config',
  ]),
});

/** 手机相机动作：自动读取场景/穿搭/天气调用大中枢生图服务，未配置时给出双键轻引导 */
export function createPhoneCameraAction({
  mode = 'photo', // 'photo' | 'selfie' | 'group'
  targetActor = null,
  placeName = '',
  outfit = '',
  weather = '',
  lens = 'standard',
  filter = 'natural',
  imageServiceReady = false,
} = {}) {
  if (!imageServiceReady) {
    return {
      ok: false,
      code: 'IMAGE_SERVICE_UNCONFIGURED',
      message: '还没有连接生图服务。',
      requiresManualPromptForm: false,
      actions: [
        { id: 'open_hub_settings', label: '去设置', hubTarget: 'hub_image_service', returnTo: 'app_camera' },
        { id: 'pick_from_album', label: '从相册选择', route: 'album' },
      ],
    };
  }
  return {
    ok: true,
    mode,
    requiresManualPromptForm: false,
    autoContext: {
      placeName: String(placeName || ''),
      targetName: String(targetActor?.name || ''),
      appearance: String(targetActor?.appearance || ''),
      outfit: String(outfit || targetActor?.outfit || ''),
      weather: String(weather || ''),
      lens: String(lens || 'standard'),
      filter: String(filter || 'natural'),
    },
    postActions: ['save_album', 'send_wechat', 'post_moments'],
  };
}

/** 显式归属大中枢管理、不在随身机默认展示的系统域（允许玩家主动固定快捷方式到第三屏） */
export const HUB_DELEGATED_DOMAINS = Object.freeze([
  { id: 'taishiling_memory', label: '金河太史令（记忆/编年/伏笔/AI总结）', phoneBridge: 'notes_confirm_handoff', pinnable: true },
  { id: 'var_cheat_people', label: '变量修改/金手指/人物关系管理/诊断', phoneBridge: 'settings_hub_shortcut', pinnable: true },
  { id: 'portrait_world_admin', label: '立绘库/图床维护/万世舆图管理/全局经济管理', phoneBridge: 'settings_hub_shortcut', pinnable: true },
  { id: 'tianjige_stele_launcher', label: '天机阁/万世留痕/万世列传/世界启动器/备份恢复', phoneBridge: 'settings_hub_shortcut', pinnable: true },
  { id: 'ai_service_settings', label: 'AI 模型/生图服务/语音服务/世界书与提示词配置', phoneBridge: 'feature_connection_status', pinnable: false },
]);

/**
 * 1. 谁是卧底本地确定性规则引擎（4 人座位、身份私看、轮次、投票、平票与揭晓，绝不泄露底牌）
 */
export function createUndercoverGame({
  seats = [],
  civilianWord = '奶茶',
  undercoverWord = '咖啡',
  undercoverIndex = 1,
} = {}) {
  if (!Array.isArray(seats) || seats.length !== 4) {
    throw new Error('谁是卧底需要恰好 4 个座位');
  }
  const ucIdx = Math.abs(Number(undercoverIndex) || 0) % 4;
  const players = seats.map((s, i) => ({
    seatId: String(s.id || `seat_${i}`),
    name: String(s.name || `玩家${i + 1}`),
    role: i === ucIdx ? 'undercover' : 'civilian',
    word: i === ucIdx ? String(undercoverWord) : String(civilianWord),
    alive: true,
  }));

  let phase = 'speaking'; // 'speaking' | 'voting' | 'paused' | 'finished'
  let round = 1;
  let winner = '';
  const speeches = [];
  const votesByRound = new Map();

  return {
    getPlayerView(seatId) {
      const me = players.find((p) => p.seatId === String(seatId));
      if (!me) return null;
      // 严禁把他人身份或底牌放进单人视角
      return {
        seatId: me.seatId,
        name: me.name,
        myWord: me.word,
        alive: me.alive,
        phase,
        round,
        publicSpeeches: speeches.map((s) => ({ round: s.round, seatId: s.seatId, name: s.name, text: s.text })),
        aliveSeats: players.filter((p) => p.alive).map((p) => ({ seatId: p.seatId, name: p.name })),
      };
    },

    submitSpeech(seatId, text) {
      if (phase !== 'speaking') return { ok: false, code: 'WRONG_PHASE' };
      const p = players.find((x) => x.seatId === String(seatId) && x.alive);
      if (!p) return { ok: false, code: 'INVALID_SEAT' };
      speeches.push({ round, seatId: p.seatId, name: p.name, text: String(text || '').trim() });
      const aliveIds = new Set(players.filter((x) => x.alive).map((x) => x.seatId));
      const spokenIds = new Set(speeches.filter((s) => s.round === round).map((s) => s.seatId));
      if (spokenIds.size >= aliveIds.size) phase = 'voting';
      return { ok: true, phase };
    },

    pauseOnFailure() {
      if (phase !== 'finished') phase = 'paused';
      return { phase, secretLeaked: false };
    },

    resume() {
      if (phase === 'paused') phase = 'speaking';
      return { phase };
    },

    submitVote(voterSeatId, targetSeatId) {
      if (phase !== 'voting') return { ok: false, code: 'WRONG_PHASE' };
      const voter = players.find((x) => x.seatId === String(voterSeatId) && x.alive);
      const target = players.find((x) => x.seatId === String(targetSeatId) && x.alive);
      if (!voter || !target) return { ok: false, code: 'INVALID_VOTE' };
      if (!votesByRound.has(round)) votesByRound.set(round, new Map());
      votesByRound.get(round).set(voter.seatId, target.seatId);
      return { ok: true };
    },

    tallyVotes() {
      if (phase !== 'voting') return { ok: false, code: 'WRONG_PHASE' };
      const map = votesByRound.get(round) || new Map();
      const counts = new Map();
      for (const tid of map.values()) counts.set(tid, (counts.get(tid) || 0) + 1);
      const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
      if (sorted.length === 0) return { ok: false, code: 'NO_VOTES' };
      // 平票无人出局，进入下一轮
      if (sorted.length > 1 && sorted[0][1] === sorted[1][1]) {
        round += 1;
        phase = 'speaking';
        return { ok: true, tie: true, eliminated: null, phase, round };
      }
      const elimId = sorted[0][0];
      const elim = players.find((p) => p.seatId === elimId);
      elim.alive = false;
      const aliveUc = players.filter((p) => p.alive && p.role === 'undercover').length;
      const aliveCiv = players.filter((p) => p.alive && p.role === 'civilian').length;
      if (aliveUc === 0) {
        phase = 'finished';
        winner = 'civilian';
      } else if (aliveCiv <= 1) {
        phase = 'finished';
        winner = 'undercover';
      } else {
        round += 1;
        phase = 'speaking';
      }
      return {
        ok: true,
        tie: false,
        eliminated: { seatId: elim.seatId, name: elim.name },
        phase,
        winner,
        reveal: phase === 'finished' ? players.map((p) => ({ seatId: p.seatId, name: p.name, role: p.role, word: p.word })) : null,
      };
    },
  };
}

/**
 * 2. 钱包只结算一次引擎（覆盖 P8 七类交易场景与 SAVE_UNCERTAIN 锁）
 */
export function createWalletSettleOnceEngine({
  mode = 'county', // 'county' | 'universal'
  declarations = {},
  authorizedApps = [],
  walletsFen = {},
  inventory = {},
  escrowFen = {},
  capacity = {},
} = {}) {
  const authSet = new Set(authorizedApps.map(String));
  const balances = new Map(Object.entries(walletsFen).map(([k, v]) => [k, Math.round(Number(v) || 0)]));
  const stock = new Map(Object.entries(inventory).map(([k, v]) => [k, Math.max(0, Math.round(Number(v) || 0))]));
  const escrow = new Map(Object.entries(escrowFen).map(([k, v]) => [k, Math.max(0, Math.round(Number(v) || 0))]));
  const cap = new Map(Object.entries(capacity).map(([k, v]) => [k, Math.max(0, Math.round(Number(v) || 0))]));
  const quotes = new Map();
  const receipts = new Map(); // requestId -> receipt
  const uncertainLocks = new Set(); // requestId locked by SAVE_UNCERTAIN
  const reversals = [];
  let seq = 0;

  return {
    createQuote({
      appId = '',
      scenario = 'buy', // flower_restock | unique_book | repair_escrow | photo_deposit | errand_cancel | group_full | club_sub
      itemId = '',
      buyerId = 'player',
      sellerId = 'merchant',
      qty = 1,
      unitPriceFen = 0,
      feeFen = 0,
      discountFen = 0,
      trial = false,
      version = 1,
    } = {}) {
      const totalFen = Math.max(0, Math.round(qty * unitPriceFen + feeFen - discountFen));
      seq += 1;
      const quoteId = `q_${seq}`;
      const canSettle = Boolean(
        mode === 'county'
        && !trial
        && declarations?.countyPhone?.pay
        && declarations?.appEcosystem?.economy
        && Number(declarations?.economyVersion) >= 2
        && authSet.has(String(appId)),
      );
      const quote = {
        quoteId,
        appId: String(appId),
        scenario,
        itemId: String(itemId),
        buyerId: String(buyerId),
        sellerId: String(sellerId),
        qty: Math.max(1, Math.round(Number(qty) || 1)),
        unitPriceFen: Math.round(Number(unitPriceFen) || 0),
        feeFen: Math.round(Number(feeFen) || 0),
        discountFen: Math.round(Number(discountFen) || 0),
        totalFen,
        version: Number(version) || 1,
        trial: Boolean(trial),
        kind: canSettle ? 'payable' : 'proposal',
        stockAtQuote: stock.has(itemId) ? stock.get(itemId) : null,
      };
      quotes.set(quoteId, quote);
      return quote;
    },

    commitQuote(quoteId, { requestId = '', expectedVersion = null, simulateSaveUncertain = false, crossTabVersion = null, noticeFailed = false } = {}) {
      const q = quotes.get(quoteId);
      if (!q) return { ok: false, code: 'QUOTE_NOT_FOUND' };
      const reqKey = String(requestId || quoteId);

      // 幂等：已有正式收据时只查原单，绝不二次扣款
      if (receipts.has(reqKey)) {
        return { ok: true, duplicateBlocked: true, receipt: { ...receipts.get(reqKey) } };
      }
      // SAVE_UNCERTAIN 锁住后续提交，只允许查单
      if (uncertainLocks.has(reqKey)) {
        return { ok: false, code: 'SAVE_UNCERTAIN_LOCKED', error: '该笔交易回执待核对，禁止重复提交' };
      }
      if (q.trial) {
        return { ok: true, trialZeroCharge: true, chargedFen: 0 };
      }
      if (q.kind !== 'payable') {
        return { ok: false, code: 'UNAUTHORIZED_OR_PROPOSAL_ONLY', chargedFen: 0 };
      }
      if (expectedVersion !== null && expectedVersion !== q.version) {
        return { ok: false, code: 'QUOTE_CHANGED_RECONFIRM' };
      }
      if (crossTabVersion !== null && crossTabVersion !== q.version) {
        return { ok: false, code: 'CROSS_TAB_CONFLICT' };
      }
      if (q.itemId && stock.has(q.itemId) && stock.get(q.itemId) < q.qty) {
        return { ok: false, code: 'OUT_OF_STOCK' };
      }
      if (q.scenario === 'group_full' && cap.has(q.itemId) && cap.get(q.itemId) <= 0) {
        return { ok: false, code: 'GROUP_FULL' };
      }
      const buyerBal = balances.get(q.buyerId) || 0;
      if (buyerBal < q.totalFen) {
        return { ok: false, code: 'INSUFFICIENT_BALANCE' };
      }

      if (simulateSaveUncertain) {
        uncertainLocks.add(reqKey);
        return { ok: false, code: 'SAVE_UNCERTAIN', locked: true };
      }

      // 唯一一次落账
      balances.set(q.buyerId, buyerBal - q.totalFen);
      if (q.scenario === 'repair_escrow' || q.scenario === 'photo_deposit') {
        escrow.set(reqKey, (escrow.get(reqKey) || 0) + q.totalFen);
      } else {
        balances.set(q.sellerId, (balances.get(q.sellerId) || 0) + q.totalFen);
      }
      if (q.itemId && stock.has(q.itemId)) stock.set(q.itemId, stock.get(q.itemId) - q.qty);
      if (q.scenario === 'group_full' && cap.has(q.itemId)) cap.set(q.itemId, cap.get(q.itemId) - 1);

      const receipt = {
        receiptId: `rcpt_${reqKey}`,
        requestId: reqKey,
        quoteId: q.quoteId,
        scenario: q.scenario,
        buyerId: q.buyerId,
        sellerId: q.sellerId,
        totalFen: q.totalFen,
        escrowHeld: q.scenario === 'repair_escrow' || q.scenario === 'photo_deposit',
        noticePendingRetry: Boolean(noticeFailed),
      };
      receipts.set(reqKey, receipt);
      return { ok: true, duplicateBlocked: false, receipt: { ...receipt } };
    },

    resolveUncertainReceipt(requestId, { confirmedOnCard = false, receiptData = null } = {}) {
      const reqKey = String(requestId || '');
      uncertainLocks.delete(reqKey);
      if (confirmedOnCard && receiptData) {
        receipts.set(reqKey, { ...receiptData, requestId: reqKey });
        return { ok: true, recovered: true, receipt: receipts.get(reqKey) };
      }
      return { ok: true, recovered: false };
    },

    refundReceipt(requestId) {
      const reqKey = String(requestId || '');
      const orig = receipts.get(reqKey);
      if (!orig) return { ok: false, code: 'RECEIPT_NOT_FOUND' };
      if (reversals.some((r) => r.originalReceiptId === orig.receiptId)) {
        return { ok: false, code: 'ALREADY_REFUNDED' };
      }
      const held = escrow.get(reqKey) || 0;
      if (held >= orig.totalFen) {
        escrow.set(reqKey, held - orig.totalFen);
      } else {
        balances.set(orig.sellerId, (balances.get(orig.sellerId) || 0) - orig.totalFen);
      }
      balances.set(orig.buyerId, (balances.get(orig.buyerId) || 0) + orig.totalFen);
      const rev = {
        reversalId: `rev_${orig.receiptId}`,
        originalReceiptId: orig.receiptId,
        amountFen: orig.totalFen,
      };
      reversals.push(rev);
      // 严禁删除原收据
      return { ok: true, reversal: rev, originalPreserved: receipts.has(reqKey) };
    },

    getSnapshot() {
      return {
        balances: Object.fromEntries(balances.entries()),
        stock: Object.fromEntries(stock.entries()),
        escrow: Object.fromEntries(escrow.entries()),
        capacity: Object.fromEntries(cap.entries()),
        receiptCount: receipts.size,
        reversalCount: reversals.length,
      };
    },
  };
}
