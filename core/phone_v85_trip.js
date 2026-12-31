/**
 * 金河宇宙 OS 8.5 · P7 地图三态点击、微信邀约与约定状态机（懒加载，零 DOM）
 *
 * 严格区分：
 * - 「本次提醒已处理(reminderHandled)」与「约会确实完成(meetingCompleted)」；
 * - 「本人到达(player_arrived)」与「双方见面(met_together)」；
 * - 改约提议不销毁原约，新时间确认后作废旧版本提醒；
 * - 同一人物同一天可共存多个约定（按 appointmentId 隔离，不按 actorId 覆盖）。
 */

const VAGUE_REPLY_RE = /^(改天吧|再说吧|有空再约|回头看|看情况|下次一定)[！!。.~～\s]*$/;

/** 手机地图独立交互规格：始终留在手机壳内（不关闭手机跳万世舆图），共用同一大地图底座 */
export const PHONE_MAP_SHELL_SPEC = Object.freeze({
  staysInsidePhoneShell: true,
  closesPhoneForWorldMap: false,
  sharesWorldMapBase: true,
  capabilities: Object.freeze([
    'search_place', 'current_location', 'nearby_food', 'nearby_shops',
    'route_planning', 'bike_navigation', 'eta', 'saved_places',
    'wechat_share_location', 'trip_history', 'authorized_friend_location',
  ]),
});

/**
 * 1. 地图三态点击处理器（只看地点 / 发位置 / 我要过去）
 */
export function handleMapPlaceAction({
  mode = 'view', // 'view' | 'sharePlace' | 'goThere'
  place = null,
  recipientId = '',
  vehicle = null,
  hasScale = false,
  distanceMeters = null,
  weatherPenalty = 1,
  travelApiReady = false,
  balanceFen = 0,
} = {}) {
  if (!place || place.deleted) {
    return { ok: false, code: 'SOURCE_EXPIRED', error: '地点来源已失效，未替换为当前位置', movedPlayer: false };
  }

  if (mode === 'view') {
    const visibleActors = (Array.isArray(place.actors) ? place.actors : [])
      .filter((a) => a && !a.hidden && !a.secretWhereabouts)
      .map((a) => ({
        id: String(a.id),
        name: String(a.name || ''),
        layer: a.confirmedPresent ? 'confirmedPresent' : (a.recentSeen ? 'recentSeen' : 'unknown'),
      }));
    return {
      ok: true,
      mode: 'view',
      placeId: String(place.id || ''),
      placeName: String(place.name || ''),
      visibleActors,
      shops: Array.isArray(place.shops) ? place.shops.slice() : [],
      properties: Array.isArray(place.properties) ? place.properties.slice() : [],
      events: Array.isArray(place.events) ? place.events.slice() : [],
      movedPlayer: false,
    };
  }

  if (mode === 'sharePlace') {
    if (!recipientId) {
      return { ok: false, code: 'MISSING_RECIPIENT', error: '请先确认收件人', movedPlayer: false };
    }
    return {
      ok: true,
      mode: 'sharePlace',
      recipientId: String(recipientId),
      summary: {
        placeId: String(place.id || ''),
        placeName: String(place.name || ''),
        note: String(place.summary || ''),
      },
      exposesSearchHistory: false,
      movedPlayer: false,
    };
  }

  if (mode === 'goThere') {
    const veh = vehicle || { id: 'walk', name: '步行', available: true, speedMpm: 75, feeFen: 0 };
    if (veh.available === false) {
      return { ok: false, code: 'VEHICLE_UNAVAILABLE', error: `${veh.name || '该载具'}当前不可用`, movedPlayer: false };
    }
    const feeFen = Math.max(0, Math.round(Number(veh.feeFen) || 0));
    if (travelApiReady && feeFen > balanceFen) {
      return { ok: false, code: 'INSUFFICIENT_BALANCE', error: '余额不足，无法确认本次付费出行', movedPlayer: false };
    }
    const etaMinutes = (hasScale && Number(distanceMeters) > 0 && Number(veh.speedMpm) > 0)
      ? Math.max(1, Math.round((Number(distanceMeters) / Number(veh.speedMpm)) * Math.max(0.5, Number(weatherPenalty) || 1)))
      : null;

    if (!travelApiReady) {
      return {
        ok: true,
        mode: 'draft',
        movedPlayer: false,
        distanceText: hasScale && Number(distanceMeters) > 0 ? `${Math.round(distanceMeters)}米` : '',
        etaMinutes,
        feeFen,
        draftText: `我准备${veh.name || '步行'}去${place.name}。`,
      };
    }

    return {
      ok: true,
      mode: 'execute',
      movedPlayer: false, // 仍须卡端回执确认后才推进状态
      placeId: String(place.id || ''),
      placeName: String(place.name || ''),
      vehicleId: String(veh.id || 'walk'),
      distanceText: hasScale && Number(distanceMeters) > 0 ? `${Math.round(distanceMeters)}米` : '',
      etaMinutes,
      feeFen,
    };
  }

  return { ok: false, code: 'UNKNOWN_MODE', movedPlayer: false };
}

/**
 * 2. 约定状态机管理器
 */
export function createAppointmentManager() {
  let seq = 0;
  const items = new Map(); // appointmentId -> record

  return {
    createDraft({ actorId, actorName = '', placeId = '', placeName = '', scheduledMinute = 0, sourceMsgId = '' }) {
      seq += 1;
      const id = `apt_${seq}`;
      const conflict = [...items.values()].some(
        (a) => a.status === 'confirmed' && Math.abs(a.scheduledMinute - scheduledMinute) < 30,
      );
      const rec = {
        id,
        version: 1,
        actorId: String(actorId || ''),
        actorName: String(actorName || ''),
        placeId: String(placeId || ''),
        placeName: String(placeName || ''),
        scheduledMinute: Number(scheduledMinute) || 0,
        sourceMsgId: String(sourceMsgId || ''),
        status: 'draft_invite',
        personalOnly: false,
        pendingRescheduleMinute: null,
        remindedVersions: new Set(),
        reminderHandled: false,
        departedConfirmed: false,
        playerArrived: false,
        peerArrived: false,
        meetingCompleted: false,
        stoodUpPenalized: false,
      };
      items.set(id, rec);
      return { ok: true, id, conflict, allowSend: true };
    },

    markSent(id) {
      const rec = items.get(id);
      if (!rec) return { ok: false, code: 'NOT_FOUND' };
      rec.status = 'sent';
      return { ok: true, status: rec.status };
    },

    handlePeerReply(id, { replyText = '', explicitConfirm = false, cardConfirmed = false } = {}) {
      const rec = items.get(id);
      if (!rec) return { ok: false, code: 'NOT_FOUND' };
      if (!cardConfirmed && (!explicitConfirm || VAGUE_REPLY_RE.test(String(replyText || '').trim()))) {
        return { ok: false, formalCreated: false, status: rec.status, reason: '对方未明确确认时间地点，不建正式约定' };
      }
      rec.status = 'confirmed';
      return { ok: true, formalCreated: true, id: rec.id, version: rec.version, status: rec.status };
    },

    savePersonalScheduleOnly(id) {
      const rec = items.get(id);
      if (!rec) return { ok: false, code: 'NOT_FOUND' };
      rec.personalOnly = true;
      rec.status = 'personal_calendar';
      return { ok: true, personalOnly: true, formalMutual: false };
    },

    proposeReschedule(id, nextMinute) {
      const rec = items.get(id);
      if (!rec || rec.status !== 'confirmed') return { ok: false, code: 'NOT_CONFIRMED' };
      rec.pendingRescheduleMinute = Number(nextMinute);
      // 提议阶段原约定仍在
      return { ok: true, originalStillActive: true, scheduledMinute: rec.scheduledMinute, pendingRescheduleMinute: rec.pendingRescheduleMinute };
    },

    confirmReschedule(id) {
      const rec = items.get(id);
      if (!rec || rec.pendingRescheduleMinute === null) return { ok: false, code: 'NO_PENDING_RESCHEDULE' };
      rec.scheduledMinute = rec.pendingRescheduleMinute;
      rec.pendingRescheduleMinute = null;
      rec.version += 1;
      rec.reminderHandled = false;
      return { ok: true, id: rec.id, version: rec.version, scheduledMinute: rec.scheduledMinute };
    },

    /**
     * 检查 30 分钟临近提醒：每个版本只触发一次；时间跨越多节点只给最近有效提示；
     * 超时不自动判爽约、不扣好感，处理提醒不等于完成约会。
     */
    evaluateReminders(currentMinute) {
      const now = Number(currentMinute) || 0;
      const fired = [];
      for (const rec of items.values()) {
        if (rec.status !== 'confirmed') continue;
        const diff = rec.scheduledMinute - now;
        const inWindow = diff <= 30 && diff >= 0;
        if (inWindow && !rec.remindedVersions.has(rec.version)) {
          rec.remindedVersions.add(rec.version);
          rec.reminderHandled = true;
          fired.push({
            appointmentId: rec.id,
            version: rec.version,
            placeName: rec.placeName,
            minutesLeft: diff,
            meetingCompleted: rec.meetingCompleted, // 明确保持 false
          });
        }
      }
      // 若跨越多个节点，仅保留最近一条有效提醒
      if (fired.length > 1) {
        fired.sort((a, b) => a.minutesLeft - b.minutesLeft);
        return [fired[0]];
      }
      return fired;
    },

    confirmDeparture(id, { cardAck = false, timedOut = false } = {}) {
      const rec = items.get(id);
      if (!rec) return { ok: false, code: 'NOT_FOUND' };
      if (timedOut || !cardAck) {
        return { ok: false, status: 'pending_query', movedPlayer: false, charged: false };
      }
      rec.departedConfirmed = true;
      rec.status = 'departed';
      return { ok: true, status: rec.status };
    },

    recordPlayerArrival(id, { cardVerified = false } = {}) {
      const rec = items.get(id);
      if (!rec || !cardVerified) return { ok: false, code: 'UNVERIFIED' };
      rec.playerArrived = true;
      rec.status = rec.peerArrived ? 'met_together' : 'player_arrived';
      rec.meetingCompleted = Boolean(rec.playerArrived && rec.peerArrived);
      return {
        ok: true,
        status: rec.status,
        ownTripRecorded: true,
        jointMeetingRecorded: rec.meetingCompleted,
      };
    },

    recordPeerPresenceEvidence(id, { evidenceVerified = false } = {}) {
      const rec = items.get(id);
      if (!rec || !evidenceVerified) return { ok: false, code: 'UNVERIFIED' };
      rec.peerArrived = true;
      rec.meetingCompleted = Boolean(rec.playerArrived && rec.peerArrived);
      if (rec.meetingCompleted) rec.status = 'met_together';
      return { ok: true, status: rec.status, jointMeetingRecorded: rec.meetingCompleted };
    },

    get(id) {
      const rec = items.get(id);
      if (!rec) return null;
      return { ...rec, remindedVersions: [...rec.remindedVersions] };
    },

    listAll() {
      return [...items.values()].map((r) => ({ ...r, remindedVersions: [...r.remindedVersions] }));
    },
  };
}
