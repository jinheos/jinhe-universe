/**
 * 金河宇宙 OS · 县城 MVU 变量修改与撤销延迟服务（从 adapters/bridge.js 拆出）
 */
export function createCountyMvuService({ writes, cloneJson, getPresetFilter, api, errResp }) {
  return {
        async patchMvuVariables(
          {
            playerPatch = null,
            returnProfilePatch = null,
            contrabandPatch = null,
            heistPatch = undefined,
            assetsPatch = null,
            scenePatch = null,
            collectionPatch = null,
            girlPatch = null,
            propertyPatch = null,
            pullRosterId = '',
            safePathsPatch = null,
            replaceStatData = null,
          } = {},
          options = {},
        ) {
          const { requestId = null } = options;
          const target = writes.capture();
          const error = writes.check(target, options);
          if (error) return error;
          const filter = getPresetFilter();
          if (filter.hit(pullRosterId) || filter.blocked(girlPatch))
            return errResp(requestId, 'HIDDEN_PRESET', '请先在预设人物管理中恢复此人。');
          const originalStatData = JSON.parse(target.raw);
          const statData = JSON.parse(target.raw);
          const apply = async (data) => {
            const failed = await writes.commit(target, data, { requestId, kind: 'patch' });
            return failed || api.countyControl.getMvuSnapshot({ requestId });
          };
          if (replaceStatData && typeof replaceStatData === 'object' && !Array.isArray(replaceStatData)) {
            const cleanObj = cloneJson(replaceStatData);
            if (!cleanObj) return errResp(requestId, 'INVALID_JSON', '替换的 stat_data JSON 无效');
            const guardMod = await import('../core/county_var_guard.js');
            guardMod.preserveProtectedBranches(cleanObj, originalStatData);
            return apply(cleanObj);
          }

          if (Array.isArray(safePathsPatch) && safePathsPatch.length > 0) {
            const guardMod = await import('../core/county_var_guard.js');
            const resGuard = guardMod.applySafePathPatches(statData, safePathsPatch);
            if (!resGuard.ok && resGuard.applied === 0) {
              return errResp(requestId, 'INVALID_PATCH', resGuard.errors.join('；') || '变量校验未通过');
            }
            if (resGuard.errors.length > 0) {
              return errResp(requestId, 'PARTIAL_INVALID_PATCH', `存在不合法项，已中止写入防止出错：${resGuard.errors.slice(0, 3).join('；')}`);
            }
            return apply(statData);
          }

          if (playerPatch && typeof playerPatch === 'object') {
            if (!statData.player || typeof statData.player !== 'object') statData.player = {};
            if (playerPatch.cash !== undefined && Number.isFinite(Number(playerPatch.cash))) {
              statData.player.cash = Math.max(0, Math.round(Number(playerPatch.cash)));
            }
            if (playerPatch.stamina !== undefined && Number.isFinite(Number(playerPatch.stamina))) {
              statData.player.stamina = Math.max(0, Math.min(100, Math.round(Number(playerPatch.stamina))));
            }
            if (playerPatch.heat_level !== undefined && Number.isFinite(Number(playerPatch.heat_level))) {
              statData.player.heat_level = Math.max(0, Math.min(5, Math.round(Number(playerPatch.heat_level))));
            }
            if (playerPatch.black_market_rep !== undefined && Number.isFinite(Number(playerPatch.black_market_rep))) {
              statData.player.black_market_rep = Math.max(0, Math.min(100, Math.round(Number(playerPatch.black_market_rep))));
            }
            if (Array.isArray(playerPatch.items)) {
              statData.player.items = playerPatch.items.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 60);
            }
          }

          if (returnProfilePatch && typeof returnProfilePatch === 'object') {
            const guardMod = await import('../core/county_var_guard.js');
            if (!statData.player || typeof statData.player !== 'object') statData.player = {};
            if (!statData.player.return_profile || typeof statData.player.return_profile !== 'object') {
              statData.player.return_profile = {};
            }
            for (const f of guardMod.COUNTY_RETURN_PROFILE_FIELDS) {
              if (typeof returnProfilePatch[f.key] === 'string') {
                const v = returnProfilePatch[f.key].trim().slice(0, f.limit);
                if (v) statData.player.return_profile[f.key] = v;
                else delete statData.player.return_profile[f.key];
              }
            }
          }

          if (Array.isArray(contrabandPatch)) {
            if (!statData.player || typeof statData.player !== 'object') statData.player = {};
            statData.player.contraband = contrabandPatch
              .filter((c) => c && typeof c === 'object' && String(c.name || '').trim())
              .slice(0, 40)
              .map((c, idx) => ({
                id: /^[a-z0-9_-]{1,32}$/.test(String(c.id || '')) ? String(c.id) : `cb_${idx + 1}`,
                name: String(c.name).trim().slice(0, 48),
                qty: Math.max(1, Math.min(9999, Math.round(Number(c.qty) || 1))),
                risk: Math.max(0, Math.min(5, Math.round(Number(c.risk) || 1))),
                value: Math.max(0, Math.min(999999999, Math.round(Number(c.value) || 0))),
              }));
          }

          if (heistPatch !== undefined) {
            if (!statData.player || typeof statData.player !== 'object') statData.player = {};
            if (heistPatch === null) {
              statData.player.active_heist = null;
            } else if (typeof heistPatch === 'object') {
              const prev = statData.player.active_heist && typeof statData.player.active_heist === 'object'
                ? statData.player.active_heist
                : {};
              const validStage = ['scout', 'prepare', 'hit', 'escape', 'done'].includes(heistPatch.stage)
                ? heistPatch.stage
                : (prev.stage || 'scout');
              statData.player.active_heist = {
                ...prev,
                id: /^[a-z0-9_-]{1,32}$/.test(String(heistPatch.id || prev.id || '')) ? String(heistPatch.id || prev.id) : 'heist_custom',
                kind: String(heistPatch.kind ?? prev.kind ?? '').trim().slice(0, 40),
                stage: validStage,
                target: String(heistPatch.target ?? prev.target ?? '').trim().slice(0, 60),
                note: String(heistPatch.note ?? prev.note ?? '').trim().slice(0, 140),
              };
            }
          }

          if (assetsPatch && typeof assetsPatch === 'object') {
            if (!statData.player || typeof statData.player !== 'object') statData.player = {};
            if (!statData.player.assets || typeof statData.player.assets !== 'object') statData.player.assets = {};
            if (typeof assetsPatch.property === 'string') {
              statData.player.assets.property = assetsPatch.property.trim().slice(0, 60);
            }
            if (assetsPatch.monthly_cost !== undefined && Number.isFinite(Number(assetsPatch.monthly_cost))) {
              statData.player.assets.monthly_cost = Math.max(0, Math.min(999999999, Math.round(Number(assetsPatch.monthly_cost))));
            }
            if (assetsPatch.due_day !== undefined && Number.isFinite(Number(assetsPatch.due_day))) {
              statData.player.assets.due_day = Math.max(1, Math.min(999999, Math.round(Number(assetsPatch.due_day))));
            }
            if (Array.isArray(assetsPatch.occupants)) {
              statData.player.assets.occupants = assetsPatch.occupants.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 20);
            }
          }

          if (scenePatch && typeof scenePatch === 'object') {
            if (!statData.scene || typeof statData.scene !== 'object') statData.scene = {};
            if (typeof scenePatch.county_name === 'string' && scenePatch.county_name.trim()) {
              statData.scene.county_name = scenePatch.county_name.trim().slice(0, 32);
            }
            if (typeof scenePatch.zone_id === 'string' && scenePatch.zone_id.trim()) {
              statData.scene.zone_id = scenePatch.zone_id.trim().slice(0, 32);
            }
            if (scenePatch.encounter_lock !== undefined) {
              statData.scene.encounter_lock = Boolean(scenePatch.encounter_lock);
            }
            if (Array.isArray(scenePatch.mode_participants)) {
              statData.scene.mode_participants = scenePatch.mode_participants.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 20);
            }
            const nextTime = typeof scenePatch.time_slot === 'string' ? scenePatch.time_slot : scenePatch.time;
            if (typeof nextTime === 'string' && nextTime.trim()) {
              statData.scene.time_slot = nextTime.trim().slice(0, 48);
              if (Object.hasOwn(statData.scene, 'time')) statData.scene.time = statData.scene.time_slot;
            }
            if (scenePatch.day !== undefined && Number.isFinite(Number(scenePatch.day))) {
              statData.scene.day = Math.max(1, Math.round(Number(scenePatch.day)));
            }
            if (typeof scenePatch.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(scenePatch.date.trim())) {
              statData.scene.date = scenePatch.date.trim();
            }
            if (typeof scenePatch.space_level === 'string' && ['L1', 'L2', 'L3'].includes(scenePatch.space_level)) {
              statData.scene.space_level = scenePatch.space_level;
            }
            if (typeof scenePatch.content_mode === 'string' && ['SFW', 'NSFW'].includes(scenePatch.content_mode)) {
              statData.scene.content_mode = scenePatch.content_mode;
            }
            if (typeof scenePatch.location_name === 'string' && scenePatch.location_name.trim()) {
              statData.scene.location_name = scenePatch.location_name.trim().slice(0, 48);
            }
            if (typeof scenePatch.location_id === 'string' && scenePatch.location_id.trim()) {
              statData.scene.location_id = scenePatch.location_id.trim().slice(0, 48);
            }
            if (typeof scenePatch.spot === 'string') {
              statData.scene.spot = scenePatch.spot.trim().slice(0, 80);
            }
            if (typeof scenePatch.vibe_note === 'string') {
              statData.scene.vibe_note = scenePatch.vibe_note.trim().slice(0, 120);
            }
          }

          if (collectionPatch && typeof collectionPatch === 'object') {
            if (!statData.collection || typeof statData.collection !== 'object') statData.collection = {};
            if (collectionPatch.unlocked_dialects && typeof collectionPatch.unlocked_dialects === 'object') {
              if (!statData.collection.unlocked_dialects || typeof statData.collection.unlocked_dialects !== 'object') {
                statData.collection.unlocked_dialects = {};
              }
              for (const k of ['dongbei', 'zhongyuan', 'beijing', 'sichuan', 'cantonese', 'guangxi', 'mandarin']) {
                if (collectionPatch.unlocked_dialects[k] !== undefined) {
                  statData.collection.unlocked_dialects[k] = Boolean(collectionPatch.unlocked_dialects[k]);
                }
              }
            }
            if (collectionPatch.total_encountered !== undefined && Number.isFinite(Number(collectionPatch.total_encountered))) {
              statData.collection.total_encountered = Math.max(0, Math.min(999, Math.round(Number(collectionPatch.total_encountered))));
            }
            if (Array.isArray(collectionPatch.recent_styles)) {
              statData.collection.recent_styles = collectionPatch.recent_styles.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 12);
            }
          }

          if (pullRosterId && statData.collection?.roster?.[pullRosterId]) {
            if (!statData.active_girls || typeof statData.active_girls !== 'object') statData.active_girls = {};
            const r = statData.collection.roster[pullRosterId];
            const snapGirl = r.snapshot && typeof r.snapshot === 'object' ? cloneJson(r.snapshot) : {
              id: pullRosterId,
              name: r.name || pullRosterId,
              dialect: r.dialect || 'mandarin',
              dialect_label: r.dialect_label || '普通话',
              hometown: r.hometown || '',
              archetype: r.archetype || '',
              affinity: Number(r.affinity ?? 20) || 20,
            };
            snapGirl.present = true;
            statData.active_girls[pullRosterId] = snapGirl;
          }

          if (girlPatch && typeof girlPatch === 'object' && girlPatch.id) {
            const gid = String(girlPatch.id);
            const g = statData.active_girls?.[gid];
            if (g && typeof g === 'object') {
              const ensureObj = (k) => {
                if (!g[k] || typeof g[k] !== 'object') g[k] = {};
                return g[k];
              };
              const setStr = (target, key, val, max = 300) => {
                if (typeof val === 'string') target[key] = val.trim().slice(0, max);
              };
              const setNum = (target, key, val, min, max) => {
                if (val !== undefined && val !== '' && Number.isFinite(Number(val))) {
                  target[key] = Math.max(min, Math.min(max, Math.round(Number(val))));
                }
              };

              if (girlPatch.present !== undefined) g.present = Boolean(girlPatch.present);
              setNum(g, 'affinity', girlPatch.affinity, 0, 100);
              setStr(g, 'name', girlPatch.name, 40);
              setStr(g, 'hometown', girlPatch.hometown, 40);
              setStr(g, 'archetype', girlPatch.archetype, 40);
              setStr(g, 'inner_voice', girlPatch.innerVoice ?? girlPatch.inner_voice, 180);
              setStr(g, 'personality_contrast', girlPatch.personalityContrast ?? girlPatch.personality_contrast, 180);
              setStr(g, 'interaction_style', girlPatch.interactionStyle ?? girlPatch.interaction_style, 180);

              if (typeof girlPatch.dialectOverride === 'string') {
                const dVal = girlPatch.dialectOverride.trim();
                const DIALECT_LABELS = {
                  dongbei: '东北话', zhongyuan: '中原河南话', beijing: '京腔', sichuan: '川渝话',
                  cantonese: '粤语', guangxi: '广西口音', mandarin: '普通话',
                };
                if (!dVal) {
                  delete g.dialect_override;
                } else if (Object.hasOwn(DIALECT_LABELS, dVal)) {
                  g.dialect = dVal;
                  g.dialect_override = dVal;
                  g.dialect_label = DIALECT_LABELS[dVal];
                }
              }

              // 双层穿搭
              if (
                girlPatch.styleName !== undefined || girlPatch.outerWear !== undefined ||
                girlPatch.innerSecret !== undefined || girlPatch.stripStage !== undefined
              ) {
                const of = ensureObj('outfit');
                setStr(of, 'style_name', girlPatch.styleName, 40);
                setStr(of, 'outer_wear', girlPatch.outerWear, 160);
                setStr(of, 'inner_secret', girlPatch.innerSecret, 160);
                setStr(of, 'strip_stage', girlPatch.stripStage, 80);
              }

              // 发情羞耻与体位
              if (
                girlPatch.arousal !== undefined || girlPatch.shame !== undefined ||
                girlPatch.fetishXp !== undefined || girlPatch.currentReact !== undefined || girlPatch.posture !== undefined
              ) {
                const bs = ensureObj('body_status');
                setNum(bs, 'arousal', girlPatch.arousal, 0, 100);
                setNum(bs, 'shame', girlPatch.shame, 0, 100);
                setStr(bs, 'fetish_xp', girlPatch.fetishXp, 160);
                setStr(bs, 'current_react', girlPatch.currentReact, 220);
                setStr(bs, 'posture', girlPatch.posture, 100);
              }

              // 名器全档
              if (
                girlPatch.devDegree !== undefined || girlPatch.meikiName !== undefined || girlPatch.meikiGrade !== undefined ||
                girlPatch.tightness !== undefined || girlPatch.suction !== undefined || girlPatch.wetness !== undefined ||
                girlPatch.orgasmCount !== undefined || girlPatch.creampieCount !== undefined ||
                girlPatch.todayOrgasmCount !== undefined || girlPatch.todayCreampieCount !== undefined ||
                girlPatch.perkTags !== undefined ||
                girlPatch.outerShape !== undefined || girlPatch.innerTexture !== undefined ||
                girlPatch.cervixTrait !== undefined || girlPatch.climaxReflex !== undefined || girlPatch.maxInsertSize !== undefined
              ) {
                const mk = ensureObj('meiki');
                setStr(mk, 'name', girlPatch.meikiName, 48);
                setStr(mk, 'grade', girlPatch.meikiGrade, 24);
                setStr(mk, 'outer_shape', girlPatch.outerShape, 240);
                setStr(mk, 'inner_texture', girlPatch.innerTexture, 240);
                setStr(mk, 'cervix_trait', girlPatch.cervixTrait, 200);
                setStr(mk, 'climax_reflex', girlPatch.climaxReflex, 220);
                setStr(mk, 'max_insert_size', girlPatch.maxInsertSize, 120);
                setNum(mk, 'tightness', girlPatch.tightness, 0, 100);
                setNum(mk, 'suction', girlPatch.suction, 0, 100);
                setNum(mk, 'wetness', girlPatch.wetness, 0, 100);
                setNum(mk, 'orgasm_count', girlPatch.orgasmCount, 0, 9999);
                setNum(mk, 'creampie_count', girlPatch.creampieCount, 0, 9999);
                setNum(mk, 'today_orgasm_count', girlPatch.todayOrgasmCount, 0, 999);
                setNum(mk, 'today_creampie_count', girlPatch.todayCreampieCount, 0, 999);
                if (Array.isArray(girlPatch.perkTags)) {
                  mk.perk_tags = girlPatch.perkTags.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 12);
                }
                if (girlPatch.devDegree !== undefined && Number.isFinite(Number(girlPatch.devDegree))) {
                  const dd = Math.max(0, Math.min(100, Math.round(Number(girlPatch.devDegree))));
                  mk.dev_degree = dd;
                  mk.dev_stage = dd >= 70 ? '专属性器期' : dd >= 30 ? '熟稔期' : '生涩期';
                }
              }

              // 宫腔与受孕全档
              if (
                girlPatch.semenVolume !== undefined || girlPatch.fillRate !== undefined || girlPatch.conceptionChance !== undefined ||
                girlPatch.cycleStage !== undefined || girlPatch.wombTemp !== undefined ||
                girlPatch.pregnancyState !== undefined || girlPatch.wombReact !== undefined
              ) {
                const wm = ensureObj('womb');
                if (girlPatch.semenVolume !== undefined && Number.isFinite(Number(girlPatch.semenVolume))) {
                  const vol = Math.max(0, Math.min(500, Math.round(Number(girlPatch.semenVolume))));
                  wm.semen_volume = vol;
                  wm.fill_rate = girlPatch.fillRate !== undefined && Number.isFinite(Number(girlPatch.fillRate))
                    ? Math.max(0, Math.min(100, Math.round(Number(girlPatch.fillRate))))
                    : (vol <= 0 ? 0 : Math.min(100, Math.round(vol * 1.15)));
                  if (vol === 0 && !girlPatch.wombReact) wm.womb_react = '已清理清空，小腹轻盈安稳';
                } else {
                  setNum(wm, 'fill_rate', girlPatch.fillRate, 0, 100);
                }
                setNum(wm, 'conception_chance', girlPatch.conceptionChance, 0, 100);
                setStr(wm, 'cycle_stage', girlPatch.cycleStage, 28);
                setStr(wm, 'womb_temp', girlPatch.wombTemp, 60);
                setStr(wm, 'pregnancy_state', girlPatch.pregnancyState, 60);
                setStr(wm, 'womb_react', girlPatch.wombReact, 220);
              }

              // 肉体档案与情史
              if (
                girlPatch.figureSummary !== undefined || girlPatch.figure !== undefined || girlPatch.tattooPiercing !== undefined ||
                girlPatch.sexExp !== undefined || girlPatch.experienceSummary !== undefined ||
                girlPatch.sensitivityProfile !== undefined || girlPatch.fertilityState !== undefined ||
                girlPatch.sexualHistory !== undefined ||
                girlPatch.datingCount !== undefined || girlPatch.partnerCount !== undefined ||
                girlPatch.spouseOrPartner !== undefined || girlPatch.debtStatus !== undefined
              ) {
                const bp = ensureObj('body_profile');
                setStr(bp, 'figure_summary', girlPatch.figureSummary, 100);
                setStr(bp, 'figure', girlPatch.figure, 260);
                setStr(bp, 'tattoo_piercing', girlPatch.tattooPiercing, 180);
                setStr(bp, 'sex_exp', girlPatch.sexExp, 200);
                setStr(bp, 'experience_summary', girlPatch.experienceSummary, 400);
                setStr(bp, 'sensitivity_profile', girlPatch.sensitivityProfile, 400);
                setStr(bp, 'fertility_state', girlPatch.fertilityState, 120);
                if (girlPatch.sexualHistory && typeof girlPatch.sexualHistory === 'object') {
                  if (!bp.sexual_history || typeof bp.sexual_history !== 'object') bp.sexual_history = {};
                  setStr(bp.sexual_history, 'basic', girlPatch.sexualHistory.basic, 400);
                  setStr(bp.sexual_history, 'advanced', girlPatch.sexualHistory.advanced, 400);
                  setStr(bp.sexual_history, 'extreme', girlPatch.sexualHistory.extreme, 400);
                  setStr(bp.sexual_history, 'special', girlPatch.sexualHistory.special, 400);
                }
                setNum(bp, 'dating_count', girlPatch.datingCount, 0, 999);
                setNum(bp, 'partner_count', girlPatch.partnerCount, 0, 999);
                setStr(bp, 'spouse_or_partner', girlPatch.spouseOrPartner, 100);
                setStr(bp, 'debt_status', girlPatch.debtStatus, 180);
              }

              // 日常生计
              if (
                girlPatch.work !== undefined || girlPatch.income !== undefined ||
                girlPatch.routine !== undefined || girlPatch.availability !== undefined || girlPatch.location !== undefined
              ) {
                const dl = ensureObj('daily_life');
                setStr(dl, 'work', girlPatch.work, 120);
                setStr(dl, 'income', girlPatch.income, 120);
                setStr(dl, 'routine', girlPatch.routine, 160);
                setStr(dl, 'availability', girlPatch.availability, 120);
                setStr(dl, 'location', girlPatch.location, 60);
              }
            }
          }

          if (propertyPatch && typeof propertyPatch === 'object' && propertyPatch.assetKey) {
            if (!statData.player || typeof statData.player !== 'object') statData.player = {};
            if (!statData.player.properties || typeof statData.player.properties !== 'object') {
              statData.player.properties = {};
            }
            const ak = String(propertyPatch.assetKey).trim();
            if (propertyPatch.owned === false) {
              delete statData.player.properties[ak];
            } else {
              statData.player.properties[ak] = {
                property: String(propertyPatch.propertyName || ak),
                purchase_price: Math.max(1, Math.round(Number(propertyPatch.price) || 100000)),
                occupants: Array.isArray(propertyPatch.occupants) ? propertyPatch.occupants : [],
              };
            }
          }

          return apply(statData);
        },

        async undoLastMvuPatch(options = {}) {
          const { requestId = null } = options;
          const target = writes.capture();
          const error = writes.check(target, options);
          if (error) return error;
          if (!writes.canUndo(target)) {
            return errResp(requestId, 'NOTHING_TO_UNDO', '当前回答没有可以安全撤销的记录。');
          }
          const failed = await writes.commit(target, writes.undoData(), { requestId, kind: 'undo' });
          return failed || api.countyControl.getMvuSnapshot({ requestId });
        },
  };
}
