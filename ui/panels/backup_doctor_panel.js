/**
 * 金河宇宙 OS v4.0 · 备份与诊断医生面板（R2.4 从 ui/drawer.js 拆出）
 *
 * 严格遵循零 innerHTML / outerHTML / insertAdjacentHTML 红线；
 * 所有事件监听器仅绑定在本次渲染生成的局部按钮上，关闭抽屉或切卡清空容器时自动释放。
 */

import { renderMvuGuardPanel } from '../mvu_guard.js';

export async function renderBackupDoctorPanel({
  container,
  api,
  getSession,
  el,
  toast,
  onRenderRequested,
}) {
  const sess = getSession();
  const diag = await api.doctor.inspect(sess.hostInfo || {}, sess);
  const runtime = (await api.runtime?.describe?.())?.data;
  const tel = diag.lastTelemetry || {};
  const scope = {cardId:sess.cardId,chatKey:sess.chatKey,branchKey:sess.branchKey || 'b.main'};
  const current = () => {
    const active=getSession();
    return active?.cardId===scope.cardId && active.chatKey===scope.chatKey && (active.branchKey || 'b.main')===scope.branchKey;
  };
  const share=api.crossCard;
  if (share && current() && share.state()!=='disabled') {
    const mode=share.state();
    const shareAction=(action,text,fn)=>el('button',{type:'button',className:'jh-btn','data-action':action,text,
      onClick:async()=>{
        if(!current() || mode!==share.state()) return;
        const result=await fn();
        if(result===false) toast('授权或事件已变化，请重新核对','error');
        onRenderRequested?.();
      }});
    const items=mode==='offer' ? (await api.events.list()).data.events.filter(e=>e.visibility==='public' && e.status==='confirmed' && e.summary) : [];
    const peerLabels = {
      'jinhe.modern.county': '金河夜市',
      'jinhe.modern.campus': '金河大学',
      'jinhe.modern.carnation': '康乃馨俱乐部',
    };
    const controls = [];
    const otherPeers = Object.keys(peerLabels).filter((k) => k !== scope?.cardId);
    let selectedTarget = '';
    const targetSelect = mode === 'offer' && otherPeers.length > 0
      ? el('select', { className: 'jh-input', onChange: (e) => { selectedTarget = e.target.value; } }, [
          el('option', { value: '', text: '任意现代同城卡均可接收' }),
          ...otherPeers.map((cid) => el('option', { value: cid, text: `仅限 ${peerLabels[cid]} 接收` })),
        ])
      : null;
    if (targetSelect) controls.push(targetSelect);
    if(mode==='accept') controls.push(shareAction('same-era-accept',`同意本局（${peerLabels[scope?.cardId] || '当前卡'}）旁读一条公开事件`,()=>share.accept()));
    if(mode==='revoke') controls.push(shareAction('same-era-revoke','撤销同代旁读',()=>share.revoke()));
    for(const event of items.slice(0,5)) controls.push(shareAction('same-era-offer','分享 · '+event.summary,()=>{
      const targetName = selectedTarget ? peerLabels[selectedTarget] : '其他现代同城卡';
      if(!globalThis.confirm?.(`同意向「${targetName}」分享这一条玩家确认的公开摘要？切换到对方聊天确认后才会引用。`)) return;
      return share.offer(event.eventId, selectedTarget || null);
    }));
    container.appendChild(el('div',{className:'jh-card'},[
      el('div',{className:'jh-card-title',text:'同代公开旁读 · 现代三卡（夜市 / 大学 / 康乃馨）'}),
      el('div',{className:'jh-muted',text:mode==='offer' && !items.length?'本局暂无可分享的已确认公开事件。':'仅限玩家逐项确认的公开摘要，当前窗口和双方选定分支有效，最多一小时，刷新即失效。已有史料优先，关闭历史后不引用。'}),
      ...controls]));
  }
  const server = api.store?.serverLedger;
  if (server) {
    const status = el('div',{className:'jh-muted',text:'默认不连接。仅本局插件账本可迁移，其他资料留在本地。迁移后断网停写，请先回迁再卸载。'});
    const action = (name,text,run)=>el('button',{type:'button',className:'jh-btn','data-action':name,text,onClick:async e=>{
      if (!current()) return;
      const button=e?.currentTarget;
      if(button) button.disabled=true;
      try {const msg=await run(); if(current() && msg) status.textContent=msg;}
      catch(err) {if(current()) status.textContent='操作未确认，请核对归属。'+err.message;}
      finally {if(button) button.disabled=false;}
    }});
    const actions = [action('check-optional-server','检查选装后端',async()=>{
      const info=await server.probe();
      return info.message+(info.features.ledgerSync?' 支持完整账本。':'');
    })];
    if(runtime?.authority?.economy==='plugin' && runtime.capabilities?.includes('economy')) {
      for(const [mode,label] of [['server','迁移本局账本到服务端'],['local','回迁本局账本到浏览器']]) {
        actions.push(action('ledger-to-'+mode,label,async()=>{
          const rt=(await api.runtime.describe()).data;
          if(!current() || rt?.authority?.economy!=='plugin' || !rt.capabilities.includes('economy')) return '本局未授权';
          if(!globalThis.confirm?.(label+'？仅转移本局插件账本的写入权，其他资料不动。请先备份，确认聊天和分支。')) return;
          return server.transfer(scope,mode);
        }));
      }
    }
    container.appendChild(el('div',{className:'jh-card'},[
      el('div',{className:'jh-card-title',text:'选装后端 · '+(runtime?.level || '未声明')+' · 经济管理方 '+(runtime?.authority?.economy || '未授权')}),
      status,el('div',{className:'jh-row-actions'},actions)]));
  }
  const capsText = diag.authorizedCapabilities?.length
    ? diag.authorizedCapabilities.join('、')
    : '无专属能力声明（仅公共底座）';
  const branchText = diag.session?.isForkedBranch
    ? `${diag.session.branchKey}（分叉自 ${diag.session.parentBranchKey || 'b.main'}）`
    : diag.session?.branchKey || 'b.main';
  const beh = diag.behavior || {};
  const scopeMap = { global: '全局默认', card: '按卡覆盖', session: '按存档覆盖' };

  const fullBackupScopeText =
    api.backup?.describeScope?.()?.data?.summary ||
    '新版完整插件备份（包含全部 13 张插件数据表与已选媒体原件；绝不含 API 密钥、其他扩展与酒馆原始聊天）。';

  container.appendChild(
    el('div', { className: 'jh-card' }, [
      el('div', { className: 'jh-card-title', text: `金河诊断医生（OS v${diag.osVersion} · 协议 v${diag.protocolVersion}）` }),
      el('div', {
        className: 'jh-kv',
        text: `宿主：${diag.host.inSillyTavern ? 'SillyTavern' : '独立预览'} ｜ 目标酒馆：${diag.host.targetStVersion || '1.19.1'} ｜ 生成拦截器：${diag.host.hasGenerateInterceptor ? '已挂载' : '未挂载'}`,
      }),
      el('div', {
        className: 'jh-kv',
        text: `当前会话分支：${branchText} ｜ 当前卡已授权能力：${capsText}`,
      }),
      el('div', {
        className: 'jh-kv',
        text: `兼容模式：${beh.memoryModeLabel || beh.memoryMode || '仅跨世历史'}（来源：${scopeMap[beh.memoryModeSource] || '全局默认'}） ｜ 原卡界面：${beh.preserveOriginalCardUI !== false ? '保留原卡控制台/手机/状态栏' : '自定义'}`,
      }),
      el('div', {
        className: 'jh-kv',
        text: `金河本轮注入：${tel.totalChars || 0} 字符（历史 ${tel.historyChars || 0} 字符，估算 ~${tel.estimatedTokens || 0} tokens，命中 ${tel.matchedCount || 0} 条，状态 ${tel.reason || 'IDLE'}）`,
      }),
      el('div', {
        className: 'jh-kv',
        text: `金河本轮额外模型请求数：${tel.extraModelRequests ?? 0} 次（墨意检索：${tel.usedEmbedding ? '是' : '否'} ｜ 精选批阅：${tel.usedReranker ? '是' : '否'}）`,
      }),
      el('div', {
        className: 'jh-kv',
        text: `外部第三方扩展状态：${diag.externalExtensions?.note || '未知'}`,
      }),
      tel.promptText
        ? el('pre', { className: 'jh-code-preview', text: tel.promptText })
        : el('div', { className: 'jh-muted', text: '本轮金河注入内容为空（0 字符）。' }),
      el('div', {
        className: 'jh-kv',
        text: `统计：石碑 ${diag.counts.stones} 枚 ｜ 时间线 ${diag.counts.timelines} 条 ｜ 聊天绑定 ${diag.counts.bindings} 个 ｜ 卷宗 ${diag.counts.chronicles} 条 ｜ 时空节点 ${diag.counts.timelineNodes ?? 0} 个 ｜ 跨卡宇宙 ${diag.counts.universes ?? 0} 个`,
      }),
      el('div', {
        className: 'jh-kv',
        text: `v2.0 性能与边界自检：${diag.performanceGuards?.overallStatus || (diag.performanceGuards?.allGuardsPassed ? '全部达标' : '存在关注项')}（跨世字数 ${diag.performanceGuards?.historyCharBudget?.used ?? 0}/${diag.performanceGuards?.historyCharBudget?.limit ?? 240} ｜ 抽屉关闭 0 渲染：${diag.performanceGuards?.measurementStatus?.closedDrawerZeroDynamicRender || '未检测'} ｜ 外部记忆不阻断：${diag.performanceGuards?.measurementStatus?.externalMemoryNonBlocking || '未检测'}）`,
      }),
      el('div', {
        className: 'jh-kv',
        text: diag.legacy.detected
          ? `检测到《金河县的精神小妹们》遗留配置（${diag.legacy.keys.length} 项，AI 预设 ${diag.legacy.summary.aiPresetCount || 0} 个），已启用宿主兼容保护。`
          : '未检测到旧卡遗留配置冲突。',
      }),
      el('div', { className: 'jh-muted', text: fullBackupScopeText }),
      el('div', { className: 'jh-row-actions' }, [
        el('button', {
          type: 'button',
          className: 'jh-btn',
          'data-action': 'export-full-backup-v4',
          text: '导出完整插件备份 JSON（v4）',
          onClick: async () => {
            if (!api.backup?.export) {
              toast('当前环境未挂载新版完整备份接口', 'error');
              return;
            }
            const res = await api.backup.export({ includeMedia: true, includePrivate: true });
            if (!res?.ok) {
              toast(`导出失败：${res?.error?.message || '未知错误'}`, 'error');
              return;
            }
            const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = el('a', { href: url, download: `jinhe-plugin-backup-v1-${Date.now()}.json` });
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            toast('已导出 13 张业务表（含结构化记忆表）及 '+Object.keys(res.data.media || {}).length+' 份内嵌媒体原件，外部链接不包含图像文件。');
          },
        }),
        el('button', {
          type: 'button',
          className: 'jh-btn',
          'data-action': 'restore-full-backup-v4',
          text: '预览与恢复完整备份 JSON',
          onClick: () => {
            const input=el('input',{type:'file',accept:'.json,application/json',style:'display:none',
              onChange:async e=>{
                const file=e.target.files?.[0];
                input.remove();
                if(!file || !current()) return;
                try {
                  const bundle=JSON.parse(await file.text());
                  const options={knownChatKeys:scope.chatKey?[scope.chatKey]:[]};
                  const check=await api.backup.inspect(bundle,options);
                  if(!check.ok) throw new Error(check.error.message);
                  const info=check.data;
                  if(info.isPartial) throw new Error('此文件为部分备份，不能替换完整存档');
                  if(!current() || !globalThis.confirm?.('检测到 '+info.totalRecords+' 条记录、'+info.mediaCount+' 份内嵌原件。将替换当前用户全部插件数据，其他聊天绑定需重新核对。请先导出旧档并关闭其他标签页。确认恢复？')) return;
                  const result=await api.backup.restore(bundle,options);
                  if(!result.ok) throw new Error(result.error.message);
                  toast('恢复完成，已读回校验 '+result.data.mediaRestored.length+' 份媒体。请刷新酒馆。');
                  onRenderRequested?.();
                } catch(err) { toast('恢复未完成，'+err.message,'error'); }
              }});
            input.addEventListener?.('cancel',()=>input.remove());
            document.body.appendChild(input);
            input.click();
          }
        }),
      ]),
      ...(diag.issues || []).map((iss) =>
        el('div', { className: 'jh-muted', text: `[${iss.level.toUpperCase()}] ${iss.code}：${iss.message}` }),
      ),
    ]),
  );
  renderMvuGuardPanel({
    container,
    api,
    session: sess,
    messages: globalThis.SillyTavern?.getContext?.()?.chat || [],
    toast,
  });
}
